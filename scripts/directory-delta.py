"""Prepare, replay and inspect an immutable public directory delta locally.
Usage: python3 scripts/directory-delta.py PREVIOUS.sqlite
The old snapshot is retained for rollback. No live database access.
"""
from pathlib import Path
from collections import Counter
import sqlite3, json, re, sys
assert len(sys.argv)==2
out=Path('.local/scale/delta')
out.mkdir(parents=True,exist_ok=True)

def load(path):
    db=sqlite3.connect(Path(path).resolve().as_uri()+'?mode=ro',uri=True)
    db.execute('pragma query_only=on')
    v,stats=db.execute('select version,stats from directory_meta where id=1').fetchone()
    assert re.fullmatch('gs-[0-9a-f]{14}',v) and v==json.loads(stats)['revision']
    cols=[c[1] for c in db.execute('pragma table_info(directory_profiles)') if c[1]!='version']
    assert all(re.fullmatch('[A-Za-z]+',s) for s in cols)
    rows={r[0]:r for r in db.execute('SELECT '+','.join(cols)+' FROM directory_profiles WHERE version=? ORDER BY id',(v,))}
    assert len(rows)==json.loads(stats)['total']
    return db,v,stats,cols,rows

prev,v,prior,cols,a=load(sys.argv[1])
final,w,current,fields,b=load('exports/directory.sqlite')
assert v!=w and cols==fields
removed=sorted(a.keys()-b.keys())
changed=sorted(k for k in b if b[k]!=a.get(k))
skip=sorted(set(removed+changed))
assert 0<len(skip)<3000
def literal(x):
    if x is None:return 'NULL'
    if type(x) is int:return str(x)
    assert type(x) is str and not re.search(r'[\x00\r\n]',x)
    return "'"+x.replace("'","''")+"'"
head='INSERT INTO directory_profiles(version,'+','.join(cols)+') '
end=' ON CONFLICT(version,id) DO NOTHING;'
stage=[head+f"SELECT '{w}',"+','.join(cols)+f" FROM directory_profiles WHERE version='{v}' AND id NOT IN (SELECT value FROM json_each("+literal(json.dumps(skip))+f")) AND EXISTS(SELECT 1 FROM directory_meta WHERE id=1 AND version='{v}')"+end]
batch=[]
for key in changed:
    row='('+','.join(map(literal,[w,*b[key]]))+')'
    if batch and len((','.join(batch)+row).encode())>39000:
        stage.append(head+'VALUES '+','.join(batch)+end)
        batch=[]
    batch.append(row)
if batch:stage.append(head+'VALUES '+','.join(batch)+end)
switch=Path('.local/scale/activate.sql').read_text()
assert switch.startswith('INSERT INTO directory_meta') and switch.count('HAVING ')==1 and literal(current) in switch
switch=switch.replace('HAVING ',f"HAVING EXISTS(SELECT 1 FROM directory_meta WHERE id=1 AND version='{v}') AND ")
# Verify that no public field in the staged version differs from local evidence.
mem=sqlite3.connect(':memory:')
prev.backup(mem)
for _ in range(2):
    for sql in stage:
        assert len(sql.encode())<56000
        mem.execute(sql)
    assert mem.execute('SELECT version FROM directory_meta').fetchone()==(v,)
def verify(rev,expected):
    assert expected=={r[0]:r for r in mem.execute('SELECT '+','.join(cols)+' FROM directory_profiles WHERE version=?',(rev,))}
verify(v,a)
verify(w,b)
mem.execute(switch)
assert mem.execute('SELECT version,stats FROM directory_meta').fetchone()==(w,current)
assert mem.execute('pragma integrity_check').fetchone()==('ok',)
rollback=f"UPDATE directory_meta SET version='{v}',stats="+literal(prior)+f" WHERE id=1 AND version='{w}' AND (SELECT count(*) FROM directory_profiles WHERE version='{v}')={len(a)};"
mem.execute(rollback)
assert mem.execute('SELECT version,stats FROM directory_meta').fetchone()==(v,prior)
mem.execute(switch)
assert mem.execute('SELECT version,stats FROM directory_meta').fetchone()==(w,current)
d=out/w
d.mkdir(exist_ok=True)
(d/'stage.sql').write_text('\n'.join(stage)+'\n')
for i,sql in enumerate(stage):(d/f'stage-{i}.sql').write_text(sql+'\n')
(d/'activate.sql').write_text(switch)
(d/'rollback.sql').write_text(rollback+'\n')
counts=Counter(k for key in changed if key in a for k,x,y in zip(cols,a[key],b[key]) if x!=y)
report={'previous':v,'revision':w,'previousCount':len(a),'total':len(b),'copied':len(b)-len(changed),'removed':removed,
        'changed':len(changed),'fields':dict(counts),'stages':len(stage),'comparedAllFields':True,'rollbackVerified':True}
(d/'audit.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))

