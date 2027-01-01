import type {Sector} from './types.ts'

type SpeedrunCompany={
  id:string,name:string,host:string,cohort:string,year:number,profile:string,source:string,checked:string,
  summary:string,englishSummary:string,check:string,englishCheck:string
}
type SpeedrunGroup={key:string,task:string,englishTask:string,sector:Sector,companies:SpeedrunCompany[]}

// The Speedrun profile establishes identity and cohort. The vendor page
// supports the product description. Checks are proposed tests, never results.
export const speedrunGroups:SpeedrunGroup[]=[{
  key:'industrial-quotes',task:'工业品销售报价',englishTask:'industrial sales quoting',sector:'sales',
  companies:[
    {
      id:'org-forgepoint-ai',name:'Forgepoint',host:'forgepoint.ai',cohort:'SR005',year:2025,
      profile:'https://speedrun.a16z.com/companies/forgepoint',
      source:'https://forgepoint.ai/product',checked:'2026-12-26',
      summary:'Frank 从制造业询价资料中提取规格和数量，按企业成本模型逐项计算报价，发送前交由人工批准。',
      englishSummary:'Frank extracts specifications and quantities from manufacturing RFQs, prices each line using the shop’s cost model and routes the quote for human approval.',
      check:'审批后客户更新了图纸，能否识别受影响的行项，并在重新批准前阻止发送旧报价？',
      englishCheck:'If a drawing changes after approval, can the system flag affected lines and block the old quote until the revision is approved?'
    },
    {
      id:'org-emanate-ai',name:'Emanate',host:'emanate.ai',cohort:'SR006',year:2026,
      profile:'https://speedrun.a16z.com/companies/emanate',
      source:'https://emanate.ai/',checked:'2026-12-26',
      summary:'面向工业企业处理电话、邮件和网页表单中的询价，提取规格、核对库存并生成报价。',
      englishSummary:'For industrial sales teams, Emanate extracts specifications from calls, emailed RFQs and web forms, checks stock and generates quotes.',
      check:'若同一批库存被另一笔订单占用，发送报价前能否重新核对可用量，并标出无法按期交付的行项？',
      englishCheck:'If another order reserves the stock, can the system recheck availability and flag lines at risk of late delivery before sending a quote?'
    },
    {
      id:'org-modernindustrials-com',name:'Modern Industrials',host:'modernindustrials.com',cohort:'SR006',year:2026,
      profile:'https://speedrun.a16z.com/companies/modern-industrials',
      // The product section of the vendor announcement specifies both tasks.
      source:'https://www.modernindustrials.com/blog/modern-industrials-raises-6m',checked:'2026-12-26',
      summary:'为工业品和建材制造商及分销商定制 AI 智能体，接入现有业务系统，自动处理报价和订单录入。',
      englishSummary:'Custom AI agents connect to existing systems at industrial and building materials firms to automate quoting and order entry.',
      check:'客户只接受报价中的部分行项时，能否只录入已确认的商品和数量，并在重复导入时避免生成第二张订单？',
      englishCheck:'When a customer accepts only part of a quote, can the system enter just the approved quantities and prevent duplicate orders on a second import?'
    }
  ]
}]
