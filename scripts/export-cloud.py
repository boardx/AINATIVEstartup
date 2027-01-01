"""Copy public active source cards to a portable database. Never export production DBs."""
from pathlib import Path
import datetime as dt,json,subprocess,os,sqlite3,collections,csv
env={**os.environ,'WRANGLER_SEND_METRICS':'false','WRANGLER_LOG_PATH':str(Path('.local/daily/export.log').resolve())}
def read(sql):
 assert sql.startswith('SELECT ')
 p=subprocess.run(['node','node_modules/wrangler/bin/wrangler.js','d1','execute','DB','--remote','--config','wrangler.jsonc','--json','--command',sql],env=env,capture_output=True)
 if p.returncode:raise RuntimeError('Read failed')
 r=json.loads(p.stdout)[0]
 assert r['success'] and not r['meta']['rows_written']
 return r['results']
def date(t):return dt.datetime.fromtimestamp(t,dt.timezone.utc).isoformat()
source=sqlite3.connect('file:exports/global-startup-evidence.sqlite?mode=ro',uri=True)
version=source.execute('select version from directory_meta').fetchone()[0]
assert version=='gs-06c0661e25fa64'
db=sqlite3.connect('exports/global-startup-cloud.sqlite')
source.backup(db)
db.executescript("""
CREATE TABLE daily_evidence(id TEXT,feed TEXT,category TEXT,attribute TEXT,value TEXT,basis TEXT,url TEXT,checked TEXT);
CREATE INDEX daily_by_company ON daily_evidence(id,category);
CREATE TABLE daily_candidates(id TEXT PRIMARY KEY, name TEXT,website TEXT,feed TEXT);
CREATE TABLE daily_peers(id TEXT,peer_id TEXT,peer_name TEXT,task TEXT,source TEXT,peer_source TEXT,checked TEXT);
CREATE TABLE daily_sources(feed TEXT PRIMARY KEY,checked TEXT,issue TEXT,stats TEXT);
""")
stats=read("SELECT feed,checked,issue,stats FROM enrich_state WHERE revision='gs-06c0661e25fa64'")
for r in stats:db.execute("insert into daily_sources values(?,?,?,?)",(r['feed'],date(r['checked']) if r['checked'] else None,r['issue'],r['stats']))
allrows={i:(n,flags,ai) for i,n,flags,ai in db.execute('select id,name,kinds,ai from directory_profiles')}
coverage=collections.defaultdict(set)
counts=collections.Counter()
def consume(feed,t,c):
 i=c['id']
 if c['pending']:db.execute('insert or ignore into daily_candidates values(?,?,?,?)',(i,c['name'],c['site'],feed))
 else:assert i in allrows
 assert c['url'].startswith('https://')
 for k,a,v,b in c['fields']:
  db.execute("insert into daily_evidence values(?,?,?,?,?,?,?,?)",(i,feed,k,a,v,b,c['url'],date(t)))
  if not c['pending']:
   coverage[i].add(k)
   counts[i]+=1
 for j,n,why,u in c['peers']:
  db.execute('insert into daily_peers values(?,?,?,?,?,?,?)',(i,j,n,why,c['url'],u,date(t)))
  if not c['pending']:coverage[i].add('竞品')
for feed in ('yc','portfolio','speedrun','investment','india','market','funding','proof'):
 record=next((r for r in stats if r['feed']==feed and r['checked']),None)
 if not record:continue
 n=0
 for r in read("SELECT b.payload,s.checked FROM enrich_blocks b JOIN enrich_state s ON s.revision=b.revision AND s.feed=b.feed AND s.active=b.token WHERE b.revision='gs-06c0661e25fa64' AND b.feed='"+feed+"' AND b.bucket<64"):
  for card in json.loads(r['payload']).values():
   consume(feed,r['checked'],card);n+=1
 assert n==sum(json.loads(record['stats'])[k] for k in ['matched','pending'])
 print(feed,n,flush=True)
for r in read("SELECT feed,checked,card FROM enrich_primary WHERE revision='gs-06c0661e25fa64' AND card IS NOT NULL"):
 consume(r['feed'],r['checked'],json.loads(r['card']))
db.execute("create view daily_company as select p.name,d.* from daily_evidence d join directory_profiles p on p.id=d.id")
cols=['业务','团队','融资','估值','客户','收入','现状','竞品']
with open('exports/cloud-coverage.csv','w',encoding='utf-8-sig',newline='') as f:
 out=csv.writer(f)
 out.writerow(['ID','公司','YC','a16z','AI线索','跟踪字段条数','覆盖维度数',*cols,'本轮未覆盖'])
 for i,(name,flags,ai) in allrows.items():
  seen=coverage.get(i,set())
  out.writerow([i,("'"+name if name.startswith(('=','+','-','@')) else name),int(bool(flags&1)),int(bool(flags&14)),ai,counts[i],len(seen),*[int(k in seen) for k in cols],'、'.join(k for k in cols if k not in seen)])
report={'exported':dt.datetime.now(dt.timezone.utc).isoformat(),'total':len(allrows),'matched':len(coverage),'fields':sum(counts.values()),'candidates':db.execute('select count(*) from daily_candidates').fetchone()[0],'covered':{k:sum(k in x for x in coverage.values()) for k in cols},'all_eight':sum(len(x)==8 for x in coverage.values()),'by_group':{k:sum(bool(allrows[i][1]&v) for i in coverage) for k,v in [('yc',1),('a16z',14)]}}
db.commit()
assert db.execute('pragma integrity_check').fetchone()==('ok',)
db.close()
Path('exports/cloud-coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(report)
