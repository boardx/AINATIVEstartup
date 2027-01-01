import json,sqlite3,csv,urllib.parse,datetime
from pathlib import Path
e=Path('exports')
db=sqlite3.connect('file:exports/global-startup-evidence.sqlite?mode=ro',uri=True)
report=json.loads((e/'evidence-coverage.json').read_text())
assert db.execute('pragma integrity_check').fetchone()==('ok',)
assert db.execute('select count(*) from research_search').fetchone()[0]==report['total']
assert db.execute("select count(*) from research_search where research_search match 'Cursor'").fetchone()[0]>0
a=set(db.execute('select * from evidence'))
pairs=set(db.execute('select * from comparable'))
n=len(a)
seen=set()
for b in range(128):
 f=Path('public/depth')/('%02x.json'%b)
 chunk=json.loads(f.read_text())
 assert chunk['revision']==report['revision'] and f.stat().st_size<1000000
 for i,(items,peers) in chunk['profiles'].items():
  x=0
  for c in i:x=(x*31+ord(c))%128
  assert x==b and i not in seen
  seen.add(i)
  assert items and len(peers)<=3
  for k,v,url,date,kind in items:
   p=urllib.parse.urlsplit(url)
   assert p.scheme=='https' and p.hostname and not p.username and not p.password
   assert '@' not in v and date<=report['date'] and datetime.date.fromisoformat(date)
   a.remove((i,k,v,url,date,kind))
  for j,name,reason,url in peers:
   assert j!=i and name and url.startswith('https://')
   pairs.remove((i,j,reason))
assert not a and not pairs and len(seen)==report['with_additions']
assert n==sum(report['by_kind'].values())==sum(1 for _ in csv.reader((e/'evidence.csv').open()))-1
print(len(seen),'profiles',n,'fields',report['candidate_pairs'],'comparisons OK')
