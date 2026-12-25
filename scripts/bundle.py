"""Create both deliverables from an explicit allowlist of public files."""
import csv
import sqlite3
from filecmp import cmp
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED

def collect(dirs, extra):
    files = [Path(name) for name in extra]
    for folder in dirs:
        files.extend(p for p in Path(folder).rglob('*') if p.is_file())
    for p in sorted(files):
        if p.is_symlink() or any(part.startswith('.') and part != '.gitignore' for part in p.parts):
            raise ValueError(p)
        if p.suffix not in ('.py','.js','.ts','.mjs','.mts','.json','.jsonc','.css','.svg','.html','.sql','.md','.csv','.sqlite','.txt','.png','.webp','.woff2') and p.name not in ('.gitignore','_headers','_redirects'):
            raise ValueError(p)
        yield p

with sqlite3.connect('file:exports/venturescope.sqlite?mode=ro',uri=True) as db:
    assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
    names={r[0] for r in db.execute("select name from sqlite_master where type='table'")}
    assert names=={'companies','memberships','events','company_facts','incubator_leads','incubator_reviews','suggested_peers'},names
    counts={n:db.execute('select count(*) from '+t).fetchone()[0] for n,t in [
      ('companies','companies'),('cohorts-2024-2026','memberships'),('competitors','peer_links'),('facts','company_facts'),
      ('events','events'),('incubator-reviews','incubator_reviews'),('incubator-leads','incubator_leads'),('programs','program_coverage')]}
    counts['yc-a16z']=db.execute("select count(*) from memberships where program like 'a16z %' or program='Y Combinator (YC)'").fetchone()[0]
    for file in Path('exports').glob('*.csv'):
        with file.open(encoding='utf-8-sig',newline='') as f:
            reader=csv.reader(f)
            width=len(next(reader))
            total=0
            for row in reader:
                assert len(row)==width,file
                total+=1
            assert total and total==counts.get(file.stem,total),file

# A public checkout has no internal planning documents.
planning_docs = [p for p in ('docs/business.md', 'docs/2027.csv') if Path(p).is_file()]
for name,files in [
  ('database',collect(['exports'],['docs/coverage.md','docs/discovery.md',*planning_docs])),
  ('source',collect(['data','docs','migrations','public','src','scripts','test'],['.gitignore','README.md','package.json','package-lock.json','tsconfig.json','worker-configuration.d.ts','wrangler.jsonc']))]:
    target='Global-Startup-'+name+'.zip'
    with ZipFile(target,'w',compression=ZIP_DEFLATED) as archive:
        for p in files:
            archive.write(p,p.as_posix())
    with ZipFile(target) as archive:
        assert archive.testzip() is None
        print(target,len(archive.namelist()),Path(target).stat().st_size)
    # Keep previously shared links valid without publishing a second, stale snapshot.
    legacy='VentureScope-'+name+'.zip'
    copyfile(target,legacy)
    assert cmp(target,legacy,shallow=False)
    print('Compatibility copy',legacy)
