// Anchor the worksheet in the user's stated decision. If an edit removes
// the stage, leave the plain research brief alone. Never infer cohort counts.
export function trialDecision(question:string,en:boolean){
  const q=question.normalize('NFKC').trim()
  const text=(cn:string,us:string)=>en?us:cn
  const starts=(cn:string,us:string)=>q.toLowerCase().startsWith(text(cn,us).normalize('NFKC').toLowerCase())
  // Week 2 starts enrollment. A two-week review cannot establish an outcome
  // for a trial or a renewal whose observation window has not closed.
  const plan=(first:string,second:string)=>text(
    `第 1 周，产品负责人${first}。先约定每组样本量和最低改善幅度。第 2 周，${second}。同期另一半沿用原流程。`,
    `Week 1. The product lead should ${first}. Agree on group size and minimum gain. Week 2. ${second}. The other half use the original flow during the same period.`)
  const review=(measure:string)=>measure+text(
    '样本不足先不下结论，达到预设改善幅度再考虑扩大。',
    'Wait for enough data. Only consider expanding if the gain meets the target.')
  if(starts('免绑卡试用有注册，实付很少。','Our trial gets signups but few paying accounts.'))return {
    stage:'card',
    decision:text('先按看到试用邀请的合格访客计算实付率。若多数人没完成核心任务，先查首次使用的障碍。','Measure paid conversion across all eligible visitors offered a trial. If most trials stall before a useful result, investigate setup first.'),
    experiment:plan(
      text('分别请愿意参与的未注册者、试用者和付费者回顾最后一步。若问题在首次使用，先修引导，再单独评估绑卡','ask volunteers who skipped signup, started a trial or paid to replay their last step. Address setup problems separately before testing a card requirement'),
      text('若具备测试条件，在注册前随机选一半合格访客，只改变绑卡要求，保持价格、试用期和提醒一致','If a comparison is feasible, assign a random half of eligible visitors before signup to a card requirement. Keep price, duration and reminders fixed')),
    metric:review(text('等两组观察期都结束，用各组实付人数除以全部分组访客，包含未注册者，每人一次。退款单列。若试用转化率上升但访客实付率未提高，暂停扩大。','After equal windows close, divide payers by all assigned visitors in each group, including non-signups, once per person. Review refunds separately. Pause if trial conversion rises but visitor conversion does not.'))
  }
  if(starts('团队试用需要同事先接入。','Team trials require a coworker to join.'))return {
    stage:'teamwork',
    decision:text('先核对邀请和授权是否完成，再看负责人是否用真实结果做过决定。','Check invitations and access first. Then verify whether the organizer made a decision using a real result.'),
    experiment:plan(
      text('分别请自愿参与的发起人和同事演示最后一步，从邀请、授权和首次使用中找出最早的障碍','ask willing organizers and coworkers separately to replay their last step. Locate the first barrier in invitation, permission or use'),
      text('随机选一半新试用团队，只改这一步的提示，保持权限不变','For a random half of new trial teams, change only the instructions for that step. Leave permissions intact')),
    metric:review(text('每个试用团队只计一次，比较各组七天内用真实结果做决策的团队占比，排除样例操作。试用结束后再核对实付率。若仅接入增加或实付率下降，暂停扩大。','Count each trial team once. Compare the share making a decision from real data within seven days. Exclude demos. Check payment rates once trials close. Pause if only setup improves or payment rates fall.'))
  }
  if(starts('试用用户更多在首次激活前离开。','More trial users stopped before activation.'))return {
    stage:'setup',
    decision:text('先验证用户能否完成第一项有用的任务。','Test whether new users can complete their first useful task.'),
    experiment:plan(
      text('请卡住的用户演示首次尝试，找已激活者对照，写下首次真实任务的完成标准','ask stalled users to replay their first attempt. Compare successful attempts if available and define a completed real task'),
      text('随机选一半新试用账户，只增加一个引导示例','Add only a guided example for a random half of new trial accounts')),
    metric:review(text('分母为各组全部试用账户，分子为七天内首次完成真实任务的账户。只看过示例不算完成。试用结束后对比实付率，若下降则暂停。','Divide accounts completing a real task within seven days by all trial accounts in each group. Viewing the example alone does not count. Pause if the payment rate falls at trial close.'))
  }
  if(starts('更多试用用户已激活但未付款。','More trial users activated but stopped before paying.'))return {
    stage:'value',
    decision:text('先区分交付价值不清和付款审批受阻。','Distinguish unclear value from a blocked purchasing decision.'),
    experiment:plan(
      text('先问已激活却未付款的人下次用了什么、谁审批支出，有付费用户时再对照','ask activated nonbuyers what they used next and who approves spending. Compare with buyers if available'),
      text('保持价格不变，随机选一半新试用账户，只增加一份完整交付样例','Keep prices fixed. Show a complete sample deliverable as the only change to a random half of new trial accounts')),
    metric:review(text('等同批试用全部结束，再用各组实付账户数除以该组全部试用账户数。若只有点击增加，暂停扩大并复核审批流程。','Once the cohort finishes, divide paying accounts by all trial accounts in each group. If only clicks improve, pause and check spending approvals.'))
  }
  if(starts('试用激活前和激活后到付款前的流失人数相同。','Our trial lost equal numbers before activation and before payment.'))return {
    stage:'tie',
    decision:text('两个环节损失相同，先找反复出现且能复现的障碍。','With equal losses, prioritize a recurring obstacle you can reproduce.'),
    experiment:plan(
      text('从两个流失环节各找相同人数复盘操作，选一个反复出现且能复现的障碍','replay attempts with equal numbers from both drop-off points. Pick one recurring obstacle you can reproduce'),
      text('随机选一半新试用账户，只修改这个环节','Change only that step for a random half of new trial accounts')),
    metric:review(text('等同批试用全部结束，按各组全部试用账户比较实付率，并分别记录两个环节的流失数。若只把流失推迟到下一步，恢复原流程。','Once all trials close, compare paying accounts per trial in each group. Count losses at both steps. Revert if losses simply move to the next step.'))
  }
  if(starts('这批试用用户全部付费。','All trial users paid.'))return {
    stage:'full',
    decision:text('优先验证持续使用和到期续费。','Check repeat use and renewal after the initial payment.'),
    experiment:plan(
      text('请近期付费者复盘上次何时又遇到同一任务，对比复用者与未复用者','ask recent payers when the task last recurred. Compare repeat users with those who stopped'),
      text('随机选一半新付费账户，只增加一个复用上次设置的入口','Add only a shortcut to reuse prior settings for a random half of newly paying accounts')),
    metric:review(text('按各组新付费账户比较七天内再次完成任务的比例。各组续费实付账户数除以应续费账户数，无人到期时结果待核。若续费率下降，暂停扩大。','Compare the share of new payers repeating the task within seven days. Divide accounts with a paid renewal by accounts due in each group. The difference stays unknown until both groups have accounts due. Pause if renewal falls.'))
  }
}
