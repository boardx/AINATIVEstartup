#!/usr/bin/env python3
"""Build the dated AI catalogue from three pinned, publicly licensed snapshots.

Run from the repository root. With --fetch, downloads only the three source
files into .local/scale/aisrc. Requires Python 3.9+ and no third-party packages.
Licences and attribution appear in scripts/catalog-aisrc.NOTICE.txt.
"""
import argparse
import collections
import csv
import datetime
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit, urlunsplit, quote
from urllib.request import Request, urlopen
from zipfile import ZipFile
import xml.etree.ElementTree as et

BASE = Path('.local/scale/aisrc')
OUT = Path('data/scale')
AS_OF = {'aimarketwatch':'2026-07-13', 'presspool':'2026-12-23', 'hackernoon':'2024-09-30'}
CHECKED = '2026-12-25'  # date this snapshot was examined, not an operating-status assertion
ARCHIVE = {
    'marketwatch.csv': ('https://raw.githubusercontent.com/runsmlee/ai-startup-dataset/df1926c6f0dfeb17f822cad3e349b683ca83ccab/ai-startups.csv',
                        '0ac8eeb18c1aab99624b1b3d34947e3a5e8afef51d60f007973b2d06a64c6bd8'),
    'presspool.jsonl': ('https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding/resolve/45f59f55b0f383f88e949f70c4f5aac4ab53f3f5/data/funding-announcements.jsonl',
                        '5ea97351ef96b0382247fe67a4ccc7b884ed74eff34d91c3955d39ed132f8d21'),
    'hn.xlsx': ('https://huggingface.co/datasets/HackerNoon/where-startups-trend/resolve/c4d39231116b3b9e2b136d44ac4d5ea33beb1945/company%20homepage%20industry%20location%20and%20tech%20community%20votes.xlsx',
                '88769acf5cb9d1062b03f9da82dbd4bcd5ec2e85b8392859d19194c4fbce8d4c'),
}
def sources(fetch):
    BASE.mkdir(parents=True, exist_ok=True)
    for file, (url,digest) in ARCHIVE.items():
        path=BASE/file
        if not path.exists() and fetch:
            request=Request(url,headers={'User-Agent':'GlobalStartupResearch/1.0 (https://global-startup.org/)'})
            with urlopen(request,timeout=180) as response:
                data=response.read(16_000_000)
            if hashlib.sha256(data).hexdigest()!=digest:
                raise ValueError('Source changed: '+file)
            path.write_bytes(data)
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
            raise ValueError('Missing or mismatched source: '+file+' (see --fetch)')

def spreadsheet():
    # Pinned XLSX, no formulas or network requests evaluated.
    with ZipFile(BASE/'hn.xlsx') as xl:
        strings=[''.join(x.itertext()) for x in et.fromstring(xl.read('xl/sharedStrings.xml'))]
        with xl.open('xl/worksheets/sheet1.xml') as stream:
            for _,element in et.iterparse(stream,events=['end']):
                if not element.tag.endswith('}row'):continue
                row=['']*12
                for cell in element:
                    if not cell.tag.endswith('}c'): continue
                    column=ord(cell.get('r')[0])-65
                    if 0<=column<len(row):
                        val=cell.findtext('{*}v','')
                        row[column]=strings[int(val)] if val and cell.get('t')=='s' else val
                element.clear()
                yield row

def clean(text):
    text=unicodedata.normalize('NFKC',str(text or '')).replace('\\n',' ').replace('\\r',' ').replace('\\t',' ')
    text=re.sub(r'[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\ufeff]|<[^<>]*>',' ',text)
    return ' '.join(text.split()).strip()

def safe_text(text):
    text=re.sub(r'https?://\S+|www\.\S+|\S+@\S+|\+?\d[\d ().-]{7,}\d|(?:@[a-zA-Z_]\w+)',' ',clean(text))
    return clean(re.sub(r'[\[\]<>]',' ',text)).strip(' |.-')

def compact(name):
    return ''.join(c for c in unicodedata.normalize('NFKD',name.casefold()) if c.isalnum())

def key(name):
    base=re.sub(r'\s*\([^)]*\)\s*$','',name)
    base=re.sub(r'(?i)[ ,]+(?:inc\.?|ltd\.?|llc|gmbh|limited|corp\.?|corporation|co\.,?\s*ltd\.?)$','',base)
    return compact(base) or compact(name)

