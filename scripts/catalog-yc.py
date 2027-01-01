"""Build an attributed, factual YC cohort index. Python 3.9+, stdlib only.

Use python3 scripts/catalog-yc.py --refresh for the public yc-oss API. The
default is an offline rebuild in the same workspace. Source payloads stay in
.local; no scraping of YC pages, company descriptions, logos or founder data
are redistributed. YC OSS is a third-party index of publicly launched records,
not the total number of companies admitted. The snapshot date reflects the
mirror, not a last contact or independent verification of each startup.
"""
import argparse
import csv
import datetime as dt
import json
import re
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.local/scale/yc'
TARGET = ROOT / 'data/scale/yc.ndjson'
ORIGIN = 'https://yc-oss.github.io/api/'
SEASONS = {'Spring': 'P', 'Summer': 'S', 'Fall': 'F', 'Winter': 'W'}
# Do not infer an entity from a company name alone. Same-cohort crosswalk
# reviewed on 2026-12-25 using the existing sources and YC names / former names.
ALIAS = {
    31477: 'biostackplatforms.com', 31326: 'klarifys.com', 31482: 'mem.store',
    31430: 'voquillvoice.com', 32202: 'dialoguslabs.com', 31091: 'sonarly.com',
    30837: 'aircaps.com', 30957: 'cladlabs.ai', 30999: 'claybird.com',
    30964: 'savahq.com', 30538: 'den.talk', 30522: 'relixir.ai',
    30805: 'therealroots.com', 30270: 'healthcare.glnkco.com', 30183: 'nextbyte.ai',
    30129: 'humanlayer.dev', 30067: 'platus.com', 30039: 'raycaster.ai',
    29646: 'corgi.insure', 29524: 'coval.ai', 29746: 'drillbit.ai',
    29787: 'lilaclabs.ai', 29858: 'verahealth.ai', 29649: 'wordware.ai',
    29339: 'anaphero.com', 29179: 'driverai.com', 29239: 'ion.design',
    29336: 'tryintercept.com', 29241: 'maihem.com', 29424: 'openmart.ai',
    29287: 'tryparadigm.ai', 29347: 'ragas.io', 29291: 'roe-ai.com',
    29377: 'toma.com', 29253: 'vectorview.ai', 29355: 'phospho.ai',
}
# Directly checked against the three public YC profile pages on 2026-12-25.
CORRECT = {
    'deeptrace.com': ('F25', 'deeptrace'),
    'thecontextcompany.com': ('F25', 'the-context-company'),
    'furtherai.com': ('W24', 'furtherai'),
}
SHARED = {
    'angel.co', 'apps.apple.com', 'play.google.com', 'ycombinator.com',
    'crunchbase.com', 'facebook.com', 'linkedin.com', 'twitter.com', 'x.com',
    'github.com', 'youtube.com', 'notion.so', 'medium.com', 'linktr.ee',
}
AI_TAGS = {
    'AI', 'Generative AI', 'Machine Learning', 'Deep Learning',
    'AI Assistant', 'AI-Enhanced Learning', 'AI-powered Drug Discovery',
    'Computer Vision', 'Reinforcement Learning', 'NLP', 'Conversational AI',
    'Artificial Intelligence', 'AIOps', 'Swarm AI', 'Deepfake Detection'
}
# Restrict text evidence to explicit product terms in the public one-line
# description. Neither a .ai domain nor the company's name is sufficient.
AI_TERMS = re.compile(
    r'\b(?:AI|A\.I\.|generative AI|GenAI|AI agents?|artificial intelligence|machine learning|'
    r'large language models?|language models?|deep learning|computer vision|conversational AI|'
    r'reinforcement learning|natural language processing|LLMs?|neural networks?|'
    r'foundation models?|agentic AI|vision[- ]language models?)\b', re.I)
