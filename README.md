# Global Startup

[Global Startup](https://global-startup.org/) 是面向创业者的全球创业情报平台。**Global Startup AI** 帮助团队从公开资料中找出值得比较的产品，再设计能检验差异化方向的实验。

| 想完成的工作 | 入口 |
|---|---|
| 从三家厂商的官方资料入手，判断自研或采购 | [行业研究](https://global-startup.org/venturescope/research/) |
| 免费看报价，登录后保存需求与查收简报 | [决策简报](https://global-startup.org/#briefs) |
| 追踪官方软件发布 | [产品动态](https://global-startup.org/venturescope/updates) · [RSS](https://global-startup.org/venturescope/updates.xml) |
| 描述目标客户、产品和成本，制定验证计划 | [Startup Agent · 创业顾问](https://global-startup.org/#home) |
| 查公司业务、团队、融资和产品动态 | [Startup Database · 公司库](https://global-startup.org/#companies) |
| 按项目、地区和年份筛选参加孵化或加速计划的公司 | [Accelerator Atlas · 孵化器](https://global-startup.org/#cohorts) |
| 比较竞品候选的业务重合点，核查原始来源 | [VentureScope · 竞争情报](https://global-startup.org/#venturescope) |
| 查看不同年份和赛道在入库样本中的变化 | [Startup Radar · 市场趋势](https://global-startup.org/#radar) |
| 阅读基于库内证据的研究简报 | [Startup Insights · 研究报告](https://global-startup.org/#insights) |

[机构调查](https://global-startup.org/#institutions) · [YC](https://global-startup.org/#cohorts/YC) · [a16z](https://global-startup.org/#cohorts/a16z) · [健康检查](https://global-startup.org/venturescope/api/health) · [账户与订阅](https://global-startup.org/#plans)

服务已部署在 Cloudflare Worker `venturescope-ai`。D1 数据库 `venturescope-ai-data` 存放企业、项目参与、机构调查、融资与估值、团队、竞品候选、事件及运营数据。仓库包含源码和 `data/` 中的公开资料。按下方[本地复现](#本地复现)步骤运行 `npm run snapshot` 后，即可在本地打开本文和数据文档中链接的 `exports/` 文件。

- 查看[数据范围、缺口及来源](docs/coverage.md)和[每日发现](docs/discovery.md)。
- 在“孵化器”页按项目、年份、赛道、区域、AI 依据、团队、融资、估值、动态或竞品候选筛选。导出按钮包含全部筛选结果。点公司查看原文和历史融资。研究记录与收藏只存浏览器。此前的试点意向不会转成订单。
- 提问时写清谁付费、现有任务、希望降低的成本。可以试“YC 2025 年入选的 AI 编程公司中，谁和代码审查工具竞争？”或“我想建一个 AI 创业公司数据库，跟踪融资动态，如何帮创始人判断需要转向？”。
- Startup Agent 按问题筛选样本、匹配任务、查公开证据，并让 Workers AI 对候选排序、提出行动和验证门槛。按入选项目分析时只使用有产品资料的企业。VentureScope 提供的竞品候选需要进一步核实，尤其要确认客户是否会在两款产品之间做购买选择。
- 使用 [Llama 3.3 70B](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/)。开启收款后，Team 每个账户每天可发起 24 次深度分析，Studio 为 240 次，按 UTC 日计数。免费用户仍可使用规则分析。未配置收款的预览环境共享每日 24 次模型请求。限额约束调用次数，不保证账户账单为零。[价格说明](https://developers.cloudflare.com/workers-ai/platform/pricing/)。
- 普通顾问分析和免费报价不保存提问正文。单独同意后的决策简报会将问题、需求与报告按账户保存在 D1，提交后 30 天到期，可以提前删除。每日统计含请求、推理尝试、生成、无命中与评价次数，发布测试也计入，不能当成独立用户。已停止新试点登记。保留原浏览器撤回凭证，满 90 天后的定时任务清理。运营数据不进入导出。

## 新版功能与核查

- [并排比较示例](https://global-startup.org/#venturescope/legora/harvey,legalon,luminance)可选择一家基准公司和最多三家对照公司。支持按名称或域名搜索、移除、更换、导出 CSV 和复制浏览器地址。共同任务由档案中的产品资料匹配。手选对照单独标记。
- Startup Radar 在有产品依据的项目公司范围内按年度和赛道计算。每个样本的年度分母独立去重，不应解读为市场份额。Startup Insights 的图表根据当次查询生成，融资案例固定在注明的事件日期。
- 启动本地 Worker 后运行 `npm run product-test` 可检查品牌、对比分享、CSV 导出、赛道切换、报告和多个屏幕宽度。线上使用 `npm run product-test -- https://global-startup.org`。
- `node scripts/briefs.mjs` 将线上简报打印到 `output/pdf/Global-Startup-Insights.pdf`。含三份可核查的摘要。预览本地修改时可以把服务地址作为第一个参数。每次更新请检查分页、金额、资料日期和链接。
- 首页装饰地图使用 [Natural Earth 陆地轮廓数据](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson)。生成的点阵数据已随应用发布。需要重做点阵时才需将该数据文件的路径传给 `node scripts/build-world.mjs`。

## 域名和旧站共存

主入口为 [global-startup.org](https://global-startup.org/)。原站仍在 [英文版](https://global-startup.org/en) 等既有路径运行。按 [Cloudflare 路由规则](https://developers.cloudflare.com/workers/configuration/routing/routes/)在已代理的根域仅使用精确的 `global-startup.org/` 和独立的 `global-startup.org/venturescope/*`。无需变更 DNS、邮件或旧站 API。含 # 的站内链接可直接分享，根路径附加 ? 查询参数时可能落入旧站。www 主机未改动。保留原 workers.dev 地址作为兼容入口。收藏和试点撤回凭证随浏览器来源保存，跨域不会自动迁移。

## 本地复现

使用 Node.js 22.23.1、npm、已安装的 Google Chrome。用项目依赖的 Wrangler 4。以下命令仅初始化本地模拟数据库，默认本地服务不调用收费模型。

```sh
npm ci
npm run setup
npm run types
npm run check
npm test
npm run snapshot
npm run dev -- --ip 127.0.0.1 --port 8794 --inspector-port 0
```

另开终端运行以下命令。第三条手动执行开放数据采集，仅写入本地模拟库。

```sh
npm run smoke
npm run account-test
curl -fsS 'http://127.0.0.1:8794/__scheduled?cron=17+4+*+*+*'
curl -fsS 'http://127.0.0.1:8794/venturescope/api/health'
```

`GET /venturescope/api/companies` 获取公司目录、批次、事实 facts、历史事件 events、最近事件 event 和竞品候选 peers。`GET /venturescope/api/incubators` 返回原始机构 leads 和按 id 关联的调查结论 reviews。`POST /venturescope/api/analyze` 接收 JSON 字段 `query` 及可选的 `focus` 公司 slug、`localOnly` 布尔值。后者为 true 时跳过模型，仍需服务器匹配。接口限制提问 2 至 650 字符、请求体不超过 4096 字节。每个连接来源每分钟最多 8 次写请求、90 次读请求，按 Cloudflare 限流位置计数。公开目录缓存 120 秒。当前 API 返回整个样本，扩大到数万家之前应改为分页检索和服务端索引。

## 账户和 Stripe 订阅

在 [账户与订阅](https://global-startup.org/#plans) 注册通行密钥，建议登录后再添加备用密钥。会话为 14 天。每档方案限一个账户。没有邮箱重置，丢失所有密钥后不能使用账单邮箱接管账户。研究记录仅存当前浏览器，按账户区分。在共用设备上使用后请清除本机记录。

正式商户 boardx.us 使用 Stripe Payment Links 和托管账单门户。通过签名验证的结账、订阅与发票一致后开通深度分析。用户在 Stripe 使用付款邮箱验证后可取消续费。旧的试点登记不计为订阅。参阅[配置、异常订单与发布验收](docs/stripe-setup.md)。公开快照严格限制为七张公开表。

## 云端运营与验收

[英文研究入口](https://global-startup.org/venturescope/buyer#research)支持五个选型主题。Cloudflare 定期检查[三个公开需求来源](https://global-startup.org/venturescope/api/research-sources)，不发信。独立云端筛选任务仅做研究，现有客户仍可主动登录和订阅。需求候选、免费报价、模拟支付都不计首单。

运行 `npm run verify:cloud` 可检查云端运行状态。[公开运行记录](https://global-startup.org/venturescope/api/operations)不提供客户或财务数据。

```sh
npm run verify:m3
npm run verify:m3 -- --real-ai
npm run verify:public
```

前两条在独立临时本地库模拟签名付款，第二条经当前 Cloudflare 授权使用真实模型。第三条从公网三个入口各提交一次免费预览，会增加访问和预览计数，不会注册或付款。

Worker 每五分钟查找待交付需求、失败重试和到期来源。报告由后台在签名核验后投递到账户。五个产品的版本源每日刷新，优先读取官方代码仓库，部分产品有包仓库备用源。订阅状态决定额度，重复回调不能增加额度。正常业务无需开发机。

## 数据与编辑补充

Cloudflare 按 [Cron Trigger](https://developers.cloudflare.com/workers/configuration/cron-triggers/) 每天 04:17 UTC（北京时间 12:17）拉取 Wikidata 并去重，失败保留原有记录。当天新增数与最近运行状态在健康检查的 sync 中。生产首次触发前该字段为 null。定时任务不会推测或改写融资与项目归属。

独立的补充研究任务在设备端每周一北京时间 09:00 的 Codex 任务负责优先核查 YC、a16z 及 164 家机构未覆盖的项目、融资、估值与动态，执行增量更新和运营复盘，需要此设备可运行 Codex 且保留项目和账户授权。云端定时发现不依赖此设备。没有自动购买、自动投放、群发或扣款。

1. 先看 [项目与字段覆盖](exports/coverage.csv)、[逐公司缺口](exports/gaps.csv) 与 [机构调查](exports/incubator-reviews.csv)。在 `data/cohorts/*.json` 按批次增加公司，将 program、region、batch、year、source、proof、aiBasis、checked 分开记录。year 优先用该计划的批次年，滚动项目用在孵证明或展示年并在批次或调查说明中注明。用 UTC 核对日期。仅凭主题项目背景时用 cohort，明确产品业务使用 AI 时用 product。新增机构保留现有 lead ID，`data/reviews/*.json` 每条与一个 ID 对应，programs 必须是标准化项目名。机构增量先人工比对，不可用发现脚本直接覆盖原清单。2027 新批次先单列，切换统计年份时一并更新校验、测试和导出。
2. 在 `data/facts/*.json` 增加独立证据。字段为 website、kind、value、date、source、detail、checked。kind 为 team、valuation、funding、event。金额为正整数美元，date 为 YYYY-MM-DD，未注明日期的团队使用 null。注明估值口径，不把基金承诺、融资总额或二级交易价格写成一轮。无新资料保持空值。旧版已收录融资也会被合并，避免同笔重复录入。网站域名或名称变更先人工查验别名。团队补充脚本 `node --experimental-strip-types scripts/teams.mjs` 只生成本机候选，复审后再合并，保留开放数据标记。竞品由 `scripts/peers.mjs` 基于双方业务的共同任务生成，已知停运、仅项目背景、开放数据候选排除。
3. 运行 `npm run check`、`npm test`、`npm run snapshot` 和 `npm run delta`。最后一条将生成的公开 SQL 与本机忽略追踪的 `.local/published.sql` 比较，输出 `.local/delta.sql`。再执行 `node scripts/rehearse.mjs`，在内存中核对差异重放与快照的七张公开表。改名、撤下、不再符合要求的记录需单独复核，脚本不会自动删除。没有基线时，先用已发布版本的快照运行 `npm run audit`，一致后由对应的 `.local/seed.sql` 建立基线。
4. 只发布已核对且差异符合预期的小批资料。确认是目标 Cloudflare 账户、专用库和准确的新增明细。已有数据库勿重复初始化。非空增量可执行 `npx wrangler d1 execute DB --remote --file .local/delta.sql`。等待目录缓存过期，再执行 `npm run audit`。校验成功后才用 `cp .local/seed.sql .local/published.sql` 更新本机基线。新增的云端开放数据可能超过快照，复核它们的来源，避免覆盖已核实记录。
5. 代码变更先运行 `npx wrangler deploy --dry-run`，通过测试后用 `npm run deploy`。再运行 `npm run smoke -- https://global-startup.org` 和 `npm run product-test -- https://global-startup.org`。保留前一个 Worker 版本号，回退程序不会回退 D1。迁移另行备份与验证。刷新 `docs/coverage.md` 后运行 `python3 scripts/bundle.py`，复核 CSV、公开表白名单和 ZIP 文件。主文件为 `Global-Startup-database.zip` 和 `Global-Startup-source.zip`。旧文件名 `VentureScope-database.zip` 和 `VentureScope-source.zip` 指向内容相同的兼容副本。数据库文件仍为 `exports/venturescope.sqlite`。

可在获授权的 Cloudflare 环境执行下列只读查询，避免导出个人邮箱。

```sh
npx wrangler d1 execute DB --remote --command "SELECT * FROM daily ORDER BY day DESC LIMIT 7"
npx wrangler d1 execute DB --remote --command "SELECT plan,status,count(*) AS orders FROM billing_orders GROUP BY plan,status"
npx wrangler d1 execute DB --remote --command "SELECT * FROM syncs ORDER BY id DESC LIMIT 7"
```

## 新账户部署

当前配置绑定实际运行中的数据库和根域。复制到其他账户时先移除或更换 routes、首页 canonical 及站点链接，再分配唯一 Worker 名称，以 `npx wrangler d1 create` 创建独立 D1 并替换配置的名称和 ID，更新采集器联系网址与审计地址。使用 `npx wrangler d1 migrations apply DB --remote` 建表，再运行 `npm run seed`、`npx wrangler d1 execute DB --remote --file .local/seed.sql`、`npm run deploy`。发布前检查账户、计费、数据使用授权和域名。不要提交 OAuth 凭据、客户联系方式或生产导出。
