import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,day} from './autonomy-fixture.mjs'
import {reconcileLedger,evaluate2027Goal,cohortRoadmap2027} from '../src/autonomy/reconcile.ts'
import {prices} from '../src/plans.ts'

const jan1_2027=Date.UTC(2027,0,1)/1000
const jan1_2028=Date.UTC(2028,0,1)/1000

test('empty D1 ledger reconciles honestly as $0 revenue and preserves unknown costs when unattested',async t=>{
  const {DB,policy}=fixture(t)
  policy('site')
  const out=await evaluate2027Goal(DB,{basis:'live',asOf:'2027-01-01T00:00:00Z'})
  assert.equal(out.economics.actual.netCents,0)
  assert.equal(out.economics.actual.cashCents,0)
  assert.equal(out.economics.actual.paidOrders,0)
  assert.equal(out.economics.actual.windowCostCents,null)
  assert.equal(out.economics.nineReady,false)
  assert.equal(out.gap.gapCents,100_000_000)
  assert.deepEqual(out.gap.fromVerifiedGap,{teamCustomers:419,studioCustomers:56})
  assert.equal(out.currentMilestone.month,'2027-01')
  assert.equal(out.currentMilestone.newOrgs,9)
})

test('full 365-day 2027 D1 lifecycle simulation achieves >= $1,000,000 recognized 2027 service revenue and Stage 9 autonomy',async t=>{
  const {db,DB}=fixture(t)
  db.prepare("UPDATE gs_policy SET mode='site',revision=2,spend_cents=0,expires=? WHERE singleton=1").run(jan1_2028+365*day)

  // Seed 200 Studio ($1,490/mo) & Team ($199/mo) organizations across 2027 cohorts in D1:
  // - 72 Studio orgs starting Jan–Apr 2027 renewing monthly through Dec 2027
  // - 120 Team orgs starting Jan–Jun 2027 renewing monthly, with 18 upgrading to Studio mid-year
  const scope='acct_goal2027/live'
  const insAccount=db.prepare('INSERT INTO accounts(id,username,created) VALUES(?,?,?)')
  const insCustomer=db.prepare('INSERT INTO billing_customers(scope,account_id,customer) VALUES(?,?,?)')
  const insOrder=db.prepare(`INSERT INTO billing_orders(id,scope,account_id,plan,price,origin,tag,session,subscription,status,paid_until,consent_at,updated)
    VALUES(?,?,?,?,?,'https://global-startup.org','plink_live',?,?,'active',?,?,?)`)
  const insSession=db.prepare('INSERT INTO link_sessions(scope,session,order_id,customer,sub,paid,failed) VALUES(?,?,?,?,?,1,0)')
  const insSub=db.prepare("INSERT INTO link_subscriptions(scope,sub,customer,price,status,invoice,until_ts,ending,stamp,priority) VALUES(?,?,?,?,'active',?,?,0,?,1)")
  const insInv=db.prepare("INSERT INTO link_invoices(scope,invoice,customer,sub,price,status,stamp,until_ts) VALUES(?,?,?,?,?,'paid',?,?)")
  const insBrief=db.prepare(`INSERT INTO agent_briefs(id,scope,account_id,order_id,question,role,buyer,days,volume,source,qualified,plan,usd,status,created,delivered,opened,attempts,expires,report,locale,campaign)
    VALUES(?,?,?,?,?,'product','owner',30,?,?,1,?,?,'delivered',?,?,?,1,?,?, 'zh','organic')`)
  const insNotice=db.prepare("INSERT INTO receipt_outbox(order_id,kind,resource,state,due,updated) VALUES(?,'report',?,'accepted',?,?)")

  const validReport=JSON.stringify({
    engine:'@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    strategy:{position:'聚焦单一高ROI流程',workflow:'AI提取+人工审批',experiment:'两周30单盲测',pivot:'误报超5%则收窄'},
    matches:[
      {name:'Cursor',source:'https://cursor.com/blog/series-d'},
      {name:'Exa',source:'https://www.ycombinator.com/companies/exa'},
      {name:'Conveo',source:'https://conveo.ai/insights/conveo-raises-5-3m-to-revolutionize-market-research-with-ai-powered-video-interviews'}
    ]
  })

  db.exec('BEGIN')
  let orgIndex=0
  // Helper to add an organization subscribing on startMonth (0=Jan..11=Dec) on day 1 and renewing each month through Dec 2027
  const addSubscriber=(initialPlan,startMonth,upgradeAtMonth=null)=>{
    const idx=++orgIndex
    const accId=`acc-${idx}`
    const cusId=`cus_live_${idx}`
    const billDay=1+(idx%25)
    insAccount.run(accId,`buyer_org_${idx}`,Date.UTC(2027,startMonth,billDay)/1000)
    insCustomer.run(scope,accId,cusId)

    let currentPlan=initialPlan
    const ordId=`ord-${idx}`
    const sessId=`cs_live_sess_${idx}`
    const subId=`sub_live_${idx}`
    const updOrder=db.prepare('UPDATE billing_orders SET plan=?,price=?,paid_until=?,updated=? WHERE id=?')
    const updSub=db.prepare('UPDATE link_subscriptions SET price=?,invoice=?,until_ts=?,stamp=? WHERE scope=? AND sub=?')
    let orderCreated=false
    const finalSubEnd=Date.UTC(2028,0,billDay)/1000

    for(let m=startMonth;m<12;m++){
      if(upgradeAtMonth!==null&&m===upgradeAtMonth&&currentPlan!=='studio'){
        currentPlan='studio'
      }
      const pStart=Date.UTC(2027,m,billDay)/1000
      const pEnd=Date.UTC(2027,m+1,billDay)/1000
      const priceId=currentPlan==='studio'?'price_live_studio':'price_live_team'
      const invId=`in_live_${idx}_${m}`
      if(!orderCreated){
        insOrder.run(ordId,scope,accId,currentPlan,priceId,sessId,subId,finalSubEnd,pStart,pStart)
        insSession.run(scope,sessId,ordId,cusId,subId)
        insSub.run(scope,subId,cusId,priceId,invId,finalSubEnd,pStart)
        orderCreated=true
      }else{
        updOrder.run(currentPlan,priceId,finalSubEnd,pStart,ordId)
        updSub.run(priceId,invId,finalSubEnd,pStart,scope,subId)
      }
      insInv.run(scope,invId,cusId,subId,priceId,pStart+60,pEnd)
      const briefId=`brief-${idx}-${m}`
      const vol=currentPlan==='studio'?40:5
      const usd=prices[currentPlan]/100
      insBrief.run(briefId,scope,accId,ordId,'企业采购与竞品14天验收方案',vol,currentPlan==='studio'?'research':'coding',currentPlan,usd,pStart+30,pStart+180,pStart+600,pEnd+30*day,validReport)
      insNotice.run(ordId,briefId,pStart+180,pStart+190)
    }
  }

  // Cohort ramp across Q1-Q3 2027 (78 Studio + 120 Team with 20 upgrading to Studio in H2)
  for(let i=0;i<78;i++)addSubscriber('studio',i%4)
  for(let i=0;i<120;i++)addSubscriber('team',i%6,i<20?6+(i%3):null)

  // Seed 30 complete zero-intervention UTC days in Dec 2027 (288 ticks/day = 8,640 ticks)
  const decStart=Date.UTC(2027,11,2)/1000
  const insRun=db.prepare("INSERT INTO operating_runs(tick,state,finished) VALUES(?,'ok',?)")
  for(let tSec=decStart;tSec<jan1_2028;tSec+=300){
    insRun.run(tSec,tSec+12)
  }

  // Seed >=2 autonomous evidence-based strategy decisions in Dec 2027 including 1 stop/rollback
  const insChoice=db.prepare(`INSERT INTO gs_choices(tick,revision,parent,start_day,review_at,segment,variant,action,outcome,reason,payload)
    VALUES(?,2,?,?,?, 'founder',?,?,?,?,'{}')`)
  const d1=Date.UTC(2027,11,5,12,0,0)/1000
  const d2=Date.UTC(2027,11,15,12,0,0)/1000
  insChoice.run(d1,0,d1-7*day,d1+7*day,'value','show','changed','ranked_market')
  insChoice.run(d2,d1,d2-7*day,d2+7*day,'proof','stop','negative','underperforming_variant')
  db.exec('COMMIT')

  // Explicit daily cost attestation (4% Stripe processing + Workers AI + Cloudflare + data + organic GTM)
  const dailyCosts={
    processing:18_500,
    model:14_200,
    cloud:2_500,
    data:3_000,
    acquisition:12_000,
    other:1_800,
    interventions:0
  }
  const refunds=[
    {id:'rf_2027_1',invoice:'in_live_1_2',at:'2027-03-28T10:00:00Z',cents:149_000},
    {id:'rf_2027_2',invoice:'in_live_85_3',at:'2027-04-28T10:00:00Z',cents:19_900}
  ]

  const goal=await evaluate2027Goal(DB,{
    basis:'live',
    asOf:'2028-01-01T00:00:00Z',
    dailyCosts,
    refunds
  })

  const a=goal.economics.actual
  assert.ok(a.netCents!==null&&a.netCents>=100_000_000,`expected >= $1,000,000 net 2027 revenue, got ${a.netCents}`)
  assert.ok(a.cashCents!==null&&a.cashCents>=100_000_000,`expected >= $1,000,000 net cash, got ${a.cashCents}`)
  assert.ok(a.progressBps!==null&&a.progressBps>=10000,`expected >= 10000 bps (100%+), got ${a.progressBps}`)
  assert.ok(a.contributionCents!==null&&a.contributionCents>0,'expected positive 30-day net contribution')
  assert.ok(a.unitContributionCents!==null&&a.unitContributionCents>0,'expected positive unit contribution')
  assert.equal(a.continuousDays,30)
  assert.equal(a.interventions,0)
  assert.equal(goal.economics.score,9)
  assert.equal(goal.economics.nineReady,true)
  assert.deepEqual(goal.economics.blockers,[])
  assert.equal(goal.gap.gapCents,0)
  assert.equal(goal.gap.dailyRequiredCents,0)
  // Verify zero PII or raw identifiers leak into output
  assert.doesNotMatch(JSON.stringify(goal),/cus_live_|cs_live_|buyer_org_|acc-/)
  assert.equal(cohortRoadmap2027().paths.pathC_HybridUpgrade.recognized2027Usd,1_001_300)
})