INDUSTRIES = {
    'B2B':'企业服务','Consumer':'消费服务','Healthcare':'医疗健康','Fintech':'金融科技',
    'Industrials':'工业技术','Real Estate and Construction':'房地产与建筑',
    'Education':'教育','Government':'公共服务','Unspecified':'未标行业',
    'Office Management':'办公管理','Insurance':'保险','Security':'信息安全',
    'Payments':'支付','Home and Personal':'居家与个人服务','Analytics':'数据分析',
    'Travel, Leisure and Tourism':'旅游休闲','Industrial Bio':'工业生物技术',
    'Credit and Lending':'信贷','Healthcare Services':'医疗服务','Gaming':'游戏',
    'Consumer Electronics':'消费电子','Content':'内容服务',
    'Engineering, Product and Design':'工程、产品与设计','Construction':'工程建设',
    'Operations':'业务运营','Defense':'防务','Healthcare IT':'医疗信息系统',
    'Asset Management':'资产管理','Recruiting and Talent':'人才招聘','Energy':'能源',
    'Aviation and Space':'航空航天','Medical Devices':'医疗器械','Banking and Exchange':'银行与交易',
    'Consumer Health and Wellness':'个人健康','Marketing':'营销','Productivity':'办公效率',
    'Infrastructure':'技术基础设施','Agriculture':'农业','Legal':'法律服务',
    'Drug Discovery and Delivery':'药物研发与递送','Finance and Accounting':'财务与会计',
    'Transportation Services':'出行服务','Therapeutics':'治疗技术',
    'Job and Career Services':'职业发展','Automotive':'汽车','Apparel and Cosmetics':'服饰与美妆',
    'Food and Beverage':'食品饮料','Manufacturing and Robotics':'制造与机器人',
    'Sales':'销售','Diagnostics':'诊断','Supply Chain and Logistics':'供应链与物流',
    'Climate':'气候技术','Virtual and Augmented Reality':'虚拟与增强现实','Drones':'无人机',
    'Social':'社交','Housing and Real Estate':'住房与房地产','Consumer Finance':'消费金融',
    'Human Resources':'人力资源','Retail':'零售'
}
# This controlled vocabulary summarizes product focus, not reported revenue,
# traction, customers or technical capabilities. No description text is emitted.
ACTIONS = [
    ('客服工单',r'(?:support|customer service|help ?desk) tickets?|ticket (?:triage|resolution|routing)'),
    ('电话接听',r'(?:answers?|handle[sd]?|handling|answering|taking) (?:all |their |your |customer |inbound |incoming |the )*(?:phone )?calls?|AI receptionist|inbound (?:phone )?calls?'),
    ('代码审查',r'code reviews?|pull request reviews?|review(?:ing|s)? (?:your |their |AI.generated )?code'),
    ('合同审查',r'contract (?:review|analysis|redlining|negotiation)|(?:analy[sz](?:e|ing)|review(?:ing|s)?|redlin(?:e|ing)) (?:legal |commercial |complex )?(?:agreements?|contracts?)'),
    ('发票处理',r'invoice (?:management|reconciliation|processing|matching|automation|extraction|capture)|(?:extract|process|pay|reconcile|match)(?:ing|es|s)? invoices?|accounts payable automation'),
    ('会计对账',r'(?:bank|account|cash|payment|balance sheet|statement|transaction|financial) reconciliations?|reconcil(?:e|ing) (?:transactions?|payments?|accounts?|bank statements?)'),
    ('保险理赔',r'(?:insurance|health|auto|property|medical|P&C) claims?|claims? (?:management|processing|adjusters?|adjustment|adjudication|automation)'),
    ('客户访谈',r'(?:customer|user|consumer|research|buyer) interviews?|interview(?:s|ing)? (?:users|customers|buyers|consumers)'),
    ('语音合成',r'text.to.speech|speech synthesis|voice (?:cloning|generation|synthesis)'),
    ('销售线索',r'prospecting|outbound sales|lead (?:generation|qualification|enrichment)|qualif(?:y|ies|ying) (?:sales )?leads?|sales leads?'),
    ('订单退款',r'refund (?:requests?|management|automation|policies|approvals?)|(?:process|issue|approve|manage|automate)(?:s|d|ing)? (?:order |customer )?refunds?'),
    ('客户调研',r'customer (?:research|discovery)|market research|user research'),
    ('竞品监测',r'competitive intelligence|competitor (?:tracking|monitoring|research|analysis)|competitive analysis'),
    ('融资研究',r'deal sourcing|deal flow|investment research|startup (?:data|intelligence|research|scouting)'),
    ('医疗编码',r'medical coding|clinical coding|medical billing and coding'),
    ('招聘筛选',r'candidate screening|screen (?:job |potential |qualified )?candidates|screening interviews?|resume screening'),
    ('运输调度',r'route optimization|fleet management|fleet dispatch|truck dispatch|freight brokerage'),
]
TOPICS = [
    ('临床记录', r'clinical documentation|medical scrib|clinical notes'),
    ('医疗结算', r'medical (?:billing|coding)|revenue cycle|prior authorization'),
    ('客户服务', r'customer (?:service|support|care)|helpdesk|call cent(?:er|re)s?'),
    ('语音交互', r'voice(?:s)?|phone calls?|AI receptionist|speech recognition'),
    ('代码审查', r'code reviews?|pull requests?|review(?:ing)? code'),
    ('软件测试', r'QA automation|software testing|test automation|end.to.end tests?'),
    ('代码开发', r'code generation|coding|software developers?|software engineer'),
    ('开发工具', r'developers?|APIs?|SDKs?|devtools?|open[ -]source'),
    ('数据工程', r'data (?:pipelines?|engineering|infrastructure|warehouse)|ETL|databases?'),
    ('数据检索', r'search|retrieval|web scraping|knowledge base'),
    ('模型评估', r'evals?|evaluate|evaluations?|benchmarking'),
    ('模型训练与推理', r'inference|model training|fine.tuning|GPUs?|training data'),
    ('大语言模型', r'LLMs?|large language models?'),
    ('网络安全', r'cybersecurity|cyber security|vulnerability|penetration test|threat detection'),
    ('合同分析', r'contracts?|contract review'), ('法规合规',r'compliance|regulatory'),
    ('企业财税',r'accountants?|accounting|taxes|bookkeeping|payroll'),
    ('财务管理',r'finance|financial|banking|payments?|treasury|fintech'),
    ('风控与保险',r'fraud|risk|insurance|claims?|underwriting'),
    ('投资研究',r'investing|investment|venture capital|financial research|investors?|equity research'),
    ('科学研究',r'research|scientific|scientists?|science labs?|laborator(?:y|ies)'),
    ('销售线索',r'prospecting|outbound|lead generation|SDRs?|B2B sales'),
    ('销售管理',r'sales|CRM|revenue teams?'), ('客户营销',r'marketers?|marketing|advertising|ads|SEO'),
    ('设计与原型',r'design|designers?|prototyping'), ('影视与视频',r'video|filmmak|movies?'),
    ('图像处理',r'images?|photos?|photography|computer vision'),
    ('零售与电商',r'e.?commerce|retail|shopify|merchants?|shopping'),
    ('人力资源',r'hiring|recruit|talent|recruiters?|interviews?|HR'),
    ('教育学习',r'tutors?|students?|teachers?|education|language learning'),
    ('医疗服务',r'clinics?|patients?|doctors?|physicians?|healthcare|hospitals?|medical'),
    ('房地产',r'property management|real estate|mortgages?'),
    ('建筑工程',r'construction|contractors?|architects?'),
    ('机器人',r'robots?|robotics?|humanoid'), ('生产制造',r'factories|factory|manufactur\w*'),
    ('物流货运',r'trucking|freight|supply chain|logistics|shipping|warehouses?'),
    ('能源电力',r'energy|electricity|power grid|batteries|solar'),
    ('硬件设备',r'hardware|chips?|semiconductors?|devices?'),
    ('航空航天',r'satellites?|aircraft|aerospace|spacecraft|drones?'),
    ('游戏',r'gaming|games?'), ('智能体',r'agents?|agentic'), ('办公流程',r'documents?|email|workflow|spreadsheets?|meetings?'),
]
ACTION_RULES = [(name,re.compile(r'\b(?:'+pattern+r')\b',re.I)) for name,pattern in ACTIONS]
RULES = [(name,re.compile(r'\b(?:'+pattern+r')\b',re.I)) for name, pattern in TOPICS]
def clean(value):
    return ' '.join((value or '').split())

