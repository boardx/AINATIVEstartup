"""Build a deterministic, versioned public directory from attributed fact records.
No requests or production data. Regenerate the small editorial SQLite snapshot first."""
from pathlib import Path
import collections, csv, hashlib, io, json, re, sqlite3, unicodedata as uni
from urllib.parse import urlsplit
from shutil import copyfile
D=Path('data/scale')
W=Path('.local/scale')
W.mkdir(exist_ok=True,parents=True)
out=Path('exports')
def js(obj):return json.dumps(obj,separators=(',',':'),ensure_ascii=False,allow_nan=False)
def read(file):
    with (D/(file+'.ndjson')).open() as f:
        for line in f:
            yield json.loads(line)
def normal(s):
    return ' '.join(str(s or '').split()).strip()
def key(s):
    name=uni.normalize('NFKC',s).casefold()
    name=re.sub(r'^(?:주식회사|㈜|\(주\))\s*|\s*(?:주식회사|㈜|\(주\))$','',name)
    name=re.sub(r'[ ,.]+(?:incorporated|inc|ltd|limited|llc|corp|corporation|gmbh|plc|pbc|sarl|co ltd|co|private limited|pvt ltd|pty ltd|bv)\.?$','',name)
    return ''.join(ch for ch in name if ch.isalnum())
def goodurl(val):
    if not val or len(val)>900 or re.search(r'[\s<>"\\\x00-\x1f]',val):return None
    try:
        u=urlsplit(val)
        if u.scheme!='https' or u.username or u.password or not u.hostname or '.' not in u.hostname or u.port:return None
        return val
    except ValueError:return None
def host(val):
    return urlsplit(val).hostname.lower().removeprefix('www.') if val else ''
def num(x):return x if type(x)==int and 0<=x<10**12 else None
def compact(o):return {k:v for k,v in o.items() if v is not None and v!=''}
def base16(s):return hashlib.sha256(s.encode()).hexdigest()[:22]
changes=json.loads((D/'yc-changes.json').read_text())
legacy=json.loads((D/'identities.json').read_text())
src=sqlite3.connect('file:exports/venturescope.sqlite?mode=ro',uri=True)
src.row_factory=sqlite3.Row
core=[dict(row) for row in src.execute('SELECT * FROM companies ORDER BY slug')]
members=collections.defaultdict(list)
for m in src.execute('SELECT * FROM memberships ORDER BY domain,program,year,batch'):members[m['domain']].append(dict(m))
src.close()
profiles=[]
hosts=collections.defaultdict(list)
names=collections.defaultdict(list)
skipped=collections.Counter()
matched=collections.Counter()
conflicts=[]
# Never infer a legal issuer or a cash payment from the spelling of a brand.
def register(p,web,name):
    if web and all(q is not p for q in hosts[web]):hosts[web].append(p)
    n=key(name)
    if n and all(q is not p for q in names[n]):names[n].append(p)
def fresh(identity,name):
    p={'id':identity,'name':normal(name),'links':[],'tags':[],'basis':[],'aliases':[],'checked':'','priority':9}
    profiles.append(p)
    return p
def append(p,r,link,priority):
    if not goodurl(link['source']):raise ValueError((r.get('name'),link['source']))
    p['links'].append(compact(link))
    p['priority']=min(p['priority'],priority)
    p['checked']=max(p['checked'],r['checked'])
    website=goodurl(r.get('website'))
    if website and not p.get('website'):p['website']=website
    for field in ('location','status','teamSize','founded','summary'):
        if p.get(field) is None and r.get(field) not in [None,'']:
            p[field]=normal(r[field]) if isinstance(r[field],str) else r[field]
    for label in (r.get('tags') or []):
        if label and label not in p['tags']:p['tags'].append(normal(label)[:90])
    if r.get('ai') and r.get('aiBasis') and r['aiBasis'] not in p['basis']:p['basis'].append(r['aiBasis'])
    if p['name']!=r['name']:p['aliases'].append(r['name'])
    register(p,host(website),r['name'])
