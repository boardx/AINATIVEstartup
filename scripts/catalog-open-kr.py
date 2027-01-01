"""Select Korean technology ventures from the April 2026 MSS official register.

Attribution: 중소벤처기업부 (Ministry of SMEs and Startups), 중소벤처기업부_벤처기업명단,
2026-05-21, https://www.data.go.kr/data/15084581/fileData.do, KOGL Type 1
https://www.kogl.or.kr/info/licenseTypeEn.do. Adaptations: company-only selection,
category translation, normalization and deduplication. No names of representatives,
addresses, email addresses or other contact data are included.

Run python3 scripts/catalog-open-kr.py --fetch to retrieve this pinned public file.
This is a venture certificate, not a founding event, investment round or accelerator.
"""
from collections import Counter
from datetime import date
from hashlib import sha256
import argparse, csv, json, re, unicodedata
from pathlib import Path
from urllib.request import urlopen

SNAPSHOT = '2026-05-21'
SOURCE = 'https://www.data.go.kr/data/15084581/fileData.do'
FILE = 'https://www.data.go.kr/cmm/cmm/fileDownload.do?atchFileId=FILE_000000003648993&fileDetailSn=1&insertDataPrcus=N'
LICENCE = 'https://www.kogl.or.kr/info/licenseTypeEn.do'
RAW = Path('.local/scale/open/kr.csv')
OUT = Path('data/scale/kr.ndjson')
PROVIDER = '韩国中小风险企业部'
REGIONS = dict(zip(
    '경기 서울 인천 부산 대전 경남 경북 충남 대구 충북 전북 전남 강원 광주 울산 제주 세종'.split(),
    '京畿道 首尔 仁川 釜山 大田 庆尚南道 庆尚北道 忠清南道 大邱 忠清北道 全北特别自治道 全罗南道 江原特别自治道 光州 蔚山 济州特别自治道 世宗'.split()
))
TYPES = {'혁신성장유형':'创新成长类','벤처투자유형':'风险投资类','연구개발유형':'研究开发类'}
CHECKS = {'신규':'首次认证','재확인':'再次认证'}
CORPORATE = re.compile(r'주식회사|\(주\)|유한책임회사|유한회사|\(유\)|합자회사|합명회사')
CONTACT = re.compile(r'@|https?://|www\.|(?:\+82[- ]?|0[1-6]\d?[- )])\d{3,4}[- ]\d{4}|\d{10,}|[<>]|^[=+\-@]',re.I)
AI = re.compile(r'인공\s*지능|머신\s*러닝|기계\s*학습|딥\s*러닝|자연어\s*처리|컴퓨터\s*비전|대규모\s*언어\s*모델|거대\s*언어\s*모델|(?<![a-z])(?:AI|artificial intelligence|generative ai|machine learning|deep learning|LLMs?|NLP|computer vision)(?![a-z])',re.I)
AI_INDIRECT = re.compile(r'교육|강의|교육원|학원|아카데미|도서|컨설팅|컨텐츠\s*제작|콘텐츠\s*제작|데이터\s*(?:수집|가공)|학습용\s*데이터|데이터\s*라벨|데이터\s*구축|마케팅|교재')
AI_TOOL = re.compile(r'솔루션|플랫폼|모델|시스템|알고리즘|분석|인식|자동화|예측|진단|챗봇|소프트웨어|서비스\s*개발|응용프로그램|반도체|프로세서|에이전트')
SOFTWARE = re.compile(r'소프트웨어|프로그래밍|어플리케이션|애플리케이션|시스템\s*개발|모바일\s*앱|앱\s*개발|클라우드\s*플랫폼|온라인\s*플랫폼|(?<![a-z])(?:software|s[/\s]?w|saas|iaas|paas)(?![a-z])',re.I)
CHIPS = re.compile(r'반도체\s*(?:칩|설계|소자|IP)|전자집적회로|시스템\s*반도체|메모리\s*반도체|팹리스|프로세서\s*칩|(?<![a-z])(?:fabless|asic|fpga|soc|ai chip|npu)(?![a-z])',re.I)
ROBOTICS = re.compile(r'로봇|로보틱스|로보트|자동화\s*(장비|설비|기계|시스템|솔루션|플랫폼|기기|공정|라인)|(?:공정|산업|공장|물류|생산|설비)\s*자동화|(?<![a-z])(?:robotics?|automation)(?![a-z])',re.I)
INDIRECT = re.compile(r'부품|피팅|커넥터|치공구|하네스|대여|대리점|도소매|유통|총판|영업|컨설팅|금형|교육|소재|정밀가공')


