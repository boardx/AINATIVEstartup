import type {speedrunGroups} from './speedrun-evidence.ts'

type Group=(typeof speedrunGroups)[number]
type Company=Group['companies'][number]&{year:number}
const checked='2026-12-26'

// Year is the Speedrun residency year. Each product reference supports a
// specific workflow. Keep proposed checks separate from vendor statements.
export const speedrunMore:(Omit<Group,'companies'>&{companies:Company[]})[]=[
  {
    key:'user-simulation',task:'上线前用户行为模拟',englishTask:'pre-launch user behavior simulation',sector:'research',
    companies:[
      {
        id:'org-runrehearsals-com',name:'Rehearsals',host:'runrehearsals.com',cohort:'SR004',year:2025,
        profile:'https://speedrun.a16z.com/companies/rehearsals',
        source:'https://www.runrehearsals.com/product',checked,
        summary:'可上传设计稿或截图，模拟用户对新界面和购买流程的反应，找出上线前值得检查的困惑或犹豫点。',
        englishSummary:'Rehearsals uses designs or screenshots to simulate where people may hesitate or get confused in a new screen or purchase flow before launch.',
        check:'把同一结账页的两个版本打乱顺序，能否定位让人犹豫的具体控件，再用真人访谈核对预测？',
        englishCheck:'With two checkout designs in random order, can it pinpoint the control causing hesitation so you can compare predictions with user interviews?'
      },
      {
        id:'org-primitivelabs-ai',name:'Primitive Labs',host:'primitivelabs.ai',cohort:'SR007',year:2026,
        profile:'https://speedrun.a16z.com/companies/primitive-labs',
        source:'https://primitivelabs.ai/instinct',checked,
        summary:'Instinct 依据客户研究和行为数据校准智能体，模拟不同群体在网页或移动应用中的操作路径，并支持回放以分析流失风险。',
        englishSummary:'Instinct uses customer research and behavioral data to simulate web or mobile journeys by segment. Teams can replay the steps to assess drop-off risk.',
        check:'同一流程中，新用户与回访者在不同步骤退出，能否分组回放并指出两组各自的退出位置？',
        englishCheck:'If new and returning visitors abandon the same flow at different steps, can you replay each segment and locate both exit points?'
      },
      {
        id:'org-trytenera-ai',name:'Tenera',host:'trytenera.ai',cohort:'SR007',year:2026,
        profile:'https://speedrun.a16z.com/companies/tenera',
        source:'https://trytenera.ai/',checked,
        summary:'Tenera 用历史用户行为训练 Biv 模型，另取未参与训练的数据验证预测，比较不同产品方案上线前的模拟结果。',
        englishSummary:'Tenera trains Biv on historical user activity, validates predictions on held-out data and compares simulated responses to product changes before launch.',
        check:'留出一次已经结束的定价页实验，能否在揭晓结果前分别预测两个版本的结账启动率，再逐一核算误差？',
        englishCheck:'Hold back a completed pricing-page test. Can Biv predict checkout starts for both versions before you reveal the results and measure each error?'
      }
    ]
  },
  {
    key:'knowledge-retrieval',task:'从内部资料查找有出处的答案',
    englishTask:'finding sourced answers in internal documents',sector:'operations',
    companies:[
      {
        id:'org-sentra-app',name:'Sentra',host:'sentra.app',cohort:'SR006',year:2026,
        profile:'https://speedrun.a16z.com/companies/sentra',
        source:'https://www.sentra.app/',checked,
        summary:'Sentra 汇集会议、消息和文档，在查询时核对原系统的访问权限。官网示例展示了关联多个来源的回答。',
        englishSummary:'Sentra brings meetings, messages and documents together and checks access on each query. Its example links an answer to multiple sources.',
        check:'撤回某份文档的阅读权限后再问同一问题，回答和引用能否都排除该文档，同时保留仍可访问的来源？',
        englishCheck:'After access to a file is revoked, does repeating the question exclude that file from both answer and citations while retaining permitted sources?'
      },
      {
        id:'org-verra-com',name:'Verra',host:'verra.com',cohort:'SR006',year:2026,
        profile:'https://speedrun.a16z.com/companies/verra',
        source:'https://verra.com/blog-every-document.html',checked,
        summary:'Verra 在指定知识库或文件夹内逐份核对资料，把答案与来源文档关联，并列出未能读取的文档和原因。',
        englishSummary:'Verra reviews documents in an attached folder or knowledge base, links answers to their source files and reports unreadable files and reasons.',
        check:'把重复提及同一客户的提案和一份不可读文件放在一起，能否按文档去重计数，并单独标出未读文件？',
        englishCheck:'If one proposal mentions a client repeatedly and another file is unreadable, can it count the proposal once and list the unreadable file separately?'
      },
      {
        id:'org-getkanu-com',name:'Kanu AI',host:'getkanu.com',cohort:'SR005',year:2025,
        profile:'https://speedrun.a16z.com/companies/kanu-ai',
        source:'https://www.getkanu.com/workflows/rfp-responder',checked,
        summary:'RFP Responder 从既往提案和内部文档查找答案，按投标模板起草带有来源链接的回复，将无法回答的问题留给团队补充。',
        englishSummary:'Kanu’s RFP Responder finds answers in past proposals and internal documents, drafts replies with source links and flags unanswered questions for review.',
        check:'投标问卷新增一项旧提案中没有的要求时，能否将该项留给人工补充，并让其余答案逐项回到原文？',
        englishCheck:'When a new RFP asks about a requirement missing from past proposals, can the draft flag that gap and link each supported answer to its source?'
      }
    ]
  }
]
