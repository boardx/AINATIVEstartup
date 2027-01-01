import {allowances,prices} from './plans.ts'

// Public editorial content only. Never read a visitor, form or database here.
export const trialGuides=['no-card-trial/','no-card-trial/zh/'] as const
const root='/venturescope/research/'
const origin='https://global-startup.org'
const source='https://www.reddit.com/r/SaaS/comments/1ykm7an/nocard_trial_lots_of_signups_very_few_paying_what/'
const paths=trialGuides.map(p=>origin+root+p)

export function trialGuide(zh:boolean){
  const t=(cn:string,en:string)=>zh?cn:en
  const canonical=paths[Number(zh)]
  const title=t('SaaS 免费试用要不要绑卡？用访客实付率做判断','Should your SaaS free trial require a credit card?')
  const description=t('注册多、付费少，先检查有多少人完成了核心任务。用一组假设数字比较免绑卡和先绑卡，找出转化率上升、实付却减少的原因。','Compare a no-card trial with a card-required trial. See how higher trial conversion can hide fewer paying customers, then plan a controlled test.')
  const action=zh?'/#briefs/trial/card':'/venturescope/buyer#trial/card'
  const cta=`<a class="cta" data-trial-start href="${action}">${t('编辑问题并免费预览','Edit the question for a free preview')} →</a>`
  const price=prices.team/100
  return `<!doctype html>
<html lang="${t('zh-CN','en')}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | Global Startup</title><meta name="description" content="${description}">
<meta property="og:type" content="article"><meta property="og:title" content="${title}">
<meta property="og:description" content="${description}"><meta property="og:url" content="${canonical}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${paths[0]}">
<link rel="alternate" hreflang="zh-Hans" href="${paths[1]}">
<link rel="alternate" hreflang="x-default" href="${paths[0]}">
<link rel="stylesheet" href="${root}theme.css"><link rel="icon" href="/venturescope/logo.svg">
</head><body>
<header><div class="wrap"><a class="brand" href="/"><img src="/venturescope/logo.svg" alt="" width="32" height="32">Global Startup</a>
<a href="${paths[Number(!zh)]}" lang="${t('en','zh-CN')}">${t('English','简体中文')}</a></div></header>
<main class="wrap trial-guide">
<section class="hero"><div class="eyebrow">${t('创业实验','Founder experiments')}<span>/</span>${t('试用转付费','Trial conversion')}</div>
<h1>${title}</h1>
<p>${t('先保留免绑卡试用，查清用户能否完成第一项真实任务。如果多数人还没得到有用的结果，优先修复这一步。评估绑卡时，把看到试用邀请却没有注册的人也算进来。','Start by keeping the no-card trial. Check whether people finish one useful task. If most never get that far, fix that step first. When testing a card requirement, include everyone who saw the offer, even those who left before signup.')}</p></section>
<section class="cg-case"><h2>${t('试用转化从 8% 升至 15%，为什么少了两位客户？','Trial conversion rose from 8% to 15%. Where did two buyers go?')}</h2>
<p class="small">${t('假设示例。两组各有 1,000 名合格访客，观察期相同且都已结束。','Illustration with fictional data. Each group has 1,000 eligible visitors and the same completed observation window.')}</p>
<table><thead><tr><th scope="col">${t('同一批访客','Funnel step')}</th><th scope="col">${t('免绑卡','No card')}</th><th scope="col">${t('先绑卡','Card first')}</th></tr></thead>
<tbody>${[[t('合格访客','Eligible visitors'),'1,000','1,000'],[t('开始试用','Trial starts'),'100','40'],[t('实际付费','Paying customers'),'8','6'],[t('试用实付率','Paid per trial'),'8%','15%'],[t('访客实付率','Paid per visitor'),'0.8%','0.6%']].map(([label,a,b])=>`<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>
<p>${t('访客实付率等于实付人数除以合格访客数。绑卡组有 6 人实付，除以 40 名试用者是 15%，除以 1,000 名访客只有 0.6%。想超过原来的 8 人，至少需要 9 人实付，即 40 名试用者中的 22.5%。这只是算术门槛，样本还不足以证明因果。','Divide paying customers by eligible visitors. Six buyers out of 40 trials is 15%, but six out of 1,000 visitors is 0.6%. Beating eight buyers takes at least nine, or 22.5% of 40 trials. That is an arithmetic threshold. These small counts cannot establish an effect.')}</p>
</section>
<section class="test"><h2>${t('先定位流失，再选一个改动','Which change should you try first?')}</h2>
<ol>
<li><b>${t('注册前就离开','People leave before signup')}</b><br>${t('请自愿参与的访客回顾最后一步。问他们当时希望看到什么，以及为什么停下。不要收集卡号或支付凭据。','Ask volunteers to replay the last step. What did they expect to see? Where did they stop? Keep card details out of interviews.')}</li>
<li><b>${t('注册了却没做完任务','Trials stall before a useful result')}</b><br>${t('选一个可核实的成果，例如第一次导出能交给客户的报告。保持价格和试用期不变，只测试更短的首次任务流程。','Choose a concrete result such as exporting a usable client report. Keep price and duration fixed and test a shorter path to that result.')}</li>
<li><b>${t('拿到结果却没付款','People get value but do not pay')}</b><br>${t('核对下次如何完成同一任务、谁能批准费用。若要测试绑卡，在注册前随机分组，只改变这一个条件，保持价格、提醒和试用期一致。','Ask how they handled the task next time and who could approve spending. If you test a card requirement, randomize before signup. Hold price, reminders and trial length constant.')}</li>
</ol>
<p>${t('预先约定每组样本量和最低改善幅度，等两组试用全部结束，单列退款。若试用实付率上升但访客实付率未提高，暂停推广。','Set group sizes and minimum improvement in advance. Wait until both trial windows close and review refunds separately. Pause rollout if paid conversions per trial rise but conversions per visitor do not.')}</p></section>
<section class="box"><div><h2>${t('为你的产品设计一次对照试验','Design a test for your own product')}</h2>
<p>${t('免费核对三种研究方法的出处，不用登录。订阅后，AI 根据保存的问题给出两周计划、停止条件和空白对照表。你负责访谈和实测。','Review three research methods and their sources without signing in. A subscriber brief adds a two-week plan for your question, stop rules and a blank worksheet. You conduct interviews and collect results.')}</p>
<p>${t('Team 每月 '+price+' 美元，限一个账户，每天最多 '+allowances.team+' 次深度分析尝试，含重试。UTC 00:00 重置，按月自动续费，可取消。','Team costs US$'+price+' per month for one account with up to '+allowances.team+' daily analysis attempts including retries. Resets at 00:00 UTC. Renews monthly until cancelled.')}</p></div>${cta}</section>
<p class="small">${t('问题来自一位创始人对免绑卡试用的','The question was raised in a')} <a href="${source}" target="_blank" rel="noopener noreferrer">${t('公开讨论','public founder discussion')}</a>${t('。上表为独立演算，未使用该团队的经营数据。',' about no-card trials. The figures above are illustrative and independent of that business.')}</p>
<div class="related"><a href="${root}trial-to-paid/${zh?'#zh':''}">${t('用现有试用数据诊断激活和付费流失','Diagnose activation and payment drop-off')} →</a>
<a href="${root}competitor-pricing/">${t('按相同用量比较竞品价格（英文）','Compare competitor prices at equal usage')} →</a></div>
</main><footer class="wrap"><span>Global Startup</span><a href="${root}">${t('更多研究','Research library')}</a></footer></body></html>`
}