for c in core:
    p=fresh(c['slug'],c['name'])
    p['slug']=c['slug']
    ms=members[c['domain']]
    explicit=bool(re.search(r'\bAI\b|人工智能|大模型|机器学习|智能体|语言模型|生成式|神经网络|计算机视觉',c['summary'],re.I))
    if c['origin']=='curated' and explicit and (not ms or any(m['aiBasis']=='product' for m in ms)):
        c.update(ai=True,aiBasis='精研资料 · AI 相关业务')
    c['tags']=[c['sector']]
    append(p,c,dict(kind='core',label='精研资料' if c['origin']=='curated' else 'Wikidata · 待核实',source=c['source'],externalId=c['slug']),3 if c['origin']=='curated' else 6)
    for m in ms:
        prog=m['program']
        if prog=='Y Combinator (YC)' or prog=='a16z speedrun':continue
        kind='txo' if prog.startswith('a16z ') else 'other'
        p['links'].append(compact(dict(kind=kind,label=prog,source=m['source'],year=m['year'],batch=m['batch'],externalId=c['slug'])))
def primary(r,kind):
    # Profiles, redirects and forms cannot establish ownership of a shared host.
    # Keep the original public attribution in the input and retain the YC profile.
    shared={'tally.so','itunes.apple.com','lnkd.in','googleblog.blogspot.com','forms.gle','docs.google.com','apps.apple.com','calendly.com'}
    if host(goodurl(r.get('website'))) in shared:
        r={**r,'domain':None,'website':None}
    url=goodurl(r.get('website'))
    d=host(url)
    # Older listings sometimes use plain HTTP. Retain their identity without
    # exposing insecure hyperlinks or asserting an untested HTTPS website.
    declared=r.get('domain') or ''
    if not d and declared and goodurl('https://'+declared+'/') and host('https://'+declared)==declared and host(r.get('website'))==declared:
        d=declared
    alias=legacy['yc' if kind=='yc' else 'a16z'].get(r['id'])
    old=hosts.get(alias,[]) if alias else []
    if alias:assert len(old)==1,(alias,r['id'])
    # The two cohort records and the team itself identify this exact company.
    # Never extend the join to YC F25 or the name-only portfolio disclosure.
    paired=kind=='speedrun' and r['id']=='sr:SR002:rivet'
    if paired:
        assert r['name']=='Rivet' and d=='rivet.gg' and r['batch']=='SR002' and r['source']=='https://speedrun.a16z.com/companies/rivet'
        old=hosts['rivet.dev']
        assert len(old)==1 and old[0]['id']=='yc-28087' and old[0]['name']=='Rivet' and any(
            ref['kind']=='yc' and ref.get('batch')=='W23' and ref['source']=='https://www.ycombinator.com/companies/rivet' for ref in old[0]['links'])
        old[0]['aliases'].append(d)
    targets=old or hosts.get(d,[])
    p=targets[0] if len(targets)==1 else None
    # Distinct YC IDs and two same-name Speedrun companies must not collapse.
    if p and any(a['kind']==kind for a in p['links']):p=None
    if p:matched[kind+'-domain']+=1
    if not p:p=fresh(kind+'-'+r['id'],r['name'])
    if d and not url:
        register(p,d,r['name'])
        p['aliases'].append(d)
        r['tags']=[*(r.get('tags') or []),d]
    if kind=='yc':
        lab='YC · '+r['batchName']
        if r.get('nonprofit'):lab+=' · 非营利组织'
        if (r.get('year') or 0)>2026:lab+=' · 后续批次'
        if r.get('aiBasis'):r['aiBasis']='YC · '+r['aiBasis']
        former=[normal(x) for x in r.get('formerNames') or [] if key(x) and
            key(x) not in {'inc','ltd','corp','incorporated','llc','co','corporation','gmbh','limited'} and
            not re.match(r'^(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:/.*)?$',normal(x),re.I)]
        p['aliases']+=former
        if p.get('slug') and key(p['name'])!=key(r['name']):
            p['aliases'].append(p['name'])
            former.append(p['name'])
            p['name']=r['name']
            p['links'][0]['label']='历史档案 · '+p['aliases'][-1]
            p['basis']=[]
            p['tags']=[]
            p['summary']=r.get('summary') or '机构已更新公司名称，现有业务待核实。'
        if r['id'] in changes:
            correction=changes[r['id']]
            assert correction['source']==r['source']
            p['summary']=correction['summary']
            p['basis']=[]
            p['tags']=[]
        if former:
            r['tags']=[*(r.get('tags') or []),*['曾用名 '+x for x in dict.fromkeys(former) if x and key(x)!=key(p['name'])][:3]]
        if url and p.get('website')!=url:
            if p.get('website'):p['aliases'].append(host(p['website']))
            p['website']=url
    elif kind=='speedrun':lab='a16z Speedrun'
    else:lab='a16z 投资披露'+(' · 仅披露名称' if not d else '')
    announced=r.get('announced') if goodurl(r.get('announcementSource')) else None
    if announced:lab+=' · 公告日'
    year=r.get('year') or (int(announced[:4]) if announced else None)
    link=dict(kind=kind,source=r.get('announcementSource') if announced else r['source'],label=lab,externalId=r['id'],year=year,batch=r.get('batch'),date=announced)
    if paired:
        link.update(identitySource='https://rivet.dev/startups/',label='a16z Speedrun · 公司自述同属 YC W23 与 SR002')
    if kind=='portfolio' and r.get('identityEvidence')=='a16z disclosure + speedrun name':
        assert r['id'].startswith('iv:') and any(x['kind']=='speedrun' for x in p['links'])
        link.update(label='a16z 投资披露 · 与 Speedrun 同名，主体待核实',identityEvidence='name only',identityConfirmed=False)
    if announced:link['listing']=r['source']
    if r.get('alsoDisclosed'):link['disclosure']='https://a16z.com/investment-list/'
    append(p,r,link,0 if (year or 0) in (2024,2025,2026) and r.get('ai') else 1 if year and year<=2026 else 2)
