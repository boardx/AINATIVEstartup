"""Attach prior research tables and independently stage additional AI discovery candidates."""
import sqlite3, csv,json,unicodedata,re,urllib.parse
from collections import defaultdict,Counter
from pathlib import Path
e=Path('exports')
db=sqlite3.connect(e/'global-startup-evidence.sqlite')
def norm(s):return re.sub(r'\W','',unicodedata.normalize('NFKC',s or '').casefold())
def domain(v):
 try:
  url=urllib.parse.urlsplit(v or '')
  if url.scheme in ('https','http') and url.hostname and not url.username and not url.password and not url.port:return url.hostname.removeprefix('www.').lower()
 except ValueError:pass
 return ''
allids=set()
byhost=defaultdict(set)
names=set()
pairs=defaultdict(set)
for i,n,w in db.execute('select id,name,website from directory_profiles'):
 allids.add(i)
 names.add(norm(n))
 if domain(w):
  byhost[domain(w)].add(i)
  pairs[norm(n),domain(w)].add(i)
db.execute('BEGIN')
for table,file in [('legacy_facts','facts'),('legacy_competitors','competitors'),('editorial','companies'),('reviewed_profiles','reviewed-profiles'),('reviewed_products','reviewed-products'),('institution_audit','incubator-reviews')]:
 with (e/(file+'.csv')).open(encoding='utf-8-sig') as f:
  it=csv.DictReader(f)
  assert all(re.fullmatch(r'[\w]+',k) for k in it.fieldnames)
  db.execute('drop table if exists '+table)
  cols=['directory_id']+it.fieldnames
  db.execute('create table '+table+'('+','.join('"'+k+'" TEXT' for k in cols)+')')
  count=linked=0
  for row in it:
   match=pairs.get((norm(row.get('公司')),domain(row.get('官网'))),set())
   id=row.get('id') if row.get('id') in allids else next(iter(match)) if len(match)==1 else None
   db.execute('insert into '+table+' values('+','.join('?' for k in cols)+')',[id]+[row[k] for k in it.fieldnames])
   count+=1;linked+=int(bool(id))
  db.execute('create index join_'+table+' on '+table+'(directory_id)')
  print(table,count,linked)
db.execute('DROP TABLE IF EXISTS discovery_queue')
db.execute('create table discovery_queue(name TEXT,website TEXT UNIQUE,category TEXT,stage TEXT,founded_year INTEGER,description TEXT,source TEXT,as_of TEXT)')
data=json.load(open('.local/depth/wnp.json'))
assert data['license']=='https://creativecommons.org/licenses/by/4.0/'
rows=data['companies']
keys=Counter(domain(x['website']) for x in rows)
identities=Counter(norm(x['name']) for x in rows)
for row in rows:
 h=domain(row['website'])
 n=norm(row['name'])
 s=' '.join((row.get('one_liner') or '').split())
 u=row['worknproof_url']
 if not n or not h or keys[h]!=1 or identities[n]!=1 or n in names or h in byhost or len(n)<2:continue
 if not re.fullmatch(r'(?:[\da-z-]+\.)+[a-z]{2,}',h) or h in ['linkedin.com','github.com','youtube.com','x.com','notion.site','producthunt.com']:continue
 if not re.search(r'\b(?:AI|LLMs?|generative models?|artificial intelligence|machine learning|agentic|computer vision|deep learning|language models?)\b',re.sub(r'\b[\w-]+\.ai\b','',s,flags=re.I),re.I):continue
 if not re.fullmatch(r'https://www\.worknproof\.online/company/[\w-]+',u) or len(s)>450 or len(s)<18 or re.search(r'[@<>]|\bhttps?:|\d{7}',s+row['name']):continue
 db.execute('insert into discovery_queue values(?,?,?,?,?,?,?,?)',(row['name'],h,row['category'],row['stage'],row.get('founded_year'),s,u,row['last_verified_at'][:10]))
print('discovery_queue',db.execute('select count(*) from discovery_queue').fetchone()[0])
db.commit()
assert db.execute('pragma integrity_check').fetchone()==('ok',)
db.close()
