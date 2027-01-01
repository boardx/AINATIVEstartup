"""Build attributed facts, separate inferences and a searchable, portable SQLite edition."""
from pathlib import Path
from collections import defaultdict,Counter
from datetime import datetime,timezone
import sqlite3,zipfile,io,json,csv,re,html,hashlib,unicodedata,urllib.parse
P=Path('.local/depth')
S=Path('.local/scale')
files=json.loads((P/'sources.json').read_text())
for f,meta in files.items():assert hashlib.sha256((P/f).read_bytes()).hexdigest()==meta['sha256']
day=files['yc.json']['date']
def clean(s):return ' '.join(unicodedata.normalize('NFKC',str(s or '')).split()).strip()
def host(v):return urllib.parse.urlparse(v if '://' in v else '//'+v).hostname or ''
def compact(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def index(rows,key):
 out={}
 for r in rows:
  k=key(r)
  if k:out[k]=None if k in out else r
 return {k:v for k,v in out.items() if v}
def load(name):return json.loads((P/name).read_text())
yc=index(load('yc.json'),lambda r:str(r['id']))
wn=index(load('wnp.json')['companies'],lambda r:'wnp:'+r['slug'])
india=index(load('india.json')['rows'],lambda r:'indiaai:'+r['slug'])
mw=index(csv.DictReader((P/'marketwatch.csv').open()),lambda r:r['profile_url'])
hn=index(csv.DictReader((S/'aisrc/hn.csv').open()),lambda r:host(r['Startups URL']).removeprefix('www.'))
press=defaultdict(list)
for line in (P/'presspool.jsonl').open():
 r=json.loads(line)
 if r.get('domain') and r.get('date') and r['date']<=day:press[r['domain']].append(r)
kr={}
for row in csv.reader((S/'open/kr.csv').open(encoding='utf-8-sig')):
 if len(row)!=13:continue
 native=re.sub(r'\W+','',re.sub(r'주식회사|\(주\)|유한책임회사|유한회사|\(유\)|합자회사|합명회사','',clean(row[1])).casefold())
 kr['krmss:'+hashlib.sha256(native.encode()).hexdigest()[:24],clean(row[9]),clean(row[8])]=[clean(row[i]) for i in [3,6,7,11]]
pf=index(json.JSONDecoder().raw_decode((P/'portfolio.html').read_text().split('window.a16z_portfolio_companies = ')[1])[0],lambda r:'pf:'+str(r['id']))
sr={}
for n in range(1,8):
 b=((P if n==7 else S/'a16z')/('SR00%d.html'%n)).read_text()
 for r in json.loads(re.search(r'id="__NEXT_DATA__".*?>(.*?)</script>',b)[1])['props']['pageProps']['list']['companies']:
  sr['sr:'+r['cohort']+':'+r['slug']]=r
db=sqlite3.connect('exports/.building.sqlite')
src=sqlite3.connect('file:exports/directory.sqlite?mode=ro',uri=True)
src.backup(db)
db.row_factory=sqlite3.Row
rows={r['id']:dict(r) for r in db.execute('select * from directory_profiles')}
links={i:json.loads(r['links']) for i,r in rows.items()}
prior={i:set(json.loads(r['tags'])+[v for l in links[i] for v in l.values() if type(v)==str]) for i,r in rows.items()}
version=next(iter(rows.values()))['version']
assert all(r['version']==version for r in rows.values())
sec={}
wanted={l['accession'] for ll in links.values() for l in ll if l['kind']=='sec'}
for p in sorted((S/'sec').glob('*.zip')):
 with zipfile.ZipFile(p) as z:
  with z.open(next(h for h in z.namelist() if h.endswith('/OFFERING.tsv'))) as f:
   for r in csv.DictReader(io.TextIOWrapper(f,encoding='latin1'),delimiter='\t'):
    if r['ACCESSIONNUMBER'] in wanted:sec[r['ACCESSIONNUMBER']]=r
print('SEC',len(sec),len(wanted),flush=True)
domains=defaultdict(set)
for i,r in rows.items():
 if r['website']:domains[host(r['website']).removeprefix('www.')].add(i)
repos={}
for line in (P/'yc-open.md').read_text().splitlines():
 match=re.search(r'\[Website\]\((https?://[^)]+)\).*?\]\((https://github.com/[\w.-]+/[\w.-]+)\)',line)
 if match:
  ids=domains[host(match[1]).removeprefix('www.')]
  if len(ids)==1:repos[next(iter(ids))]=match[2]
rules={
'编程与代码审查':r'code review|coding agent|code editor|code generation|codebase|pull requests',
'客服与工单':r'customer (?:service|support)|help ?desk|support tickets|contact cent[er]{2}',
'销售拓客':r'prospecting|sales outreach|sales development|sales teams|lead generation|outbound sales',
'支付与收单':r'payment processing|accept payments|cross.border payments|payment infrastructure',
'招聘筛选':r'recruiters|recruitment|hiring managers|job interviews|candidate screening',
'语音交互':r'voice (?:ai|agent|assistant)|text.to.speech|speech.to.text|speech recognition',
'合同与法律':r'legal teams|law firms|lawyers|contract review|legal research',
'医疗记录':r'clinical documentation|medical records|medical scribe|clinical notes|electronic health records',
'安全防护':r'cybersecurity|cloud security|threat detection|vulnerability management|fraud detection',
'财务处理':r'accounts (?:payable|receivable)|bookkeeping|invoic(?:e|ing)|reconciliation',
'用户研究':r'user research|customer interviews|user interviews|consumer insights|customer feedback|market research',
'模型训练与评估':r'model training|fine.tuning|llm evaluation|training data|model evaluation',
'知识检索':r'enterprise search|vector database|retrieval.augmented|knowledge base|semantic search',
'物流调度':r'freight|supply chain|warehouse automation|last.mile delivery',
'视频生成':r'video generation|video editing|text.to.video|ai video',
'机器人控制':r'robotics|industrial robots|humanoid robots|autonomous robots',
'数据工程':r'data pipelines|data integration|data warehouse|data transformation|data ingestion',
'保险理赔':r'insurance claims|claims processing|claims management',
'采购与寻源':r'procurement|supplier sourcing|purchasing teams',
'文档提取':r'document processing|document extraction|document parsing|optical character recognition'}
buyers={'开发者':r'developers|software engineers','金融机构':r'banks|financial institutions','医疗机构':r'hospitals|clinics|healthcare providers','销售团队':r'sales teams|sales reps','创业者':r'founders|startups','投资团队':r'investors|venture capital firms','电商商家':r'ecommerce brands|online merchants|e-commerce businesses','小微企业':r'small businesses|smbs','财务团队':r'finance teams|accountants','律所':r'law firms','企业客户':r'enterprises|enterprise customers'}
facts=defaultdict(list)
groups=defaultdict(set)
seen=defaultdict(set)
def add(k,v,u=None,t=None,typ='披露'):
 if isinstance(v,list):v='、'.join(dict.fromkeys(clean(a) for a in v if clean(a)))
 if not isinstance(v,(str,int,float)) or isinstance(v,bool):return
 v=clean(str(v))
 u=u or url
 if not v or v.lower() in {'unknown','none','n/a','unspecified','other','null','undisclosed','decline to disclose','-','nan','not disclosed','indefinite','其他'} or len(v)>240 or re.search(r'[@<>]|https?://',v):return
 if v in prior[i]:return
 if not re.match(r'^https://[^\s@]+$',u) or (k,v) in seen[i]:return
 if any(v==str(company.get(key)) for key in ('summary','name','location','status','founded','teamSize')):return
 seen[i].add((k,v))
 facts[i].append([k,v,u,t or checked,typ])
rules.update({
'自动化测试':r'QA testing|test automation|end.to.end testing|automated testing',
'应用构建':r'build (?:web |mobile |software )?apps|no.code|low.code|app builder',
'软件部署':r'devops|continuous integration|deployments|kubernetes|cloud infrastructure',
'监控与排障':r'observability|incident response|monitoring tools|debugging|error tracking',
'网站与数据采集':r'web scraping|web crawling|web data|browser automation',
'算力与推理':r'GPUs?|inference|AI chips|semiconductors|data cent(?:er|re)s',
'芯片设计':r'chip design|FPGA|silicon design|integrated circuits',
'身份与权限':r'identity verification|authentication|identity management|access control',
'团队协作':r'collaboration|collaborative workspace|project management|team communication',
'会议记录':r'meeting notes|meeting assistant|transcription|meeting summaries',
'客户关系管理':r'CRM|customer relationship management|customer success',
'广告与投放':r'ad campaigns|ad spend|advertising|ad platform|ad creative',
'搜索营销':r'search engine optimization|SEO|organic traffic|content marketing',
'内容制作':r'content creation|create content|copywriting|social media management',
'图像与设计':r'image generation|photo editing|graphic design|3D design|graphic designers',
'游戏开发':r'game development|game developers|game studios|gaming platform',
'零售电商':r'e.?commerce|online shopping|online stores|shopify|marketplace for sellers',
'餐饮服务':r'restaurants?|food delivery|commercial kitchens',
'旅游预订':r'travel booking|business travel|hotels|trip planning',
'房产交易':r'real estate|property management|mortgages?',
'建筑施工':r'construction|building design|construction sites',
'信贷与风控':r'loans?|credit risk|lending|underwriting',
'资金管理':r'business banking|digital banking|bank accounts|cash management|treasury',
'投资研究':r'investment research|portfolio management|asset management|wealth management|due diligence',
'跨境资金流转':r'remittances|money transfers|stablecoins?|foreign exchange',
'链上基础设施':r'blockchain|ethereum|smart contracts|decentralized finance|cryptocurrency',
'保障与保险':r'insurance brokers|health insurance|life insurance|insurance companies',
'薪资与人事':r'payroll|employee benefits|human resources|HR teams',
'岗位匹配':r'job seekers|job search|job market|talent marketplace',
'培训与课程':r'online courses|learning platform|education platform|schools|tutoring|teaching|online learning',
'药物研发':r'drug discovery|drug development|therapeutics|clinical trials|protein design',
'诊断与筛查':r'diagnostics|medical imaging|radiology|cancer detection|genomic sequencing',
'心理健康':r'mental health|therapists|psychotherapy',
'诊疗服务':r'telemedicine|telehealth|primary care|patient care|healthcare providers',
'健身与营养':r'fitness|personal trainers|weight loss|nutrition',
'工业生产':r'manufacturing|industrial automation|factory automation|production lines',
'电池与储能':r'energy storage|batteries|battery technology',
'电力生产与调度':r'solar energy|solar power|power grid|nuclear energy|electricity markets',
'碳排放管理':r'carbon removal|carbon credits|carbon emissions|decarbonization',
'无人驾驶':r'autonomous vehicles|self.driving|autonomous driving',
'交通出行':r'transportation|ride.sharing|electric vehicles|car rentals',
'航天与无人机':r'satellites|spacecraft|drones|aerospace',
'农业生产':r'farmers|agriculture|agricultural|crop production',
'产品分析':r'product analytics|user behavior|customer analytics|business intelligence|AB testing',
'企业知识助手':r'internal tools|company knowledge|company data|internal search|internal documents',
'自动执行任务':r'AI agents?|agentic workflows|workflow automation|automate workflows',
'社交互动':r'social network|social app|dating app|online communities'})
buyers.update({'医疗专业人员':r'doctors|physicians|clinicians|nurses','教育工作者':r'teachers|educators','学习者':r'students|learners','设计师':r'designers','创作者':r'creators|influencers','营销团队':r'marketers|marketing teams','研究者':r'researchers|scientists','家长':r'parents','零售商':r'retailers','采购团队':r'procurement teams','产品团队':r'product teams|product managers','人力资源团队':r'HR teams|recruiters','运营团队':r'operations teams','保险机构':r'insurers','制造企业':r'manufacturers','建筑企业':r'contractors','数据团队':r'data scientists|data engineers'})


for d in [rules,buyers]:
 for k in d:d[k]=re.compile(r'\b(?:'+d[k]+r')\b',re.I)
def infer(s):
 for key,mapping in [('工作场景',rules),('服务对象',buyers)]:
  matches=[k for k,p in mapping.items() if p.search(s or '')]
  if matches:
   add(key,matches[:3],typ='文本推断')
   if key=='工作场景':
    for m in matches[:3]:groups[m].add(i)
def labelled(k,v):add(k,v,typ='第三方记录')
def number(k,v):
 if v and str(v).isdigit() and int(v)>0:add(k,format(int(v),','))
for i,company in rows.items():
 for l in links[i]:
  kind,uid,url=l['kind'],str(l.get('externalId','')),l['source']
  checked=company['checked'] or '2026-12-25'
  if kind=='yc' and uid in yc:
   r=yc[uid]
   if r['slug']!=url.rstrip('/').split('/')[-1]:continue
   checked=files['yc.json']['date']
   add('YC 阶段',r['stage'])
   add('YC 细分领域',r['subindustry'])
   add('项目曾用名',r['former_names'])
   if r['launched_at'] and int(r['launched_at'])>0:
    stamp=datetime.fromtimestamp(int(r['launched_at']),timezone.utc).date().isoformat()
    if '2005'<=stamp<=day:add('YC 上线标记',stamp)
   if r['isHiring'] is True:add('招聘信号','YC 标记正在招聘')
   if r['top_company'] is True:add('YC 榜单','Top Company')
   if r['nonprofit'] is True:add('组织形式','非营利')
   add('YC 合伙人标记',r.get('partners'))
   infer((r.get('one_liner') or '')+' '+(r.get('long_description') or '')[:800])
   if i in repos:add('开源仓库',repos[i].split('github.com/')[1],'https://github.com/yc-oss/open-source-companies',day,'第三方记录')
  elif kind=='speedrun' and uid in sr:
   r=sr[uid]
   if r['cohort']=='SR007':checked=day
   add('项目页团队',[a['name'] for a in r.get('faces',[]) if a.get('name')])
   add('Speedrun 赛道',r.get('industries'))
   infer(r.get('oneLiner'))
  elif kind=='portfolio' and uid in pf:
   r=pf[uid];checked=day
   url='https://a16z.com/portfolio/'
   add('a16z 披露阶段',r['stages'])
   add('公开创始人',r['founders'])
   if r.get('display_exit_info_on_a16z_website')=='1':labelled('a16z 收购方标注（待核）',r['acquirer'])
   if r.get('display_exit_info_on_a16z_website')=='1':labelled('a16z 股票代码标注（待核）',r['ticker_symbol'])
   infer(html.unescape(str(r['overview'])))
  elif kind=='sec' and l['accession'] in sec:
   r=sec[l['accession']]
   add('申报类型','Form D/A 修订' if r['ISAMENDMENT']=='true' else 'Form D 初次申报')
   add('发行工具',[b for a,b in [('ISEQUITYTYPE','股权'),('ISDEBTTYPE','债务'),('ISOPTIONTOACQUIRETYPE','期权或认股权'),('ISSECURITYTOBEACQUIREDTYPE','行权取得的证券'),('ISOTHERTYPE','其他类型证券')] if r[a]=='true'])
   add('营收区间（申报时）',r['REVENUERANGE'])
   for key,k in [('TOTALOFFERINGAMOUNT','拟发行额 USD'),('TOTALREMAINING','剩余拟发行额 USD'),('MINIMUMINVESTMENTACCEPTED','最低投资额 USD'),('TOTALNUMBERALREADYINVESTED','申报投资人数')]:number(k,r[key])
   add('豁免条款',r['FEDERALEXEMPTIONS_ITEMS_LIST'])
  elif kind=='other':
   if uid.startswith('krmss:'):
    r=kr.get((uid,l['date'],clean(company['summary'])))
    if r:
     for k,v in zip(['认证类别','技术分类','经营行业','认证机构'],r):add(k,v)
   elif uid in wn and url.rstrip('/')==wn[uid]['worknproof_url'].rstrip('/'):
    r=wn[uid];checked=day
    labelled('研究阶段',r.get('stage'))
    if r['has_careers_page']:labelled('招聘线索','资料列有招聘页')
    labelled('公开资料来源数',r['source_count'])
    labelled('目录核查时间',str(r['last_verified_at'])[:10])
    infer(r.get('one_liner'))
   elif uid in india:
    r=india[uid];checked=day
    labelled('印度行业',r['sector_tags'])
    labelled('项目类别',r['kind'])
    infer(r.get('description'))
   elif url in mw:
    r=mw[url];checked=day
    labelled('融资区间（待核）',r['funding_range'])
    labelled('地区代码',r['country_code'])
   elif l.get('provider')=='presspool':
    for r in press.get(uid,[]):
     if not any(s.get('url')==url for s in r['sources']):continue
     checked=day
     labelled('报道领投方',r['lead_investors'])
     labelled('报道独家投资方',r['sole_investor'])
     labelled('报道参与方',r['investors_phrase'])
     infer(r['description'])
   elif l.get('provider')=='hackernoon' and uid in hn:
    r=hn[uid]
    labelled('历史行业',r['industry'])
    if r['votes'] and float(r['votes'])>0:labelled('历史社区票数',int(float(r['votes'])))
    infer(r['description'])


for i,name,stamp,url,roundname,valuation,what in [
 ('cursor','Cursor','2025-11-13','https://cursor.com/en-US/blog/series-d','D 轮 23 亿美元','投后 293 亿美元','面向软件开发团队的代码编辑与编程智能体'),
 ('elevenlabs','ElevenLabs','2026-02-04','https://elevenlabs.io/blog/series-d','D 轮 5 亿美元','110 亿美元','语音智能体支持客服、销售与企业内部工作流'),
 ('ref-09153b1034a9b69c7e4e59','Anthropic','2026-02-12','https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation','G 轮 300 亿美元','投后 3,800 亿美元','Claude Code 面向研发团队执行编程任务，提供企业订阅'),
 ('portfolio-pf:370827','OpenAI','2026-03-31','https://openai.com/index/accelerating-the-next-phase-ai/','承诺资本 1,220 亿美元','投后 8,520 亿美元','面向个人与企业提供 ChatGPT、开发接口与 Codex 编程工具')]:
 company=rows[i];assert company['name']==name
 checked=day
 for key,val in [('公告业务',what),('历史融资',roundname),('历史估值',valuation)]:add(key+' · '+stamp,val)
 groups['编程与代码审查' if i!='elevenlabs' else '语音交互'].add(i)
db.executescript('''
CREATE UNIQUE INDEX unique_profile ON directory_profiles(id);
CREATE TABLE evidence(company_id TEXT,field TEXT,value TEXT,url TEXT,checked TEXT,kind TEXT,PRIMARY KEY(company_id,field,value));
CREATE INDEX field_index ON evidence(field,company_id);
CREATE TABLE comparable(company_id TEXT,peer_id TEXT,reason TEXT,PRIMARY KEY(company_id,peer_id));
CREATE TABLE provenance(file TEXT PRIMARY KEY,url TEXT,checked TEXT,sha256 TEXT);
CREATE VIEW enriched AS SELECT d.name, d.website, e.* FROM evidence e JOIN directory_profiles d ON d.id=e.company_id;
''')
db.executemany('insert into provenance values(?,?,?,?)',[(f,m['url'],m['date'],m['sha256']) for f,m in files.items()])
e=Path('exports')
out=Path('public/depth');out.mkdir(exist_ok=True)
shards=[{} for _ in range(128)]
peers=defaultdict(list)
for reason,ids in groups.items():
 ids=sorted(ids,key=lambda j:(-int(rows[j]['ai']),-len(facts[j]),j))
 for i in ids:
  for j in ids:
   if len(peers[i])>=3:break
   if reason=='自动执行任务':break
   if i==j or rows[i]['name'].casefold()==rows[j]['name'].casefold() or any(x[0]==j for x in peers[i]):continue
   if rows[i]['website'] and rows[j]['website'] and host(rows[i]['website'])==host(rows[j]['website']):continue
   u=next((f[2] for f in facts[j] if reason in f[1] or '公告业务' in f[0]),None)
   if not u:continue
   peers[i].append([j,rows[j]['name'],reason,u])
with (e/'evidence.csv').open('w',encoding='utf-8-sig',newline='') as f:
 writer=csv.writer(f)
 writer.writerow(['id','公司','字段','值','来源','核对日期','口径'])
 for i,items in facts.items():
  if not items:continue
  db.executemany('insert into evidence values(?,?,?,?,?,?)',[(i,*a) for a in items])
  db.executemany('insert into comparable values(?,?,?)',[(i,j,reason) for j,_,reason,_ in peers[i]])
  for a in items:writer.writerow(["'"+s if re.match(r'^[=+@-]',s) else s for s in [i,rows[i]['name'],*a]])
  code=0
  for c in i:code=(31*code+ord(c))%128
  shards[code][i]=[items,peers[i]]
db.execute('CREATE VIRTUAL TABLE research_search USING fts5(company_id UNINDEXED, name, detail, tokenize="unicode61")')
db.execute("insert into research_search select d.id,d.name,d.search || ' ' || coalesce(group_concat(e.field||' '||e.value,' '),'') from directory_profiles d left join evidence e on d.id=e.company_id group by d.id")
db.commit()
assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
for n,shard in enumerate(shards):
 (out/('%02x.json'%n)).write_text(compact({'revision':version,'profiles':shard}))
counts=dict(db.execute('select kind,count(*) from evidence group by kind'))
report={'revision':version,'date':day,'total':len(rows),'with_additions':sum(map(len,shards)),'by_kind':counts,'fields':dict(db.execute('select field,count(*) from evidence group by field order by count(*) desc')),'with_comparables':sum(bool(x) for x in peers.values()),'by_group':{}}
for k in ('yc','speedrun','portfolio','sec','ai'):
 ids=[i for i in rows if (rows[i]['ai'] if k=='ai' else any(l['kind']==k for l in links[i]))]
 report['by_group'][k]=[sum(bool(facts[i]) for i in ids),len(ids)]
(e/'evidence-coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
report['with_non_inferred']=db.execute("select count(distinct company_id) from evidence where kind!='文本推断'").fetchone()[0]
report['candidate_pairs']=db.execute('select count(*) from comparable').fetchone()[0]
db.close()
(e/'.building.sqlite').replace(e/'global-startup-evidence.sqlite')
(e/'evidence-coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(compact(report))

