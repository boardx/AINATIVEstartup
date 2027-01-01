import test from 'node:test'
import assert from 'node:assert/strict'
import {trialDecision} from '../src/trial-decision.ts'
import {trialPrompt} from '../public/trial-prompts.js'
import {trialCSV} from '../public/trial.js'
import {readTrial} from '../public/trial-import.js'

const checks={
  teamwork:[
    [/发起人和同事.*邀请.*授权.*权限不变/,/organizers and coworkers.*invitation.*permission.*permissions intact/],
    [/试用团队只计一次.*真实结果.*排除样例.*试用结束.*仅接入/,/each trial team once.*real data.*Exclude demos.*trials close.*only setup/]
  ],
  setup:[
    [/首次尝试.*引导示例/,/first attempt.*guided example/],
    [/全部试用账户.*七天内.*只看过示例不算.*实付率/,/real task within seven days.*all trial accounts.*example alone does not count.*payment rate/]
  ],
  value:[
    [/谁审批.*价格不变.*交付样例/,/approves spending.*prices fixed.*sample deliverable/],
    [/全部结束.*实付账户数.*全部试用账户数.*点击/,/cohort finishes.*paying accounts.*all trial accounts.*clicks/]
  ],
  tie:[
    [/两个流失环节.*只修改这个环节/,/both drop-off points.*only that step/],
    [/全部试用账户.*实付率.*恢复原流程/,/paying accounts per trial.*both steps.*Revert/]
  ],
  full:[
    [/复用者.*新付费账户.*复用上次设置/,/repeat users.*reuse prior settings.*newly paying accounts/],
    [/七天内.*续费实付账户数.*应续费账户数.*无人到期时结果待核/,/within seven days.*accounts due.*unknown until both groups/]
  ]
}
const matches=['A','B','C'].map(name=>({name,source:'https://example.org/'+name}))
for(const en of [false,true])for(const [stage,[action,outcome]] of Object.entries(checks)){
  test(`${stage} (${en?'en':'zh'}) defines a controlled trial and leaves observations unmeasured`,()=>{
    const question=trialPrompt(stage,!en)+' PRIVATE_54321'
    const trial=trialDecision(question,en)
    assert.equal(trial.stage,stage)
    assert.deepEqual(Object.keys(trial).sort(),['decision','experiment','metric','stage'])
    assert.match(trial.experiment,en?/Week 1.*product lead.*group size.*minimum gain.*Week 2.*random half.*original flow.*same period/:/第 1 周.*产品负责人.*样本量.*最低改善.*第 2 周.*随机选一半.*只.*同期另一半沿用原流程/)
    assert.match(trial.metric,en?/(?:Pause|pause|Revert).*enough data.*meets the target/:/(?:暂停|恢复原流程).*样本不足.*达到预设改善幅度/)
    assert.match(trial.experiment,action[+en])
    assert.match(trial.metric,outcome[+en])
    const strategy={position:'Position',workflow:'Workflow',experiment:'Plan',pivot:'Stop'}
    const csv=trialCSV({status:'delivered',question,report:{strategy,trial,matches}},en)
    assert.doesNotMatch(csv,/PRIVATE_54321/)
    for(const value of [trial.decision,trial.experiment,trial.metric])assert.ok(csv.includes(value))
    const roundTrip=readTrial(csv,matches.map(m=>m.name))
    assert.equal(roundTrip.english,en)
    assert.equal(roundTrip.weeks.length,2)
    for(const week of roundTrip.weeks)for(const column of [week.control,...week.vendors]){
      assert.ok(Object.values(column).every(value=>value===null))
    }
  })
}

test('general research, edited-away stage and locale mismatch cannot invent an experiment',()=>{
  for(const en of [true,false]){
    assert.equal(trialDecision(trialPrompt('review',!en),en),undefined)
    assert.equal(trialDecision('Revised. '+trialPrompt('full',!en),en),undefined)
    assert.equal(trialDecision(trialPrompt('setup',en),en),undefined)
  }
})
