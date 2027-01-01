"""Local browser search. Match tokens in the same company only and show their actual sources on demand."""
import json,sqlite3
from pathlib import Path
db=sqlite3.connect('file:exports/global-startup-evidence.sqlite?mode=ro',uri=True)
r=json.load(open('exports/evidence-coverage.json'))
fields=[]
records=[]
for i,name,site,ai,group,payload in db.execute("""select d.id,d.name,d.website,d.ai,d.kinds,
 json_group_array(json_array(e.field,e.value)) from evidence e join directory_profiles d on d.id=e.company_id
 group by d.id order by d.ai desc,d.priority desc,d.name collate nocase"""):
 pairs=[]
 for k,v in json.loads(payload):
  if k not in fields: fields.append(k)
  pairs.append([fields.index(k),v])
 records.append([i,name,site,ai,group,pairs])
assert len(records)==r['with_additions']
p=Path('public/depth/index.json')
p.write_text(json.dumps(dict(revision=r['revision'],date=r['date'],fields=fields,records=records),ensure_ascii=False,separators=(',',':')))
print(len(records),p.stat().st_size)