for r in read('yc'):
    if r.get('nonprofit'): skipped['YC nonprofit']+=1;continue
    primary(r,'yc')
for r in read('a16z'):primary(r,'speedrun' if r['program']=='a16z speedrun' else 'portfolio')
# Evidence outside a snapshot stays independently labelled and is not assigned a mirror ID.
for c in core:
    p=next(x for x in hosts[c['domain']] if x.get('slug')==c['slug'])
    for m in members[c['domain']]:
        kind={'Y Combinator (YC)':'yc','a16z speedrun':'speedrun'}.get(m['program'])
        if not kind:continue
        links=[a for a in p['links'] if a['kind']==kind]
        if links:
            if links[0].get('batch')!=m['batch']:conflicts.append((c['domain'],m['batch'],links[0]['batch']))
            continue
        p['links'].append(dict(kind=kind,source=m['source'],year=m['year'],batch=m['batch'],externalId=c['slug'],label=m['program']+' · 独立历史证据'))
# Other datasets may add facts by verified domain. A name-only collision is set aside, never joined.
for file in ['aisrc','open','kr','sec']:
    for r in read(file):
        if file=='sec' and r['industry'] not in ('Other Technology','Computers','Biotechnology','Telecommunications','Pharmaceuticals'):
            skipped['SEC outside technology']+=1;continue
        provider=r.get('provider',file)
        # Repair a reversible UTF-8/Latin-1 decoding error only when there is
        # C1 corruption and no information loss on the reverse round trip.
        if re.search(r'[\x80-\x9f]',r.get('summary') or ''):
            before=r['summary']
            after=before.encode('latin1').decode('utf8')
            assert after.encode('utf8').decode('latin1')==before and not re.search(r'[\x80-\x9f]',after)
            r['summary']=after
        web=host(goodurl(r.get('website')))
        targets=hosts.get(web,[]) if web else []
        if len(targets)>1:skipped['ambiguous domain']+=1;continue
        p=targets[0] if targets else None
        if not goodurl(r.get('source')) or not normal(r['name']) or not key(r['name']):
            skipped['invalid']+=1;continue
        if p is None and key(r['name']) in names:
            skipped[provider+'-name collision']+=1;continue
        if p and not key(r['name'])==key(p['name']) and not (len(key(r['name']))>=4 and
               (key(p['name']).startswith(key(r['name'])) or key(r['name']).startswith(key(p['name'])))):
            skipped[provider+'-brand conflict']+=1;continue
        if file=='sec':
            assert not p
            r.update(tags=[r['industry'],r['sectorName']],summary=f"{r['sectorName']} · {r['incorporated']} 年登记，{r['form']} 申报已售金额见来源。")
            lab='SEC · '+r['form']
        elif file=='kr':lab=r['event']+' · 生效日'
        elif provider=='presspool':lab='Presspool · 融资报道'
        elif provider=='aimarketwatch':lab='AI Market Watch · 分类线索'
        elif provider=='hackernoon':lab='HackerNoon · 历史资料'
        else:lab=provider
        if p:matched[provider]+=1
        else:p=fresh('ref-'+base16(provider+':'+r['id']),r['name'])
        dt=r.get('date') or r.get('fundingDate')
        link=dict(kind='sec' if file=='sec' else 'other',label=lab,source=r['source'],externalId=r['id'],
            year=r.get('year'),date=dt,amount=r.get('amount'),incorporated=r.get('incorporated'),saleDate=r.get('sale'),
            accession=r.get('accession'),validThrough=r.get('validThrough'),provider=provider)
        if provider=='presspool':
            link.update(fundingText=r.get('fundingText'),fundingStage=r.get('fundingStage'),combined=bool(r.get('fundingCombined')))
            if not link['combined']:link['reportedUSD']=num(r.get('fundingAmountUSD'))
        if r.get('fundingRange'):link['fundingRange']=r['fundingRange']
        append(p,r,link,2 if r.get('ai') else 5)
