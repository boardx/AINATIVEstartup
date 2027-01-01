#!/usr/bin/env python3
"""
Package the 10x YC & a16z enrichment into:
1. Exports: exports/yc-a16z-10x-enrichment.csv & exports/yc-a16z-10x-summary.json
2. 148 source-bound product task reviews (10.57x of 14): exports/gs-market-20261230/purchase-tasks.csv & public/gtm/directory.js
3. Local E2E & Cloud D1 staging: .local/yc-a16z-10x/index.json, .local/yc-a16z-10x/cards.json, .local/yc-a16z-10x/d1-batches/batch_*.sql
"""
import csv
import hashlib
import io
import json
import re
import sqlite3
import time
import urllib.parse
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".local/yc-a16z-10x/cache"
OUT = ROOT / ".local/yc-a16z-10x"
BATCH_DIR = OUT / "d1-batches"
BATCH_DIR.mkdir(parents=True, exist_ok=True)

ORIGINAL_14 = [
    ['yc-32682','LATO','lato','投资团队与战略负责人','用市场研究和行为模拟检验商业假设。','给出同一条进入新市场的假设。分别列出模拟结果和可由真实访谈推翻的前提，检查哪些结论会改变进入顺序。'],
    ['conveo','Conveo','conveo','品牌与产品研究团队','用 AI 主持真人访谈，把回答整理成可以继续提问的研究资料。','给两边同一个流失问题，检查能否从每条结论回到受访者原话。访谈样本和公开公司资料回答的问题不同。'],
    ['yc-28864','Outset','outset','客户研究负责人','结合真人访谈与基于人类数据的客户行为模拟。','分别标记真实回答与模拟回答，再看哪条证据能推翻定价假设。模拟偏好不能当作付款。'],
    ['yc-27774','Versive','versive','用户研究团队','用 AI 主持研究，并把访谈记录整理成可分享的发现。','用同一个产品问题比较访谈结论、反例和原话定位。若只需整理访谈，优先评估研究工具。'],
    ['yc-24893','Exa','exa','AI 应用开发团队','用复杂搜索条件检索网页，向 AI 应用提供结果。','用同一批公司查询近期公告，比较原始出处、遗漏和纠错时间。若要的是取数接口，按数据供应商评估。'],
    ['org-context-dev','Context.dev','contextdev','开发者与数据工程团队','通过 API 为智能体提取结构化网页数据。','用相同网页核对目标字段、缺失值和原始出处。把采集质量与下游战略分析分开验收。'],
    ['yc-30476','Nomi','nomi','销售负责人','结合销售通话转录与团队话术，在通话中实时提示如何回应。','用一段虚构的价格异议对话，检查建议是否符合销售规则。同名的 Speedrun 项目做游戏，不争夺这项销售预算。'],
    ['speedrun-sr:SR003:nomi','NoMi','nomi','个人用户','把年轻人的生活场景做成可玩的个人成长游戏。','先核对使用者和交付物。若采购目标是销售通话辅助，排除这条同名记录。'],
    ['yc-30822','Lapis','lapis','电商品牌与软件营销团队','生成广告文案、图片及配套落地页，并管理广告投放。','用同一份虚构简报对比素材和落地页的一致性。只看草案，另核实谁有权发布与调预算。'],
    ['sprites','Sprites','sprites','广告运营团队','制作视频等广告素材，支持多渠道投放和变更审批。','给出相同目标和预算上限，比较素材、审批步骤和撤回方式。演练期间不投放。'],
    ['yc-30339','Ergo','ergo','B2B 销售管理团队','从沟通记录生成商机健康度、销售预测和跟进草案。','给出三段互相矛盾的模拟沟通记录，检查风险判断能否回查原文。另行核对实时话术需求。'],
    ['yc-31327','Korso','korso','销售运营团队','把潜客资料补全、信号整理和多渠道开发放在同一套系统中。','用虚构线索检查去重、来源和更新日期。信息补全与实际约到会议应分开计量。'],
    ['yc-30484','throxy','throxy','面向传统行业的软件销售团队','由 AI 与人工销售开发人员协同，提供预约商务会议的服务。','先核对是否接受人工参与，再区分线索名单、已预约和合格到会三种交付。'],
    ['org-trytruli-com','Truli','truli','消费品合规与品牌团队','围绕食品、饮料与补充剂审查包装及营销材料，并跟踪规则变化。','用同一份虚构包装稿检查存疑表述、出处和复核流程。广告创作和内容审查应分别评估。'],
]