def strings(items):
    return list(dict.fromkeys(x for x in map(clean,items) if x and len(x)<=70 and not re.search(r'^[=@+\-]|https?://|@|<|>',x)))

def site(value):
    value=clean(value)
    if not value:return None,None
    if '://' not in value:value='https://'+value
    try:
        url=urllib.parse.urlsplit(value)
        host=(url.hostname or '').encode('idna').decode().lower().removeprefix('www.')
        if (url.scheme not in ('http','https') or url.username or url.password or url.port or
            host in SHARED or not re.fullmatch(r'(?:[a-z0-9-]+\.)+[a-z]{2,63}',host) or
            (host in ('producthunt.com','substack.com') and url.path not in ('','/'))):
            return None,None
        # Do not retain referrals, query parameters, tracking IDs or fragments.
        return host,urllib.parse.urlunsplit((url.scheme,url.netloc.lower(),url.path or '/','',''))
    except (ValueError,UnicodeError):return None,None

def classify(raw):
    tags=strings(raw['tags'])
    one=clean(raw.get('one_liner'))
    matches=[t for t in tags if t in AI_TAGS]
    ai=('tag:'+','.join(matches)) if matches else None
    # Domain suffixes and generic timing references are not product evidence.
    signal=re.sub(r'\b[\w-]+\.ai\b|\b(?:the )?AI (?:era|age)\b',' ',one,flags=re.I)
    if not ai and AI_TERMS.search(signal):ai='product-keyword'
    category=clean(raw['subindustry']).split(' -> ')[-1]
    category=INDUSTRIES.get(category,INDUSTRIES.get(raw['industry'],'未标行业'))
    # A narrow verb + object match may also come from the opening paragraph.
    intro=one+' '+clean(raw.get('long_description'))[:380]
    actions=[name for name,pattern in ACTION_RULES if pattern.search(intro)]
    broad=[name for name,pattern in RULES if pattern.search(one)]
    topic=[name for name in dict.fromkeys(actions+broad) if name!=category][:3]
    summary=' · '.join(([category] if category!='未标行业' else [])+topic)
    if not summary and raw.get('nonprofit'):summary='非营利组织'
    return ai,summary or None,tags

