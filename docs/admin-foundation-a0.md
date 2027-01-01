# Global Startup 管理后台接入盘点 A0

2026-12-27 UTC，只读检查项目文件与本地快照。未部署、改权限、改 DNS、修改真实支付或邮件，也未发送监控数据。当前代码基线为 845083a，工作区有未提交改动。不能把该提交当成线上版本。任务统一记在[原清单](email-operations-v1.md#统一任务清单)。

## 管理边界

站点没有独立管理入口。现有 /venturescope/api/health、operations 与 research-sources 是公共展示数据。账户 API 使用 WebAuthn、双 Cookie 和 14 天客户会话，浏览器验证限时 120 秒，挑战过期时间 300 秒。它们没有项目管理员权限。Cloudflare、Stripe 的实际控制台成员本轮未读取，权限名单未知。现有 [staff](../src/staff.ts) 记录运营建议，不能授权人类或服务身份。

## 接入矩阵

下表是未来最小读取范围建议，所有角色均未授予。所有模块缺中央组件和后台鉴权。

| 模块 | 现有来源与复用方式 | 待补及限制 |
|---|---|---|
| 概览 | 经营计分表、operating_runs、[漏斗](../scripts/funnel-audit.sql)，owner 与只读角色看合计 | 快照 M1–M3，M4 持续核验。交易净额、净贡献、复购和介入需独立证据，缺失标未知。 |
| 客户与会员 | accounts、billing_orders 与 agent_usage，仅授权支持人员按本项目对象查看 | 账户和机构待核关联。禁止返回通行密钥、登录令牌与会话记录。 |
| 获客 | acquisition_daily、demand_checks、demand_signals、demand_history | 操作员看来源、截止日和意向。公开采购信号不代表询价、营销许可或客户。SMTP 526 外联仍暂停。 |
| 交易与交付 | finance 在项目内复用签名结账、订阅、已付发票、异常挂起与 [通知汇总](../scripts/receipt-audit.sql) | 订单和报告以账户、项目、订单交叉核验。GET /api/briefs 可写入 opened，只能标取回，不能认定阅读。 |
| Agent | [任务记录](../src/operations.ts)、staff_reviews、source_status、source_news、目录版本和 reviewed 证据 | 5 分钟调度，15 分钟新鲜度。简报租约 180 秒，最多三次，失败后间隔 60、300 秒。分别展示来源更新时间、原文、核验日期与缺项，不按总量推断可信度。 |
| 客服与投诉 | 邮件专库[汇总](../mail/status.sql)。support 看工单状态，security 接高风险异常 | 未建立生产投诉升级和逐项结案记录。停止联系与发件状态分开。待确认不重发。 |
| 系统与预算 | 授权运营可看 agent_usage、daily、来源失败和模型尝试 | 缺实际账单、免费余量和单次推理计量，次数不能换算真实成本。 |
| 人类决策 | 可利用 link_holds、link_exceptions、失败工单、来源中断作候选 | 缺决策存储与执行回执。仅用合成数据演练，批准不触发真实写入。 |
| 设置与审计 | 平台部署、D1 开关、现有签名校验和限流 | 缺后台角色绑定、动作审计、管理会话超时与紧急撤销。身份、权限变动交 owner 和 security 复核。 |

## 接入条件

复用中央版本化组件的导航、搜索、过滤、移动端、空态、错误和时间戳。项目私有读取层分别查询网站与邮件 D1，只取模块需要的字段。Access 作入口，后端按中央规范验证 JWT 或可信 ctx.access，再逐项校验项目、资源、动作、会话与角色。拒绝直接 API 请求、未经验证的请求头、匿名、过期、跨项目和越权操作。Agent 为服务身份，禁止自批或提权。只读与 reviewer 默认无执行权。

事故先暂停受影响通道。新支出、退款例外、合同、权限、外联、隐私、安全、重大数据源和发布变更进入决策中心。呈现原因、对象范围、证据时间、选项、建议、成本、风险、负责人和截止时间。按中央流程演练待审、批准、拒绝、补证、暂缓、过期、执行和对账。批准绑定项目、权限、版本和对象，变化后作废，按动作唯一键原子认领，保留审计。常规已授权服务继续自治。

中央只允许后续获批的聚合枚举，凭据、邮箱、客户及支付标识、对话、内容、原始链接均留在项目。深链重新认证。现有 nerve-staging 只作隔离自测，不接生产。

## 回执与下一步

本地运行 node planning/admin/check-a0.mjs，7 份 SQL 在内存空库只读通过，未做权限、UI 或真实数据验收。结果在 planning/admin/compatibility.json。首次盘点未见中央 integrations/admin-foundation 目录。待中央 starter 固定版本后进行 A2 本地映射，交 Dot 独立验证。确切日期未知，当前无新后台截图。

## A2 兼容性回执 · 2026-12-27 12:26 北京时间

负责人为 Global Startup 项目 Agent。主站版本 325ee50d-a2c0-4d7f-9f63-8909d05d0d3f 仅有普通业务页面。管理员入口与 API 均未挂载，不能用普通站点上线证明管理后台验收通过。仓库基线 845083a，候选为现有工作区，未单独提交。没有变更账户、DNS、真实权限、中央上报、支付或生产资源。

- 仅将共享方指定的六份 Admin Foundation 1.0.0 A1 候选文件复制到本地测试树 .local/gs-admin-v1。项目适配见 [scripts/admin-reader.mjs](../scripts/admin-reader.mjs)，本地执行 node planning/admin/check-a2.mjs。[回执](../planning/admin/a2.json)含 30 项自测与九模块快照，未测试真实身份。入口层使用原版 projectWorker。模拟器只接受保留的虚构域名，主站不导入它，默认不挂载。
- 只读快照严格使用项目隔离来源。概览统计有效期内已生成报告数，会员为有效订阅，获客为自报采购意向的保存量，均不能替代真实客户。财务为正式已付发票数，Agent 为失败来源数，支持为待核请求数。资源余额、决策数量与后台审计依据不足时均为 unknown/null。时间与口径留在本项目，过期快照不给 verified。未调用中央接收端。
- 唯一候选 owner 是用户指定的现有 Cloudflare 管理员本人。前端无邮箱白名单，客户 WebAuthn、邮箱请求头、Cloudflare 其他管理员和中央凭证均不授予本项目权限。真实身份链必须由现有项目 Access 验证 issuer、audience、签名与有效期，再逐次匹配本项目身份和角色。当前项目未提供可复验的独立 Access 应用与此项角色绑定。实际账单和余量未知，独立验收未完成。
- 可评估现有域名的 /venturescope/admin/ 子路径，由专用入口保护全部静态和 API 请求，内部再映射到共享 /admin/api/{area}。未新增公开路由或 Access 应用。仅 GET，无审批、支付、退款、执行器、权限变更。跨项目、伪造身份、未认证、错误受众、过期权限、普通写方法和查询参数均已用本地合成请求拒绝。移除本地测试引用即可回退，无生产状态需回滚。
- 下一步等待 ShareX 独立验收、共享正式版本与项目级身份、成本证据。满足后再独立验证本项目。14:12 为协调目标，真实可上线时间未定。

## A3 生产只读入口 · 2026-12-27 13:00 北京时间

负责人为 Global Startup 项目 Agent。用户在本会话批准本域独立 Access 应用、唯一既有身份和只读后台。 [后台](https://global-startup.org/venturescope/admin/) 由独立 global-startup-admin Worker 提供，2026-12-27 12:58:17 北京时间发布，版本 `181b4f65-0a75-4f7e-817b-7fa51fba8143` 100%。主站继续使用 `325ee50d-a2c0-4d7f-9f63-8909d05d0d3f`，原有两条路由未动。仅新增 `global-startup.org/venturescope/admin` 和 `global-startup.org/venturescope/admin/*`。独立复验待完成，生产无业务数据绑定。

- [脱敏总回执](../planning/admin/live.json)汇总[版本](../planning/admin/versions.json)、[路由](../planning/admin/bindings.json)、[匿名检查](../planning/admin/edge.json)。控制台初查 8 个应用、创建前 12 个，两次均无本项目应用。既有唯一管理员显示活跃。新增专用应用 Global Startup Admin，单一 Allow 规则按完整邮箱匹配，应用会话 30 分钟。账号、issuer、audience 只在服务端限定，前端无凭据。Worker 独立验证 Access 签名、单一受众、发行方、时间、身份及本项目 owner，再逐模块授权。参考 [Cloudflare 签名校验文档](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)。
- 共享用量依据为中央 integrations/admin-foundation/usage-review.json。12:39 查看账户请求 550.94k / 10M、CPU 3.31M / 30M ms、日志 380.6k / 20M。12:47 记录 Zero Trust Free，每月 0 美元，控制台显示 “5 of 50 available seats”。项目分摊和账单差额未知。未新增成员、订阅、DNS、定时刷新、监控或数据采集。
- 本地 30 项基础契约、60 项签名与范围、15 项打包运行测试均通过。合成身份的[浏览器记录](../planning/admin/browser.json)、[桌面](../planning/admin/local-1440.png)、[手机](../planning/admin/local-375.png)及 [workerd 测试](../planning/admin/workerd.json)与线上证据分开。当前工作区未创建新提交。发布物以回执内 SHA-256 和 Cloudflare 版本为准。
- 线上项目自测使用既有管理员会话，首页 9 个模块均可见，逐个访问 9 个 GET API 返回正确项目和模块，全部 unknown/null。未用其他真实成员账号测试。匿名访问无斜杠、有斜杠、overview 和 audit API 均返回 302 到同一个专用 Access 入口，主站 200。workers.dev 和预览均已关闭。生产身份验证版没有接入业务库、模拟数值、执行器或中央接收端。缺失值不可用于推算真实客户、收入或交付。既有外联暂停不变。
- 独立复验可从未登录会话检查跳转，再用唯一管理员从上述入口查看首页和同路径下 api/{area}。校验 9 个响应的 v、project_id、area、state 与 count，确认无邮箱、客户内容、付款标识、凭据与写入控件。只做低量手动复验。下一阶段仅在数据范围获准后接入已核实的本项目匿名聚合，过期 300 秒后请求返回未知。
- 中央适配器要求有限期配置。此次选择 30 天复核周期，服务端在 2027-01-26 13:00 北京时间到期关闭。到期前复核权限、范围、费用与回滚，续期需明确记录。紧急关闭时保留 Access，先停用独立 Worker 的 GS_ADMIN_ENABLED 或仅移除新增的两条后台路由，再核验匿名 302、管理员回到原站 404、主站 200。无需回滚主站、支付、邮件或数据库。

### 离线复验

在项目根目录使用本机已有的共享底座与 npm 缓存。项目内 admin/wrangler.jsonc 默认无路由，不含生产变量。admin/prepare.mjs 核对固定版本，中央文件变更时先复核摘要。工作区已有 A2 测试和本地证明文件。以下命令不部署。

```sh
node admin/prepare.mjs
npm ci --prefix .local/gs-admin-v1/access-jwt --offline --ignore-scripts --no-audit --no-fund
node planning/admin/check-a2.mjs
node admin/verify.mjs --browser
WRANGLER_SEND_METRICS=false CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false node node_modules/wrangler/bin/wrangler.js deploy --config admin/wrangler.jsonc --dry-run --outdir "$PWD/.local/gs-admin-v1/bundle"
node admin/verify-bundle.mjs
```


## 13:37 项目工程回执 · 2026-12-27 北京时间

中央唯一任务记录为 agent-nerve-center/integrations/admin-foundation/portfolio-backlog.json。下列内容是本次证据说明，任务状态由中央维护。主站与后台版本见上，邮件最近核实的版本为 2fa54df1-0155-45a8-be69-a54cc9a7eb7b。未改动线上服务。

中央独立复核文件 integrations/admin-foundation/global-startup-independent.json 的项目、Worker、路径、版本和时间与 [B03 发布记录](../planning/admin/live.json)一致。13:00 已通过指定身份、独立 Access、9 个模块和 3 条匿名跳转复验。9 项业务值均未知。第二个真实账号、权限撤销、独立回滚演练和实际账单差额仍缺证据。B04 要单独确认中央导航与跳转，不能从项目入口通过推断。

[13:35 云端核验](../planning/admin/health-at-review.json)显示前一天 288 次成功，今日截至观察时 67 次成功，9 个源无失败，最新完成于 13:32:59。B05 [本地窗口核算](../planning/admin/review-window.json)只计算从昨日开始连续完成的 UTC 日。若后续连续通过，最早 2027-01-02 08:00 北京时间满足七日要求。请求 p95 和 Agent 独立执行量仍未知。该证据仅代表观察时的状态。未启用中央采集。

B06 的本地合成试验以一个隔离样本为单位，明确同意后才开始统计。撤回移除该样本的既往阶段，重新同意仅对后续有效。每阶段每个样本计一次，阶段允许跳过，不能用阶段人数推算同批转化或真实成交。访问、注册、激活、合格咨询、结账、付款、交付、复购沿用共享事件定义，仅验证合成输入。QA 与内部样本排除，真实事件、附带身份字段、跨项目和未识别来源一律拒绝。缺少实际同意记录和独立隐私验收，保持关闭。见[本地代码](../scripts/admin-evidence.mjs)与[专项测试](../planning/admin/local-review.tap)。本次共 31 项通过，含 7 项新增，未计入发布时的 105 项验收。

复验命令为 `node --experimental-strip-types --test test/admin-evidence.test.mjs test/nerve.test.mjs test/funnel-audit.test.mjs test/resource-ledger.test.mjs`。生产数据源、付款、获客和邮件权限保持不变。


## V2 项目适配 · 2026-12-27 北京时间

项目只向中央提供 B02、B03、B04 的增量证据。中央维护唯一任务账本。旧版本的独立验收保留，不能继承为 V2 的生产验收。

### B02 共享组件

采用中央 Admin Foundation 2.0.2，来源提交 3927775，六文件摘要见 [固定清单](../admin/foundation-v2.sha256)。安装器只复制核验过的六个文件。保留共用 dashboard、语言、导航、目标模拟器和样式。项目的 [适配器](../admin/v2-adapter.mjs) 与 [入口](../admin/v2-worker.mjs) 添加 20 个视图的双语口径、本站九个安全 API 路径及模拟组合。2.0.1 的旧测试留作回溯。正式候选仅看 [2.0.2 测试](../planning/admin/v2/tests.tap)、[浏览器与签名测试](../planning/admin/v2/browser-2.0.2.json) 和 [版本回执](../planning/admin/v2/candidate.json)。

| 视图 | 项目解释与证据边界 |
|---|---|
| 01–04 | 区分请求、访客、咨询、独立订单。仅用本地测试读取既有匿名健康摘要，来源检查的分子与分母来自同一时点。 |
| 05–09 | 提问、预览、保存研究需求、登录与首次有效成果。合格客户、同批转化和发布量缺证据留空。 |
| 10–12 | 读取项目 src/plans.ts 中的 Team、Studio 月价，按全年稳定订阅量模拟。历史付款链、报告交付、取回与实收分列。需对账的共用账户不估订阅数。历史证据仅作本地测试。 |
| 13–16 | 调度与推理分开，服务咨询、工单与营销同意分开。排除所有者回读测试。 |
| 17–20 | 未分配给项目的共享额度、成本和净贡献未知。目标为经营计划。无审批、支付、外联或权限操作。 |

V2 候选默认不附加业务数据。历史样例分别使用原始 UTC 时间，不以页面加载时间代替证据时间。模拟值仅在浏览器内计算，刷新后归零。语言仅在当前标签页保存。桌面及手机截图均为本地合成身份，见 [桌面](../planning/admin/v2/local-1440-zh.png) 和 [手机](../planning/admin/v2/local-375-zh.png)。

### B03 现网回退基线与 B04 导航

[Cloudflare 生产版本](../planning/admin/v2/baseline.json)与[匿名复核](../planning/admin/v2/edge.json)是原入口的证据。仅在已经完成原版鉴权的 GET 首页渲染 V2。九个 API 继续由 V1 处理。脚本与样式按请求生成随机 nonce，connect-src 关闭。独立 Worker 只读候选无路由，无预览、客户库、出站服务和计时器。上线前确认独立验收状态与许可，仅允许替换既有后台 Worker 的展示层。保留当前 Access、受众、部署变量和两条后台路由。若异常，仅恢复后台版本 181b4f65-0a75-4f7e-817b-7fa51fba8143，再验主站、匿名拦截、原管理员和 9 个 API。中央导航需单独核验正式点击跳转与项目再鉴权。

```sh
node admin/prepare.mjs
node admin/prepare-v2.mjs --copy
node --experimental-strip-types --test admin/v2.test.mjs > planning/admin/v2/tests.tap
WRANGLER_SEND_METRICS=false CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false node node_modules/wrangler/bin/wrangler.js deploy --config admin/wrangler.v2.jsonc --dry-run --outdir "$PWD/.local/gs-admin-v2/bundle"
node admin/verify-v2.mjs
node planning/admin/v2/receipt.mjs
```

