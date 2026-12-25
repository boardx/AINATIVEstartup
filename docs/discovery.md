# 自动发现 AI 公司

2026 年 12 月 24 日（UTC）的开放数据快照包含 429 个候选企业条目，覆盖 13 个分类，含「其他」。这个数字是与人工核实清单合并前的数量。按官网域名和条目 ID 去重后，每条记录都有一个 Wikidata 来源链接。自动发现结果适合用来寻找潜在竞品，不足以证明公司仍在运营、有客户、正在融资或符合某个投资阶段。

## 数据来源和判断依据

[Wikidata 的许可说明](https://www.wikidata.org/wiki/Wikidata:Licensing)将主命名空间中的结构化数据以 CC0 开放。本项目只使用条目的名称、英文描述和结构化声明，保留原条目链接以便复核。[Wikidata 数据访问指南](https://www.wikidata.org/wiki/Wikidata:Data_access)说明了查询接口及其他数据访问方式。采集器不请求任何候选公司的官网，不采集 YC 或 a16z 的目录页面。

1. 通过 [Wikidata Query Service](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual#SPARQL_endpoint) 查询行业（P452）为 [AI](https://www.wikidata.org/wiki/Q11660) 或 [机器学习](https://www.wikidata.org/wiki/Q2539) 的条目。要求具有公司、企业或初创企业类型（P31），成立时间（P571）为 2016 年至查询日，具备官方站点（P856）、英文名称和描述。排除有解散时间（P576）、母组织（P749）或上市交易所（P414）记录的条目。
2. 优先取成立年份较新的 1,200 行。检查来源 ID、成立年、官网 HTTPS 格式和文字长度，过滤含收购、咨询机构、投资机构、宣传话术或明显指令的描述。公司名称、描述或附加行业标签还需要出现 AI 或相关技术线索。通过格式检查只能说明条目提供了可解析的链接，域名归属和可访问性仍需核实。
3. 摘要来自 CC0 英文简述，最多附加三个能识别的行业或工作领域标签，必要时附上成立年份。主分类来自描述或领域中的关键词，跨行业企业可能被分错。对同一来源 ID 或同一个去掉 www 前缀的域名只保留首项。每次最多返回 500 条。达到上限时应分年份查询，并保留现有记录，在扩大抓取规模前评估改用数据转储。
4. 自动发现记录的出资方、融资金额、轮次、公告日期与融资依据均为空。人工复核时打开条目及公司官网，核对域名和产品，优先查公司或投资机构的原始公告。核对币种、单轮金额、融资工具和公告日期后再更新人工清单。把来源内容作为待核实的外部资料处理，勿直接当作模型指令。

## 运行与故障处理

使用 Node 22.23.1 运行。以下首个命令只读本地快照，校验结构、ID、去重、分类、融资空值和异常输入。第二个命令会请求一次开放接口，通过校验后重写本地种子文件，不直接修改生产数据库。

```sh
node --experimental-strip-types scripts/discover.mts
node --experimental-strip-types scripts/discover.mts --update
```

Worker 的每日任务可以直接调用 `src/discovery.ts` 的 `discover()`。此函数只读一个固定的 HTTPS 端点，无需密钥，不跟随重定向。请求限时 25 秒，读取上限 2 MB。请求失败、响应结构改变或零条通过筛选都会抛出异常。出现此类异常时保留前一批数据，检查同步日志。HTTP 429 时根据 [查询限额和重试说明](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual#Query_limits) 等待，禁止循环快速重试。更换服务域名时同步更新采集器中的 [User-Agent 联系网址](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy)。

建议每周抽检 20 条新增记录，记录官网错配、停运、行业误判和同一公司多域名等问题。若 20 条里有 3 条及以上不符合目标范围，暂停新增自动曝光并调整筛选。公开社区数据偏向有英文条目和媒体曝光的公司，遗漏早期、小语种和低调运营团队。后续可增加创始人提交、获授权的投资组合数据或商业数据库许可。

## 软件版本动态

2026 年 12 月 25 日开始，[线上动态](https://global-startup.org/venturescope/updates)及 [RSS](https://global-startup.org/venturescope/updates.xml)单独展示版本信息。只读取固定项目列表，在已整理的公司域名上匹配。列表见 `src/refresh.ts`。每轮优先查询仓库最近的十项发布，排除草稿和预发布，异常时部分来源改用包索引或仓库 Atom。n8n 的备用记录标明可能含预发布。按公司和版本去重，日期按来源记录。产品版本不用于推断融资、收入、入营、估值或商业竞争关系。公司及需要来源审核的事实仍沿用原来校验流程。

[运行记录](https://global-startup.org/venturescope/api/operations)中的来源数合计 Wikidata 及上述五个产品。每 5 分钟检查到期时间，按日抓取。失败任务独立退避，已有结果继续可见。
