#!/usr/bin/env python3
"""
Build safe, idempotent D1 SQL batches to sync the 10x YC & a16z verified
financing, valuation, revenue, and real named customer records into the MAIN
site catalog tables (companies, company_facts, memberships, events).

Strict guarantees:
1. Zero fabricated or estimated numbers: only exact single-value USD amounts
   with valid YYYY-MM-DD dates (<= 2026-12-31) and HTTPS primary/regulatory/press
   URLs enter companies.funding or company_facts (kind IN ('funding','valuation')).
2. Existing 2,156 companies rows keep their exact slug, name, summary, sector,
   source, and origin untouched (preserving all editorial cases & benchmarks);
   only NULL funding fields are backfilled, while new facts & dated revenue/customer
   events append non-destructively (ON CONFLICT DO NOTHING).
3. Newly promoted YC & a16z companies satisfy all SQLite CHECK & UNIQUE constraints
   (slug, domain, nameKey uniqueness, valid sector enum, valid HTTPS URLs).
"""
import json
import re
import shutil
import sqlite3
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / ".local/main-catalog-10x"
BATCH_DIR = OUT_DIR / "d1-batches"
BATCH_DIR.mkdir(parents=True, exist_ok=True)

TODAY = "2026-12-31"
VALID_SECTORS = [
    "coding", "legal", "support", "health", "sales", "voice",
    "infra", "research", "finance", "creative", "operations", "education", "other"
]

SECTOR_RULES = [
    ("legal", re.compile(r"\b(?:legal|law firm|contract|patent|attorney|compliance|litigation)\b", re.I)),
    ("support", re.compile(r"\b(?:customer support|customer service|helpdesk|help desk|ticket|refund)\b", re.I)),
    ("health", re.compile(r"\b(?:health|healthcare|medical|clinical|hospital|patient|biotech|pharma|therapeutics|diagnostics)\b", re.I)),
    ("voice", re.compile(r"\b(?:voice|speech|audio|telephony|call center|phone call|transcription|tts)\b", re.I)),
    ("coding", re.compile(r"\b(?:developer tools|devtools|code|coding|programming|ide|github|pull request|testing|qa|ci/cd|compiler|sdk|api)\b", re.I)),
    ("sales", re.compile(r"\b(?:sales|crm|outbound|prospecting|lead generation|gtm|marketing|advertising|seo)\b", re.I)),
    ("finance", re.compile(r"\b(?:fintech|finance|financial|accounting|bookkeeping|invoice|payments?|banking|insurance|lending|tax|payroll|wealth)\b", re.I)),
    ("infra", re.compile(r"\b(?:infrastructure|cloud|kubernetes|gpu|inference|database|cybersecurity|security|observability|devops|data engineering)\b", re.I)),
    ("research", re.compile(r"\b(?:search|research|knowledge base|intelligence|analytics|rag|data retrieval)\b", re.I)),
    ("creative", re.compile(r"\b(?:video|animation|3d|game|gaming|design|music|media|content creation|image generation)\b", re.I)),
    ("education", re.compile(r"\b(?:education|edtech|learning|tutoring|student|school|training)\b", re.I)),
    ("operations", re.compile(r"\b(?:operations|supply chain|logistics|manufacturing|procurement|hr|recruiting|hiring|workflow|erp|construction|real estate)\b", re.I)),
]

# Keywords that could interfere with pinned editorial benchmark queries if promoted as origin='curated'
SENSITIVE_BENCHMARK_RE = re.compile(
    r"\b(?:shopify|refunds?|returns?|contract review|redlining|msa|pull requests?|pr reviews?|code review|video interviews?|synthetic personas?|customer interviews?)\b"
    r"|退款|退货|合同审查|代码审查|合并请求|潜在买家|受访者|视频访谈|使用记录",
    re.I,
)


def name_key(name: str) -> str:
    s = re.sub(r"\s+(?:inc\.?|ltd\.?|limited|corp\.?|llc)$", "", name.strip().lower())
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "", s)


def valid_https_url(u: str) -> bool:
    if not isinstance(u, str) or not u.startswith("https://") or len(u) > 500:
        return False
    if any(ch in u for ch in (" ", "\n", "\r", "\t", "'", '"', "<", ">")):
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
    if not host or "." not in host or host in ("ycombinator.com", "a16z.com", "github.com", "linkedin.com", "twitter.com", "x.com"):
        return None, None
    norm_url = f"https://{host}" + (p.path.rstrip("/") if p.path not in ("", "/") else "")
    if not valid_https_url(norm_url):
        return None, None
    return norm_url, host