if conflicts:raise ValueError(conflicts)
print('Profiles',len(profiles),'joins',matched,'withheld',skipped,flush=True)


bits={'yc':1,'speedrun':2,'portfolio':4,'txo':8,'sec':16,'core':32,'other':64}
stats=collections.Counter()
stats['total']=len(profiles)
batchCounts=collections.Counter()
byProvider=collections.Counter()
rows=[]
def sql(x):
    if x is None:return 'NULL'
    if isinstance(x,int):return str(int(x))
    assert isinstance(x,str) and not re.search(r'[\n\r\0]',x)
    return "'"+x.replace("'","''")+"'"
def reportable(y):return y in (2024,2025,2026)
for p in profiles:
    refs=p['links']
    kinds=set(l['kind'] for l in refs)
    for kind in kinds:stats[kind]+=1
    if kinds & {'speedrun','portfolio','txo'}:stats['a16z']+=1
    if p.get('website'):stats['websites']+=1
    if p.get('teamSize') is not None:stats['teamSizes']+=1
    if p.get('status'):stats['statuses']+=1
    if p.get('founded'):stats['founded']+=1
    if p.get('basis'):stats['ai']+=1
    if p.get('basis') and any(reportable(l.get('year')) for l in refs):stats['aiRecentEvidence']+=1
    if any(reportable(l.get('year')) for l in refs):stats['recentEvidence']+=1
    if not p.get('website') and not normal(p.get('summary')):stats['namesOnly']+=1
    for kind in ['yc','speedrun','portfolio']:
        ls=[l for l in refs if l['kind']==kind]
        if not ls:continue
        if any(reportable(l.get('year')) for l in ls):
            stats[kind+'Recent']+=1
            if p.get('basis'):stats[kind+'AI']+=1
        for l in ls:
            if l.get('batch'):batchCounts[(kind,l['batch'],l.get('year'))]+=1
    for r in refs:
        byProvider[r.get('provider',r['kind'])]+=1
        assert goodurl(r['source'])
        if r.get('date'):assert r['date']<='2026-12-25',r
    flags=sum(bits[k] for k in kinds)
    yr=max((l.get('year') or 0 for l in refs if (l.get('year') or 0)<=2026),default=0)
    stamp=max([yr*10000]+[int(l['date'].replace('-','')) for l in refs if l.get('date')])
    assert p['name'] and p['checked'] and (not p.get('website') or goodurl(p['website']))
    assert p.get('founded') is None or 1700<=p['founded']<=2026,p
    assert p.get('teamSize') is None or isinstance(p['teamSize'],int) and p['teamSize']>=0,p
    ai=int(bool(p['basis']))
    tags=list(dict.fromkeys(p['tags']))[:14]
    search=' '.join(str(x) for x in [p['name'],host(p.get('website')),p.get('summary'),p.get('location'),*tags,*p['aliases'],*[l.get('batch') for l in refs]] if x)
    search=normal(uni.normalize('NFKC',search).lower())[:1150]
    rows.append([p['id'],p['name'],p.get('slug'),p.get('website'),p.get('summary'),p.get('location'),p.get('status'),
        p.get('teamSize'),p.get('founded'),ai,' · '.join(p['basis']) or None,js(tags),js(refs),p['checked'],search,flags,stamp,p['priority']])
