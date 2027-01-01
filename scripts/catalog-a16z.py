"""Normalize public a16z relationship facts from dated local reference pages.

Run python3 scripts/catalog-a16z.py --checked YYYY-MM-DD. The input directory is
.local/scale/a16z unless --input is set. Supply portfolio.html, investments.html
and SR001.html to SR007.html from their public pages. Their respective URLs are
https://a16z.com/portfolio/, https://a16z.com/investment-list/ and
https://speedrun.a16z.com/companies?cohort=SR001 (change the cohort as needed).
Verified profile facts in verified-domains/<slug>.json can supply websiteUrl,
name, slug and cohort. Missing websites remain null without previous evidence.
No network calls from this script. Do not publish raw copies or profile text.
See a16z.com/terms-of-use/ before reuse. Public disclosure excludes some deals.
"""
import argparse
import collections
import datetime
import hashlib
import html
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit, urlunsplit

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--checked', required=True, type=datetime.date.fromisoformat,help='UTC date on which the snapshots were obtained')
parser.add_argument('--input', type=Path, default=Path('.local/scale/a16z'))
args=parser.parse_args()
base=args.input
checked=args.checked.isoformat()
out=Path('data/scale/a16z.ndjson')
investment_list='https://a16z.com/investment-list/'
portfolio='https://a16z.com/portfolio/'
speedrun='https://speedrun.a16z.com/companies/'
cohort_years={'SR001':2023,'SR002':2024,'SR003':2024,'SR004':2025,'SR005':2025,'SR006':2026,'SR007':2026}
announcements={
 'https://a16z.com/announcement/investing-in-11x/':'2024-11-11',
 'https://a16z.com/announcement/investing-in-cluely/':'2025-06-20',
 'https://a16z.com/announcement/investing-in-cognition/':'2026-09-09',
 'https://a16z.com/announcement/investing-in-elevenlabs/':'2023-06-20',
 'https://a16z.com/announcement/investing-in-black-forest-labs/':'2024-08-01',
 'https://a16z.com/announcement/investing-in-mistral/':'2023-12-10',
 'https://a16z.com/announcement/investing-in-world-labs/':'2024-09-13',
 'https://a16z.com/announcement/investing-in-openrouter/':'2025-06-26',
}