def transform(raw,checked):
    if raw['slug']=='y-combinator' and raw['name']=='Y Combinator':return None
    if not re.fullmatch('[a-zA-Z0-9_-]+',raw['slug']):raise ValueError('Unexpected slug')
    if raw['url']!='https://www.ycombinator.com/companies/'+raw['slug']:raise ValueError('Unexpected URL')
    m=re.fullmatch(r'(Spring|Summer|Winter|Fall) (20\d{2})',raw['batch'])
    if not m:raise ValueError('Review missing or unknown YC batch')
    year=int(m[2])
    domain,website=site(raw['website'])
    alias=ALIAS.get(raw['id'])
    ai,summary,tags=classify(raw)
    size=raw['team_size']
    return dict(id=str(raw['id']),name=clean(raw['name']),domain=domain,website=website,
        summary=summary,source=raw['url'],batch=SEASONS[m[1]]+m[2][-2:],year=year,ai=bool(ai),
        aiBasis=ai,status=raw['status'],teamSize=size if isinstance(size,int) and size>0 else None,
        location=clean(raw.get('all_locations')) or None,tags=tags,checked=checked,
        aliasDomains=[alias] if alias and alias!=domain else [],formerNames=strings(raw['former_names']),
        batchName=raw['batch'],nonprofit=bool(raw['nonprofit']),provider='yc-oss',
        stage=None if raw['stage']=='Unspecified' else raw['stage'])


def save(path,raw):
    temp=path.with_suffix(path.suffix+'.tmp')
    temp.write_bytes(raw)
    temp.replace(path)

def savejson(path,data):
    save(path,(json.dumps(data,ensure_ascii=False,indent=2)+'\n').encode())

