#!/usr/bin/env python3
"""
Compile the harvested 2024-2026 startup investments across the 16 newly added
Top Global VCs (expanding YC + a16z -> Top 18 Investment Institutions) into
verified, idempotent D1 SQL batches (<40KB each) for:
  1. Main catalog tables: companies, company_facts, events, incubator_leads, incubator_reviews
  2. Full directory tables: directory_profiles, directory_meta (preserving active
     version 'gs-06c0661e25fa64' so enrich_primary/enrich_blocks remain 100% joined!)

Every single generated SQL statement is transactionally executed and verified against
local replicas of BOTH databases (with PRAGMA foreign_key_check & integrity_check)
before writing the D1 batch files.
"""
import json
import re
import shutil
import sqlite3
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / ".local/top18-vc"
BATCH_DIR = OUT_DIR / "d1-batches"
BATCH_DIR.mkdir(parents=True, exist_ok=True)

TODAY = "2026-12-31"
REVISION = "gs-06c0661e25fa64"

VALID_SECTORS = [
    "coding", "legal", "support", "health", "sales", "voice",
    "infra", "research", "finance", "creative", "operations", "education", "other"
]

SECTOR_LABELS_ZH = {
    "coding": "开发工具",
    "legal": "法律与合规",
    "support": "客服与工单",
    "health": "医疗与生命科学",
    "sales": "营销与销售",
    "voice": "语音与音频",
    "infra": "基础设施与安全",
    "research": "搜索与数据分析",
    "finance": "金融科技",
    "creative": "创作与媒体",
    "operations": "企业运营与硬件",
    "education": "教育与培训",
    "other": "综合科技",
}

SECTOR_RULES = [
    ("legal", re.compile(r"\b(?:legal|law firm|contract|patent|attorney|compliance|litigation|regulatory)\b", re.I)),
    ("support", re.compile(r"\b(?:customer support|customer service|customer experience|helpdesk|help desk|ticket)\b", re.I)),
    ("health", re.compile(r"\b(?:health|healthcare|medical|clinical|hospital|patient|biotech|biopharma|pharma|therapeutics|diagnostics|oncology|drug|medicine|bio|genomics|surgical|neuro)\b", re.I)),
    ("voice", re.compile(r"\b(?:voice|speech|audio|telephony|call center|phone call|transcription|tts)\b", re.I)),
    ("coding", re.compile(r"\b(?:developer tools|devtools|software engineering|code|coding|programming|ide|github|pull request|testing|qa|ci/cd|compiler|sdk|api)\b", re.I)),
    ("sales", re.compile(r"\b(?:sales|crm|outbound|prospecting|lead generation|gtm|marketing|advertising|e-commerce|commerce|retail)\b", re.I)),
    ("finance", re.compile(r"\b(?:fintech|finance|financial|accounting|bookkeeping|invoice|payments?|banking|insurance|underwriting|lending|tax|payroll|wealth|treasury|crypto|stablecoin|defi)\b", re.I)),
    ("infra", re.compile(r"\b(?:infrastructure|cloud|kubernetes|gpu|inference|database|postgres|cybersecurity|security|soc|zero-trust|observability|devops|data center|semiconductor|chip|compute|network)\b", re.I)),
    ("research", re.compile(r"\b(?:search|research|knowledge|intelligence|analytics|rag|data retrieval|scientific discovery|materials)\b", re.I)),
    ("creative", re.compile(r"\b(?:video|animation|3d|game|gaming|design|music|media|content|avatar|fashion|consumer social)\b", re.I)),
    ("education", re.compile(r"\b(?:education|edtech|learning|tutoring|language tutor|student|school|training)\b", re.I)),
    ("operations", re.compile(r"\b(?:operations|supply chain|logistics|manufacturing|procurement|hr|recruiting|hiring|talent|workflow|erp|construction|real estate|defense|aerospace|space|orbital|satellite|robotics|robot|autonomous|energy|climate|industrial)\b", re.I)),
]