def clean(s):
    return ' '.join(unicodedata.normalize('NFKC',s).split()).strip()


def classify(industry,product):
    ai = AI.search(product)
    if ai and AI_INDIRECT.search(product) and not AI_TOOL.search(product):
        ai = None
    sectors = []
    if ai:
        sectors.append('AI')
    if (re.search('소프트웨어 개발 및 공급업|컴퓨터 프로그래밍 서비스업',industry) or
            (SOFTWARE.search(product) and not re.search('도소매|총판|도매업|소매업',product+industry))):
        sectors.append('软件')
    if (re.search('전자집적회로 제조업|반도체소자 제조업',industry) or
            (CHIPS.search(product) and not INDIRECT.search(product))):
        sectors.append('芯片与半导体器件')
    if industry == '산업용 로봇 제조업' or (ROBOTICS.search(product) and not INDIRECT.search(product)):
        sectors.append('机器人与自动化')
    return ai,sectors


def build():
    reasons, companies = Counter(), {}
    with RAW.open(encoding='utf-8-sig',newline='') as f:
        rows = csv.reader(f)
        header = next(rows)
        assert len(header)==13 and [header[i] for i in (1,3,4,8,9,10,12)]==[
            '업체명','벤처확인유형','지역','주생산품','벤처유효시작일','벤처유효종료일','신규_재확인']
        for row in rows:
            assert len(row)==13
            # Select business attributes by column index. Never read the address or representative.
            name,kind,region,industry,product,start,end,renew=[clean(row[k]) for k in (1,3,4,7,8,9,10,12)]
            if (kind not in TYPES or renew not in CHECKS or start<'2024-01-01' or
                start>SNAPSHOT or end<'2026-12-25'):
                reasons['date_or_scope']+=1
                continue
            valid = date.fromisoformat(start)
            assert date.fromisoformat(end)>valid
            if not CORPORATE.search(name):
                reasons['no_corporate_marker']+=1
                continue
            if (any(CONTACT.search(s) for s in (name,industry,product)) or
                len(product)<3 or len(product)>600 or len(name)>140 or not industry or region not in REGIONS):
                reasons['unsafe_or_missing']+=1
                continue
            ai,sectors=classify(industry,product)
            if not sectors or (renew!='신규' and not ai):
                reasons['not_primary_tech_or_renewal_without_ai']+=1
                continue
            native=re.sub(r'\W+','',CORPORATE.sub('',name).casefold())
            if not native:
                reasons['no_identity']+=1
                continue
            if native in companies:
                # A common legal name is ambiguous without a public company identifier.
                # Exclude both entries rather than arbitrarily choosing one city.
                reasons['ambiguous']+=2 if companies[native] else 1
                companies[native]=None
                continue
            uid='krmss:'+sha256(native.encode('utf-8')).hexdigest()[:24]
            companies[native] = dict(
                id=uid,provider=PROVIDER,name=name,domain=None,website=None,
                summary=product,source=SOURCE,date=start,year=valid.year,ai=bool(ai),
                aiBasis='主产品字段（주생산품）· '+ai.group(0) if ai else None,
                status=None,teamSize=None,location='韩国 · '+REGIONS[region],
                tags=sectors+['韩国风险企业认证',CHECKS[renew],TYPES[kind],industry],checked=SNAPSHOT,
                founded=None,event='韩国风险企业'+CHECKS[renew],validThrough=end
            )
    data=[r for r in companies.values() if r]
    assert len(data)==len({i['id'] for i in data})
    assert all(r['ai'] or '首次认证' in r['tags'] for r in data)
    assert all(r['date'].startswith(str(r['year'])) and not r['founded'] for r in data)
    assert len(data)+sum(reasons.values())==39668, 'Re-audit source before accepting a new data vintage'
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in data),encoding='utf8')
    report=dict(provider=PROVIDER,source=SOURCE,licence=LICENCE,snapshot=SNAPSHOT,
        total=len(data),year=Counter(c['year'] for c in data),first=sum('首次认证' in c['tags'] for c in data),
        ai=sum(c['ai'] for c in data),excluded=reasons)
    print(json.dumps(report,ensure_ascii=False))
    (RAW.parent/'kr-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--fetch',action='store_true')
    if parser.parse_args().fetch:
        RAW.parent.mkdir(parents=True,exist_ok=True)
        with urlopen(FILE,timeout=100) as response:
            raw=response.read(12_000_000)
        assert b'\n' in raw and len(raw.splitlines())==39669
        RAW.write_bytes(raw)
    build()