assert len({r[0] for r in rows})==len(rows)
assert stats['core']==len(core) and stats['ycRecent']>=2065 and stats['speedrun']>=321,stats
assert stats['total']>=21490
version='gs-'+hashlib.sha256(js(rows).encode()).hexdigest()[:14]
meta={**stats,'checked':max(p['checked'] for p in core),'revision':version,'providers':dict(byProvider),
      'batches':[dict(kind=k,batch=b,year=y,n=n) for (k,b,y),n in sorted(batchCounts.items(),key=lambda v:(-v[0][2],v[0][1]))]}
print(version,stats,byProvider)
(W/'stats.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n')
# Each statement is well below D1's SQL length limit. All rows belong to a
# content-addressed immutable release. The switch is guarded by independently
# calculated counts and is never part of the staged data upload.
cols='version,id,name,slug,website,summary,location,status,teamSize,founded,ai,aiBasis,tags,links,checked,search,kinds,stamp,priority'
start='INSERT INTO directory_profiles('+cols+') VALUES '
parts=[];chunk=[];size=0
for row in rows:
    value='('+','.join(sql(x) for x in [version,*row])+')'
    if len(value.encode())+size>54000:
        parts.append(start+','.join(chunk)+' ON CONFLICT(version,id) DO NOTHING;')
        chunk=[];size=0
    size+=len(value.encode())+1
    chunk.append(value)
if chunk:parts.append(start+','.join(chunk)+' ON CONFLICT(version,id) DO NOTHING;')
assert all(len(s.encode())<60000 for s in parts)
(W/'profiles.sql').write_text('\n'.join(parts)+'\n')
where=' AND '.join([f"count(*)={len(rows)}",f"sum(ai)={stats['ai']}",f"count(distinct slug)={stats['core']}"]+
    [f"sum((kinds & {v})>0)={stats[k]}" for k,v in bits.items()])
activate=f"""INSERT INTO directory_meta(id,version,stats) SELECT 1,{sql(version)},{sql(js(meta))}
FROM directory_profiles WHERE version={sql(version)} GROUP BY version
HAVING {where}
ON CONFLICT(id) DO UPDATE SET version=excluded.version,stats=excluded.stats;
"""
(W/'activate.sql').write_text(activate)
tmp=W/'directory.sqlite'
tmp.unlink(missing_ok=True)
db=sqlite3.connect(tmp)
schema=Path('migrations/0012_directory.sql').read_text()
db.executescript(schema.split('-- Correct the')[0]+schema[schema.index('CREATE INDEX directory_advice'):])
db.executescript(Path('migrations/0014_matching.sql').read_text())
db.executescript(activate)
assert db.execute('SELECT * FROM directory_meta').fetchone() is None
db.executescript('BEGIN;\n'+'\n'.join(parts)+'\n'+activate+'COMMIT;')
assert db.execute('SELECT version FROM directory_meta').fetchone()[0]==version
assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
db.executescript("""CREATE VIEW directory_evidence AS
SELECT p.id,p.name,p.website,p.ai,p.aiBasis,json_extract(e.value,'$.kind') AS kind,
 json_extract(e.value,'$.identitySource') AS identitySource,json_extract(e.value,'$.identityConfirmed') AS identityConfirmed,
 json_extract(e.value,'$.label') AS label,json_extract(e.value,'$.externalId') AS externalId,
 json_extract(e.value,'$.year') AS year,json_extract(e.value,'$.batch') AS batch,
 json_extract(e.value,'$.date') AS eventDate,json_extract(e.value,'$.source') AS source,
 json_extract(e.value,'$.amount') AS secSoldUSD,json_extract(e.value,'$.reportedUSD') AS reportedUSD,
 json_extract(e.value,'$.fundingText') AS reportedText,json_extract(e.value,'$.fundingRange') AS historicalBand,
 json_extract(e.value,'$.combined') AS combined,p.slug,p.status,p.teamSize,p.location,p.summary,p.checked
FROM directory_profiles p,json_each(p.links) e;
""")
def export(name,query):
    def safe(s):
        return "'"+s if isinstance(s,str) and re.match(r'^\s*[+=@-]',s) else s
    cur=db.execute(query)
    with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow([x[0] for x in cur.description])
        writer.writerows(([safe(s) for s in row] for row in cur))
