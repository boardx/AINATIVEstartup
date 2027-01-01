import type {Sector} from './types.ts'
import {audienceIdea,audienceBook} from './audience.ts'

export type FounderPlaybook={
  job:string,deliverable:string,input:string,ai:string,approval:string,feedback:string,
  partner:string,asset:string,metric:string,counter:string,costUnit:string
}

// A pilot to test, not a statement about a named vendor or a customer's results.
const sectors={
  coding:{
    job:'把需求拆成可验收的代码改动',deliverable:'附测试步骤的补丁草稿',input:'脱敏需求、相关接口和现有测试',
    ai:'定位受影响的接口，起草最小改动和验证步骤',approval:'维护者确认测试通过后才能合并',feedback:'把被退回的补丁转成回归用例',
    partner:'开发工具集成商',asset:'按接口归类的失败用例库',metric:'每个补丁的复核分钟数',counter:'合并后回滚次数',costUnit:'每个通过验收的补丁'
  },
  legal:{
    job:'比对合同与公司条款范本',deliverable:'附原文页码的条款偏差表',input:'脱敏合同、获批范本与例外规则',
    ai:'逐条对照范本，标出遗漏、差异和原文位置',approval:'法务确认修订意见后才能对外发送',feedback:'按条款记录法务改判理由',
    partner:'合同管理系统集成商',asset:'按条款类型整理的偏差案例库',metric:'每份合同初审分钟数',counter:'复核发现的高风险条款漏报数',costUnit:'每份完成复核的合同'
  },
  support:{
    job:'给客服工单分类并分派处理队列',deliverable:'附分派理由和回复草稿的工单',input:'脱敏工单、队列职责和服务时限',
    ai:'提取诉求，建议优先级和负责队列，标记超时风险',approval:'客服确认分派，争议工单交主管处理',feedback:'用实际转派原因修正分类规则',
    partner:'客服工单系统集成商',asset:'按误派原因标注的工单样本集',metric:'每张工单首次分派分钟数',counter:'误派或漏升级工单数',costUnit:'每张确认归属的工单'
  },
  health:{
    job:'整理门诊记录供接诊医生核对',deliverable:'逐项标明出处的病历草稿',input:'经授权的脱敏问诊记录和病历模板',
    ai:'按模板摘录原话，标记缺项与矛盾，不推断诊断',approval:'接诊医生逐项核对并签署后才能归档',feedback:'只用获准保留的脱敏纠错样本复测',
    partner:'电子病历系统集成商',asset:'脱敏的病历字段漏记测试集',metric:'每份病历整理分钟数',counter:'无原文依据或遗漏的关键字段数',costUnit:'每份经医生复核的草稿'
  },
  sales:{
    job:'整理已获联系许可的销售线索',deliverable:'附需求依据和下一步的跟进清单',input:'获准使用的洽谈纪要、商机阶段与退订记录',
    ai:'剔除退订线索，摘录采购需求并起草跟进问题',approval:'销售确认联系许可和内容后才能发送',feedback:'用跟进结果校准商机分级规则',
    partner:'客户关系管理系统实施商',asset:'按需求证据和实际结果标注的商机库',metric:'每条线索整理分钟数',counter:'误触达或重复联系次数',costUnit:'每条完成核验的线索'
  },
  voice:{
    job:'接听预约来电并核对可用时段',deliverable:'附来电确认要点的预约草单',input:'获准处理的来电、营业时段和预约余量',
    ai:'提取服务和时间，查空档并复述，冲突时转接',approval:'来电人确认且系统锁定时段后才可承诺预约',feedback:'将脱敏的改约原因加入通话测试集',
    partner:'电话总机与预约系统集成商',asset:'时间歧义和冲突转接测试集',metric:'每次预约的人工接听秒数',counter:'错约或重复预约次数',costUnit:'每笔确认成功的预约'
  },
  infra:{
    job:'核对模型升级对线上任务的影响',deliverable:'附失败样本的版本对照报告',input:'脱敏请求样本、基准答案和服务时限',
    ai:'离线回放同批请求，对照输出错误、延迟和用量',approval:'平台负责人核对回滚方案后才能切换版本',feedback:'把新发现的失败模式加入发布前测试',
    partner:'模型部署平台服务商',asset:'按任务和版本维护的回归基准集',metric:'每千次合格请求的推理费用',counter:'关键任务失败或超时次数',costUnit:'每千次通过验收的请求'
  },
  research:{
    job:'追踪竞品的产品与价格变化',deliverable:'附前后版本链接的竞品变更简报',input:'获准采集的产品页、价格页和历史快照',
    ai:'比对同一产品的版本，摘录变化和生效日期',approval:'分析师核对原文和适用套餐后才能发布',feedback:'把误报的改版和促销标为例外',
    partner:'市场情报平台服务商',asset:'按产品和日期归档的可追溯变更库',metric:'每条变更的核验分钟数',counter:'误报或漏报的关键变更数',costUnit:'每条核实的产品变更'
  },
  finance:{
    job:'核对银行流水和总账差异',deliverable:'附两侧凭证编号的未平账清单',input:'脱敏流水、总账明细和对账规则',
    ai:'按金额、日期和凭证匹配，标出一对多与未匹配项',approval:'会计复核原始凭证后才能调整账目',feedback:'按调账原因标注错误配对',
    partner:'财务软件实施商',asset:'拆分付款与跨期差异样本库',metric:'每批流水对账分钟数',counter:'错误核销笔数',costUnit:'每笔完成复核的流水'
  },
  creative:{
    job:'按品牌规范制作渠道内容初稿',deliverable:'附素材出处的多版文案草稿',input:'授权素材、产品事实表和渠道规范',
    ai:'按渠道改写文案，逐条标注卖点依据与缺口',approval:'品牌负责人核对素材授权和表述后才能发布',feedback:'记录每版被退回的原因和最终采用措辞',
    partner:'数字资产管理平台服务商',asset:'获批措辞与退稿案例库',metric:'每份定稿修改轮数',counter:'未授权素材或无依据表述数',costUnit:'每份获批的内容稿'
  },
  operations:{
    job:'核对跨部门流程的交接材料',deliverable:'附责任岗位和缺件原因的交接单',input:'脱敏申请单、流程清单与岗位权限表',
    ai:'比对必填项，标出缺件、重复提交和下一责任岗位',approval:'接收岗位确认材料齐备后才能流转',feedback:'将退件原因补入下一版检查清单',
    partner:'流程管理软件实施商',asset:'按节点标注的退件案例库',metric:'每次交接的核对分钟数',counter:'缺件放行或越权流转次数',costUnit:'每份验收完成的交接单'
  },
  education:{
    job:'根据作业错因准备分层练习',deliverable:'附错因和讲解要点的练习单',input:'匿名作业样本、课程目标和教师评分标准',
    ai:'归纳常见错因，按知识点起草针对性练习与提示',approval:'教师核对题目和答案后才能发给学生',feedback:'用教师改判与复测错因更新题库',
    partner:'教学平台服务商',asset:'知识点与常见错因对照题库',metric:'每份练习单备课分钟数',counter:'错误答案或超纲题目数',costUnit:'每份教师验收的练习单'
  },
  other:{
    job:'确认一个反复出现且有人验收的任务',deliverable:'列明输入、交付标准和例外的试做单',input:'获准使用的脱敏样例和负责人验收说明',
    ai:'整理重复步骤，标出缺失信息和待确认假设',approval:'负责人确认任务边界前只用样例演练',feedback:'逐项记录退回原因和仍需追问的条件',
    partner:'已有该工作流的行业服务商',asset:'经负责人确认的验收样例集',metric:'每次试做的人工分钟数',counter:'遗漏验收条件的次数',costUnit:'每份经确认的试做单'
  }
} satisfies Record<Sector,FounderPlaybook>