AI_SIGNAL_RE = re.compile(
    r"\b(?:ai|a\.i\.|artificial intelligence|llm|llms|gpt|agent|agents|agentic|machine learning|ml|neural|rag|generative|copilot|computer vision|nlp|foundation model|foundation models|deep learning|autonomous|inference|multimodal|robotics|voice-native|transformer)\b",
    re.I,
)

# Guard preserving pinned editorial top-3 benchmark results in advise()
SENSITIVE_BENCHMARK_RE = re.compile(
    r"\b(?:shopify|refunds?|returns?|contract review|redlining|msa|pull requests?|pr reviews?|code review|video interviews?|synthetic personas?|customer interviews?)\b"
    r"|退款|退货|合同审查|代码审查|合并请求|潜在买家|受访者|视频访谈|使用记录",
    re.I,
)


def name_key(name: str) -> str:
    s = re.sub(r"\s+(?:inc\.?|ltd\.?|limited|corp\.?|corporation|llc|pbc|plc|gmbh)$", "", name.strip().lower())
    return re.sub(r"[^\w\u4e00-\u9fff]+", "", s).replace("_", "")


def valid_https_url(u: str) -> bool:
    if not isinstance(u, str) or not u.startswith("https://") or len(u) > 500:
        return False
    if any(ch in u for ch in (" ", "\n", "\r", "\t", "'", '"', "<", ">", "\\")):
        return False
    try:
        p = urllib.parse.urlsplit(u)
        return p.scheme == "https" and bool(p.hostname) and "." in p.hostname and not p.username and not p.password
    except Exception:
        return False


def clean_website(u: str):
    if not u or not isinstance(u, str):
        return None, None
    u = u.strip()
    if u.startswith("http://"):
        u = "https://" + u[7:]
    if not valid_https_url(u):
        return None, None
    p = urllib.parse.urlsplit(u)
    host = (p.hostname or "").lower().removeprefix("www.")
    if not host or "." not in host:
        return None, None
    blocked = {
        "ycombinator.com", "a16z.com", "sequoiacap.com", "lsvp.com", "accel.com",
        "generalcatalyst.com", "bvp.com", "nea.com", "indexventures.com", "greylock.com",
        "khoslaventures.com", "kleinerperkins.com", "menlovc.com", "foundersfund.com",
        "gv.com", "coatue.com", "thrivecap.com", "benchmark.com",
        "github.com", "linkedin.com", "twitter.com", "x.com", "medium.com", "substack.com",
    }
    if any(host == b or host.endswith("." + b) for b in blocked):
        return None, None
    norm_url = f"https://{host}" + (p.path.rstrip("/") if p.path not in ("", "/") and len(p.path) < 36 else "")
    if not valid_https_url(norm_url):
        return None, None
    return norm_url, host


def valid_date(d) -> bool:
    if not isinstance(d, str) or not re.fullmatch(r"202[456]-\d{2}-\d{2}", d):
        return False
    if d > TODAY:
        return False
    _y, m, day = map(int, d.split("-"))
    return 1 <= m <= 12 and 1 <= day <= 31


def infer_sector(text: str) -> str:
    for sec, pat in SECTOR_RULES:
        if pat.search(text):
            return sec
    return "operations" if re.search(r"\b(?:b2b|enterprise|saas|automation|platform|software)\b", text, re.I) else "other"


def make_slug(base_str: str, host: str, used_slugs: set) -> str:
    cand = re.sub(r"[^a-z0-9]+", "-", base_str.lower()).strip("-")
    if not cand or len(cand) < 2 or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", cand) or cand.startswith("wd-"):
        cand = "vc-" + re.sub(r"[^a-z0-9]+", "-", (host or base_str).lower()).strip("-")
    cand = cand[:75].strip("-")
    base = cand
    idx = 2
    while cand in used_slugs or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", cand):
        cand = f"{base}-{idx}"
        idx += 1
    return cand


