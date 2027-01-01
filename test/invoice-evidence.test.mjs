import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {invoiceGroup} from '../src/invoice-evidence.ts'

// Offline cross-checks against the imported YC records and published snapshot.
// The public documents were read separately on the review date in the staff note.
const reviews=[
  ['org-clerked-ai','30886','Clerked','F25','clerked.ai','https://clerked.ai/accounts-payable/'],
  ['yc-30243','30243','Cifrato','W25','cifrato.co','https://cifrato.ai/en/purchase-invoices'],
  ['yc-30685','30685','IronLedger.ai','S25','ironledger.ai','https://www.ironledger.ai/']
]
const {companies}=invoiceGroup

test('invoice evidence retains the reviewed YC identities, including the former name and Cifrato’s two domains',()=>{
  const raw=readFileSync(new URL('../data/scale/yc.ndjson',import.meta.url),'utf8')
    .trim().split('\n').map(line=>JSON.parse(line))
  assert.deepEqual([invoiceGroup.key,invoiceGroup.task,invoiceGroup.englishTask,invoiceGroup.sector],
    ['invoice','发票处理','invoice processing','finance'])
  assert.equal(companies.length,reviews.length)
  for(const [i,c] of companies.entries()){
    const [id,externalId,name,batch,host,source]=reviews[i]
    const records=raw.filter(row=>row.id===externalId)
    assert.equal(records.length,1,id)
    const [record]=records
    assert.deepEqual([record.name,record.batch,record.year,record.status,record.ai,record.domain],
      [name,batch,2025,'Active',true,host])
    assert.deepEqual([c.id,c.name,c.cohort,c.host,c.profile,c.source,c.checked],
      [id,name,batch,host,record.source,source,'2026-12-26'])
    assert.match(c.profile,/^https:\/\/www\.ycombinator\.com\/companies\/[a-z0-9-]+$/)
    assert.equal(new URL(c.source).hostname.replace(/^www\./,''),name==='Cifrato'?'cifrato.ai':host)
    if(name==='Clerked')assert.ok(record.formerNames.includes('Mod AI'))
  }
})

test('the bilingual summaries distinguish invoice data, approval choices and unverified controls',()=>{
  const [clerked,cifrato,iron]=companies
  for(const field of ['summary','englishSummary','check','englishCheck']){
    assert.equal(new Set(companies.map(c=>c[field])).size,3)
    for(const c of companies){
      const text=c[field]
      assert.ok(text.length<=160,c.name+' '+field)
      assert.doesNotMatch(text,/https?:|[<>\x00-\x1f]|保证|实测通过|guaranteed|tested successfully/i)
      if(field.startsWith('english'))assert.doesNotMatch(text,/\p{Script=Han}/u)
      else assert.match(text,/\p{Script=Han}/u)
    }
  }
  for(const c of companies){
    assert.match(c.check,/？$/)
    assert.match(c.englishCheck,/\?$/)
    assert.doesNotMatch(c.summary+c.englishSummary,/[%$]|准确率|自动付款|automatic payments|accuracy/i)
  }
  assert.match(clerked.summary,/Mod AI.*PDF.*采购单.*收货.*规则.*审批/)
  assert.match(clerked.englishSummary,/Mod AI.*PDF.*orders.*receipts.*rule-based auto-approval/)
  assert.match(clerked.check,/10 件.*8 件.*零容差.*第二单/)
  assert.match(clerked.englishCheck,/zero tolerance.*second.*10 units.*8 received/)
  assert.match(cifrato.summary,/DIAN.*邮件.*可选择自动上传.*手动导入/)
  assert.match(cifrato.englishSummary,/DIAN.*email.*optional.*file import/)
  assert.match(cifrato.check,/关闭自动上传.*成本中心.*批准后只记一笔/)
  assert.match(cifrato.englishCheck,/auto-upload off.*cost centre.*once.*after approval/)
  assert.match(iron.summary,/邮件发票.*跨物业.*附件格式.*审批权限需另验/)
  assert.match(iron.englishSummary,/emailed invoices.*property.*Verify attachment formats.*approval rights/)
  assert.match(iron.check,/60%.*40%.*审批日志.*尚未入账/)
  assert.match(iron.englishCheck,/60%.*40%.*audit log.*unposted/)
})

const snapshot=new URL('../exports/directory.sqlite',import.meta.url)
test('each source matches one active public ID, host and YC enrollment in the current SQLite release',{
  skip:!existsSync(snapshot)&&process.env.GS_MATCH_SNAPSHOT!=='1'?'Run npm run snapshot to include the public release':false
},t=>{
  const db=new DatabaseSync(snapshot,{readOnly:true})
  t.after(()=>db.close())
  const select=db.prepare(`SELECT p.id,p.name,p.website_host,p.ai,p.status,p.aiBasis,p.links,p.summary FROM directory_profiles p
    JOIN directory_meta m ON m.version=p.version AND m.id=1 AND m.version=json_extract(m.stats,'$.revision')
    WHERE p.id=? OR p.website_host=?`)
  for(const [i,c] of companies.entries()){
    const rows=select.all(c.id,c.host)
    assert.equal(rows.length,1,c.id)
    const [row]=rows
    assert.deepEqual([row.id,row.name,row.website_host,row.ai,row.status],[c.id,c.name,c.host,1,'Active'])
    assert.match(row.aiBasis,/YC · (?:tag:AI|product-keyword)/)
    assert.match(row.summary,/发票/)
    const links=JSON.parse(row.links).filter(link=>link.kind==='yc')
    assert.deepEqual(links.map(l=>[l.externalId,l.batch,l.year,l.source]),[[reviews[i][1],c.cohort,2025,c.profile]])
  }
})
