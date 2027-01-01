export type Trend={
  id:string,title:string,publisher:string,date:string,url:string,
  observation:string,scenario:string,implication:string,watch:string,sectors:string[]
}

// Dates identify the cited publication or specification, not a price or availability check.
export const founderTrends:Trend[]=[
  {
    id:'agent-discovery',title:'进入工具目录能带来有效使用吗',publisher:'Model Context Protocol',date:'2025-09-08',
    url:'https://blog.modelcontextprotocol.io/posts/2025-09-08-mcp-registry-preview/',
    observation:'MCP 项目发布 Registry 预览版，提供公开 MCP 服务器目录和供客户端检索的接口。',
    scenario:'未来 12–24 个月，若更多工具入口接入公开目录，用户找到服务的成本会下降，完成第一次任务仍可能卡在配置或权限。',
    implication:'若产品适合提供 MCP 服务器，比较从目录和项目文档进入的两组试用。用同一任务测试授权、首次完成和一周后复用。',
    watch:'按入口统计首次任务成功率、七天复用率和支持工时。若目录只增加安装，没有带来复用，先修复上手流程。',
    sectors:['infra','coding','sales','other']
  },
  {
    id:'voice-translation',title:'跨语言通话先试哪一步',publisher:'OpenAI',date:'2026-05-07',
    url:'https://openai.com/index/advancing-voice-intelligence-with-new-models-in-the-api/',
    observation:'OpenAI 发布 GPT-Realtime-Translate 时列出 70 多种输入语言和 13 种输出语言。',
    scenario:'未来 12–24 个月，若目标语种支持双向翻译，跨境客服团队可能愿意先用它分流来电。',
    implication:'选一对语种，用获准使用的脱敏录音测试来电分类。遇到订单号、金额或改约请求，先转人工核对。',
    watch:'分语种记录错分率、转人工后的重复解释时间。若总处理时间变长，先只给坐席显示译文。',
    sectors:['voice','support','sales','education']
  },
  {
    id:'on-device',title:'断网时能否完成现场记录',publisher:'Google',date:'2026-04-02',
    url:'https://blog.google/innovation-and-ai/technology/developers-tools/gemma-4/',
    observation:'Google 介绍了面向移动设备的 Gemma 4 E2B 和 E4B。两款都支持图像和音频输入，可在设备上离线运行。',
    scenario:'未来 12–24 个月，若客户现有手机能在断网时处理照片和口述，现场记录可能成为独立的付费功能。',
    implication:'在客户常用的低配手机上开飞行模式，把一张照片和一段口述整理成记录草稿。请一线人员和原有填表方式对比。',
    watch:'比较每份记录的完成时间、漏填字段数和耗电量。若现场仍要重录，先只提供离线采集。',
    sectors:['operations','health','creative','voice','education','infra']
  },
  {
    id:'work-trials',title:'试点漏掉了哪些任务',publisher:'METR',date:'2026-02-24',
    url:'https://metr.org/blog/2026-02-24-uplift-update/',
    observation:'METR 在开发者实验更新中报告，部分参与者因不愿在禁用 AI 时做某些任务而未提交这些任务，限制了对提速幅度的估计。',
    scenario:'未来 12–24 个月，若买家要求证明整支团队节省了多少时间，自选案例的结果可能难以支持续约。',
    implication:'试点前先登记连续一周进入团队的任务，按难度分组比较新旧流程。记录跳过、放弃和返工的任务及原因。',
    watch:'核对各组纳入率和每件验收通过的总工时。若收益只出现在自选任务中，缩小报价适用范围。',
    sectors:['coding','research','legal','creative','operations']
  },
  {
    id:'tool-interop',title:'第二套客户系统要接多久',publisher:'Model Context Protocol',date:'2026-07-28',
    url:'https://modelcontextprotocol.io/specification/2026-07-28/server/tools',
    observation:'MCP 工具规范定义了列出和调用工具的请求，并建议保留人工否决调用的能力。规范没有规定统一的交互界面。',
    scenario:'未来 12–24 个月，若客户系统支持同一套工具调用协议，接入成本可能更多取决于字段差异和权限配置。',
    implication:'在两套测试系统里用同一个助手查找记录、生成修改草稿。分别测试只读账号、人工拒绝和重复提交，核对最终记录。',
    watch:'记录第二次接入的工时和定制字段数。若拒绝后仍能写入，停止写入试点，保留只读查询。',
    sectors:['infra','coding','operations','support','sales','finance','legal','research']
  },
  {
    id:'repeatability',title:'一次成功能否稳定复现',publisher:'Anthropic',date:'2026-01-09',
    url:'https://www.anthropic.com/research/demystifying-evals-for-ai-agents',
    observation:'Anthropic 的智能体评估指南区分了两种成功概率，一种是多次尝试中至少一次成功，另一种是每次都成功。',
    scenario:'未来 12–24 个月，若客户把更多重复任务交给助手，偶尔成功的演示可能很难换来正式采购。',
    implication:'和买家约定验收标准，选一批未用于调试的任务。每次重置测试环境，每题独立做三次，检查最终结果和意外改动。',
    watch:'分别统计至少一次通过和三次全通过的任务占比。若两者差距扩大，保留人工复核并优先排查反复失败的步骤。',
    sectors:['all']
  },
  {
    id:'small-model-cost',title:'小模型能否降低每件交付成本',publisher:'OpenAI',date:'2026-03-17',
    url:'https://openai.com/index/introducing-gpt-5-4-mini-and-nano/',
    observation:'GPT-5.4 nano 发布时的接口报价为每百万输入 token 0.20 美元，每百万输出 token 1.25 美元。',
    scenario:'未来 12–24 个月，若小模型能稳定完成常规步骤，团队或可把较贵的模型留给疑难任务。',
    implication:'用同一批脱敏任务对比两种方案，一组全程用大模型，另一组用小模型处理常规任务，疑难件再升级。按相同标准验收。',
    watch:'用含失败、重试和人审的总成本除以通过验收的件数。若单位成本未降或漏检率上升，暂缓切换。',
    sectors:['all']
  }
]