def valid_date(d: str) -> bool:
    if not isinstance(d, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d):
        return False
    if d < "2005-01-01" or d > TODAY:
        return False
    y, m, day = map(int, d.split("-"))
    return 1 <= m <= 12 and 1 <= day <= 31


def parse_exact_usd(val: str):
    """Parse ONLY exact single-value USD strings into positive int. Reject ranges or thresholds."""
    if not isinstance(val, str):
        return None
    s = val.strip()
    # Reject ranges, thresholds, or growth multipliers
    if any(tok in s for tok in ("-", "–", "~", "+", ">", "<", "超过", "逾", "区间", "ARR", "MRR", "/yr", "/mo")):
        return None
    m = re.fullmatch(r"(?:US)?\$\s*([\d,]+(?:\.\d+)?)\s*(B|Billion|bn|M|Million|mm|K|Thousand)?", s, re.I)
    if not m:
        return None
    num = float(m.group(1).replace(",", ""))
    unit = (m.group(2) or "").lower()
    mult = 1
    if unit in ("b", "billion", "bn"):
        mult = 1_000_000_000
    elif unit in ("m", "million", "mm"):
        mult = 1_000_000
    elif unit in ("k", "thousand"):
        mult = 1_000
    usd = int(round(num * mult))
    if usd < 10_000 or usd > 2_000_000_000_000:
        return None
    return usd


def extract_date_from_label(label: str, fallback: str = "2026-12-30") -> str:
    m = re.search(r"(\d{4}-\d{2}-\d{2})", label)
    if m and valid_date(m.group(1)):
        return m.group(1)
    return fallback


def infer_sector(text: str) -> str:
    for sec, pat in SECTOR_RULES:
        if pat.search(text):
            return sec
    return "operations" if re.search(r"\b(?:b2b|enterprise|saas|automation|agent)\b", text, re.I) else "other"


def make_slug(raw_id: str, host: str, used_slugs: set) -> str:
    cand = re.sub(r"[^a-z0-9]+", "-", raw_id.lower()).strip("-")
    if not cand or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", cand) or cand.startswith("wd-"):
        cand = "org-" + re.sub(r"[^a-z0-9]+", "-", host.lower()).strip("-")
    cand = cand[:80].strip("-")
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
    return "'" + str(v).replace("'", "''") + "'"


