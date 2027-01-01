"""Rebuild the public spreadsheet extracts from a completed local export."""
import csv, json, sqlite3
from pathlib import Path
root = Path(__file__).resolve().parents[1] / "exports"
summary = json.loads((root / 'cloud-coverage.json').read_text())
db = sqlite3.connect((root / 'global-startup-cloud.sqlite').as_uri()+'?mode=ro',uri=True)
assert db.execute('pragma integrity_check').fetchone() == ('ok',)
def safe(v):
    return "'"+v if isinstance(v,str) and v.lstrip().startswith(('=','-','+','@')) else v

def export(file, titles, sql):
    with (root / file).open('w',encoding='utf-8-sig',newline='') as f:
        output=csv.writer(f)
        output.writerow(titles.split())
        count=0
        for row in db.execute(sql):
            output.writerow(map(safe,row))
            count+=1
        print(file,count)
        return count
n=export("daily-evidence.csv","ID 公司 来源渠道 维度 项目 记录值 口径 来源链接 核对时间UTC",
         "SELECT id,name,feed,category,attribute,value,basis,url,checked FROM daily_company ORDER BY id,feed,category,attribute")
assert n == summary['fields']
export("daily-peers.csv","ID 公司 候选ID 候选公司 相似场景 来源链接 候选来源 核对时间UTC",
       """SELECT d.id,p.name,d.peer_id,d.peer_name,d.task,d.source,d.peer_source,d.checked
          FROM daily_peers d JOIN directory_profiles p ON p.id=d.id ORDER BY d.id,d.peer_id""")
with (root / 'cloud-coverage.csv').open(encoding='utf-8-sig') as f:
    rows=list(csv.DictReader(f))
assert len(rows)==len({x['ID'] for x in rows})==summary['total']
assert sum(int(x['跟踪字段条数']) for x in rows)==n
assert all(sum(int(x[k]) for x in rows)==v for k,v in summary['covered'].items())
groups={}
for group in ('YC','a16z','全库'):
    section=[x for x in rows if group=='全库' or x[group]=='1']
    groups[group]={'基数':len(section),'至少一项':sum(int(x['覆盖维度数'])>0 for x in section),
                   **{k:sum(int(x[k]) for x in section) for k in summary['covered']},
                   '至少四项':sum(int(x['覆盖维度数'])>=4 for x in section),
                   '八项':sum(int(x['覆盖维度数'])==8 for x in section)}
print(groups)
with (root/'cloud-groups.csv').open('w',encoding='utf-8-sig',newline='') as f:
    output=csv.writer(f)
    output.writerow(['来源分组',*groups['全库']])
    for name,values in groups.items():
        output.writerow([name,*values.values()])
db.close()
