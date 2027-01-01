"""Read the public SEC Form D bulk downloads. Use only issuer and filing facts."""
import csv, io, json, os, re, subprocess, sys, time, zipfile
from pathlib import Path
work=Path('.local/scale/sec')
work.mkdir(parents=True,exist_ok=True)
url='https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets'
def get(link,path):
    if path.exists() and path.stat().st_size>0:return
    agent=os.environ.get('SEC_USER_AGENT','')
    if not agent or '@' not in agent:sys.exit('Set SEC_USER_AGENT to a descriptive name and your business contact.')
    tmp=path.with_suffix('.tmp')
    subprocess.run(['curl','-fsS','--retry','2','--max-time','95','-A',agent,link,'-o',str(tmp)],check=True)
    if path.suffix=='.zip' and not zipfile.is_zipfile(tmp):raise ValueError('Invalid ZIP')
    tmp.replace(path)
    time.sleep(1)
def download():
    get(url,work/'index.html')
    links=re.findall('href="(/files/[a-z0-9/-]+/(202[456]q[1-4])_d.zip)"',(work/'index.html').read_text(),re.I)
    if len(links)<11:raise ValueError('Unexpected number of quarters')
    for path,name in links:
        try:get('https://www.sec.gov'+path,work/(name+'.zip'))
        except (ValueError,subprocess.CalledProcessError) as e:print(name,'failed',e);continue
        print(name,'ok',flush=True)
if __name__=='__main__' and '--fetch' in sys.argv:download()

# The amount is the total sold in one filing, never inferred proceeds/valuation.
from datetime import datetime
from collections import Counter
def entries(archive,filename):
    name=next(n for n in archive.namelist() if n.split('/')[-1].upper()==filename+'.TSV')
    with io.TextIOWrapper(archive.open(name), encoding='utf-8-sig',errors='replace') as f:
        yield from csv.DictReader(f,delimiter='\t',quoting=csv.QUOTE_NONE)
industries={
 'Computers':'计算机','Other Technology':'科技','Telecommunications':'通信',
 'Biotechnology':'生物技术','Other Health Care':'医疗健康','Pharmaceuticals':'药物研发',
 'Environmental Services':'环境技术','Energy Conservation':'节能技术','Other Energy':'能源技术',
 'Manufacturing':'制造业'
}
skip=re.compile(r'\b(?:SPV|FUND|FUNDS|PARTNERS|REIT|SYNDICATE|OFFSHORE|ROYALTIES|ACQUISITION|MANAGEMENT COMPANY|CAPITAL PARTNERS|SERIES [A-Z0-9]{1,6} (?:OF|LLC)|HOLDINGS|HOLDCO|TRUST|BLOCKER|FEEDER|FINANCE|PROPERT(?:IES|Y)|DRILLING|ENERGY INVESTMENTS|INVESTMENT(?:S)?|CAPITAL LLC|VENTURE FUND)\b',re.I)
def make():
    byid={}
    for fn in sorted(work.glob('20??q?.zip')):
        with zipfile.ZipFile(fn) as archive:
            filed={r['ACCESSIONNUMBER']:datetime.strptime(r['FILING_DATE'],'%d-%b-%Y').date().isoformat()
                for r in entries(archive,'FORMDSUBMISSION') if r['SUBMISSIONTYPE'] in ('D','D/A') and r['TESTORLIVE']=='LIVE'}
            offering={r['ACCESSIONNUMBER']:r for r in entries(archive,'OFFERING')
                if r['INDUSTRYGROUPTYPE'] in industries and r['ISBUSINESSCOMBINATIONTRANS']=='false'
                and r['ISPOOLEDINVESTMENTFUNDTYPE']!='true' and not r['INVESTMENTFUNDTYPE']
                and r['TOTALAMOUNTSOLD'].isdigit() and 0<int(r['TOTALAMOUNTSOLD'])<10**12
                and r['SALE_DATE'] and r['SALE_DATE']>='2024-01-01'}
            for i in entries(archive,'ISSUERS'):
                acc=i['ACCESSIONNUMBER']
                if i['IS_PRIMARYISSUER_FLAG']!='YES' or acc not in filed or acc not in offering:continue
                if i['ENTITYTYPE'] not in ('Corporation','Limited Liability Company'):continue
                dt=filed[acc]
                cik=i['CIK'].strip()
                if not re.fullmatch(r'\d{10}-\d{2}-\d{6}',acc) or not cik.isdigit() or not int(cik):continue
                if dt[:4] not in ['2024','2025','2026'] or not i['YEAROFINC_VALUE_ENTERED'].isdigit():continue
                year=int(i['YEAROFINC_VALUE_ENTERED'])
                if not 0<=int(dt[:4])-year<=5:continue
                name=' '.join(i['ENTITYNAME'].split())
                if not name or len(name)>105 or skip.search(name) or '\ufffd' in name:continue
                o=offering[acc]
                if o['SALE_DATE']>dt:continue
                cat=industries[o['INDUSTRYGROUPTYPE']]
                src='https://www.sec.gov/Archives/edgar/data/'+str(int(cik))+'/'+acc.replace('-','')+'/'+acc+'-index.htm'
                loc=', '.join(x for x in [i['CITY'].title(),i['STATEORCOUNTRYDESCRIPTION'].title()] if x and '\ufffd' not in x)
                label='Form D/A' if o['ISAMENDMENT']=='true' else 'Form D'
                row=dict(id=cik,name=name,industry=o['INDUSTRYGROUPTYPE'],sectorName=cat,location=loc or None,
                    incorporated=year,source=src,accession=acc,date=dt,sale=o['SALE_DATE'],amount=int(o['TOTALAMOUNTSOLD']),
                    form=label,ai=False,checked='2026-12-25')
                if cik not in byid or (dt,acc)>(byid[cik]['date'],byid[cik]['accession']):byid[cik]=row
    if len(byid)<6000:raise ValueError(len(byid))
    out=Path('data/scale/sec.ndjson')
    out.parent.mkdir(exist_ok=True)
    with out.open('w') as f:
        for k in sorted(byid):f.write(json.dumps(byid[k],ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(byid),Counter(x['industry'] for x in byid.values()),Counter(x['date'][:4] for x in byid.values()))
if __name__=='__main__' and '--extract' in sys.argv:make()