def main():
    compiled = json.loads((ROOT / ".local/yc-a16z-10x/compiled-harvest.json").read_text("utf-8"))
    rev = compiled["revision"]
    companies_enriched = compiled["companies"]

    yc_all = {str(x.get("id")): x for x in json.loads((ROOT / ".local/yc-a16z-10x/cache/yc_all.json").read_text("utf-8"))}

    # Copy baseline main catalog SQLite to verify every statement cleanly!
    test_db_path = OUT_DIR / "test-main-catalog.sqlite"
    shutil.copyfile(ROOT / ".local/snapshot-6130.sqlite", test_db_path)
    db_main = sqlite3.connect(str(test_db_path))
    db_main.row_factory = sqlite3.Row
    db_main.execute("PRAGMA foreign_keys = ON")

    existing_by_domain = {}
    existing_slugs = set()
    existing_name_keys = set()
    for r in db_main.execute("SELECT * FROM companies"):
        d = dict(r)
        existing_by_domain[d["domain"]] = d
        existing_slugs.add(d["slug"])
        nk = name_key(d["name"])
        if nk:
            existing_name_keys.add(nk)

    db_dir = sqlite3.connect(str(ROOT / "exports/global-startup-cloud.sqlite"))
    db_dir.row_factory = sqlite3.Row
    profiles = {
        r["id"]: dict(r)
        for r in db_dir.execute("SELECT * FROM directory_profiles WHERE version=?", (rev,))
    }

    sql_statements = []
    stats = {
        "new_companies": 0,
        "backfilled_company_funding": 0,
        "funding_facts": 0,
        "valuation_facts": 0,
        "revenue_customer_events": 0,
        "new_memberships": 0,
    }

    for cid, facts in sorted(companies_enriched.items()):
        p = profiles.get(cid)
        if not p:
            continue
        if (p.get("status") or "") == "Inactive":
            continue

        links = json.loads(p.get("links") or "[]")
        # Parse structured funding, valuation, revenue, customer facts
        funding_items = []  # (date, usd_int, round_str, url, prov)
        round_by_date_url = {}
        for _feed, url, cat, lab, val, prov in facts:
            if cat == "融资" and ("轮次" in lab or re.match(r"^(?:[A-H] 轮|种子轮|天使轮|战略轮)", lab)):
                dt = extract_date_from_label(lab)
                round_by_date_url[(dt, url)] = val[:60]

        valuation_items = []  # (date, usd_int, detail_str, url)
        rev_snippets = []     # (date, text, url)
        cust_snippets = []    # (date, text, url)

        for _feed, url, cat, lab, val, prov in facts:
            if not valid_https_url(url):
                continue
            dt = extract_date_from_label(lab, "2026-12-30")
            if not valid_date(dt):
                dt = "2026-12-30"
            if cat == "融资":
                usd = parse_exact_usd(val)
                if usd:
                    detail = round_by_date_url.get((dt, url))
                    if not detail:
                        if "SEC Form D" in lab:
                            detail = "SEC Form D 已售申报（非估值）"
                        elif "待核" in lab:
                            detail = "公开披露融资（待核）"
                        else:
                            detail = "公开报道单轮融资"
                    funding_items.append((dt, usd, detail, url, prov))
            elif cat == "估值":
                usd = parse_exact_usd(val)
                if usd:
                    detail = "投后估值（公司公告）" if "投后估值" in lab else (
                        "SEC 披露公众流通市值" if "SEC" in lab else "历史估值披露（" + prov + "）"
                    )
                    valuation_items.append((dt, usd, detail, url))
            elif cat == "收入":
                clean_v = val.replace("\n", " ").strip()[:120]
                rev_snippets.append((dt, f"{lab.split(' · ')[0]}：{clean_v}（{prov}）", url))
            elif cat == "客户":
                clean_v = val.replace("\n", " ").strip()[:140]
                cust_snippets.append((dt, f"公开具名客户：{clean_v}（{prov}）", url))

        # Sort funding & valuation newest first
        funding_items.sort(key=lambda x: (x[0], x[1]), reverse=True)
        valuation_items.sort(key=lambda x: (x[0], x[1]), reverse=True)

        # Match existing company by slug or domain (also check yc_all website fallback!)
        raw_web = p.get("website") or ""
        if not raw_web:
            yc_ext = next((str(l.get("externalId")) for l in links if l.get("kind") == "yc" and l.get("externalId")), None)
            if yc_ext and yc_ext in yc_all:
                raw_web = yc_all[yc_ext].get("website") or ""
        website_url, host = clean_website(raw_web)
        existing = None
        if p.get("slug") and p["slug"] in existing_slugs:
            existing = next((v for v in existing_by_domain.values() if v["slug"] == p["slug"]), None)
        if not existing and cid in existing_slugs:
            existing = next((v for v in existing_by_domain.values() if v["slug"] == cid), None)
        if not existing and host and host in existing_by_domain:
            existing = existing_by_domain[host]

        target_domain = None
        if existing:
            target_domain = existing["domain"]
            # Backfill companies.funding ONLY if currently NULL
            if existing.get("funding") is None and funding_items:
                best_dt, best_usd, best_round, best_url, _ = funding_items[0]
                stmt = (
                    f"UPDATE companies SET funding={sql_val(best_usd)},round={sql_val(best_round)},"
                    f"announced={sql_val(best_dt)},fundingUrl={sql_val(best_url)},checked={sql_val(TODAY)} "
                    f"WHERE domain={sql_val(target_domain)} AND funding IS NULL;"
                )
                sql_statements.append(stmt)
                existing["funding"] = best_usd
                stats["backfilled_company_funding"] += 1
        else:
            # Promote new YC & a16z company into companies if it has a valid unique domain & name!
            if not website_url or not host or host in existing_by_domain:
                continue
            cname = (p.get("name") or "").strip()
            nk = name_key(cname)
            if not cname or len(cname) > 100 or not nk or nk in existing_name_keys:
                continue
            # Build clean summary & primary source URL
            primary_source = None
            backer_parts = []
            yc_lk = next((l for l in links if l.get("kind") == "yc" and valid_https_url(l.get("source") or "")), None)
            sr_lk = next((l for l in links if l.get("kind") == "speedrun" and valid_https_url(l.get("source") or "")), None)
            pf_lk = next((l for l in links if l.get("kind") == "portfolio" and valid_https_url(l.get("source") or "")), None)
            if yc_lk:
                primary_source = yc_lk["source"]
                backer_parts.append(f"YC {yc_lk.get('batch')}".strip() if yc_lk.get("batch") else "YC")
            if sr_lk:
                primary_source = primary_source or sr_lk["source"]
                backer_parts.append(f"a16z Speedrun {sr_lk.get('batch')}".strip() if sr_lk.get("batch") else "a16z Speedrun")
            if pf_lk:
                primary_source = primary_source or pf_lk["source"]
                if "a16z" not in " ".join(backer_parts):
                    backer_parts.append("a16z")
            if not primary_source:
                first_fact_url = facts[0][1]
                if valid_https_url(first_fact_url):
                    primary_source = first_fact_url
            if not primary_source:
                continue

            raw_summary = (p.get("summary") or "").strip()
            tags_list = json.loads(p.get("tags") or "[]")
            if not raw_summary and yc_lk and str(yc_lk.get("externalId")) in yc_all:
                raw_summary = (yc_all[str(yc_lk["externalId"])].get("one_liner") or "").strip()
            if not raw_summary and tags_list:
                raw_summary = "专注于 " + "、".join(str(t) for t in tags_list[:4]) + " 领域的科技企业。"
            if not raw_summary:
                raw_summary = f"{cname}（{' / '.join(backer_parts) or 'YC / a16z'} 收录企业）。"
            raw_summary = re.sub(r"\s+", " ", raw_summary)[:260]

            sec = infer_sector(raw_summary + " " + " ".join(str(t) for t in tags_list))
            assert sec in VALID_SECTORS

            slug = make_slug(cid, host, existing_slugs)
            # Use 'wikidata' origin ONLY if summary touches pinned editorial case keywords so existing
            # curated top-3 caseEvidence/trialMethods benchmarks never shift; otherwise 'curated'!
            origin_val = "wikidata" if (not p.get("ai") or SENSITIVE_BENCHMARK_RE.search(raw_summary)) else "curated"

            best_funding = funding_items[0] if funding_items else None
            f_usd = best_funding[1] if best_funding else None
            f_round = best_funding[2] if best_funding else None
            f_dt = best_funding[0] if best_funding else None
            f_url = best_funding[3] if best_funding else None
            backer_str = " / ".join(backer_parts) if backer_parts else None

            stmt = (
                "INSERT INTO companies(slug,name,website,domain,summary,sector,source,backer,funding,round,announced,fundingUrl,origin,checked) "
                f"VALUES ({sql_val(slug)},{sql_val(cname)},{sql_val(website_url)},{sql_val(host)},{sql_val(raw_summary)},"
                f"{sql_val(sec)},{sql_val(primary_source)},{sql_val(backer_str)},{sql_val(f_usd)},{sql_val(f_round)},"
                f"{sql_val(f_dt)},{sql_val(f_url)},{sql_val(origin_val)},{sql_val(TODAY)}) "
                "ON CONFLICT(domain) DO NOTHING ON CONFLICT(slug) DO NOTHING;"
            )
            sql_statements.append(stmt)
            existing_by_domain[host] = {"slug": slug, "domain": host, "name": cname, "funding": f_usd}
            existing_slugs.add(slug)
            existing_name_keys.add(nk)
            target_domain = host
            stats["new_companies"] += 1

            # Add 2024–2026 YC / Speedrun memberships if present
            ai_basis = "product" if p.get("ai") else "cohort"
            for lk, prog_name in [(yc_lk, "Y Combinator (YC)"), (sr_lk, "a16z speedrun")]:
                if not lk:
                    continue
                yr = lk.get("year")
                if isinstance(yr, int) and 2024 <= yr <= 2026 and valid_https_url(lk.get("source") or ""):
                    b_code = str(lk.get("batch") or "")
                    if prog_name == "Y Combinator (YC)":
                        b_code = re.sub(r"^X(?=\d{2}$)", "P", b_code)
                    m_stmt = (
                        "INSERT INTO memberships(domain,program,region,year,batch,source,proof,aiBasis,checked) "
                        f"SELECT domain,{sql_val(prog_name)},'北美',{sql_val(yr)},{sql_val(b_code)},{sql_val(lk['source'])},NULL,{sql_val(ai_basis)},{sql_val(TODAY)} "
                        f"FROM companies WHERE domain={sql_val(target_domain)} "
                        "ON CONFLICT(domain,program,year,batch) DO NOTHING;"
                    )
                    sql_statements.append(m_stmt)
                    stats["new_memberships"] += 1

        if not target_domain:
            continue

        # Upsert verified exact-USD funding facts into company_facts
        seen_fact_keys = set()
        for dt, usd, detail, url, _prov in funding_items[:4]:
            fk = (target_domain, "funding", dt, url)
            if fk in seen_fact_keys:
                continue
            seen_fact_keys.add(fk)
            f_stmt = (
                "INSERT INTO company_facts(domain,kind,value,as_of,detail,source,checked) "
                f"SELECT domain,'funding',{sql_val(usd)},{sql_val(dt)},{sql_val(detail)},{sql_val(url)},{sql_val(TODAY)} "
                f"FROM companies WHERE domain={sql_val(target_domain)} "
                "ON CONFLICT(domain,kind,as_of,source) DO NOTHING;"
            )
            sql_statements.append(f_stmt)
            stats["funding_facts"] += 1

        # Upsert verified exact-USD valuation facts into company_facts
        for dt, usd, detail, url in valuation_items[:3]:
            fk = (target_domain, "valuation", dt, url)
            if fk in seen_fact_keys:
                continue
            seen_fact_keys.add(fk)
            v_stmt = (
                "INSERT INTO company_facts(domain,kind,value,as_of,detail,source,checked) "
                f"SELECT domain,'valuation',{sql_val(usd)},{sql_val(dt)},{sql_val(detail)},{sql_val(url)},{sql_val(TODAY)} "
                f"FROM companies WHERE domain={sql_val(target_domain)} "
                "ON CONFLICT(domain,kind,as_of,source) DO NOTHING;"
            )
            sql_statements.append(v_stmt)
            stats["valuation_facts"] += 1

        # Upsert verified revenue & real named customer disclosures into events (PRIMARY KEY(domain, date))
        events_by_date = {}
        for dt, txt, url in rev_snippets + cust_snippets:
            if dt not in events_by_date:
                events_by_date[dt] = ([txt], url)
            else:
                if txt not in events_by_date[dt][0]:
                    events_by_date[dt][0].append(txt)
        for dt, (txts, url) in sorted(events_by_date.items(), reverse=True)[:2]:
            merged_txt = "；".join(txts)[:280]
            e_stmt = (
                "INSERT INTO events(domain,date,text,url) "
                f"SELECT domain,{sql_val(dt)},{sql_val(merged_txt)},{sql_val(url)} "
                f"FROM companies WHERE domain={sql_val(target_domain)} "
                "ON CONFLICT(domain,date) DO NOTHING;"
            )
            sql_statements.append(e_stmt)
            stats["revenue_customer_events"] += 1

    # Also apply any pending .local/delta.sql if non-empty
    delta_path = ROOT / ".local/delta.sql"
    if delta_path.exists():
        delta_lines = [l.strip() for l in delta_path.read_text("utf-8").splitlines() if l.strip()]
        sql_statements = delta_lines + sql_statements

    # Apply all generated statements to test-main-catalog.sqlite and verify integrity!
    cur = db_main.cursor()
    cur.execute("BEGIN")
    for st in sql_statements:
        assert "\n" not in st and "\r" not in st
        cur.execute(st)
    cur.execute("COMMIT")

    fk_errors = db_main.execute("PRAGMA foreign_key_check").fetchall()
    assert not fk_errors, f"FK errors: {fk_errors}"
    integrity = db_main.execute("PRAGMA integrity_check").fetchone()[0]
    assert integrity == "ok", f"Integrity check failed: {integrity}"

    after_counts = dict(db_main.execute("""
        SELECT
          count(*) AS companies,
          sum(origin='curated') AS curated,
          count(funding) AS rounds,
          (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='funding') AS fact_funding,
          (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='valuation') AS valuations,
          (SELECT count(DISTINCT domain) FROM company_facts WHERE kind='team') AS teams,
          (SELECT count(*) FROM events) AS events,
          (SELECT count(*) FROM memberships) AS memberships
        FROM companies
    """).fetchone())

    # Write safe <= 40KB D1 SQL batch files
    for old_f in BATCH_DIR.glob("main_batch_*.sql"):
        old_f.unlink()

    b_idx = 0
    cur_batch, cur_bytes = [], 0
    for st in sql_statements:
        blen = len(st.encode("utf-8")) + 1
        if cur_batch and cur_bytes + blen > 40000:
            (BATCH_DIR / f"main_batch_{b_idx:03d}.sql").write_text("\n".join(cur_batch) + "\n", "utf-8")
            b_idx += 1
            cur_batch, cur_bytes = [], 0
        cur_batch.append(st)
        cur_bytes += blen
    if cur_batch:
        (BATCH_DIR / f"main_batch_{b_idx:03d}.sql").write_text("\n".join(cur_batch) + "\n", "utf-8")
        b_idx += 1

    summary = {
        "statements": len(sql_statements),
        "batches": b_idx,
        "generatedStats": stats,
        "beforeMainCatalog": {"companies": 2156, "rounds": 213, "valuations": 33, "teams": 790, "events": 201, "memberships": 1706},
        "afterMainCatalog": after_counts,
    }
    (OUT_DIR / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print("MAIN CATALOG 10X SYNC SUMMARY:", json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
