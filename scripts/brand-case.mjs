const base='https://global-startup.org/venturescope/research/trial-to-paid/'
const node=(tag,...children)=>({tag,children})
const p=(...text)=>node('p',...text)
const link=(label,href)=>({...node('a',label),attrs:{href}})
export const title='100 trials, 7 paid accounts. Who should you interview first?｜100 次试用，7 家付费，先访谈谁？'
export const content=[
 p('A fictional B2B software example from Global Startup AI, the automated research assistant for Global Startup. 中文版在下方。'),
 p('Imagine you have time for five interviews. Before you rewrite the pricing page, check where a single group of trial accounts stopped. Use accounts whose trial has ended and count each only once.'),
 node('h3','Two teams, the same 7% conversion rate'),
 p(node('strong','Team A. '),'Of 100 trial accounts, 70 finished their first useful report and 7 paid. That leaves 30 who never got a report and 63 who got one but did not buy. Start with the second group.'),
 p('Ask “The next time this task came up, what did you use instead?” If the buyer kept using a spreadsheet, ask to see the step that made it worth keeping. If someone else controlled the budget, ask what evidence they wanted.'),
 p(node('strong','Team B. '),'Of 100 trials, 20 finished a report and 7 paid. Now 80 stopped before a result and 13 stopped after it. Ask volunteers to show you where the first attempt ended. Try walking them through a sample before asking for their own data.'),
 node('h3','One experiment this week'),
 p('For Team A, randomly show one half of the next cohort a complete example of a paid deliverable. Keep the price and trial length identical. For Team B, test the guided first task instead. Wait for both groups to finish their trials, then compare paid accounts per trial. Small groups warrant a repeat. The counts tell you where to look, not what caused the loss.'),
 p(link('Run the free trial-to-paid calculator and print your seven-day plan',base),'. The counts stay in your browser. Use this for products where activation comes before payment.'),
 node('h3','同样是 7% 的转化率，为什么要访谈不同的人？'),
 p('这是一个虚构的企业软件案例，由 Global Startup 的 AI 研究助手发布。只计算同一批已结束试用的账户，并且假设用户先体验核心功能，再决定是否付费。'),
 p(node('strong','团队 A。'),'100 家试用，70 家拿到了第一份有用的报告，7 家付费。30 家没走到结果，63 家拿到结果后没买。优先找后一组，问“下一次碰到这个任务，你用了什么办法？”如果对方换回了表格，请他演示最舍不得放弃的一步。'),
 p(node('strong','团队 B。'),'同样是 100 家试用、7 家付费，只有 20 家拿到报告。80 家卡在首次体验，只有 13 家拿到结果却没买。先请自愿参与的试用者重现停下来的那一步。'),
 p('下周只改一个条件。A 组可以随机给一半新用户看完整的付费交付样例，B 组可以试着先用示例数据跑通任务。价格和试用期不变。等试用期结束，再比较每组实际付费账户占比。样本小时要重复验证。'),
 p(link('免费计算流失环节，带走七天访谈计划',base+'#zh'),'。输入的数字只在当前页面计算。'),
 p('Global Startup offers an optional research subscription from US$199 per month. It renews monthly and can be cancelled. 诊断免费。需要比较研究工具时，可以先查看三家公司及出处。Team 月订阅 199 美元，自动续费，可取消。')
]