export('directory.csv','SELECT id,name,website,summary,location,status,teamSize,founded,ai,aiBasis,tags,checked,slug,links FROM directory_profiles ORDER BY name')
db.executescript("""CREATE VIEW yc_a16z_companies AS SELECT p.id,p.name,p.website,p.summary,p.ai,p.aiBasis,
 max(CASE WHEN e.kind='yc' THEN e.batch END) AS ycBatch,
 max(CASE WHEN e.kind='yc' THEN e.source END) AS ycEvidence,
 max(CASE WHEN e.kind='portfolio' AND e.identityConfirmed IS NOT 0 THEN e.source END) AS a16zPortfolio,
 max(CASE WHEN e.kind='portfolio' AND e.identityConfirmed=0 THEN e.source END) AS unconfirmedSameNameDisclosure,
 max(e.identitySource) AS identitySource,
 max(CASE WHEN e.kind='speedrun' THEN e.batch END) AS speedrunBatch,
 max(CASE WHEN e.kind='speedrun' THEN e.source END) AS speedrunEvidence,
 max(CASE WHEN e.kind='txo' THEN e.batch END) AS txoBatch,
 max(CASE WHEN e.kind='txo' THEN e.source END) AS txoEvidence,
 p.founded,p.location,p.status,p.teamSize,p.tags,p.checked,p.slug,
 max(CASE WHEN e.kind IN ('yc','speedrun','txo') AND e.year BETWEEN 2024 AND 2026 THEN 1 ELSE 0 END) AS recentCohort
 FROM directory_profiles p JOIN directory_evidence e ON p.id=e.id
 WHERE e.kind IN ('yc','portfolio','speedrun','txo')
 GROUP BY p.id;""")
export('yc-a16z.csv','SELECT * FROM yc_a16z_companies ORDER BY name COLLATE NOCASE,id')
export('yc-a16z-ai-2024-2026.csv','SELECT * FROM yc_a16z_companies WHERE ai=1 AND recentCohort=1 ORDER BY name COLLATE NOCASE,id')
export('directory-yc-a16z.csv',"SELECT * FROM directory_evidence WHERE kind IN ('yc','portfolio','speedrun','txo') ORDER BY kind,year DESC,batch,name")
export('directory-financing.csv',"SELECT * FROM directory_evidence WHERE kind='sec' OR reportedText IS NOT NULL OR historicalBand IS NOT NULL ORDER BY eventDate DESC")
db.close()
tmp.replace(out/'directory.sqlite')
copyfile(W/'stats.json',out/'directory-stats.json')
text=(Path('scripts/catalog-aisrc.NOTICE.txt').read_text()+'\n'+Path('scripts/catalog-open.NOTICE.txt').read_text()+
'\nSEC Form D, 2024 Q1 – 2026 Q3. https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets\n'+
'YC-OSS nonofficial snapshot https://github.com/yc-oss/api and links to YC company profiles. No affiliation or endorsement.\n'+
'a16z investment disclosures https://a16z.com/investment-list/ and https://a16z.com/portfolio/ and https://speedrun.a16z.com/companies. Only publicly identified relationships are represented.\n')
(out/'directory-notice.txt').write_text(text)
Path('public/catalog-notice.txt').write_text(text)


# Keep old slug URLs valid as historical evidence, but never recommend a former
# product as the current business after a verified rename or pivot.
history={}
for p in profiles:
    if not p.get('slug'):continue
    for ref in p['links']:
        if ref['kind']=='yc' and (ref['externalId'] in changes or p['links'][0]['label'].startswith('历史档案')):
            history[p['slug']]={'name':p['name'],'summary':p.get('summary') or '现有业务待核实','source':ref['source']}
Path('src/directory-history.ts').write_text('// Generated by scripts/directory.py. The slug retains its historical research.\nexport const historyBySlug: Record<string,{name:string,summary:string,source:string}> = '+json.dumps(history,ensure_ascii=False,sort_keys=True,indent=2)+'\n')
print('Historical profiles',len(history))