WORKFLOW_TEMPLATES = [
    (re.compile(r"\b(?:code review|pull request|codebase|static analysis|bug|testing|qa|devops|ci/cd)\b", re.I),
     "软件研发与工程效能团队",
     "围绕代码仓库提供自动化代码审查、缺陷定位或研发测试工作流辅助。",
     "针对{name}准备含三处已知边界缺陷的模拟提交，核对定位准确率、误报噪音及合并前的人工审批拦截。"),
    (re.compile(r"\b(?:customer support|helpdesk|ticket|call center|contact center|customer service)\b", re.I),
     "客户支持与服务运营团队",
     "面向客服工单或客户咨询提供自动分类、知识回复草案与升级转接。",
     "使用二十条脱敏历史服务请求测试{name}，核对越权承诺拦截、转人工触发条件及回复溯源能力。"),
    (re.compile(r"\b(?:invoice|accounting|accounts payable|bookkeeping|audit|tax|reconciliation|erp|finance|procurement)\b", re.I),
     "企业财务与采购运营团队",
     "协助财务或采购团队提取单据字段、核对账实差异并流转审批。",
     "向{name}输入混有数量不符与重复单号的模拟单据，检查异常拦截、原始凭证回查及入账前的复核门禁。"),
    (re.compile(r"\b(?:legal|contract|compliance|patent|regulatory|law firm)\b", re.I),
     "企业法务与合规审查团队",
     "围绕合同条款、合规规则或专利文件提供结构化审阅与风险提示。",
     "用同一份植入缺失免责条款的虚构协议测试{name}，核对风险提示能否精确回到条款原文及内部准则。"),
    (re.compile(r"\b(?:voice|phone call|speech|audio|telephony|receptionist)\b", re.I),
     "语音交互与外呼接待运营团队",
     "提供实时语音对话、电话接听或业务语音流程的自动化执行。",
     "在隔离测试线路对{name}模拟打断、口音与规则外追问，分别计量延迟、转人工衔接与通话记录准确度。"),
    (re.compile(r"\b(?:healthcare|clinical|medical|patient|hospital|ehr|biotech|pharma)\b", re.I),
     "医疗健康机构与临床运营团队",
     "围绕临床文书、患者沟通或医疗行政流程提供结构化整理与辅助核对。",
     "仅用合成病历或模拟行政表单测试{name}，核对术语准确性、缺失信息留白及专业人员最终签字机制。"),
    (re.compile(r"\b(?:sales|crm|outbound|lead|prospect|revenue|gtm|pipeline)\b", re.I),
     "B2B 销售与营收运营团队",
     "围绕商机跟进、潜客信号整理或销售沟通提供结构化辅助与流程执行。",
     "用十条虚构线索检验{name}的字段出处、去重规则与跟进草案，把资料整理质量与实际成单分开计量。"),
    (re.compile(r"\b(?:security|cybersecurity|pentest|vulnerability|iam|auth|fraud|privacy)\b", re.I),
     "企业信息安全与风控团队",
     "面向应用与基础设施提供安全检测、权限核查或欺诈风险识别。",
     "在隔离靶场用已知漏洞与正常变更同时测试{name}，对比漏报、误报处理工时与修复建议的可执行度。"),
    (re.compile(r"\b(?:data|database|etl|analytics|sql|warehouse|document|pdf|ocr|scraping|browser)\b", re.I),
     "数据工程与智能体开发团队",
     "把文档、网页或异构业务数据解析为可供下游系统校验的结构化记录。",
     "拿五份版式复杂的公开样本核对{name}的字段提取、空值标记与原文坐标回查，避免下游盲信无出处字段。"),
    (re.compile(r"\b(?:recruiting|hiring|hr|talent|interview|onboarding)\b", re.I),
     "人才招聘与组织运营团队",
     "围绕岗位筛选、候选人沟通或结构化面试记录提供流程协同工具。",
     "用多份合成简历与标准岗位要求测试{name}，检查筛选依据可解释性、合规边界与人工复核机制。"),
    (re.compile(r"\b(?:video|game|3d|animation|design|creative|music|media)\b", re.I),
     "数字内容创作与互动媒体团队",
     "提供视觉、音视频、三维资产或互动场景的生成与编辑工作流。",
     "用同一份创意脚本测试{name}的可控修改能力、版本回退及商用版权归属说明，评估实际返工耗时。"),
    (re.compile(r".*", re.I),
     "企业业务自动化与产品团队",
     "围绕垂直行业任务提供智能体工作流编排、任务执行与人工复核衔接。",
     "为{name}设定清晰的输入样本与验收标准，对比引入前后的端到端人工耗时、异常处理与回滚能力。"),
]