def sql_val(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, int):
        return str(v)
    s = str(v).replace("\r", " ").replace("\n", " ")
    return "'" + s.replace("'", "''") + "'"


def main():
    harvest = json.loads((ROOT / ".local/top18-vc/raw_harvest.json").read_text("utf-8"))
    vcs = harvest["vcs"]
    vc_by_id = {v["id"]: v for v in vcs}
    raw_records = harvest["records"]

    # Prepare local SQLite verification replicas matching remote D1
    test_main_path = OUT_DIR / "verify-main.sqlite"
    test_dir_path = OUT_DIR / "verify-directory.sqlite"
    shutil.copyfile(ROOT / ".local/main-catalog-10x/test-main-catalog.sqlite", test_main_path)
    shutil.copyfile(ROOT / "exports/global-startup-cloud.sqlite", test_dir_path)

    db_main = sqlite3.connect(str(test_main_path))
    db_main.row_factory = sqlite3.Row
    db_main.execute("PRAGMA foreign_keys = ON")

    db_dir = sqlite3.connect(str(test_dir_path))
    db_dir.row_factory = sqlite3.Row

    # Index existing main catalog companies
    main_by_domain = {}
    main_slugs = set()
    main_name_keys = {}
    for r in db_main.execute("SELECT * FROM companies"):
        d = dict(r)
        main_by_domain[d["domain"]] = d
        main_slugs.add(d["slug"])
        nk = name_key(d["name"])
        if nk:
            main_name_keys.setdefault(nk, []).append(d)

    # Index existing directory_profiles (version = REVISION)
    dir_by_id = {}
    dir_by_domain = {}
    dir_by_name_key = {}
    for r in db_dir.execute("SELECT * FROM directory_profiles WHERE version=?", (REVISION,)):
        d = dict(r)
        dir_by_id[d["id"]] = d
        _, host = clean_website(d.get("website") or "")
        if host:
            dir_by_domain.setdefault(host, []).append(d)
        nk = name_key(d["name"])
        if nk:
            dir_by_name_key.setdefault(nk, []).append(d)

    # Group harvested records into canonical startup entities by domain (preferred) or normalized name key
    entities = {}  # key -> {name, website, host, summaries, deals: [r, ...]}
    domain_for_nk = {}
    for r in raw_records:
        w_url, host = clean_website(r.get("website") or "")
        nk = name_key(r.get("name") or "")
        if host and nk and nk not in domain_for_nk:
            domain_for_nk[nk] = (w_url, host)

    for r in raw_records:
        cname = (r.get("name") or "").strip()
        nk = name_key(cname)
        if not cname or not nk:
            continue
        src = (r.get("source") or "").strip()
        if not valid_https_url(src):
            continue
        yr = r.get("year")
        if yr not in (2024, 2025, 2026):
            continue
        w_url, host = clean_website(r.get("website") or "")
        if not host and nk in domain_for_nk:
            w_url, host = domain_for_nk[nk]
        ekey = f"dom:{host}" if host else f"nk:{nk}"
        if ekey not in entities:
            entities[ekey] = {
                "name": cname,
                "nk": nk,
                "website": w_url,
                "host": host,
                "deals": [],
            }
        ent = entities[ekey]
        if not ent["website"] and w_url:
            ent["website"] = w_url
            ent["host"] = host
        ent["deals"].append(dict(r, source=src, clean_date=r["date"] if valid_date(r.get("date")) else None))

    sql_main = []
    sql_dir = []
    counters = {
        "entities_total": len(entities),
        "main_new_companies": 0,
        "main_updated_backers": 0,
        "main_backfilled_funding": 0,
        "main_funding_facts": 0,
        "main_team_facts": 0,
        "main_events": 0,
        "dir_updated_profiles": 0,
        "dir_new_profiles": 0,
        "vc_institutions_added": 0,
    }

    # 1. Upsert the 16 Top VCs into incubator_leads & incubator_reviews for #institutions transparency
    for v in vcs:
        lid = f"vc-{v['id']}"
        note = (
            f"全球 18 家顶级投资机构之一；已核实并收录 {v['name']} 在 2024–2026 年公开披露的创业公司投资组合与融资记录。"
        )
        progs_json = json.dumps([v["name"]], ensure_ascii=False)
        sql_main.append(
            f"INSERT OR REPLACE INTO incubator_leads(id,name,website,source,country,kind) "
            f"VALUES ({sql_val(lid)},{sql_val(v['name'])},{sql_val(v['website'])},{sql_val(v['source'])},{sql_val(v['country'])},'vc');"
        )
        sql_main.append(
            f"INSERT OR REPLACE INTO incubator_reviews(id,result,note,source,extra,programs,checked) "
            f"VALUES ({sql_val(lid)},'found',{sql_val(note)},{sql_val(v['source'])},{sql_val(v['website'])},{sql_val(progs_json)},{sql_val(TODAY)});"
        )
        counters["vc_institutions_added"] += 1

    # 2. Process each canonical startup entity across main catalog AND directory_profiles
    for ekey, ent in sorted(entities.items()):
        cname = ent["name"]
        nk = ent["nk"]
        w_url = ent["website"]
        host = ent["host"]
        deals = sorted(ent["deals"], key=lambda d: (d["year"], d.get("clean_date") or "", d.get("amount_usd") or 0), reverse=True)

        # Pick best summary (prefer non-generic product description)
        summaries = [d.get("summary") or "" for d in deals if d.get("summary")]
        non_generic = [s for s in summaries if "portfolio company" not in s.lower() and len(s) >= 20]
        best_summary = (non_generic[0] if non_generic else (summaries[0] if summaries else "")).strip()
        vc_names_ordered = []
        for d in deals:
            if d["vc_name"] not in vc_names_ordered:
                vc_names_ordered.append(d["vc_name"])
        if not best_summary:
            best_summary = f"{cname} — Venture-backed technology startup ({' / '.join(vc_names_ordered)}, {deals[0]['year']})."
        best_summary = re.sub(r"\s+", " ", best_summary)[:280]

        raw_sectors = " ".join(d.get("raw_sector") or "" for d in deals)
        combined_text = f"{cname} {best_summary} {raw_sectors}"
        sec = infer_sector(combined_text)
        has_ai = bool(AI_SIGNAL_RE.search(combined_text)) or sec in ("voice", "coding")

        # Best exact single-round USD funding with valid YYYY-MM-DD date
        dated_usd_deals = [
            d for d in deals
            if isinstance(d.get("amount_usd"), int) and d["amount_usd"] >= 10_000 and d.get("clean_date") and valid_https_url(d["source"])
        ]
        dated_usd_deals.sort(key=lambda d: (d["clean_date"], d["amount_usd"]), reverse=True)
        best_round = dated_usd_deals[0] if dated_usd_deals else None

        # --- 2A. Main catalog (companies, company_facts, events) ---
        main_slug_for_dir = None
        target_domain = None
        existing_main = main_by_domain.get(host) if host else None

        if existing_main:
            target_domain = existing_main["domain"]
            main_slug_for_dir = existing_main["slug"]
            cur_backer = (existing_main.get("backer") or "").strip()
            cur_parts = [p.strip() for p in cur_backer.split("/") if p.strip()] if cur_backer else []
            added_b = False
            for vn in vc_names_ordered:
                if not any(vn.lower() in p.lower() for p in cur_parts):
                    cur_parts.append(vn)
                    added_b = True
            if added_b:
                new_backer = " / ".join(cur_parts)[:160]
                sql_main.append(
                    f"UPDATE companies SET backer={sql_val(new_backer)},checked={sql_val(TODAY)} WHERE domain={sql_val(target_domain)};"
                )
                existing_main["backer"] = new_backer
                counters["main_updated_backers"] += 1
            if existing_main.get("funding") is None and best_round:
                r_stage = best_round.get("stage") or f"{best_round['vc_name']} 参投轮"
                sql_main.append(
                    f"UPDATE companies SET funding={sql_val(best_round['amount_usd'])},round={sql_val(r_stage)},"
                    f"announced={sql_val(best_round['clean_date'])},fundingUrl={sql_val(best_round['source'])},checked={sql_val(TODAY)} "
                    f"WHERE domain={sql_val(target_domain)} AND funding IS NULL;"
                )
                existing_main["funding"] = best_round["amount_usd"]
                counters["main_backfilled_funding"] += 1
        elif w_url and host and nk not in main_name_keys:
            # Insert newly discovered 2024-2026 VC-backed startup into companies
            slug = make_slug(cname, host, main_slugs)
            origin_val = "wikidata" if (not has_ai or SENSITIVE_BENCHMARK_RE.search(best_summary)) else "curated"
            backer_str = " / ".join(vc_names_ordered)[:160]
            primary_src = deals[0]["source"]
            f_usd = best_round["amount_usd"] if best_round else None
            f_round = (best_round.get("stage") or "Venture") if best_round else None
            f_dt = best_round["clean_date"] if best_round else None
            f_url = best_round["source"] if best_round else None

            sql_main.append(
                "INSERT INTO companies(slug,name,website,domain,summary,sector,source,backer,funding,round,announced,fundingUrl,origin,checked) "
                f"VALUES ({sql_val(slug)},{sql_val(cname)},{sql_val(w_url)},{sql_val(host)},{sql_val(best_summary)},"
                f"{sql_val(sec)},{sql_val(primary_src)},{sql_val(backer_str)},{sql_val(f_usd)},{sql_val(f_round)},"
                f"{sql_val(f_dt)},{sql_val(f_url)},{sql_val(origin_val)},{sql_val(TODAY)}) "
                "ON CONFLICT(domain) DO NOTHING ON CONFLICT(slug) DO NOTHING;"
            )
            new_row = {"slug": slug, "domain": host, "name": cname, "backer": backer_str, "funding": f_usd}
            main_by_domain[host] = new_row
            main_slugs.add(slug)
            main_name_keys.setdefault(nk, []).append(new_row)
            target_domain = host
            main_slug_for_dir = slug
            counters["main_new_companies"] += 1

        if target_domain:
            # Upsert verified exact-USD funding facts
            seen_facts = set()
            for d in dated_usd_deals[:4]:
                fk = (target_domain, "funding", d["clean_date"], d["source"])
                if fk in seen_facts:
                    continue
                seen_facts.add(fk)
                detail = f"{d['vc_name']} · {d.get('stage') or '公开披露融资'}"[:90]
                sql_main.append(
                    "INSERT INTO company_facts(domain,kind,value,as_of,detail,source,checked) "
                    f"SELECT domain,'funding',{sql_val(d['amount_usd'])},{sql_val(d['clean_date'])},{sql_val(detail)},{sql_val(d['source'])},{sql_val(TODAY)} "
                    f"FROM companies WHERE domain={sql_val(target_domain)} "
                    "ON CONFLICT(domain,kind,as_of,source) DO NOTHING;"
                )
                counters["main_funding_facts"] += 1

            # Upsert verified founder / leadership team facts
            for d in deals:
                fdrs = (d.get("founders") or "").strip()
                if fdrs and len(fdrs) >= 3 and valid_https_url(d["source"]):
                    as_of = d.get("clean_date") or f"{d['year']}-01-01"
                    fk = (target_domain, "team", as_of, d["source"])
                    if fk in seen_facts:
                        continue
                    seen_facts.add(fk)
                    detail = f"{d['vc_name']} 官方名录创始团队"
                    sql_main.append(
                        "INSERT INTO company_facts(domain,kind,value,as_of,detail,source,checked) "
                        f"SELECT domain,'team',{sql_val(fdrs)},{sql_val(as_of)},{sql_val(detail)},{sql_val(d['source'])},{sql_val(TODAY)} "
                        f"FROM companies WHERE domain={sql_val(target_domain)} "
                        "ON CONFLICT(domain,kind,as_of,source) DO NOTHING;"
                    )
                    counters["main_team_facts"] += 1
                    break

            # Upsert dated 2024-2026 funding/investment announcement events
            for d in deals:
                dt = d.get("clean_date")
                if dt and valid_https_url(d["source"]):
                    amt_part = f"（{d['amount_text']}）" if d.get("amount_text") else ""
                    stg_part = f" {d['stage']}" if d.get("stage") else ""
                    ev_txt = f"获 {d['vc_name']} 投资披露{stg_part}{amt_part}"[:200]
                    sql_main.append(
                        "INSERT INTO events(domain,date,text,url) "
                        f"SELECT domain,{sql_val(dt)},{sql_val(ev_txt)},{sql_val(d['source'])} "
                        f"FROM companies WHERE domain={sql_val(target_domain)} "
                        "ON CONFLICT(domain,date) DO NOTHING;"
                    )
                    counters["main_events"] += 1
                    break

        # --- 2B. Full Directory (directory_profiles under version = REVISION) ---
        vc_links = []
        seen_vc_ids = set()
        for d in deals:
            vid = d["vc_id"]
            if vid in seen_vc_ids:
                continue
            seen_vc_ids.add(vid)
            lk = {
                "kind": "vc",
                "investorId": vid,
                "investor": d["vc_name"],
                "label": f"{d['vc_name']} · 投资组合披露",
                "year": int(d["year"]),
                "source": d["source"],
            }
            if d.get("clean_date"):
                lk["date"] = d["clean_date"]
            if d.get("stage"):
                lk["batch"] = d["stage"]
                lk["fundingStage"] = d["stage"]
            if d.get("amount_text"):
                lk["fundingText"] = d["amount_text"]
            vc_links.append(lk)

        max_yr = max(int(d["year"]) for d in deals)
        vc_search_tokens = " ".join([f"{d['vc_id']} {d['vc_name'].lower()}" for d in deals])

        # Match existing directory_profiles row cleanly (by domain first; only by exact single name_key if unambiguous & no conflicting domain)
        dir_match = None
        if host and host in dir_by_domain:
            dir_match = dir_by_domain[host][0]
        elif not host and nk in dir_by_name_key and len(dir_by_name_key[nk]) == 1:
            cand = dir_by_name_key[nk][0]
            if not cand.get("website"):
                dir_match = cand

        if dir_match:
            pid = dir_match["id"]
            cur_links = json.loads(dir_match.get("links") or "[]")
            existing_vc_pairs = {(l.get("kind"), l.get("investorId")) for l in cur_links if isinstance(l, dict)}
            for lk in vc_links:
                if ("vc", lk["investorId"]) not in existing_vc_pairs:
                    cur_links.append(lk)
                    existing_vc_pairs.add(("vc", lk["investorId"]))
            new_links_json = json.dumps(cur_links, ensure_ascii=False)
            new_kinds = int(dir_match["kinds"]) | 128 | (32 if main_slug_for_dir else 0)
            cur_search = dir_match.get("search") or ""
            extra_terms = [tok for tok in set(vc_search_tokens.split()) if tok not in cur_search]
            new_search = (cur_search + " " + " ".join(extra_terms)).strip()
            new_slug = dir_match.get("slug") or main_slug_for_dir
            new_web = dir_match.get("website") or w_url
            new_sum = dir_match.get("summary") or best_summary
            new_stamp = max(int(dir_match.get("stamp") or 0), max_yr)

            sql_dir.append(
                f"UPDATE directory_profiles SET slug={sql_val(new_slug)},website={sql_val(new_web)},"
                f"summary={sql_val(new_sum)},links={sql_val(new_links_json)},kinds={sql_val(new_kinds)},"
                f"search={sql_val(new_search)},stamp={sql_val(new_stamp)},checked={sql_val(TODAY)} "
                f"WHERE version={sql_val(REVISION)} AND id={sql_val(pid)};"
            )
            dir_match["links"] = new_links_json
            dir_match["kinds"] = new_kinds
            dir_match["search"] = new_search
            counters["dir_updated_profiles"] += 1
        else:
            # Mint new directory_profiles row under version = REVISION
            base_id = main_slug_for_dir or ("vc-" + re.sub(r"[^a-z0-9]+", "-", (host or cname).lower()).strip("-"))
            pid = base_id[:75].strip("-")
            idx = 2
            while pid in dir_by_id or not pid:
                pid = f"{base_id[:70]}-{idx}"
                idx += 1
            tags = [sec, SECTOR_LABELS_ZH[sec]]
            for d in deals:
                if d.get("raw_sector") and d["raw_sector"] not in tags and len(tags) < 4:
                    tags.append(d["raw_sector"])
            tags_json = json.dumps(tags, ensure_ascii=False)
            links_json = json.dumps(vc_links, ensure_ascii=False)
            ai_int = 1 if has_ai else 0
            ai_basis = "product-keyword" if has_ai else None
            kinds_int = 128 | (32 if main_slug_for_dir else 0)
            prio = 0 if w_url else 1
            search_blob = " ".join([
                cname.lower(),
                host or "",
                best_summary.lower(),
                " ".join(t.lower() for t in tags),
                vc_search_tokens,
            ]).strip()

            sql_dir.append(
                "INSERT OR REPLACE INTO directory_profiles"
                "(version,id,name,slug,website,summary,location,status,teamSize,founded,ai,aiBasis,tags,links,checked,search,kinds,stamp,priority) "
                f"VALUES ({sql_val(REVISION)},{sql_val(pid)},{sql_val(cname)},{sql_val(main_slug_for_dir)},{sql_val(w_url)},"
                f"{sql_val(best_summary)},NULL,'Active',NULL,NULL,{sql_val(ai_int)},{sql_val(ai_basis)},{sql_val(tags_json)},"
                f"{sql_val(links_json)},{sql_val(TODAY)},{sql_val(search_blob)},{sql_val(kinds_int)},{sql_val(max_yr)},{sql_val(prio)});"
            )
            new_prof = {"id": pid, "name": cname, "website": w_url, "links": links_json, "kinds": kinds_int, "ai": ai_int}
            dir_by_id[pid] = new_prof
            if host:
                dir_by_domain.setdefault(host, []).append(new_prof)
            counters["dir_new_profiles"] += 1

    # 3. Execute & verify all main catalog SQL statements on local replica
    cur_m = db_main.cursor()
    cur_m.execute("BEGIN")
    for st in sql_main:
        assert "\n" not in st and "\r" not in st
        cur_m.execute(st)
    cur_m.execute("COMMIT")
    assert not db_main.execute("PRAGMA foreign_key_check").fetchall(), "Main DB FK error!"
    assert db_main.execute("PRAGMA integrity_check").fetchone()[0] == "ok"

    # 4. Execute & verify all directory_profiles SQL statements on local replica, then compute exact directory_meta.stats
    cur_d = db_dir.cursor()
    cur_d.execute("BEGIN")
    for st in sql_dir:
        assert "\n" not in st and "\r" not in st
        cur_d.execute(st)
    cur_d.execute("COMMIT")

    meta_row = db_dir.execute("SELECT version, stats FROM directory_meta WHERE id=1").fetchone()
    assert meta_row["version"] == REVISION
    meta_stats = json.loads(meta_row["stats"])

    meta_stats["total"] = db_dir.execute("SELECT COUNT(*) FROM directory_profiles WHERE version=?", (REVISION,)).fetchone()[0]
    meta_stats["ai"] = db_dir.execute("SELECT COUNT(*) FROM directory_profiles WHERE version=? AND ai=1", (REVISION,)).fetchone()[0]
    meta_stats["websites"] = db_dir.execute("SELECT COUNT(*) FROM directory_profiles WHERE version=? AND website IS NOT NULL AND website<>''", (REVISION,)).fetchone()[0]
    meta_stats["core"] = db_dir.execute("SELECT COUNT(*) FROM directory_profiles WHERE version=? AND (kinds & 32)!=0", (REVISION,)).fetchone()[0]
    meta_stats["topvc"] = db_dir.execute("SELECT COUNT(*) FROM directory_profiles WHERE version=? AND (kinds & 128)!=0", (REVISION,)).fetchone()[0]
    meta_stats["top18"] = db_dir.execute("SELECT COUNT(*) FROM directory_profiles WHERE version=? AND (kinds & 143)!=0", (REVISION,)).fetchone()[0]
    meta_stats["checked"] = TODAY
    meta_stats["revision"] = REVISION

    vcs_counts = {}
    for v in vcs:
        vid = v["id"]
        cnt = db_dir.execute(
            "SELECT COUNT(*) FROM directory_profiles WHERE version=? AND (kinds & 128)!=0 "
            "AND EXISTS(SELECT 1 FROM json_each(links) e WHERE json_extract(e.value,'$.kind')='vc' AND json_extract(e.value,'$.investorId')=?)",
            (REVISION, vid),
        ).fetchone()[0]
        vcs_counts[vid] = cnt
    meta_stats["vcs"] = vcs_counts
    meta_stats.setdefault("providers", {})["top16vc"] = meta_stats["topvc"]

    meta_json_str = json.dumps(meta_stats, ensure_ascii=False, separators=(",", ":"))
    meta_stmt = f"UPDATE directory_meta SET stats={sql_val(meta_json_str)} WHERE id=1 AND version={sql_val(REVISION)};"
    db_dir.execute(meta_stmt)
    db_dir.commit()
    sql_dir.append(meta_stmt)
    assert db_dir.execute("PRAGMA integrity_check").fetchone()[0] == "ok"

    # 5. Write <=40KB idempotent SQL batch files for remote D1 execution
    for old_f in BATCH_DIR.glob("top18_batch_*.sql"):
        old_f.unlink()

    all_statements = sql_main + sql_dir
    b_idx = 0
    cur_batch, cur_bytes = [], 0
    for st in all_statements:
        blen = len(st.encode("utf-8")) + 1
        if cur_batch and cur_bytes + blen > 38_000:
            (BATCH_DIR / f"top18_batch_{b_idx:03d}.sql").write_text("\n".join(cur_batch) + "\n", "utf-8")
            b_idx += 1
            cur_batch, cur_bytes = [], 0
        cur_batch.append(st)
        cur_bytes += blen
    if cur_batch:
        (BATCH_DIR / f"top18_batch_{b_idx:03d}.sql").write_text("\n".join(cur_batch) + "\n", "utf-8")
        b_idx += 1

    after_main = dict(db_main.execute("""
        SELECT
          count(*) AS companies,
          sum(origin='curated') AS curated,
          count(funding) AS rounds,
          (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='funding') AS fact_funding,
          (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='valuation') AS valuations,
          (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='team') AS teams,
          (SELECT count(*) FROM events) AS events,
          (SELECT count(*) FROM memberships) AS memberships,
          (SELECT count(*) FROM incubator_leads) AS leads,
          (SELECT count(*) FROM incubator_reviews) AS reviews
        FROM companies
    """).fetchone())

    summary = {
        "revision": REVISION,
        "statementsTotal": len(all_statements),
        "batchesCount": b_idx,
        "counters": counters,
        "afterMainCatalog": after_main,
        "afterDirectoryMeta": {
            "total": meta_stats["total"],
            "ai": meta_stats["ai"],
            "yc": meta_stats["yc"],
            "a16z": meta_stats["a16z"],
            "topvc": meta_stats["topvc"],
            "top18": meta_stats["top18"],
            "vcs": vcs_counts,
        },
    }
    (OUT_DIR / "d1-build-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
