# Global Startup 公司目录

截至 2026 年 12 月 25 日，版本 `gs-06c0661e25fa64`。[全球公司库](https://global-startup.org/#companies)共有 23,309 个公司档案，是原有 2,149 家的 10.85 倍。深度样本已包含在全库中。10,513 家有 AI 相关线索，4,366 家同时有关联到 2024–2026 年的批次、申报、认证或其他记录。后一个条件无法单独证明成立时间或 AI 原生属性。

2026 年 12 月 26 日对同一快照的 23,309 个身份做了中英文逐一检查。中文 432 家、英文 359 家可以单独进入候选。每次需进一步对齐三家公司、同一业务任务和用户指定范围。补充表外的产品不因行业相似自动获得厂商核验标记。可运行 `node --experimental-strip-types scripts/audit-eligibility.mjs` 复查。

2026 年 12 月 26 日修订身份归属。按 [Rivet 自述](https://rivet.dev/startups/)合并 [YC W23](https://www.ycombinator.com/companies/rivet) 和 [Speedrun SR002](https://speedrun.a16z.com/companies/rivet)，保留两条机构来源。[另一家 YC F25](https://www.ycombinator.com/companies/rivet-design) 和仅同名的投资披露仍分开。目录标注 9 处同名投资披露，保留在候选关系中，不能用来证明投资。专题 CSV 将其放在 unconfirmedSameNameDisclosure 列。旧目录版本为 gs-01518312eb8334。

4 个仅提供表单、应用商店、短链或博客的项目保留 YC 来源，官网留空。旧域名与公司后缀不再自动显示为曾用名称。Inactive 按来源标注，不据此断言倒闭。4 家状态为 Inactive 的深度样本保留历史资料，不再作为现行竞品推荐。

Speedrun 中 [SR005 的 Variant](https://speedrun.a16z.com/companies/variant) 和 [SR006 的 Variant](https://speedrun.a16z.com/companies/variant-now) 是两个独立档案。分别对应 tryvariant.ai 和 variantnow.com，勿按名称合并。三家公司简报仍要求每家公司名称可区分。

跟踪的 8 家软件更新来源包括 Browser Use、LangChain、Mem0、LlamaIndex、n8n、AgentMail、Reducto 和 Magic Hour。后三家仅跟踪 Python SDK。动态记录独立于公司快照、融资和在营状态。只读复查按交付后下一个 UTC 日期起算，每家至多显示三条更新。标有 GitHub Atom 的条目可能包含预发布，时间为更新日。

两张补充表均以 revision 和 id 对应原档案，不增加公司总数。机构单源仅用于指定名单并保留机构出处。产品证据另有独立厂商资料，可用于同任务对照。二者均不能证明实际产品表现。执行 `node --experimental-strip-types scripts/export-profile-reviews.mjs` 和 `node --experimental-strip-types scripts/export-reviews.mjs` 可从同版快照重新导出。若档案身份或批次变化，须复核后再引用。

## 12 月 28 日的下载版

此包的目录版本为 `gs-b227c8e8f4872f`，包含 23,313 个去重档案，其中 10,518 家有 AI 线索，4,371 家另有近三年的记录。深度样本 2,154 家。此前的 12 月 25 日版和按其版本生成的云端补充材料单独保留。两个版本不混用身份键。Unisound 的旧投资组合身份已按官网合并到 TxO 公司档案，原始投资来源仍在。下载版不代表在线目录已经切换。

## 从哪里开始

| 文件 | 用途 | 记录数 |
|---|---|---:|
| [YC 与 a16z 近三年 AI 线索](../exports/yc-a16z-ai-2024-2026.csv) | 有 2024–2026 年 YC、Speedrun 或 TxO 批次且有 AI 线索，每家一行 | 1,850 |
| [机构单源核查表](../exports/reviewed-profiles.csv) | 2026-12-26 核对 93 家 YC、162 家 Speedrun 的机构档案、网站和批次。提供中英文业务说明与建议测试。Speedrun 档案中仅跨机构的 Rivet 有 YC 状态，其他公司经营状态未知。未实测产品，未核实营收、估值或融资。 | 255 |
| [产品证据补充表](../exports/reviewed-products.csv) | 2026-12-26 核验的 YC 发票处理、客服工单和 Speedrun 工业报价、用户模拟、内部资料检索公司。按 revision 和 id 关联全库，分列批次与厂商来源。验收问题尚未实测，Unknown 表示状态未知 | 15 |
| [YC 与 a16z 全部公司](../exports/yc-a16z.csv) | 按列对照 YC、投资、Speedrun、TxO、待确认披露与原始链接 | 7,999 |
| [机构关系](../exports/directory-yc-a16z.csv) | 一家公司可对应多条机构关系，按 id 关联 | 8,116 |
| [全库](../exports/directory.csv) | 按 id 去重，links 保留来源数组 | 23,313 |
| [融资线索](../exports/directory-financing.csv) | 分列存储申报已售额、报道数字和历史区间。切勿直接求和 | 8,629 |
| [全库 SQLite](../exports/directory.sqlite) | directory_profiles、directory_meta 及视图 directory_evidence、yc_a16z_companies | 23,313 家 |
| [深度样本 SQLite](../exports/venturescope.sqlite) | 通过 slug 关联公司、团队人物、单轮融资、估值、动态和竞品候选 | 2,154 家 |

`companies.csv`、`yc-a16z-core.csv`、`coverage.csv` 和 `gaps.csv` 等对应[深度样本](coverage.md)。全库与深度样本可用 slug 关联，历史更名会保留旧档案。公司名和历史域名可能改变，id 用于本版内关联，跨版本对照应结合原始来源和机构 ID。

## 批次与身份核对

| 入营年 | [YC](https://global-startup.org/#cohorts/YC) | 其中 AI 线索 | [Speedrun](https://global-startup.org/#cohorts/speedrun) | 其中 AI 线索 |
|---|---:|---:|---:|---:|
| 2024 | 590 | 459 | 58 | 34 |
| 2025 | 623 | 510 | 102 | 80 |
| 2026 截至核对日 | 853 | 638 | 139 | 128 |
| 合计 | 2,066 | 1,607 | 299 | 242 |

- [YC-OSS](https://github.com/yc-oss/api) 为第三方公开镜像。6,424 个组织中排除 42 个早期非营利组织，另收录一条有[独立资料](https://grid.harvard.edu/post/dr-ahmed-kerwan-founder-and-ceo-taxo)的 Taxo S24 记录，共 6,383 家。三年内镜像有 2,065 家，另计 Taxo。全期含 39 条已公开的 2027 年批次，均未计入近三年。
- 根据 YC 公司页将 [Deeptrace](https://www.ycombinator.com/companies/deeptrace) 的 W26 和 [The Context Company](https://www.ycombinator.com/companies/the-context-company) 的 S25 更正为 F25，将 [FurtherAI](https://www.ycombinator.com/companies/furtherai) 的 S24 更正为 W24。春季以 P 表示，查询也接受 X。
- [a16z](https://global-startup.org/#cohorts/a16z) 含 [投资组合](https://a16z.com/portfolio/)及[投资披露](https://a16z.com/investment-list/)共 1,407 条记录，其中 9 条与 Speedrun 的身份关联仅依据名称，需要继续核实。另有 [Speedrun](https://speedrun.a16z.com/companies) 324 家、TxO 2 家，三类去重后为 1,718 家。Speedrun 包含 SR001–SR007 目录 321 家和独立历史证据 3 家，分别为 Eragon、Fundamental Research Labs、SF Data。首批 25 家属于 2023 年。投资公告只标记可核对的公告日，未知年份留空，不从投资或成立时间推断批次。
- YC 与 a16z 有 102 家交叉。按可核对的官网域名、机构 ID、历史域名与更名证据合并。只同名的公司保留独立身份，冲突记录留待核实。公开目录无法涵盖未披露和隐身公司，缺少域名的记录仍有漏合并风险。
- 近三年专题表将跨项目公司计一次，并包括两条 TxO 记录。有官网的公司共 1,813 家、团队人数 1,786 家、经营状态 1,610 家。来源记录为 Active 的有 1,525 家。状态和团队规模以来源记录时间为准，未逐家实时确认。Rivet 的人数和状态来自 YC 档案，机构资料可能处于不同日期。

## 数据质量

- AI 线索来自标签、产品文字或数据库领域分类。打开公司资料查看 aiBasis 和来源。未标注不表示公司与 AI 无关。顾问对新增候选使用更严格的状态、网站、业务任务和证据限制，历史档案不会被当作当前业务直接推荐。
- 全库有 HTTPS 官网 9,603 家、团队人数 6,440 家、状态 6,559 家、成立年 4,082 家。510 家同时缺少官网和业务简介。旧 HTTP 域名可用于比对身份，未经确认不自动转换为 HTTPS 网站。缺失融资或估值留空。
- 美国 [SEC Form D](https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets) 使用 2024 年第一季度至 2026 年第三季度的公开文件，保留 4,910 家符合筛选条件的科技发行人。secSoldUSD 指单份申报所列已售金额，不能据此认定实际到账、单轮融资、估值或营业收入。韩国创业企业名录中的日期表示认证记录。综合来源、许可与处理说明见[署名文件](../exports/directory-notice.txt)。
- [完整统计](../exports/directory-stats.json)中 ycAI、speedrunAI 与 portfolioAI 对应三年内各自有年份的证据。providers 按来源计数，会互相重叠。未将客户信息、付款记录或运营日志写入下载包。

## 查询和复验

[全库 API](https://global-startup.org/venturescope/api/directory)支持 group、year、batch、ai、q、page、limit。limit 上限 100，网页每页 25 行。[近三年 YC AI 线索](https://global-startup.org/venturescope/api/directory?group=yc&year=recent&ai=1)和 [Speedrun SR007](https://global-startup.org/venturescope/api/directory?group=speedrun&batch=SR007)按同一条机构关系核对批次和年份。旧 companies 接口默认返回深度样本。健康接口的 directory.total 为全库数，companies 为深度样本数。

```sql
SELECT name, ycBatch, speedrunBatch, txoBatch, website, aiBasis
FROM yc_a16z_companies
WHERE recentCohort = 1 AND ai = 1
ORDER BY name;
```

`npm run snapshot` 从 data 目录重建两套公开快照，`npm run verify:directory` 对照线上和本地统计。`python3 scripts/bundle.py` 检查 SQLite、CSV 和两份压缩包。批量来源按核对日发布，更新后先验证分片和关键关系，再切换版本。云端现有的定时发现和软件动态仍在运行。本次新增批量来源尚未接入无人值守的全量刷新。
