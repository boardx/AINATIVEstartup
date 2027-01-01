"""Refresh attributed public reference files, leaving the existing snapshot untouched."""
from pathlib import Path
import json,hashlib,subprocess,datetime,time
d=Path('.local/depth')
d.mkdir(parents=True,exist_ok=True)
sources={'yc.json':'https://yc-oss.github.io/api/companies/all.json','wnp.json':'https://www.worknproof.online/dataset.json','presspool.jsonl':'https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding/resolve/main/data/funding-announcements.jsonl','marketwatch.csv':'https://raw.githubusercontent.com/runsmlee/ai-startup-dataset/main/ai-startups.csv','india.json':'https://indiaaistartups.com/data/india-ai-startups.json','yc-open.md':'https://raw.githubusercontent.com/yc-oss/open-source-companies/main/README.md','portfolio.html':'https://a16z.com/portfolio/','SR007.html':'https://speedrun.a16z.com/companies?cohort=SR007'}
log={}
for name,url in sources.items():
 path=d/name
 if path.exists():continue
 time.sleep(1)
 tmp=path.with_suffix(path.suffix+'.part')
 r=subprocess.run(['curl','--max-time','70','--max-filesize','50000000','--proto','=https','--proto-redir','=https','-fsSL','-o',str(tmp),'-A','GlobalStartupResearch/1.0 (https://global-startup.org/)','-w','%{http_code}',url],capture_output=True)
 if r.returncode or r.stdout!=b'200':
  print(name,r.stdout,r.returncode,flush=True);continue
 b=tmp.read_bytes()
 if name.endswith(('.json','.jsonl')):
  try:json.loads(b if name.endswith('.json') else b.splitlines()[0])
  except ValueError:continue
 tmp.replace(path)
 log[name]={'url':url,'sha256':hashlib.sha256(b).hexdigest(),'date':datetime.datetime.now(datetime.timezone.utc).date().isoformat()}
 print(name,len(b),flush=True)
 f=d/'sources.json'
 f.write_text(json.dumps({**(json.loads(f.read_text()) if f.exists() else {}),**log},indent=2))