const tasks={
  review:{
    job:'复核合并请求中的代码变更',deliverable:'附文件行号和复现步骤的审查清单',input:'代码差异、仓库规范和已有测试结果',
    ai:'逐项比对变更与规范，引用相关行并建议补测用例',approval:'代码维护者核实问题并批准后才能合并',feedback:'把误报和漏报转成仓库回归用例',
    partner:'代码托管与持续集成平台服务商',asset:'按仓库规则标注的缺陷与误报样本集',metric:'每个合并请求的人工审查分钟数',counter:'合并后发现的遗漏缺陷数',costUnit:'每个完成审查的合并请求'
  },
  tests:{
    job:'为接口变更补齐自动化测试',deliverable:'附预期结果和运行日志的测试包',input:'接口契约、脱敏样例和现有测试覆盖记录',
    ai:'列出未覆盖的边界条件，在隔离环境生成并试跑测试',approval:'测试负责人核对预期结果后才能加入持续集成',feedback:'把未拦截的回归缺陷补成复现用例',
    partner:'软件测试平台集成商',asset:'按接口版本归档的边界测试库',metric:'每个有效用例编写分钟数',counter:'误报失败或漏检的回归缺陷数',costUnit:'每个通过验收的测试用例'
  },
  refunds:{
    job:'复核电商售后退款申请',deliverable:'附订单依据的退款建议单',input:'脱敏订单、售后政策与历史工单',
    ai:'核对已退金额，引用适用条款并列出待核实项',approval:'主管确认退款金额后才能执行',feedback:'把人工改判原因写入回归集',
    partner:'客服系统集成商',asset:'按退货原因标注的例外样本集',metric:'每单人工复核分钟数',counter:'错退或越权次数',costUnit:'每份完成复核的建议单'
  },
  invoice:{
    job:'核对供应商发票与采购入库记录',deliverable:'附原票位置的三单差异表',input:'脱敏发票、采购订单和入库单',
    ai:'提取票号和行项目，核对数量、单价与重复开票线索',approval:'应付会计确认差异后才能入账，付款另行审批',feedback:'按票据版式记录字段纠错与差异成因',
    partner:'企业资源计划系统实施商',asset:'按版式和差异类型标注的票据样本集',metric:'每张发票核对分钟数',counter:'重复入账或漏报差异笔数',costUnit:'每张核验完成的发票'
  },
  claims:{
    job:'核对保险理赔申请的材料完整性',deliverable:'逐项注明材料出处的补件清单',input:'脱敏理赔申请、保单版本和材料要求',
    ai:'核对材料与要求，列出缺件和日期矛盾，不决定赔付',approval:'理赔专员核实缺件后才能通知申请人',feedback:'记录误报缺件和二次补件的原因',
    partner:'保险理赔系统实施商',asset:'按险种和材料版本标注的缺件样本库',metric:'每份理赔材料初核分钟数',counter:'错误要求补件或遗漏材料次数',costUnit:'每份核对完成的申请'
  },
  credit:{
    job:'核查信贷申请材料中的字段差异',deliverable:'附原始凭证位置的差异清单',input:'脱敏申请表、获授权的凭证样本和字段规则',
    ai:'逐项核对材料中的金额和日期，不给出授信结论',approval:'授权审核员核实差异并独立进行后续审查',feedback:'按字段记录误判和漏检条件',
    partner:'信贷业务系统实施商',asset:'按凭证类型整理的字段核对测试集',metric:'每份申请的材料核对分钟数',counter:'关键字段错配或漏检次数',costUnit:'每份完成核对的申请材料'
  },
  litigation:{
    job:'为诉讼团队梳理案件证据时间线',deliverable:'附卷宗页码和争议标记的事件表',input:'获准使用的脱敏卷宗、证据目录与案件编号',
    ai:'摘录事件与日期，保留相互矛盾的陈述和出处',approval:'承办律师核实原件后才能引用事件',feedback:'将错引和时间冲突归入卷宗核对测试集',
    partner:'律所案件管理软件实施商',asset:'按证据类型标注的错引测试集',metric:'每份卷宗的整理分钟数',counter:'错引原件或遗漏矛盾的次数',costUnit:'每份完成复核的事件表'
  },
  knowledge:{
    job:'按员工权限检索企业内部资料',deliverable:'附原文段落和版本的答复草稿',input:'获准索引的文档、访问权限和版本清单',
    ai:'先按权限过滤，再检索并引用原文，证据冲突时转交核实',approval:'资料负责人解决冲突，未获授权的文档始终不展示',feedback:'把脱敏的错引和拒答案例加入检索测试',
    partner:'企业文档平台集成商',asset:'按角色与文档版本分层的问答评测集',metric:'每个有依据答复的查找分钟数',counter:'越权引用或错引旧版次数',costUnit:'每条有据可查且权限合规的答复'
  },
  transcript:{
    job:'将授权录音整理成可回听的文字记录',deliverable:'附时间戳和疑难词标记的转写稿',input:'授权录音、专业词表与说话人代号',
    ai:'按发言分段转写，标出重叠语音和不确定的数字',approval:'校对员回听关键片段并脱敏后才能分享',feedback:'把获准保留的听写纠错整理为词表测试',
    partner:'会议与录音平台集成商',asset:'按噪声和术语分类的转写测试集',metric:'每小时录音的校对分钟数',counter:'关键数字或专名误写次数',costUnit:'每小时通过校对的录音'
  },
  calls:{
    job:'受理客服来电并转交负责队列',deliverable:'附来电诉求与待办事项的转接单',input:'获准处理的来电、服务范围和转接规则',
    ai:'复述诉求核实意图，整理已尝试的步骤，遇争议转人工',approval:'坐席核实身份后才能披露账户信息',feedback:'用脱敏的转接错误修正意图分类',
    partner:'呼叫中心系统集成商',asset:'跨队列转接与歧义来电测试集',metric:'每通来电的人工接续秒数',counter:'转错队列或未授权披露次数',costUnit:'每通完成交接的来电'
  },
  speech:{
    job:'将获批脚本制作成多语种配音',deliverable:'附逐句对照和授权记录的配音样稿',input:'获批脚本、授权音色与发音词典',
    ai:'按句合成配音，标记专名读音和时长偏差',approval:'制作人核准音色用途和逐句试听结果后才能发布',feedback:'将重录原因和获批读音写入发音词典',
    partner:'音视频制作平台服务商',asset:'多语种专名读音与重录案例库',metric:'每分钟成片的配音校对分钟数',counter:'错读或超出授权用途的片段数',costUnit:'每分钟验收通过的配音'
  },
  restaurant:{
    job:'核对餐厅来电点餐内容',deliverable:'附菜品、数量和备注的待确认订单',input:'获准处理的来电、当日菜单和售罄清单',
    ai:'匹配菜名与规格，逐项复述，过敏或缺货问题转店员',approval:'顾客确认订单且店员核实特殊要求后才能下单',feedback:'把脱敏改单原因转成多轮点餐测试',
    partner:'餐饮收银系统集成商',asset:'菜名歧义和改单对话测试集',metric:'每单店员接听秒数',counter:'错单或漏转特殊要求次数',costUnit:'每笔核对完成的餐单'
  },
  medicalCoding:{
    job:'复核病历与结算编码的一致性',deliverable:'附病历引文的编码疑点表',input:'获准使用的脱敏病历、现有编码和规则版本',
    ai:'定位支持编码的原文，标记证据缺口和版本差异',approval:'编码员核实，临床疑问由医生确认后才能提交',feedback:'将脱敏改码理由按规则版本归档',
    partner:'医院结算系统实施商',asset:'按规则版本标注的编码差异集',metric:'每份编码记录复核分钟数',counter:'无依据编码或漏报差异数',costUnit:'每份完成核验的编码记录'
  },
  appointment:{
    job:'核对门诊预约和改约请求',deliverable:'附可选时段的待确认预约单',input:'获准使用的预约请求、门诊排班与改约规则',
    ai:'匹配可用时段，标出冲突，将诊疗问题转交医护人员',approval:'预约专员核验身份并取得患者确认后才能改约',feedback:'用脱敏的改约纠错更新时段核对规则',
    partner:'门诊预约系统实施商',asset:'按排班冲突类型标注的改约测试集',metric:'每单预约处理分钟数',counter:'错约或泄露患者信息次数',costUnit:'每笔完成确认的预约'
  },
  distribution:{
    job:'验证开源智能体的首个付费场景',deliverable:'可复跑的一次部署和验收记录',
    input:'自愿试用团队选定的重复任务、授权边界与脱敏失败记录',
    ai:'按任务还原首次运行步骤，区分配置阻塞、结果错误与没有复用需求',
    approval:'团队负责人确认权限和输出，未经许可不得收集使用记录',
    feedback:'按用户类型记录首次成功、七天复用与付费部署选择',
    partner:'开发工具平台运营方',asset:'按任务划分的配置与验收样例',
    metric:'首次任务完成后七天内的独立复用率',counter:'未经授权的数据访问次数',costUnit:'每个完成验收的团队'
  },
  strategy:{
    job:'为创始人比较可试行的商业化路径',deliverable:'附原始出处和验证步骤的商业战略简报',input:'创业公司档案、融资公告、产品定价与创始人资源约束',
    ai:'引用产品与融资原文，对比获客、定价和交付路径，区分事实与假设',approval:'创始人核对证据、预算和停止条件后才能启动试点',feedback:'用客户访谈和试单结果检验每条路径的假设',
    partner:'创业孵化器运营商',asset:'按行业和阶段标注的商业路径验证案例库',metric:'每份战略简报的研究工时',counter:'缺少出处或混淆事实与假设的结论数',costUnit:'每份完成复核的战略简报'
  },
  weekly:{
    job:'每周跟踪竞品的产品与融资变化',deliverable:'带出处的每周竞品与融资变动简报',input:'目标公司名单、产品页历史快照和融资公告',
    ai:'逐家公司比对产品变更，核对融资轮次，合并重复报道并引用原文',approval:'研究员核对公司主体、事件日期与出处后才能发布',feedback:'把读者指出的错配和漏报加入下周核对清单',
    partner:'创投情报平台服务商',asset:'按公司和日期去重的产品与融资事件库',metric:'每期简报核验工时',counter:'错配公司、重复计入或缺少出处的条数',costUnit:'每期通过复核的周报'
  },
  funding:{
    job:'核对创业公司的融资轮次',deliverable:'附公告日期和原文的融资事件表',input:'公开融资公告、公司标识与已核实轮次',
    ai:'匹配公司主体，区分单轮与累计金额并标出冲突',approval:'研究员核对主体、币种和公告后才能发布',feedback:'把重名误配和重复报道加入核验样本',
    partner:'创投数据平台服务商',asset:'按公司和轮次去重的公告索引',metric:'每轮融资核验分钟数',counter:'错配主体或重复计入的轮次数',costUnit:'每条核实的融资事件'
  },
  interviews:{
    job:'将用户访谈整理成可追溯的需求证据',deliverable:'附原话位置和反例的需求表',input:'获准分析的脱敏访谈稿和研究问题',
    ai:'按任务归类受访者原话，标记相反意见和证据缺口',approval:'研究负责人回看原文后才能写入需求结论',feedback:'按人工修正记录误归类与缺失反例',
    partner:'用户研究平台服务商',asset:'获授权的需求标签与反例集',metric:'每场访谈整理分钟数',counter:'脱离语境或无原文支持的结论数',costUnit:'每场完成核验的访谈'
  },
  simulation:{
    job:'在用户访谈前演练产品使用情境',deliverable:'区分模拟假设和实测证据的访谈提纲',input:'产品原型、任务说明和待验证的用户假设',
    ai:'按假设演练操作步骤，列出易误解的环节和追问',approval:'研究员取得真实访谈证据后才能判断用户需求',feedback:'比对模拟与真实观察，记录推断偏差',
    partner:'原型设计与用户研究平台服务商',asset:'经真实观察核对的使用情境库',metric:'每场访谈的准备分钟数',counter:'将模拟回答误记为真实反馈的次数',costUnit:'每份核准的访谈提纲'
  },
  quote:{
    job:'把工业询价单整理成可审批的报价',deliverable:'附料号、库存和价格依据的报价草单',input:'客户询价单、授权价目表和库存快照',
    ai:'匹配料号和单位，核对数量与库存，标记需另询价的项目',approval:'销售主管核定折扣和交期后才能发出报价',feedback:'用人工换料和改价原因修订匹配规则',
    partner:'工业分销报价系统集成商',asset:'料号别名与单位换算例外库',metric:'每份询价单准备分钟数',counter:'错报价格或交期的行数',costUnit:'每份核准的报价单'
  },
  parking:{
    job:'核验停车场进出车辆并分流放行异常',deliverable:'附进出时间和异常原因的车辆核验单',input:'获准使用的脱敏车辆样本、道闸记录和通行规则',
    ai:'识别车辆并核对进出记录，标出遮挡、识别冲突和重复入场',approval:'放行仍由现有门禁规则控制，异常转远程值班员复核',feedback:'用脱敏的误识别和人工改判样本复测',
    partner:'停车场道闸系统集成商',asset:'按光照与遮挡分类的脱敏车辆识别测试集',metric:'每百次通行的人工接管分钟数',counter:'错误放行或拦截次数',costUnit:'每次完成核验的车辆通行'
  },
  warehouse:{
    job:'排查仓库拣货与发运差异',deliverable:'附库位和扫描记录的异常清单',input:'脱敏订单行、拣货扫描记录和库存快照',
    ai:'逐行比对货号和数量，定位漏拣、重拣与错放记录',approval:'仓管员复点异常货物后才能放行发运',feedback:'用复点结果校准异常归类',
    partner:'仓储管理系统集成商',asset:'按库位和差错类型整理的复点样本库',metric:'每批发运复点分钟数',counter:'错发或漏发订单数',costUnit:'每批核验完成的货物'
  },
  hiring:{
    job:'整理面试记录中需要追问的事实',deliverable:'附证据出处的面试追问提纲',input:'获准使用的脱敏面试纪要和岗位任务说明',
    ai:'按岗位任务摘录经历，只标记信息缺口，不给人选排名',approval:'招聘负责人核实记录并独立决定后续安排',feedback:'用面试官纠错更新追问模板',
    partner:'招聘管理系统实施商',asset:'按岗位任务整理的事实核对题库',metric:'每场面试整理分钟数',counter:'无依据推断或敏感信息误用次数',costUnit:'每份审核完成的追问提纲'
  },
  video:{
    job:'将长视频剪成适配渠道的短片',deliverable:'附原片时间码和字幕的粗剪样片',input:'授权原片、品牌规范和渠道时长限制',
    ai:'定位目标片段，按时间码排列镜头并对齐字幕',approval:'制片人核对授权、上下文和字幕后才能发布',feedback:'记录删改片段与返工原因',
    partner:'视频编辑平台集成商',asset:'按镜头类型和渠道标注的剪辑样例集',metric:'每分钟成片的剪辑工时',counter:'字幕错位或断章取义的片段数',costUnit:'每分钟验收通过的成片'
  },
  language:{
    job:'给口语练习准备针对性反馈',deliverable:'附回听片段的口语练习卡',input:'获准分析的练习录音、示范句和教学目标',
    ai:'对齐示范句与录音，标记需回听的词句并生成跟读练习',approval:'教师核实提示后才能发给学习者',feedback:'把教师纠正的误判写入练习评测集',
    partner:'语言学习平台服务商',asset:'按发音难点分类的跟读练习库',metric:'每张练习卡的教师准备分钟数',counter:'错误纠音提示数',costUnit:'每张教师核准的练习卡'
  }
} satisfies Record<string,FounderPlaybook>

