// Editorial product references. These are outside the directory, its rankings
// and any company or financing counts. The comparison is a proposed exercise.
type Alternative={name:string,job:string,url:string,comparison:string,checked:string}
const checked='2026-12-26'
const validation:Alternative[]=[
  {name:'ValidatorAI',job:'为创业想法评分，分析客户和竞争情况。',
    url:'https://validatorai.com/',checked,
    comparison:'输入同一个想法，比较哪些假设可以通过首次客户访谈验证。'},
  {name:'DimeADozen',job:'生成带来源的创业调研报告，可分别研究多个方向。',
    url:'https://www.dimeadozen.ai/pricing',checked,
    comparison:'对照原方案与一个转型方向，逐条回查改变选择的关键依据。'},
  {name:'CustomReport',job:'为咨询团队生成带自有品牌的市场与验证报告。',
    url:'https://www.customreport.ai/pricing',checked,
    comparison:'用同一份需求准备客户简报，记录复核、改写和交付的总工时。'}
]
const tracking:Alternative={
  name:'Visualping',job:'监测竞品定价和产品页面，展示前后截图与变更摘要。',
  url:'https://visualping.io/competitive-monitoring',checked,
  comparison:'选定同一组网页，对照原文记录漏报、延迟和影响选择的变化。'
}
const research:Alternative={
  name:'ChatGPT 深度研究',job:'结合指定网站和上传文件生成附有来源的调研报告。',
  url:'https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt',checked,
  comparison:'限定相同的资料和截止日期，比较遗漏的替代方案和核查原文所需时间。'
}

// "Who competes with X?" calls for peers of X, not tools for tracking X.
const founder=/创业(?:者|团队|想法|点子|项目|公司)|创始人|初创企业|\b(?:founders?|startups?|business ideas?)\b/
const advice=/战略(?:路径|建议|调研|指导|报告|路线|分析|规划)|商业化?路径|调研报告|\b(?:strateg(?:y|ic) (?:reports?|advice|guidance|research|roadmaps?)|market research reports?)\b/
const testIdea=/(?:创业(?:想法|点子|项目|方向|创意)|商业创意|市场(?:需求)?).{0,6}(?:验证|评估|可行性)|(?:验证|评估|检验).{0,10}(?:创业(?:想法|点子|项目|方向|创意)|商业创意|市场需求)|验证市场|\b(?:(?:(?:startup |business )?idea|market|demand) validation|validat(?:e|ing) (?:\w+ ){0,3}(?:ideas?|market demand))\b/
const intelligence=/(?:竞品|竞对|竞争对手)(?:的)?(?:情报|监控|监测|跟踪|追踪|动态|变动|提醒|分析工具)|(?:跟踪|追踪|监控|监测|盯住).{0,10}(?:竞品|竞对|竞争对手)|\b(?:competitive intelligence|competitor (?:intelligence|tracking|monitoring|alerts?|analysis tools?)|(?:track|monitor)(?:ing)? (?:\w+ ){0,3}competitors?)\b/
const excluded=/不(?:做|用|想|需要|考虑|涉及|是|提供|关注|要|再|包括|跟踪|追踪|监控|监测|验证)|无[需须]|并非|排除|什么是|是什么意思|\b(?:not|no|exclude|excluding|without|except|define|what is|don't|don’t)\b/

export function decisionAlternatives(query:string):Alternative[]{
  const text=query.normalize('NFKC').toLowerCase().replace(/[-‐‑‒–—\s]+/g,' ')
    .split(/[,;。!?.]|而是|只做|\bbut\b/).filter(part=>!excluded.test(part)).join(' ')
  const ideas=testIdea.test(text)||(founder.test(text)&&advice.test(text))
  const monitor=intelligence.test(text)
  if(!ideas&&!monitor)return []
  return [...(ideas?validation:[]),...(monitor?[tracking]:[]),research].map(item=>({...item}))
}