BLOCKED_DOMAINS=set('linkedin.com facebook.com twitter.com x.com instagram.com apple.com google.com bit.ly t.co linktr.ee sourceforge.net gitlab.com github.com wixsite.com wix.com webflow.io google.co.in youtu.be youtube.com wordpress.com medium.com blogspot.com notion.site notion.so angel.co f6s.com crunchbase.com hackernoon.com microsoft.com weebly.com amazon.com forms.gle behance.net gmail.com example.com localhost.test producthunt.com carrd.co godaddy.com squarespace.com reddit.com t.me dribbble.com amazonaws.com bitly.com github.io upwork.com azurewebsites.net bitbucket.org netlify.app blogspot.in notion.site notion.so public.site che.iitm.ac.in'.split())
def domain(value, corporate=True):
    value=clean(value).lower().removeprefix('www.').rstrip('.')
    if not re.fullmatch(r'(?=.{4,180}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}',value):return None
    if corporate and (value in BLOCKED_DOMAINS or any(value.endswith('.'+host) for host in BLOCKED_DOMAINS)):return None
    if value.rsplit('.',1)[-1] in {'local','test','invalid','onion','example','internal','localhost'}:return None
    return value

def article(raw):
    try:
        data=urlsplit(raw)
        if data.scheme!='https' or data.username or data.password or data.port or not domain(data.hostname,False):return None
        if any(x in data.path for x in ('..','<','>','\\','@')):return None
        # Preserve query-only IDs if needed. Remove tracking and referrers.
        search='&'.join(kv for kv in data.query.split('&') if re.fullmatch(r'(?:id|p|article|no|v|page|idxno|articleId|seq|news_id|article_id|aId|wr_id|mode|dockey|lang)=[A-Za-z0-9_-]{1,90}',kv))
        url=urlunsplit(('https',data.hostname,quote(data.path,safe="/%:+._-~()!,$&';="),search,''))
        return url if len(url)<550 and (len(data.path)>1 or search) else None
    except (TypeError,ValueError):return None

SKIP={'amazon','amazonwebservices','aws','amazonwebservicesaws','alphabet','google','googlecloud','facebook','linkedin','apple','microsoft','tencent','alibaba','nvidia','intel','intelrealsensegroup','ibm','oracle','samsung','meta','adobe','deloitte','salesforce','metaplatforms','uber','netflix','xiaomi','trivago','shopify','airbnb','squarespace','zte','bytedance','sap','accenture','twitter','reddit','paypal','twitterx','bookingcom','stripe','coinbase','atlassian','slack','discord','baidu','doordash','pinterest','delhivery','klarna','cloudflare','cisco','vmware','infosys','servicenow','salesforce','crowdstrike','tesla','spotify','dropbox','lyft','ebay','qualcomm','samsung','siemens','huawei','hitachi','lenovo','rakuten','tata','paypal','dell','quora','didi','walmart','mastercard','visa','goldmansachs','jpmorgan','pingan','delltechnologies','zoom','vimeo','tiktok','notion','adp','ford','kpmg','ey','sap','ycombinator','a16z','techstars','metamask','postman','teslamotors','openaiinc','paypal','netapp','antgroup','citi','didi','nocompany','test','testcompany','duckfund','capitalq','placeholder','stealth','unknown','notavailable','newstartup','noinformation','personal','selfemployed','teststartup','tbd','nocompany','11litre','acquired','companyname','temporary','startup','none'}
ORG=re.compile(r'\b(?:acquired by|now part of|subsidiary of|ventures?|venture capital|funds?|angel investors?|accelerator|venture studio|incubator|university|college|institute|nonprofit|foundation$|holding(?:s)?|bank|anonymous|stealth(?: mode)?|coming soon|unnamed|undisclosed|capital|private equity|government|crypto exchange|investment group|growth partners|investments?|investment partners?|venture partners?)\b',re.I)
SKIP.update('''
twilio snowflakecomputing paloaltonetworks trumpmediatechnologygroup jdchipcoreteam bitdeertechnologiesgroup
hyperliquiddex googlepasswordmanager instagramscraper historicaltwitterdata therutendonews
pmtoolkit isqmtoolkit salesmarketingcrm aerialcanvas integrousmarketing startingpartners
validusaipartners agencysolutions safnahitservices digitalmarketingagency desktopapplications
decilegroup vidprocessagency granityconsulting skytechproservices
'''.split())
def company(name):
    if len(name)<2 or len(name)>95 or key(name) in SKIP:return False
    if not key(name) or re.search(r'^[=@+\-]|[<>\\\n|]|https?://|[^\s]+@[^\s]+\.',name):return False
    return not ORG.search(name)