// Match inside the advisor's sector so that an invoice support ticket does
// not become an accounting project, or a medical code a software change.
const intelligence=/创业(?:公司|企业|项目)(?:库|数据|研究)|初创(?:公司|企业)|创投|融资|情报|\b(?:startups?|venture capital|funding|business intelligence)\b/
const strategy=/战略(?:路径|指导|决策|规划|方向|建议|咨询|分析|研究|方案|路线)|(?:商业|创业|经营|增长|制定|规划)战略|商业化?(?:路径|路线)|\b(?:strateg(?:y|ies)|strategic (?:planning|advice|guidance|decisions?)|go to market|commerciali[sz]ation paths?)\b/
const competitors=/竞品|竞争对手|竞对|竞争格局|可比公司|\b(?:competitors?|rivals?|competitive (?:analysis|intelligence|landscape))\b/
const financing=/融资|\b(?:funding|fundraising|financing)\b/
const routes:[keyof typeof tasks,Sector[],RegExp][]=[
  ['parking',['operations','other'],/停车场|停车库|停车(?:管理|收费|缴费|放行)|道闸|识别(?:进出)?车辆|(?:车牌|车辆)(?:出入|识别|核验)|\b(?:parking|car parks?|vehicle (?:recognition|identification|entry|access)|licen[cs]e plate recognition)\b/],
  ['review',['coding'],/代码.{0,5}(?:审查|审核|审阅|检查|评审|走查|复核|review)|(?:审查|评审|审核|检查)(?:源)?代码|合并请求|拉取请求|\b(?:code reviews?|review(?:ing)? (?:source )?code|(?:pull|merge) requests?|(?:pr|mr) reviews?)\b/],
  ['tests',['coding'],/单元测试|测试用例|生成测试|软件测试|自动化?测试|\b(?:unit tests?|software testing|test automation|test cases?)\b/],
  ['litigation',['legal'],/诉讼|卷宗|案件证据|\b(?:litigation|e discovery|case files?)\b/],
  ['claims',['finance'],/理赔|\binsurance claims?\b/],
  ['credit',['finance'],/信贷|贷款|借贷|授信|\b(?:credit|lending|loans?)\b/],
  ['refunds',['support','voice'],/退款|退货|退换货|电商|网店|店铺|\b(?:shopify|e ?commerce|online stores?|refunds?|returns?)\b/],
  ['invoice',['finance','operations'],/发票|票据|应付账款|\b(?:invoices?|invoicing|accounts payable)\b/],
  ['knowledge',['research','operations','infra','support'],/企业(?:内部)?(?:知识|搜索|检索|信息检索|文档问答)|知识库|内部(?:资料|知识|文档|搜索|检索)|\b(?:enterprise (?:ai )?(?:search|retrieval|knowledge)|internal (?:docs?|documents?|search|knowledge)|knowledge (?:bases?|retrieval)|rag)\b/],
  ['speech',['voice','creative'],/语音(?:合成|生成)|配音|声音克隆|\b(?:tts|text to speech|speech synthesis|voice (?:cloning|generation)|dubbing)\b/],
  ['transcript',['voice','operations','support'],/转写|转录|语音(?:识别|转文字)|\b(?:speech recognition|asr|transcri(?:ption|be|bing)|speech to text)\b/],
  ['restaurant',['voice','support'],/点餐|餐厅|餐饮|订餐|\b(?:restaurant|drive thr(?:u|ough)|food orders?)\b/],
  ['calls',['voice','support'],/电话客服|语音客服|客服(?:来电|电话)|呼叫中心|接听.{0,4}电话.{0,8}客服|\b(?:voice support|phone support|call cent(?:er|re)s?|customer (?:service|support) calls?)\b/],
  ['medicalCoding',['health'],/医疗编码|医保报销|医院结算|\b(?:medical (?:coding|billing)|revenue cycle)\b/],
  ['appointment',['health'],/预约|挂号|改约|\b(?:appointments?|patient scheduling)\b/],
  ['funding',['research','finance'],/融资|创投|创(?:业|投)公司数据库|\b(?:venture capital|funding|deal sourcing|startup (?:database|research))\b/],
  ['simulation',['research','operations','other'],/模拟用户|用户模拟|合成用户|\b(?:synthetic users?|user simulation|simulate users?)\b/],
  ['interviews',['research','operations','other'],/用户访谈|客户访谈|访谈稿|\b(?:customer|user|research) interviews?\b/],
  ['quote',['other'],/工业询价|询价转报价|生成报价单|\b(?:industrial quotes?|rfqs?|sales quotes?)\b/],
  ['quote',['operations','sales'],/报价|询价|\b(?:quotations?|rfqs?|sales quotes?|industrial quoting)\b/],
  ['warehouse',['other'],/拣货|\border picking\b/],
  ['warehouse',['operations'],/仓储|仓库|发运|拣货|\b(?:warehous\w*|order picking)\b/],
  ['hiring',['operations'],/招聘|面试|\b(?:recruit\w*|interviews?|hiring)\b/],
  ['video',['creative'],/视频|短片|影片|\b(?:videos?|filmmaking)\b/],
  ['language',['education'],/口语|跟读|英语|语言学习|\b(?:language learning|english tutor\w*|speaking practice)\b/]
]

