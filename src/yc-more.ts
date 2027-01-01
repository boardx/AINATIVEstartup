import type {Sector} from './types.ts'

type YcCompany={
  id:string,externalId:string,name:string,host:string,cohort:string,year:number,profile:string,source:string,checked:string,
  summary:string,englishSummary:string,check:string,englishCheck:string
}
type YcGroup={key:string,task:string,englishTask:string,sector:Sector,companies:YcCompany[]}

// Keep the directory identity and YC enrollment separate from the product
// documentation. The questions describe tests for a buyer's own helpdesk.
export const ycMore:YcGroup[]=[{
  key:'support-tickets',task:'客服工单处理',englishTask:'customer support tickets',sector:'support',
  companies:[
    {
      id:'open',externalId:'29360',name:'Open',host:'open.cx',cohort:'W24',year:2024,
      profile:'https://www.ycombinator.com/companies/open',
      source:'https://docs.open.cx/core-concepts',checked:'2026-12-26',
      summary:'可按渠道和话题设置自动回复。客户要求转人工时，AI 停止回复，交接记录包含原因和对话历史，转到 Zendesk 时保留工单号。',
      englishSummary:'Open stops replying when a customer requests a human. Handoffs record the reason and conversation history and retain the ticket number in Zendesk.',
      check:'客户明确要求转人工后又补发一条消息，AI 能否保持静默，坐席能否在原工单号下查到交接原因和两条消息？',
      englishCheck:'A customer requests a human, then adds a detail. Does AI stay silent while the rep sees both messages and the handoff reason under the same ticket number?'
    },
    {
      id:'org-duckie-ai',externalId:'29238',name:'Duckie',host:'duckie.ai',cohort:'W24',year:2024,
      profile:'https://www.ycombinator.com/companies/duckie',
      source:'https://docs.duckie.ai/how-duckie-works',checked:'2026-12-26',
      summary:'收到 Zendesk 消息后，先检查操作限制和转人工规则，再运行工单流程。运行历史可查每一步和工具调用。',
      englishSummary:'Duckie checks restrictions and escalation rules before running a workflow on a Zendesk message. Its run history shows steps and tool calls.',
      check:'将改套餐设为必须转人工后，遇到改套餐工单时，运行记录能否证明已转交且没有调用变更工具？',
      englishCheck:'Set plan changes to require a human. When a ticket requests a new plan, does the run log show a handoff and no call to the plan change tool?'
    },
    {
      id:'org-parahelp-com',externalId:'29684',name:'Parahelp',host:'parahelp.com',cohort:'S24',year:2024,
      profile:'https://www.ycombinator.com/companies/parahelp',
      source:'https://parahelp.com/docs/faq/connect-zendesk',checked:'2026-12-26',
      summary:'Parahelp 只处理指派给其专用 Zendesk 坐席的工单。只分到小组不会触发处理，改派给人工或清空经办人即可收回工单。',
      englishSummary:'Parahelp handles tickets assigned to its dedicated Zendesk agent. A group alone does not qualify. Reassigning or clearing the assignee takes the ticket back.',
      check:'两张相同工单，一张只分到小组，一张指派给 AI。能否只处理第二张，并在改派给人工后停止回复？',
      englishCheck:'Assign one ticket to a group only and its twin to the AI agent. Does it answer only the second and stop once a human takes over?'
    }
  ]
}]