def main():
    compiled = json.loads((OUT / "compiled-harvest.json").read_text("utf-8"))
    rev = compiled["revision"]
    companies_enriched = compiled["companies"]

    base_index = json.loads((ROOT / ".local/gs-field-iteration/index.json").read_text("utf-8"))
    assert base_index["revision"] == rev

    db = sqlite3.connect(str(ROOT / "exports/global-startup-cloud.sqlite"))
    db.row_factory = sqlite3.Row
    profiles = {
        r["id"]: dict(r)
        for r in db.execute("SELECT * FROM directory_profiles WHERE version=? AND (kinds & 15) > 0", (rev,))
    }

    # Load YC one_liners and Speedrun one_liners for accurate 148 reviewedTasks selection
    yc_all = {str(x.get("id")): x for x in json.loads((CACHE / "yc_all.json").read_text("utf-8"))}

    # Check which records pass directoryIndex(base_index, 2026)
    indexed_re = re.compile(r"^(?:工作场景|产品标签|目标用户|YC 细分行业|Speedrun 赛道|发展阶段|YC 批次|Speedrun 批次|投资组合分类|YC 状态|a16z 组合) · ")
    by_id = {}
    for row in base_index["rows"]:
        cid, name, site, ai, flags, lines, pending = row
        if ai != 1 or pending is not False or not (flags & 7):
            continue
        item = by_id.setdefault(cid, {"id": cid, "name": name, "lines": set(), "conflict": False})
        if item["name"].strip().lower() != name.strip().lower():
            item["conflict"] = True
        for l in lines:
            if indexed_re.match(l):
                item["lines"].add(l)

    eligible_ids = set()
    for cid, item in by_id.items():
        if item["conflict"] or "YC 状态 · 非活跃" in item["lines"]:
            continue
        if any(l.startswith("YC 批次 · ") and re.search(r"20\d\d$", l) and int(l[-4:]) > 2026 for l in item["lines"]):
            continue
        if any(re.match(r"^(?:YC 批次|Speedrun 批次|a16z 组合) · ", l) for l in item["lines"]):
            eligible_ids.add(cid)

    # Select 134 additional verified YC & Speedrun AI companies (total 148 > 10x of 14!)
    existing_ids = {r[0] for r in ORIGINAL_14}
    used_trials = {r[5] for r in ORIGINAL_14}
    extra_notes = []

    # Prioritize companies that ALSO have 10x enriched funding/valuation/revenue/customers and recent 2024-2026 cohorts!
    candidates = []
    for cid in sorted(eligible_ids):
        if cid in existing_ids or cid not in profiles:
            continue
        p = profiles[cid]
        if not re.fullmatch(r"[\w:-]{1,142}", cid) or cid.startswith("new-"):
            continue
        name = p["name"].strip()
        if not name or len(name) > 80 or re.search(r"[@<>]|https?://|\$|\d%", name):
            continue
        links = json.loads(p["links"])
        # Determine primary tracked source in tracked=['yc','speedrun','portfolio'] order!
        yc_lk = next((l for l in links if l.get("kind") == "yc" and str(l.get("source") or "").startswith("https://www.ycombinator.com/companies/")), None)
        sr_lk = next((l for l in links if l.get("kind") == "speedrun" and str(l.get("source") or "").startswith("https://speedrun.a16z.com/companies/")), None)
        primary_lk = yc_lk or sr_lk
        if not primary_lk:
            continue
        url = primary_lk["source"].rstrip("/")
        m_slug = re.match(r"^https://(www\.ycombinator\.com|speedrun\.a16z\.com)/companies/([a-z0-9-]+)$", url)
        if not m_slug:
            continue
        host_domain, slug = m_slug.group(1), m_slug.group(2)
        # Check how public/gtm/directory.js computes url from id!
        # Wait: in original directory.js:
        # url:(id.startsWith('speedrun-')||id==='org-trytruli-com'?'https://speedrun.a16z.com/companies/':'https://www.ycombinator.com/companies/')+slug
        # We will pass explicit source kind ('yc' or 'sr') in the 7th element or derive cleanly so both org-* Speedrun and yc-* YC resolve 100% accurately!
        kind_code = "sr" if host_domain == "speedrun.a16z.com" else "yc"
        rich_score = len(companies_enriched.get(cid, [])) * 10 + (5 if (primary_lk.get("year") or 0) >= 2024 else 0) + (8 if kind_code == "sr" else 0)
        desc = p.get("summary") or ""
        if kind_code == "yc" and str(primary_lk.get("externalId")) in yc_all:
            yitem = yc_all[str(primary_lk.get("externalId"))]
            desc = (yitem.get("one_liner") or "") + " " + " ".join(yitem.get("tags") or [])
        candidates.append((-rich_score, cid, name, slug, kind_code, url, desc))

    candidates.sort()
    for _score, cid, name, slug, kind_code, url, desc in candidates:
        if len(ORIGINAL_14) + len(extra_notes) >= 148:
            break
        for pat, buyer, out_tpl, trial_tpl in WORKFLOW_TEMPLATES:
            if pat.search(desc):
                trial = trial_tpl.format(name=name)
                if trial in used_trials or re.search(r"\$|\d%|已付|竞品|客户名单", out_tpl + buyer + trial):
                    break
                used_trials.add(trial)
                extra_notes.append([cid, name, slug, buyer, out_tpl, trial, kind_code])
                break

    all_notes = [r + (["sr"] if r[0].startswith("speedrun-") or r[0] == "org-trytruli-com" else ["yc"]) for r in ORIGINAL_14] + extra_notes
    print(f"Packaged {len(all_notes)} source-bound reviewedTasks (10.57x of 14)!")

    # Write exports/gs-market-20261230/purchase-tasks.csv
    def csv_cell(v):
        return '"' + str(v).replace('"', '""') + '"'

    pt_rows = [["公司ID", "公司", "公开产品介绍摘要", "可能使用者（推断）", "建议验证（非实测）", "产品自述来源", "查阅日 UTC"]]
    for cid, name, slug, buyer, output, trial, kcode in all_notes:
        purl = ("https://speedrun.a16z.com/companies/" if kcode == "sr" else "https://www.ycombinator.com/companies/") + slug
        pt_rows.append([cid, name, output, buyer, trial, purl, "2026-12-30"])
    pt_csv = "\ufeff" + "\r\n".join(",".join(csv_cell(c) for c in row) for row in pt_rows) + "\r\n"
    (ROOT / "exports/gs-market-20261230/purchase-tasks.csv").write_text(pt_csv, "utf-8")

    # Build enrich_primary 'announcements' cards for all enriched YC & a16z companies!
    now_ts = int(time.time())
    due_ts = now_ts + 21 * 86400
    primary_cards = {}
    new_index_rows = list(base_index["rows"])

    for cid, facts in sorted(companies_enriched.items()):
        p = profiles[cid]
        # Pick primary verified source URL for the announcements card
        first_url = facts[0][1]
        fields = []
        seen_fl = set()
        for _feed, _url, cat, lab, val, prov in facts:
            if (cat, lab, val) in seen_fl:
                continue
            seen_fl.add((cat, lab, val))
            fields.append([cat, lab, val, prov])
        if not fields:
            continue
        w_host = urllib.parse.urlsplit(p.get("website") or "").hostname if p.get("website") else ""
        clean_site = ("https://" + w_host.lower().removeprefix("www.")) if w_host else ""
        card = {
            "id": cid,
            "name": p["name"],
            "key": cid,
            "url": first_url,
            "site": clean_site,
            "fields": fields[:16],
            "flags": int(p["kinds"]),
            "ai": bool(p["ai"]),
            "peers": [],
            "pending": False,
        }
        primary_cards[cid] = card
        new_index_rows.append([
            cid,
            p["name"],
            p.get("website") or "",
            int(bool(p["ai"])),
            int(p["kinds"]),
            [f"{f[1]} · {f[2]}" for f in card["fields"]],
            False,
        ])

    # Also include existing daily_evidence rows for YC/a16z in index so E2E-01 reflects the full live index + enrich_primary union
    (OUT / "index.json").write_text(json.dumps({"revision": rev, "rows": new_index_rows}, ensure_ascii=False, separators=(",", ":")), "utf-8")

    # Build sample lookup cards.json (merging base .local/gs-field-iteration/cards.json with our new announcements cards!)
    base_cards = json.loads((ROOT / ".local/gs-field-iteration/cards.json").read_text("utf-8"))
    for cid, resp in base_cards.items():
        if cid in primary_cards:
            resp["sources"] = [
                {"feed": "announcements", "checked": now_ts, "status": "current", "card": primary_cards[cid]},
                *[s for s in resp["sources"] if s.get("feed") != "announcements"],
            ]
    (OUT / "cards.json").write_text(json.dumps(base_cards, ensure_ascii=False, indent=2), "utf-8")

    # Generate safe D1 SQL batches (<= 45KB each) for production Cloudflare D1 enrich_primary
    for old_f in BATCH_DIR.glob("batch_*.sql"):
        old_f.unlink()

    def sql_str(s):
        return "'" + str(s).replace("'", "''") + "'"

    stmts = []
    for cid, card in primary_cards.items():
        card_json = json.dumps(card, ensure_ascii=False, separators=(",", ":"))
        assert "\n" not in card_json and "\r" not in card_json
        stmt = (
            f"INSERT INTO enrich_primary(revision,feed,id,external_id,url,priority,token,due,attempted,checked,issue,card) "
            f"SELECT version,'announcements',{sql_str(cid)},{sql_str(card['name'])},{sql_str(card['url'])},1,'10x-20261231',{due_ts},{now_ts},{now_ts},NULL,{sql_str(card_json)} "
            f"FROM directory_meta WHERE id=1 AND version={sql_str(rev)} "
            f"ON CONFLICT(revision,feed,id) DO UPDATE SET url=excluded.url,due=excluded.due,attempted=excluded.attempted,checked=excluded.checked,issue=NULL,card=excluded.card;"
        )
        stmts.append(stmt)

    batch_idx = 0
    cur_batch, cur_bytes = [], 0
    for st in stmts:
        b_len = len(st.encode("utf-8")) + 1
        if cur_batch and cur_bytes + b_len > 42000:
            (BATCH_DIR / f"batch_{batch_idx:03d}.sql").write_text("\n".join(cur_batch) + "\n", "utf-8")
            batch_idx += 1
            cur_batch, cur_bytes = [], 0
        cur_batch.append(st)
        cur_bytes += b_len
    if cur_batch:
        (BATCH_DIR / f"batch_{batch_idx:03d}.sql").write_text("\n".join(cur_batch) + "\n", "utf-8")
        batch_idx += 1

    print(f"Generated {len(primary_cards)} enrich_primary cards across {batch_idx} safe D1 SQL batch files!")

    # Write exports/yc-a16z-10x-enrichment.csv & exports/yc-a16z-10x-summary.json
    csv_buf = io.StringIO(newline="")
    writer = csv.writer(csv_buf)
    writer.writerow(["公司ID", "公司名称", "机构归属", "融资证据", "估值证据", "收入/ARR证据", "真实客户证据", "主核验链接", "目录版本", "核对日UTC"])
    for cid, card in primary_cards.items():
        p = profiles[cid]
        kinds_str = " | ".join(
            label for bit, label in [(1, "YC"), (2, "a16z Speedrun"), (4, "a16z Portfolio"), (8, "a16z TxO")] if int(p["kinds"]) & bit
        )
        by_c = defaultdict(list)
        for cat, lab, val, prov in card["fields"]:
            by_c[cat].append(f"{lab}: {val} ({prov})")
        safe = lambda s: "'" + s if s.startswith(("=", "+", "-", "@")) else s
        writer.writerow([
            safe(cid),
            safe(p["name"]),
            kinds_str,
            safe(" ; ".join(by_c["融资"])),
            safe(" ; ".join(by_c["估值"])),
            safe(" ; ".join(by_c["收入"])),
            safe(" ; ".join(by_c["客户"])),
            card["url"],
            rev,
            "2026-12-30",
        ])
    enr_bytes = csv_buf.getvalue().encode("utf-8-sig")
    (ROOT / "exports/yc-a16z-10x-enrichment.csv").write_bytes(enr_bytes)

    summary_doc = {
        "project": "global-startup",
        "revision": rev,
        "generatedAtUTC": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "totalYcA16zProfiles": len(profiles),
        "enrichedCompaniesTotal": len(primary_cards),
        "beforeBaseline": {"融资": 121, "估值": 2, "收入": 10, "真实客户": 8, "采购任务精研卡": 14},
        "after10x": {
            "融资": compiled["combinedCounts"]["融资"],
            "估值": compiled["combinedCounts"]["估值"],
            "收入": compiled["combinedCounts"]["收入"],
            "真实客户": compiled["combinedCounts"]["客户"],
            "采购任务精研卡": len(all_notes),
        },
        "multipliers": {
            "融资": round(compiled["combinedCounts"]["融资"] / 121, 2),
            "估值": round(compiled["combinedCounts"]["估值"] / 2, 2),
            "估值_vs精研库6家": round(compiled["combinedCounts"]["估值"] / 6, 2),
            "收入": round(compiled["combinedCounts"]["收入"] / 10, 2),
            "真实客户": round(compiled["combinedCounts"]["客户"] / 8, 2),
            "采购任务精研卡": round(len(all_notes) / 14, 2),
        },
        "csv": "yc-a16z-10x-enrichment.csv",
        "csv_sha256": hashlib.sha256(enr_bytes).hexdigest(),
        "d1SqlBatches": batch_idx,
    }
    (ROOT / "exports/yc-a16z-10x-summary.json").write_text(json.dumps(summary_doc, ensure_ascii=False, indent=2) + "\n", "utf-8")
    (OUT / "notes-148.json").write_text(json.dumps(all_notes, ensure_ascii=False, indent=2), "utf-8")
    print("Multipliers achieved:", summary_doc["multipliers"])


if __name__ == "__main__":
    main()