def clean(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', s or '')).split())

def key(s):
    return re.sub('[^a-z0-9]', '', unicodedata.normalize('NFKD', clean(s)).lower())

def website(raw):
    if not raw:return None
    try:
        u=urlsplit(raw.strip())
        if u.scheme not in ('https','http') or u.username or u.password or u.port:return None
        domain=u.hostname.lower()
        if not re.fullmatch(r'[a-z0-9.-]+\.[a-z]{2,}',domain):return None
        return urlunsplit((u.scheme,domain,u.path or '/','',''))
    except (ValueError,AttributeError):return None

def domain(url):
    if not url:return None
    return urlsplit(url).hostname.lower().removeprefix('www.')

def dump(name,data):
    (base/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

def record(identity,name,url,source,program,*,batch=None,year=None,team=None,city=None,
           summary=None,tags=None,ai_basis=None,status=None,**extra):
    return dict(id=identity,name=clean(name),domain=domain(url),website=url,
                summary=summary,source=source,batch=batch,year=year,ai=bool(ai_basis),
                aiBasis=ai_basis,status=status,teamSize=team,location=city,
                tags=tags or [],checked=checked,program=program,provider='a16z',**extra)

def industry(text):
    # Short original taxonomy, not the source description. Unknown stays unknown.
    for pattern,category in [
        (r'\bcybersecurity\b|\bsecurity (?:platform|team)|\bthreat detection\b','网络安全'),
        (r'\bclinical\b|\bmedical\b|\bpatients?\b|\bhealthcare\b|\bhealth care\b','医疗健康'),
        (r'\bdrug discovery\b|\btherapeutic|\bbiotechnology\b','生物科技'),
        (r'\bmanufactur|\bindustrial\b','工业制造'),
        (r'\bsemiconductor|\bchips?\b|\bgpus?\b','芯片与算力'),
        (r'\brobot|\bautonomous vehicles?\b','机器人与自动驾驶'),
        (r'\blaw firms?\b|\blegal\b|\battorneys?\b','法律服务'),
        (r'\bbank(ing|s)?\b|\bpayment|\bfintech\b|\blending\b|\bcredit\b','金融科技'),
        (r'\bmarketing\b|\badvertis|\bsales teams?\b|\brevenue teams?\b','营销与销售'),
        (r'\bgame(s|play)?\b|\bgaming\b','游戏'),
        (r'\b(?:shipping|logistics|supply chain)\b','物流与供应链'),
        (r'\b(?:developer|developers|coding|codebase|programmers?)\b','开发工具'),
        (r'\b(?:real estate|construction)\b','地产与建筑'),
        (r'\b(?:video|audio|voice|photo|music)\b','音视频与内容'),
        (r'\b(?:databases?|data infrastructure|analytics|data warehouse)\b','数据平台'),
        (r'\b(?:blockchain|crypto|bitcoin|web3|defi)\b','区块链'),
        (r'\b(?:marketplace|e-?commerce)\b','电商与交易平台'),
        (r'\b(?:recruiting|hiring|payroll|HR)\b','招聘与人力资源'),
        (r'\b(?:teachers?|students?|education)\b','教育'),
        (r'\b(?:language models?|foundation models?|generative ai)\b','生成式 AI 与模型'),
    ]:
        if re.search(pattern,text,re.I):return category
    return None

def ai_evidence(tags,text):
    direct=next((s for s in tags if re.match(r'^AI\b',s)),None)
    if direct:return '机构行业标签 · '+direct
    for pattern,label in [
        (r'\b(?:large language models?|LLMs?|foundation models?)\b','语言模型或基础模型'),
        (r'\b(?:AI[\s-]+agents?|agentic AI)\b','AI 智能体'),
        (r'\b(?:generative AI|GenAI)\b','生成式 AI'),
        (r'\b(?:machine learning|deep learning|computer vision|neural networks?)\b','机器学习或计算机视觉'),
        (r'\b(?:artificial intelligence|AI[\s-]*(?:driven|powered|native|first|platform|assistant|models?|tools?|software|infrastructure|applications?)|(?:uses?|using|builds?|building|with|leverages?|applies)\s+(?:an? |generative )?AI)\b','AI 产品描述'),
    ]:
        if re.search(pattern,text,re.I):return '产品资料关键词 · '+label
    return None

raw=json.JSONDecoder()
def parse_json_after(text,marker):
    assert marker in text,marker
    return raw.raw_decode(text.split(marker,1)[1].lstrip())[0]
def props(filename):
    body=(base/filename).read_text()
    return parse_json_after(body,'id="__NEXT_DATA__" type="application/json">')['props']['pageProps']

data=[]
prior=[row for path in sorted(Path('data/cohorts').glob('*.json')) for row in json.loads(path.read_text())
       if row.get('program')=='speedrun']
legacy={domain(website(row['website'])):None for row in prior}
assert len(legacy)==len(prior)
matches={}
unverified=[]
seen_slugs=set()
cohort_counts={}
for batch,year in cohort_years.items():
    page=props(batch+'.html')
    assert page['filters']['cohorts']==[batch],('Wrong filter',batch)
    items=page['list']['companies']
    assert len(items)==page['list']['total']>0,(batch,'truncated list')
    cohort_counts[batch]=len(items)
    for item in items:
        slug=item['slug']
        assert slug not in seen_slugs and item['cohort']==batch and re.fullmatch(r'[a-zA-Z0-9_-]+',slug)
        seen_slugs.add(slug)
        sid='sr:'+batch+':'+slug
        source=speedrun+slug
        name=clean(item['name'])
        evidence=base/'verified-domains'/(slug+'.json')
        url=None
        if evidence.exists():
            detail=json.loads(evidence.read_text())
            assert detail['cohort']==batch and detail['slug']==slug and key(detail['name'])==key(name)
            url=website(detail.get('websiteUrl'))
        related=[row for row in prior if row['batch']==batch and
                 (row['source']==source or key(row['name'])==key(name) or
                  (url and domain(url)==domain(website(row['website']))))]
        assert len(related)<=1,(slug,related)
        old=related[0] if related else None
        if old:
            past=website(old['website'])
            if url and domain(url)!=domain(past):
                unverified.append(dict(id=sid,old=past,current=url))
            if not url and old['source']==source:url=past
            assert legacy[domain(past)] is None,(sid,past)
            legacy[domain(past)]=sid
        tags=item.get('industries') or []
        text=clean(item.get('oneLiner'))
        category=industry(text)
        ai=ai_evidence(tags,text)
        if old and not ai:ai='既有产品资料 · 已复核入营身份'
        if old:summary=old.get('summary')
        else:summary=category or (' · '.join(tags[:2]) if tags else None)
        size=item.get('teamSize')
        city=clean(item.get('location'))
        data.append(record(sid,name,url,source,'a16z speedrun',batch=batch,year=year,team=size if isinstance(size,int) and size>0 else None,
                     city=city or None,summary=summary,tags=tags,ai_basis=ai,legacyEvidence=bool(old)))

dump('legacy.json',[dict(oldDomain=d,id=s) for d,s in sorted(legacy.items())])
dump('changed-domains.json',unverified)
dump('unmatched-speedrun.json',[dict(name=r['name'],source=r['source'],batch=r['batch']) for r in prior if legacy[domain(website(r['website']))] is None])
print('Speedrun public cohorts',cohort_counts,'verified websites',sum(1 for r in data if r['domain']))
print('Unmatched old domains',[d for d in legacy if legacy[d] is None],'changed domains',unverified)

# Original, reviewed category labels, not company descriptions. These
# additional company product pages supply direct evidence beyond the fund page.
product_sources={
 'Backflip AI':('3D 建模与 CAD 设计助手','https://www.backflip.ai/blog/announcing-backflip'),
 'Black Forest Labs':('图像生成与编辑模型','https://bfl.ai/blog/flux-3-1/'),
 'Comma.ai':('驾驶辅助模型','https://blog.comma.ai/1.0release-model-card/'),
 'EliseAI':('住房与医疗机构沟通自动化','https://eliseai.com/'),
 'Mirelo AI':('面向视频创作的声音生成','https://mirelo.ai/'),
 'QuiverAI':('可编辑矢量图生成','https://quiver.ai/'),
 'Tenex AI':('网络安全监测与响应','https://tenex.ai/'),
 'World Labs':('空间智能与三维世界模型','https://worldlabs.ai/blog/atlas'),
 'xAI':('Grok 大语言模型及应用','https://x.ai/pricing'),
}
reviewed_ai={
 'AKASA':'医疗收入周期自动化','Aleph Surgical':'手术室具身智能','Alleviate Health':'临床试验招募对话工具',
 'Applied Intuition':'物理 AI 基础设施','Arc DT':'餐饮免下车语音点单','Armadin':'网络安全自动化',
 'ASI':'关键基础设施调度','Backbone Systems':'医疗收入核查','Bold':'老年预防保健','Boltz':'生物分子模型',
 'Cardiogram':'穿戴设备健康监测','Civitai':'图像模型与生成工具','Conway':'模型与推理系统研究',
 'Counsel Health':'医生监督的医疗问答','Cresta':'销售与客服实时辅导','Diode':'电路板设计自动化',
 'Ease Health':'医疗机构工作流软件','fal':'多模态推理基础设施','First Person Labs':'个性化模型研究',
 'Gimlet Labs':'跨硬件推理调度','Incention':'互动叙事创作','Inductive Bio':'药物化学与分子设计',
 'Insitro':'药物发现','KoBold Metals':'矿产勘探','Luma AI':'多模态生成模型','Macro':'智能文档工作台',
 'Mirage':'短视频创作模型','Mistral':'语言模型研发','OpenGov':'政府机构管理软件','Poseidon':'模型训练数据基础设施',
 'Probook':'家政服务智能调度','Protege':'模型训练数据市场','Reface':'人像与视频生成','Relace':'代码生成模型',
 'Rewatch':'会议记录与转写','Safe Superintelligence':'超级智能研究','Scribenote':'兽医诊疗记录',
 'Skydio':'无人机自主飞行','Specter':'基础设施传感器监测','Valar Labs':'数字诊断与预后模型',
 'WaveForms AI':'音频语言模型','World Mechanics':'物理 AI 可解释性研究','Zuma':'智能客服',
 'Character.AI':'角色对话模型','Adaptive Security':'AI 风险情景演练与防护','Concept':'企业工作流智能体',
 'Concourse':'企业财务智能体','Cognition':'自主软件开发工具','Cursor':'代码编辑与编程助手',
 'Exa':'搜索与检索基础设施','Keycard':'智能体身份与权限管理','Labelbox':'训练数据与视觉标注',
 'Manifest':'AI 基准评测基础设施','OpenAI':'生成式模型研发与应用','OpenRouter':'模型路由接口',
 'Hippocratic AI':'医疗服务语言模型','HappyRobot':'语音通话自动化','Ideogram':'图像生成与文字排版',
 'PromptFoo':'语言模型提示评测','Rasa':'对话式智能体开发','Replicate':'机器学习模型部署',
 'Thinking Machines Lab':'模型研究与产品开发','Toma':'智能客服与业务自动化'}
# Being an AI customer's vendor does not, by itself, demonstrate an AI product.
weak_keywords={'Erebor Bank','Magic Leap','Neo','Upstash','Gitbutler'}
old_by_domain={domain(website(row.get('website'))):row
  for file in [Path('data/verified.json'),Path('data/portfolio.json')]+sorted(Path('data/cohorts').glob('*.json'))
  for row in json.loads(file.read_text()) if row.get('website') and row.get('aiBasis')!='cohort'}
old_by_domain.pop(None,None)
# The public investment disclosure is broader than the display portfolio.
# Any undated record is deliberately left undated. In particular invest_date
# contains placeholder years such as 1970 and cannot establish a first check.
port=parse_json_after((base/'portfolio.html').read_text(),'window.a16z_portfolio_companies = ')
disclosure=(base/'investments.html').read_text()
listed=[clean(a) for block in re.findall(r'<ul class="text-p-small grid gap-4">(.*?)</ul>',disclosure,re.S)
        for a in re.findall(r'<li>([^<]+)</li>',block)]
assert len(listed)>1000 and len(port)>700,'Incomplete disclosure'
names={key(s):s for s in listed}
assert len(set(listed))==len(names)
title_aliases={
 'beacons':'beaconsai','clovernetwork':'clovernetworks','asserts':'assertsai',
 'autographio':'autograph','blackbirdxyz':'blackbird','hilbert':'hilbertsai',
 'lowkeygg':'lowkey','mountaintopstudios':'mountaintopgg','relay':'relayapp',
 'loop':'loopcrypto','method':'methodfi','rapid':'rapidapi','prisms':'prismsvr',
 'alta':'altavr','ltseservicesinc':'ltse','epalinc':'epal',
}
tagged_sr={key(row['name']):row for row in data if row['program']=='a16z speedrun' and row['domain']}
portfolio_ids=set()
for item in port:
    name=clean(item['title'])
    name_id=key(name) if key(name) in names else title_aliases.get(key(name),key(name))
    assert name_id not in portfolio_ids and name_id
    portfolio_ids.add(name_id)
    pid='pf:'+str(item['id'])
    # Some acquired profiles link to an acquirer's or successor's site.
    # Prevent a domain merge that would silently erase an earlier business.
    url=website(item['web'])
    if name in {'CipherCloud','RLY Network','Nicira Networks','Silver Tail Systems','Oculus VR','Tidemark','SpaceXSI'}:
        url=None
    if name=='xAI':
        url='https://x.ai/'
    note=item.get('announcement') or {}
    announcement=website(note.get('permalink'))
    text=clean((item.get('overview') or '')+' '+(note.get('excerpt') or ''))
    ai=ai_evidence([],text)
    tag=industry(text)
    status=None
    if item['acquirer'] and item['display_exit_info_on_a16z_website']:
        status='Acquired'
    elif item.get('ticker_symbol') and item['display_exit_info_on_a16z_website']:
        status='Public listing recorded'
    sources=[portfolio]
    if name_id in names:sources.append(investment_list)
    if announcement:sources.append(announcement)
    if name in weak_keywords:ai=None
    if name in reviewed_ai:tag,ai=reviewed_ai[name],'产品资料 · '+reviewed_ai[name]
    if name in product_sources:
        tag,verified=product_sources[name]
        ai='企业产品页面 · '+tag
        sources.append(verified)
    old=old_by_domain.get(domain(url))
    legacy_ai=bool(old and key(name)==key(old['name']))
    summary=tag
    if legacy_ai:
        ai=ai or '既有产品资料 · 公司名和域名匹配'
        summary=old['summary']
        if old.get('source'):sources.append(old['source'])
    # Disclosure sometimes lists the same firm once by product name and again
    # by a trading name identical to the display website. Preserve the alias
    # in provenance, not as a second investment record.
    alias=title_aliases.get(key(name))
    aliases=[]
    if alias in names and alias!=name_id and domain(url) and alias in (
            key(domain(url)),key(domain(url).split('.')[0])):
        assert alias not in portfolio_ids
        portfolio_ids.add(alias)
        aliases.append(names[alias])
    tags=[tag] if tag else (['AI'] if ai else [])
    data.append(record(pid,name,url,portfolio,'a16z portfolio',
                       summary=summary,ai_basis=ai,status=status,tags=tags,legacyEvidence=legacy_ai,
                       announced=announcements.get(announcement),announcementSource=announcement,
                       alsoDisclosed=name_id in names,disclosureAliases=aliases,evidenceLinks=sources))
# Extra names on the investment list usually do not provide a domain, dates,
# business descriptions or AI evidence. A name alone must not imply a domain.
# Do not infer whether a similarly named early-stage company is the same firm.
for k,name in names.items():
    if k in portfolio_ids:continue
    ident='iv:'+hashlib.sha256(k.encode()).hexdigest()[:20]
    # These distinctive multiword names appear in both official lists.
    pair=tagged_sr.get(k) if name in {'Crater Studios','Ex-Human','GGFolks','Incite Interactive','Parhelion Studio Co.','Rascal Games','TaleMonster Games','Unleashed Games','Uthana'} else None
    if pair:
        data.append(record(ident,name,pair['website'],investment_list,'a16z portfolio',alsoDisclosed=True,
            summary=pair['summary'],tags=pair['tags'],ai_basis=pair['aiBasis'],
            identityEvidence='a16z disclosure + speedrun name',evidenceLinks=[investment_list,pair['source']]))
    else:
        data.append(record(ident,name,None,investment_list,'a16z portfolio',alsoDisclosed=True,identityEvidence='name only'))

unique_ids={e['id'] for e in data}
assert len(unique_ids)==len(data)
assert all(e['year'] is None and e['batch'] is None for e in data if e['program']=='a16z portfolio')
assert not any(e['domain'] and e['website'] is None for e in data)
assert all(r['ai']==bool(r['aiBasis']) for r in data)
for kind in ['sr','pf','iv']:
    part=[r for r in data if r['id'].startswith(kind+':')]
    print(kind,len(part),'AI',sum(r['ai'] for r in part),'domain',sum(bool(r['domain']) for r in part))
print('Raw portfolio',len(port),'investment disclosure',len(listed),'unique names',len(names),'duplicates',len(listed)-len(names),'title matches',len(names.keys()&portfolio_ids))
print('Doubled domains',[d for d,c in collections.Counter(r['domain'] for r in data).items() if d and c>1])
out.parent.mkdir(exist_ok=True)
tmp=base/'a16z-build.ndjson'
tmp.write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in data))
tmp.replace(out)