export function founderPlaybook(sector:Sector,query:string):FounderPlaybook{
  if(sector==='research'&&audienceIdea(query))return {...audienceBook}
  const raw=query.normalize('NFKC').toLowerCase().replace(/[-‐‑‒–—\s]+/g,' ').trim()
  const text=raw.split(/[,;。!?]|而是|只做|\bbut\b/).filter(part=>
    !/^\s*(?:(?:我|我们)?(?:不(?:做|处理|需要|提供|包括|考虑|涉及|是)|排除|无需)|(?:not|except|excluding)\b)/.test(part)
  ).join(' ').trim()
  if(raw&&!text)return {...sectors.other}
  if(/开源|\b(?:oss|open source)\b/.test(text)&&/智能体|\bagents?\b/.test(text)&&
    /受众|分发|推广|获客|定位|付费场景|商业化|托管版|\b(?:distribut(?:e|ion|ing)|audience|go to market|moneti[sz]\w*|positioning|first customers?)\b/.test(text))
    return {...tasks.distribution}
  // Founders can be the audience for a monitoring product. Only route to
  // strategic advice when the proposed work itself includes that decision.
  if(sector==='research'||sector==='finance'||sector==='other'){
    if(strategy.test(text)&&(sector==='research'||intelligence.test(text)))return {...tasks.strategy}
    if(competitors.test(text)&&financing.test(text))return {...tasks.weekly}
    if(competitors.test(text)&&/创业公司数据库|\bstartup database\b/.test(text))return {...sectors.research}
  }
  const match=routes.find(([,allowed,pattern])=>allowed.includes(sector)&&pattern.test(text))
  const base=Object.hasOwn(sectors,sector)?sectors[sector]:sectors.other
  return {...(match?tasks[match[0]]:base)}
}
