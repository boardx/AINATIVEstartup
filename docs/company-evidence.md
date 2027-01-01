# 公司证据检索与导出

2026 年 12 月 27 日的补充资料，以原目录 gs-06c0661e25fa64 的公司 ID 为准。

在[全球公司库](https://global-startup.org/#companies)展开「按客户、场景、团队或投资方查公司」。这一栏独立于下方原有公司名搜索。输入多个词会取交集，可选 YC、a16z、SEC 或有 AI 线索。索引只在展开后加载，筛选在浏览器本地完成。示例「用户研究」命中 35 家，「销售团队 客户关系管理」命中 8 家。公司名称旁展开可查原始链接及资料核对日期。原有全库 CSV 按原字段导出，补充字段由 evidence.csv 单独提供。

## 覆盖和限制

|指标|数量|
|---|---:|
|原有独立公司记录|23,309|
|含本轮补充资料|17,745|
|含非推断补充记录|17,670|
|公开披露和第三方记录|68,261|
|自动归纳的工作场景及客户类型|6,517|
|有相近产品候选的公司|3,629|
|有向候选关系|10,887|
|原有 AI 线索公司获得补充|6,257 / 10,513|
|YC 获得补充|6,382 / 6,383|
|Speedrun 获得补充|320 / 324|
|a16z 投资披露获得补充|822 / 1,407|
|SEC 获得补充|4,910 / 4,910|

不同来源覆盖存在交集。目录含技术邻近行业、非活跃公司、历史样本和无独立 AI 证据的申报主体。公开机构页面和镜像可能滞后，核对日期按所用文件记录。与原标签、原链接字段匹配的相同文本已排除。结构化字段有时描述同一件事，不可当作独立事件数、活跃公司数或付费客户数。无法用不同数据表的行数证明每家公司深度增长十倍。部分仅披露名称的机构条目仍然缺资料。

工作场景和客户类型来自规则匹配公开描述，保留「文本推断」标记。相近产品通过场景关联，最多展示三家，不代表直接竞争、采购或客户关系。未将推断添加到已核验的付费报告证据库。目录的团队展示人物不一概视为创始人。单独显示已标明日期的历史估值。SEC Form D 的拟发行额、已售额、投资人数和豁免条款只代表申报时记录，修订和多次申报不可累加为融资总额。

## 数据文件

- global-startup-evidence.sqlite 含原目录、evidence、comparable、provenance、全文搜索表 research_search 和 enriched 视图。
- evidence.csv 可按公司 ID 连接 directory.csv，evidence-coverage.json 提供覆盖率统计。CSV 做了表格公式防护。
- 分享所用资料时保留 catalog-notice.txt 和逐项来源。原文、图片、联系人、邮件和用户数据均不随这批补充资料分发。第三方许可和署名以所附说明为准。
- 公开来源包括 [YC-OSS](https://github.com/yc-oss/api)、[a16z](https://a16z.com/portfolio/)、[Speedrun](https://speedrun.a16z.com/companies)、[SEC Form D](https://www.sec.gov/data-research/sec-markets-data/form-d-data-sets)、[Presspool](https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding)、[WorknProof](https://www.worknproof.online/data) 等。公告示例见 [Cursor](https://cursor.com/en-US/blog/series-d)、[Anthropic](https://www.anthropic.com/news/anthropic-raises-30-billion-series-g-funding-380-billion-post-money-valuation)、[OpenAI](https://openai.com/index/accelerating-the-next-phase-ai/) 和 [ElevenLabs](https://elevenlabs.io/blog/series-d)。

## 本地复查

```sql
SELECT company_id, name, field, value, url, checked, kind
FROM enriched
WHERE field='工作场景' AND value LIKE '%用户研究%'
ORDER BY name;

SELECT name, field, value, checked, url
FROM enriched WHERE company_id='org-furtherai-com';

SELECT a.name, b.name AS candidate, c.reason
FROM comparable c
JOIN directory_profiles a ON a.id=c.company_id
JOIN directory_profiles b ON b.id=c.peer_id
WHERE a.id='cursor';
```

这是一次有版本的快照。线上补充字段在 Cloudflare 静态分片，日常运营调度不刷新这批分片。重新构建依赖原始公开数据快照。使用新的快照目录或归档旧目录后运行 scripts/refresh-depth.py，再用 scripts/build-depth.py、scripts/index-depth.py 构建。运行 scripts/verify-depth.py 和 node scripts/test-evidence-search.mjs 交叉校验 SQLite、CSV、索引和 128 份分片，确认无误后再发布。

运行 scripts/link-research.py 将原有研究成果独立附入数据库。editorial 表含 2,149 条公司资料，legacy_facts 含 1,062 条原有团队与融资估值记录，legacy_competitors 含 2,604 条原有候选关系。reviewed_profiles 有 255 条复核资料，reviewed_products 有 15 条产品复核，institution_audit 有 164 条机构调查。连接时优先使用固定 ID，否则同时匹配规范化名称与网站域名。无法唯一匹配时保留空值。旧资料表有交叉，不与新增记录相加。

discovery_queue 单独存放 14 条 WorknProof AI 候选，名称和域名均未匹配到原库，尚未完成身份核实，不计入线上目录。资料根据 [WorknProof](https://www.worknproof.online/data) 的 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 数据筛选和清洗。
