"""Create both deliverables from an explicit allowlist of public files."""
import csv
import json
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
        if p.as_posix()=='data/scale/hn-tech.ndjson':
            continue
        if p.is_symlink() or any(part.startswith('.') and part != '.gitignore' for part in p.parts):
            raise ValueError(p)
        if p.suffix not in ('.py','.js','.ts','.mjs','.mts','.json','.jsonc','.ndjson','.css','.svg','.html','.sql','.md','.csv','.sqlite','.txt','.png','.webp','.woff2') and p.name not in ('.gitignore','_headers','_redirects'):
            raise ValueError(p)
        yield p

with sqlite3.connect('file:exports/venturescope.sqlite?mode=ro',uri=True) as db:
    assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
    names={r[0] for r in db.execute("select name from sqlite_master where type='table'")}
    assert names=={'companies','memberships','events','company_facts','incubator_leads','incubator_reviews','suggested_peers'},names
    counts={n:db.execute('select count(*) from '+t).fetchone()[0] for n,t in [
      ('companies','companies'),('cohorts-2024-2026','memberships'),('competitors','peer_links'),('facts','company_facts'),
      ('events','events'),('incubator-reviews','incubator_reviews'),('incubator-leads','incubator_leads'),('programs','program_coverage')]}
    counts['yc-a16z-core']=db.execute("select count(*) from memberships where program like 'a16z %' or program='Y Combinator (YC)'").fetchone()[0]
with sqlite3.connect('file:exports/directory.sqlite?mode=ro',uri=True) as db:
    assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
    assert {row[0] for row in db.execute("SELECT name FROM sqlite_schema WHERE type='table'")}=={'directory_profiles','directory_meta'}
    stats=json.loads(Path('exports/directory-stats.json').read_text())
    assert json.loads(db.execute("SELECT stats FROM directory_meta WHERE id=1").fetchone()[0])==stats
    assert db.execute('SELECT count(*),count(distinct id),count(distinct slug),sum(ai) FROM directory_profiles').fetchone()==(stats['total'],stats['total'],counts['companies'],stats['ai'])
    counts['directory']=stats['total']
    counts['yc-a16z'],counts['directory-yc-a16z']=db.execute("SELECT count(distinct id),count(*) FROM directory_evidence WHERE kind IN ('yc','portfolio','speedrun','txo')").fetchone()
    counts['yc-a16z-ai-2024-2026']=db.execute("SELECT count(distinct id) FROM directory_evidence WHERE ai=1 AND year BETWEEN 2024 AND 2026 AND kind IN ('yc','speedrun','txo')").fetchone()[0]
    counts['directory-financing']=db.execute("SELECT count(*) FROM directory_evidence WHERE kind='sec' OR reportedText IS NOT NULL OR historicalBand IS NOT NULL").fetchone()[0]
    assert all(Path('exports',name+'.csv').exists() for name in counts)
    # Cloud and evidence releases have their own revision, cadence and archives.
    # Never pick up a stale export or arbitrary SQLite/CSV files in this directory.
    public_csv=set(counts)|{'coverage','gaps','reviewed-products','reviewed-profiles'}
    for name in sorted(public_csv):
        file=Path('exports',name+'.csv')
        with file.open(encoding='utf-8-sig',newline='') as f:
            reader=csv.reader(f)
            header=next(reader)
            width=len(header)
            total=0
            for row in reader:
                assert len(row)==width,file
                if name.startswith('reviewed-'):
                    assert row[header.index('revision')]==stats['revision'],file
                total+=1
            assert total and total==counts.get(file.stem,total),file

# The data archive contains only the two reviewed databases and their public documentation.
for name,files in [
  ('database',collect([],['exports/'+n+'.csv' for n in public_csv]+[
      'exports/venturescope.sqlite','exports/directory.sqlite','exports/directory-notice.txt','exports/directory-stats.json',
      'docs/directory.md','docs/coverage.md','docs/discovery.md'])),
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
