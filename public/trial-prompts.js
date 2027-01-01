// Public prompts only. Neither the counts nor free text travel in the link.
export const firstUsersExample='我们是 AI 客服创业团队，试用多、付费少。想通过用户研究和用户画像找到首批用户和切入场景。下周只能访谈十人，先找店主还是售后主管，如何用付费试点验证？'
const questions={
  card:[
    'Our trial gets signups but few paying accounts. Which user segments should our product team interview about their use case before requiring a card? Compare simulations, interviews and behavior logs. How should we check activation and paid conversion across everyone offered a trial, including people who skip signup?',
    '免绑卡试用有注册，实付很少。产品团队应如何按使用场景做用户分群，先访谈谁，再决定是否要求绑卡？对比模拟、真人访谈和行为记录，怎样把未注册的人也计入分母，验证激活和实付的变化？'
  ],
  review:[
    'Which user segments should our product team interview about their trial use case? Compare simulations, interviews and behavior logs to distinguish activation problems from payment barriers and design a fair test.',
    '产品团队怎样按试用场景做用户分群，先访谈谁？对比模拟、真人访谈和行为记录，如何区分激活问题和付款障碍，设计可对照的验证方案？'
  ],
  teamwork:[
    'Team trials require a coworker to join. Which user segments should our product team interview about their use case, organizers or invited coworkers? Compare simulations, interviews and behavior logs. How can we separate invitation, permission and activation barriers and measure subsequent payment?',
    '团队试用需要同事先接入。产品团队怎样按使用场景做用户分群，先访谈发起人还是受邀同事？对比模拟、真人访谈和行为记录。如何判断卡在邀请、权限还是首次用结果做决定，验证对激活和实付的影响？'
  ],
  setup:[
    'More trial users stopped before activation. Which user segments should our product team interview about their first use case? Compare simulations, interviews and behavior logs. How can we test whether a guided example improves activation and subsequent payment?',
    '试用用户更多在首次激活前离开。产品团队怎样按使用场景做用户分群，先访谈谁？对比模拟、真人访谈和行为记录，怎样验证引导示例能提高首次任务完成率和后续实付率？'
  ],
  value:[
    'More trial users activated but stopped before paying. Which user segments should our product team interview about their use case and spending approval? Compare simulations, interviews and behavior logs. How can we test a sample deliverable at the same price against actual payments?',
    '更多试用用户已激活但未付款。产品团队如何按使用场景做用户分群，访谈未付费和已付费用户，查清替代办法与审批障碍？对比模拟、真人访谈和行为记录，如何保持价格不变，验证交付样例对实付率的影响？'
  ],
  tie:[
    'Our trial lost equal numbers before activation and before payment. Which user segments should our product team interview about each use case? Compare simulations, interviews and behavior logs. How can we isolate one blocker and measure its effect on paid conversion?',
    '试用激活前和激活后到付款前的流失人数相同。产品团队如何按使用场景做用户分群，分别访谈两组？对比模拟、真人访谈和行为记录，怎样只改一个环节，检验对实付率的影响？'
  ],
  full:[
    'All trial users paid. Which user segments should our product team interview about their next use case? Compare simulations, interviews and behavior logs. How can we check repeat use and verify actual renewals when due?',
    '这批试用用户全部付费。产品团队如何按复用场景做用户分群，先访谈谁？对比模拟、真人访谈和行为记录，怎样跟踪再次使用并在到期时核实真实续费？'
  ]
}
export function trialPrompt(stage,zh){
  return Object.hasOwn(questions,stage)?questions[stage][zh?1:0]:''
}

// A daily usage hint is independent of the private counts in the calculator.
export function trialDraft(fragment,zh){
  const path=zh?'#briefs/trial/':'#trial/'
  if(!fragment.startsWith(path))return null
  const m=/^([a-z]+)(?:\/v([1-9]\d{0,2}))?$/.exec(fragment.slice(path.length))
  const question=m?trialPrompt(m[1],zh):''
  const volume=Number(m?.[2]??1)
  return question&&volume<=240?{question,volume}:null
}