def row(provider,id,name,source,domain_name=None,**kwargs):
    return dict(provider=provider,id=id,name=name,source=source,domain=domain_name,
        website=('https://'+domain_name) if domain_name else None,
        ai=kwargs.pop('ai',True),aiBasis=kwargs.pop('aiBasis',None),
        location=kwargs.pop('location',None),year=kwargs.pop('year',None),
        status=None,teamSize=None,checked=CHECKED,asOf=AS_OF[provider],
        license=('MIT' if provider=='hackernoon' else 'CC BY 4.0'),**kwargs)

# Five date discrepancies were resolved by reading the bylines in the linked
# Tech.eu articles. Use the publisher date, retaining the secondary index date.
ARTICLE_DATE={
    'czech-startup-flae-robotics-lands-over-eur1m-to-automate-hotel-guest-services':'2026-10-14',
    'visium-raises-9m-to-scale-agentic-ai-across-life-sciences-and-specialty-chemicals':'2026-12-01',
    'archer-raises-10m-to-connect-recruiters-and-job-seekers-with-ai':'2026-11-20',
    'portuguese-ai-startup-granter-bags-eur16m-to-expand-across-europe':'2026-11-03',
    'kabilio-raises-eur10m-to-expand-ai-accounting-platform-and-introduce-ai-agents':'2026-11-05',
}
def presspool():
    # Funding date is the date the story was announced; amounts are never inferred.
    with open(BASE/'presspool.jsonl',encoding='utf8') as stream: records=[json.loads(s) for s in stream]
    for item in sorted(records,key=lambda x:x['date'],reverse=True):
        name=clean(item['company'])
        site=domain(item['domain'])
        date=datetime.date.fromisoformat(item['date'])
        if not (site and company(name) and date.isoformat()<=AS_OF['presspool']):continue
        url=next((article(v['url']) for v in item.get('sources',[]) if article(v['url'])),None)
        if not url:continue
        summary=safe_text(item['description'])
        if not summary:continue
        amount=item.get('amount_usd')
        publication=ARTICLE_DATE.get(url.rstrip('/').rsplit('/',1)[-1], item['date'])
        date_in_url=re.search(r'(?:^|[/-])(20[12]\d)[/-]?([01]\d)[/-]?([0-3]\d)\D',url)
        if date_in_url and '-'.join(date_in_url.groups())!=publication:
            raise ValueError('Publication date discrepancy: '+url)
        combined=bool(item.get('combined_rounds') or re.search(r' and |\+ Series ',item.get('round') or '',re.I))
        if type(amount)!=int or amount<=0 or item.get('currency')!='USD':amount=None
        yield row('presspool',site,name,url,site,summary=summary[:400],year=date.year,
            aiBasis='Presspool AI startup funding',tags=['AI startup funding'],
            fundingAmountUSD=amount,fundingDate=publication,fundingStage=clean(item.get('round')) or None,
            fundingDateType='publication' if publication!=item['date'] else 'provider announcement',
            providerDate=item['date'],
            fundingText=clean(item.get('amount_text')) or None,fundingCombined=combined)

def marketwatch():
    # Coarse category evidence only; no invented company domains or exact amounts.
    with open(BASE/'marketwatch.csv',encoding='utf8') as stream:
        for r in csv.DictReader(stream):
            name=clean(r['company_name'])
            url=r['profile_url']
            if not company(name) or not re.fullmatch(r'https://www\.ai-market-watch\.com/company/[a-z0-9-]+',url):continue
            slug=url.rsplit('/',1)[1]
            if slug in ('company-1001','advanced-machine-intelligence-ami','advanced-machine-intelligence-labs','advanced-machine-intelligence-labs-ami-labs'):continue
            category=clean(r['category'])
            if not (category.startswith('AI ') or category in {'Robotics / Embodied AI','Computer Vision','Foundation Models / LLMs','Voice / Speech AI','Natural Language Processing','Generative Media (Image / Video)','ML Ops / ML Platforms','Consumer AI'}):continue
            if not r['year_founded'].isdigit():continue
            year=int(r['year_founded'])
            if not 2016<=year<=2026:continue
            band=clean(r['funding_range'])
            if band not in {'$1M-$10M','$10M-$50M','$100M-$500M','$50M-$100M','<$1M','$1B+','$500M-$1B'}:band=None
            yield row('aimarketwatch',slug,name,url,summary=category,location=clean(r['country_code']) or None,
                aiBasis='AI Market Watch · '+category,tags=[category],founded=year,fundingRange=band)

