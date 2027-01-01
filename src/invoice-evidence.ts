import type {Sector} from './types.ts'

// The YC profile pins the directory identity. The product page describes the
// workflow. Checks are proposed buyer tests, never observations of a live run.
const checked='2026-12-26'
export const invoiceGroup={
  key:'invoice',task:'发票处理',englishTask:'invoice processing',sector:'finance' as const satisfies Sector,
  companies:[
    {
      id:'org-clerked-ai',externalId:'30886',name:'Clerked',host:'clerked.ai',cohort:'F25',year:2025,
      profile:'https://www.ycombinator.com/companies/clerked',
      source:'https://clerked.ai/accounts-payable/',checked,
      summary:'Clerked 原名 Mod AI，可读取扫描版 PDF 和电子表格，逐行核对发票、采购单和收货记录。符合所设规则的账单可自动审批。',
      englishSummary:'Clerked, formerly Mod AI, reads PDF scans and spreadsheets, matches invoice lines to orders and receipts, and offers rule-based auto-approval.',
      check:'一份 PDF 含两张发票，只有第二张开票 10 件、实收 8 件。设为零容差后，能否拆成两单并只拦下第二单？',
      englishCheck:'With zero tolerance, can it split two invoices in one PDF and hold only the second, which bills 10 units against 8 received?'
    },
    {
      // YC and the snapshot list cifrato.co. The product site at cifrato.ai
      // lists the same contact domain and separately documents purchase invoices.
      id:'yc-30243',externalId:'30243',name:'Cifrato',host:'cifrato.co',cohort:'W25',year:2025,
      profile:'https://www.ycombinator.com/companies/cifrato',
      source:'https://cifrato.ai/en/purchase-invoices',checked,
      summary:'可从哥伦比亚 DIAN 同步采购发票或通过邮件接收。信息完整的发票可选择自动上传，部分财务系统需手动导入文件。',
      englishSummary:'Cifrato takes purchase invoices from Colombia’s DIAN or email. Auto-upload for complete invoices is optional. Some systems require file import.',
      check:'直连财务系统且关闭自动上传时，改正成本中心后，能否在审批前不入账，批准后只记一笔且使用更正值？',
      englishCheck:'With auto-upload off and a direct connection, does a corrected cost centre reach the ledger exactly once and only after approval?'
    },
    {
      id:'yc-30685',externalId:'30685',name:'IronLedger.ai',host:'ironledger.ai',cohort:'S25',year:2025,
      profile:'https://www.ycombinator.com/companies/ironledger-ai',
      source:'https://www.ironledger.ai/',checked,
      summary:'YC 介绍提及邮件发票。官网说明可跨物业分摊费用，并将已编码的发票上传至物业管理系统。附件格式与发票审批权限需另验。',
      englishSummary:'YC describes emailed invoices. IronLedger lists property allocations and coded invoice uploads. Verify attachment formats and invoice approval rights.',
      check:'模拟一张发票，甲、乙两处物业分别承担 60% 和 40%。仅甲方批准时，能否从审批日志确认乙方的 40% 尚未入账？',
      englishCheck:'A test invoice allocates 60% to property A and 40% to B. If only A approves, can the audit log show that B’s 40% stayed unposted?'
    }
  ]
}