def legacy(rows):
    bysite={s:r for r in rows for s in [r['domain'],*r['aliasDomains']] if s}
    baseline=CACHE/'legacy-baseline.csv'
    if not baseline.exists():baseline=ROOT/'exports/yc-a16z.csv'
    if not baseline.exists():return []
    audit=[]
    with baseline.open(encoding='utf-8-sig',newline='') as stream:
        for b in csv.reader(stream):
            if len(b)<10 or b[4]!='Y Combinator (YC)':continue
            name,domain,batch=b[0],site(b[1])[0],b[7]
            row=bysite.get(domain,{})
            issues=[]
            if row:
                if row['domain']==domain:via='domain'
                elif row['name'].casefold()==name.casefold():via='same-name-batch'
                elif name.casefold() in [x.casefold() for x in row['formerNames']]:via='former-name-batch'
                else:via='reviewed-alias'
                if row['batch']!=batch:issues.append('batch-conflict')
                if row['domain']!=domain:issues.append('domain-different' if row['domain'] else 'missing-domain')
                if row['name']!=name:issues.append('name-different')
                if not row['ai']:issues.append('ai-unconfirmed')
            else:
                via='unmatched'
                issues.append('unmatched')
            audit.append(dict(oldName=name,oldDomain=domain,oldBatch=batch,match=via,issues=issues,**{
                k:row.get(k) for k in ('id','name','domain','batch','source','ai','aiBasis')}))
    savejson(CACHE/'legacy.json',audit)
    return audit

def read(name,refresh):
    path=CACHE/name
    if not refresh:return json.loads(path.read_bytes())
    endpoint={'meta.json':'meta.json','all.json':'companies/all.json'}[name]
    with urllib.request.urlopen(ORIGIN+endpoint,timeout=120) as data:
        if data.url!=ORIGIN+endpoint:raise ValueError('Unexpected redirect')
        raw=data.read(30*1024*1024+1)
        if len(raw)>30*1024*1024:raise ValueError('Excessive API response')
    value=json.loads(raw)
    save(path,raw)
    return value

def main():
    cmd=argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('--refresh',action='store_true',help='Download a new YC OSS snapshot')
    options=cmd.parse_args()
    CACHE.mkdir(exist_ok=True,parents=True)
    meta=read('meta.json',options.refresh)
    source=read('all.json',options.refresh)
    checked=dt.date.fromisoformat(meta['last_updated'][:10]).isoformat()
    if meta['companies']['all']['count']!=len(source) or len(source)<6000:
        raise ValueError('Mirror count mismatch or abnormal snapshot size. Re-check upstream.')
    rows=[r for a in source if (r:=transform(a,checked))]
    rows.sort(key=lambda r:int(r['id']))
    for k in ('id','source'):
        if len({r[k] for r in rows})!=len(rows):raise ValueError('Duplicate '+k)
    bydomain={}
    for row in rows:
        for domain in [row['domain'],*row['aliasDomains']]:
            if not domain:continue
            if domain in bydomain:raise ValueError('Review duplicate domain '+domain)
            bydomain[domain]=row
    for domain,(batch,slug) in CORRECT.items():
        row=bydomain[domain]
        if row['batch']!=batch or not row['source'].endswith('/'+slug):raise ValueError('Review new batch evidence '+domain)
    changes=legacy(rows)
    recent=[r for r in rows if 2024<=r['year']<=2026]
    def count(group):
        return dict(records=len(group),ai=sum(r['ai'] for r in group),
            tagged=sum((r['aiBasis'] or '').startswith('tag:') for r in group),
            keyword=sum(r['aiBasis']=='product-keyword' for r in group),
            domains=sum(bool(r['domain']) for r in group),teams=sum(bool(r['teamSize']) for r in group),
            locations=sum(bool(r['location']) for r in group),nonprofit=sum(r['nonprofit'] for r in group),
            statuses=dict(Counter(r['status'] for r in group)))
    data=dict(snapshot=meta['last_updated'],public=ORIGIN+'companies/all.json',raw=len(source),
        excludedHost=len(source)-len(rows),all=count(rows),recent=count(recent),
        years={y:count([r for r in rows if r['year']==y]) for y in range(2024,2028)},
        batches={b:count([r for r in recent if r['batch']==b]) for b in sorted(set(r['batch'] for r in recent))},
        legacy={**dict(Counter(c['match'] for c in changes)), 'issues':dict(Counter(i for c in changes for i in c['issues']))})
    savejson(CACHE/'stats.json',data)
    TARGET.parent.mkdir(exist_ok=True,parents=True)
    save(TARGET,''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in rows).encode())
    print(json.dumps({k:v for k,v in data.items() if k!='batches'},ensure_ascii=False))

if __name__=='__main__':main()