AI_CATEGORY={'AI Infrastructure','AI Services','Computer Vision','Speech and Voice Recognition','Image Recognition','Natural Language Processing','Machine Learning'}
AI_TERMS=re.compile(r'\b(?:AI|A\.I\.|artificial intelligence|machine[ -]learning|deep[ -]learning|large language models?|natural language (?:processing|understanding)|LLMs?|computer vision|image recognition|neural network[s]?|generative AI|predictive AI|speech recognition|reinforcement learning)\b',re.I)
# No AI inference from a top-level domain, a company name or a mention in a list
# of technologies the company invests in.
NO_BOILERPLATE=re.compile(r'\b(?:is in the .{1,85} industry|(?:join|subscribe to) (?:our|my)|we invest in|we back (?:startups|companies)|angel investor|venture capital firm|management consulting firm|investment (?:fund|firm)|social network for investors|non-profit|nonprofit|web design agency|branding agency|software outsourcing|digital marketing agency|personal blog|(?:co-)?founder at|award-winning agency|freelancer|my name is|we are (?:an? )?agency|(?:incubates?|accelerates?) startups)\b',re.I)
CORE_CATEGORY=re.compile(r'\b(?:computer vision|data (?:as a service|infrastructure|management|analytics|integration|warehous\w*)|cloud (?:infrastructure|computing|storage)|developer (?:infrastructure|tool\w*)|analytics|application development tools|software (?:testing tools|librar\w*)|API management|internet of things infrastructure|enterprise information management|cybersecurity|IoT applications|IT operations|open source|digital twin|business intelligence|robotic\w*|robots?|automation|autonomous vehicles|chatbots?|drones|web scraping software|docker ecosystem|geographic information systems|security-surveillance technology|semiconductors?|databases?|enterprise networking|3D scanning|digital transaction management|business process management software|GRC software|product management tools|enterprise resource planning|customer service software|enterprise collaboration|AR|VR|video creation tools)\b',re.I)
TECH_WORDS=[
 ('Data infrastructure',r'\b(?:data(?:bases?|sets?| lakes?| warehouses?| pipelines?| science| streaming| integration| visualization| management| governance| engineering| processing| platform| analytics| security| collection| protection| privacy| infrastructure| enrichment)|big data|analytics?|business intelligence|real.time insights|predictive modeling|ETL)\b'),
 ('Automation',r'\b(?:automat(?:e[ds]?|ion|ing)|orchestrat(?:e|ion)|document processing|chatbots?|workflow software|workflow platform)\b'),
 ('Developer tools',r'\b(?:APIs?|developer tools?|DevOps|serverless|kubernetes|software testing|open.source|observability|cloud.native|full.stack platform|no.code|low.code|SDKs?|CI[/ ]CD|code review|software deployment)\b'),
 ('Robotics',r'\b(?:robots?|robotic[s]?|autonomous (?:drones|vehicles|robots?|systems)|lidar|drones?|sensors?|semiconductors?|microprocessors?|computer chips?|microcontrollers?|embedded software|silicon chips?|internet of things|IoT|3D scanning)\b'),
 ('Cloud infrastructure',r'\b(?:cloud (?:platform|hosting|security|computing|storage|infrastructure|services)|(?:digital|IT|network) infrastructure|edge computing|distributed systems|cyber[ -]?security|threat (?:detection|intelligence)|identity management|digital twin)\b')]
TECH_WORDS=[(k,re.compile(v,re.I)) for k,v in TECH_WORDS]

def excerpt(s,match):
    if len(s)<=300:return s
    pos=match.start() if match else 0
    start=max(0,pos-105)
    if start:start=s.rfind(' ',0,start)+1
    end=min(len(s),start+300)
    if end<len(s):end=max(s.rfind(' ',start,end),start+265)
    return ('…' if start else '')+s[start:end].strip()+('…' if end<len(s) else '')

def hacker():
    data=spreadsheet()
    assert next(data)[:2]==['Startups Name','Startups URL']
    for r in data:
        name=re.sub(r'\s*\(YC [A-Z][0-9]{2}\)$','',clean(r[0]))
        site=domain(r[1])
        if not company(name) or not site:continue
        if site.endswith(('.edu','.gov','.edu.cn','.edu.in','.ac.uk','.ac.in','.gov.uk','.gov.in')):continue
        city=clean(r[6])
        field=clean(r[11])
        text=safe_text(r[9])
        page=clean(r[10])
        source='https://'+(page if re.fullmatch(r'hackernoon\.com/company/[a-zA-Z0-9._-]+',page) else site)
        if NO_BOILERPLATE.search(text) and not text.lower().endswith(' industry'):continue
        if re.search(r'\b(?:agency|photography service|content marketing company|SEO company|law practice|law firm|we help startups raise)\b',text,re.I):continue
        if re.search(r'is in the .{1,100} industry[.]?$',text,re.I):
            text=''
        if re.search(r'\b(?:consultants?|consulting|university|agency|digital marketing|recruiting|recruitment|staffing|school|institute|academy|photography|media group)\b',name,re.I):continue
        evidence=AI_TERMS.search(re.sub(r'\b\w+\.ai\b',lambda m:' '*len(m.group(0)),text,flags=re.I))
        if evidence and len(text)<25 and field not in AI_CATEGORY:evidence=None
        category_ai=field in AI_CATEGORY
        inferred=None
        match=None
        if not evidence and not category_ai:
            if CORE_CATEGORY.search(field):inferred=field
            else:
                for category,rule in TECH_WORDS:
                    if len(text)<33:break
                    match=rule.search(text)
                    if match:
                        inferred=category
                        break
            if not inferred:continue
        ai=bool(category_ai or evidence)
        basis=('HackerNoon · '+(field if category_ai else evidence.group(0))) if ai else None
        tags=list(dict.fromkeys(x for x in (field,inferred,'AI' if ai and not category_ai else None) if x))
        yield row('hackernoon',site,name,source,site,summary=excerpt(text,evidence or match) if text else field,
                  ai=ai,aiBasis=basis,location=city or None,tags=tags,industry=field or None,
                  classification=('industry' if field and (field==inferred or category_ai) else 'description'))

def aliases(name):
    # Avoid silently merging two unrelated companies. A lower-confidence row
    # with a likely duplicate identity is omitted; its facts are never copied.
    main=key(name)
    names={main}
    for suffix in ['ai','labs','technologies','technology']:
        if len(main)>=len(suffix)+4 and main.endswith(suffix): names.add(main[:-len(suffix)])
    old=re.search(r'\(formerly ([^)]*)\)',name,re.I)
    if old:names.add(key(old.group(1)))
    return names

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--fetch',action='store_true')
    args=parser.parse_args()
    sources(args.fetch)
    OUT.mkdir(parents=True,exist_ok=True)
    hn=list(hacker())
    hn.sort(key=lambda r:(r['ai'],len(r['summary']),r['source'].startswith('https://hackernoon.com/')),reverse=True)
    ai_rows=[]
    supporting_rows=[]
    names,sites,ids=set(),set(),set()
    seen=collections.Counter()
    for record in [*presspool(),*marketwatch(),*hn]:
        signature=aliases(record['name'])
        identifier=(record['provider'],record['id'])
        site=record['domain']
        if (site and site in sites) or signature & names or identifier in ids:
            seen['deduplicated']+=1
            continue
        names.update(signature)
        if site:sites.add(site)
        ids.add(identifier)
        seen[record['provider']+('-ai' if record['ai'] else '-support')]+=1
        (ai_rows if record['ai'] else supporting_rows).append(record)
    for filename,rows,ai in [('aisrc.ndjson',ai_rows,True),('hn-tech.ndjson',supporting_rows,False)]:
        assert rows
        assert all(r['source'].startswith('https://') and r['name'] and r['summary'] and r['ai'] is ai and bool(r['aiBasis'])==ai for r in rows)
        assert all(r['year'] is None for r in rows if r['provider']!='presspool')
        assert all(r['website'] is None for r in rows if r['provider']=='aimarketwatch')
        dest=OUT/filename
        temp=BASE/(filename+'.tmp')
        with temp.open('w',encoding='utf-8') as stream:
            for rowdata in rows:stream.write(json.dumps(rowdata,ensure_ascii=False,separators=(',',':'))+'\n')
        temp.replace(dest)
        print(dest,len(rows))
    print(dict(seen))
if __name__=='__main__':main()

