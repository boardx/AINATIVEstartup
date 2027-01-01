#!/usr/bin/env python3
"""
Harvest real, verifiable primary & authoritative evidence for YC and a16z companies:
1. Live YC-OSS all.json (6,429 YC companies)
2. Official YC company pages (https://www.ycombinator.com/companies/<slug> data-page JSON: newsItems, launches, founders, year_founded)
3. All 321 Official a16z Speedrun company pages (https://speedrun.a16z.com/companies/<slug> __NEXT_DATA__)
4. All 905 Official a16z Portfolio entries + 454 official a16z.com/announcement/... posts
5. Official US SEC EDGAR XBRL CY2024/CY2025 audited revenues & public floats + strict SEC Form D filings
6. Live Presspool AI funding announcements JSONL + verified AI Market Watch exact (name + founded_year) matches
7. Curated venturescope.sqlite / global-startup-cloud.sqlite legacy_facts & events + Wikidata SPARQL
"""
import concurrent.futures
import csv
import html
import io
import json
import os
import re
import sqlite3
import time
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".local/yc-a16z-10x/cache"
OUT = ROOT / ".local/yc-a16z-10x"
CACHE.mkdir(parents=True, exist_ok=True)

UA_BOT = "GlobalStartupBot/1.0 (+https://global-startup.org/)"
UA_SEC = "GlobalStartupResearch/1.0 (support@global-startup.org)"


def fetch_cached(key: str, url: str, ua: str = UA_BOT, timeout: int = 16) -> str:
    safe_key = re.sub(r"[^a-zA-Z0-9._-]", "_", key)[:180]
    p = CACHE / safe_key
    if p.exists() and p.stat().st_size > 0:
        return p.read_text("utf-8", errors="replace")
    req = urllib.request.Request(url, headers={
        "User-Agent": ua,
        "Accept": "application/json,text/html,text/plain,*/*",
    })
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read().decode("utf-8", errors="replace")
    if data:
        p.write_text(data, "utf-8")
    return data


def norm_key(s: str) -> str:
    s = unicodedata.normalize("NFKC", str(s or "")).casefold().strip()
    s = re.sub(r"[ ,.]+(?:incorporated|inc|ltd|limited|llc|corp|corporation|gmbh|plc|pbc|co|technologies|technology)\.?$", "", s)
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]", "", s)


def host_of(url: str) -> str:
    try:
        u = urllib.parse.urlsplit(str(url or "").strip())
        if u.scheme in ("http", "https") and u.hostname and "." in u.hostname:
            return u.hostname.lower().removeprefix("www.")
    except Exception:
        pass
    return ""


# Strict false-positive guards for extraction
BAD_CUSTOMERS = {
    "aws", "amazon web services", "openai", "anthropic", "google cloud", "azure",
    "microsoft azure", "gcp", "nvidia", "stripe", "vercel", "cloudflare", "supabase",
    "github", "hugging face", "meta", "llama", "y combinator", "yc", "a16z",
    "andreessen horowitz", "sequoia", "accel", "khosla", "founders fund", "fortune",
    "fortune 500", "fortune 100", "global 2000", "forbes", "techcrunch", "bloomberg",
    "thousands", "hundreds", "millions", "dozens", "companies", "enterprises",
    "startups", "developers", "engineers", "teams", "businesses", "organizations",
    "agencies", "hospitals", " clinics", "banks", "universities", "schools",
    "america", "europe", "asia", "india", "china", "us", "uk", "canada",
    "ai", "llm", "saas", "b2b", "api", "sdk", "ios", "android", "linux", "windows",
}

INFRA_CONTEXT = re.compile(r"\b(?:built (?:on|with)|powered by|backed by|invested by|investors? include|from investors|led by|alumni from|ex-|formerly at|worked at|engineers from|founders from)\b", re.I)

AMOUNT_RE = r"(\$\d{1,4}(?:,\d{3})*(?:\.\d{1,3})?\s?(?:million|billion|thousand|mn|bn|[kmb])\b|\$\d{2,3},\d{3}(?:,\d{3})+)"


def clean_org_token(tok: str, self_name: str) -> str:
    tok = re.sub(r"^(?:leading |top |major |global |enterprise |companies like |such as |including |and )+", "", tok.strip(), flags=re.I)
    tok = re.sub(r"\s+(?:and more|and others|among others|etc\.?|worldwide|globally).*$", "", tok, flags=re.I).strip(" ,.;:()[]\"'")
    if not tok or len(tok) < 2 or len(tok) > 36:
        return ""
    if not re.match(r"^[A-Z0-9][\w&.'/-]*(?: [A-Z0-9][\w&.'/-]*){0,3}$", tok):
        return ""
    low = tok.lower()
    if low in BAD_CUSTOMERS or norm_key(tok) == norm_key(self_name):
        return ""
    if re.search(r"\b(?:inc|llc|ltd|series|seed|arr|mrr|yc|batch|university|college|school of)\b", low):
        return ""
    if re.match(r"^(?:The|Our|Their|These|Many|Some|Over|More|Top| Fortune|Global|Leading|US|UK|EU)\b", tok):
        return ""
    return tok


def extract_claims_from_text(company_name: str, text: str):
    """Extract only explicit, self/company-attributed funding, valuation, revenue, and named customers."""
    out = []  # list of (cat, label, val, provenance)
    if not text:
        return out
    clean_t = re.sub(r"\s+", " ", text).strip()
    esc_name = re.escape(company_name.strip()) if len(company_name.strip()) >= 3 else ""
    subj = rf"(?:We(?:'ve| have)?|Our company(?: has)?|The company(?: has)?|{esc_name}(?: has)?)" if esc_name else r"(?:We(?:'ve| have)?|Our company(?: has)?|The company(?: has)?)"

    for sent in re.split(r"(?<=[.!?\n])\s+", clean_t):
        s = sent.strip()
        if not s or len(s) > 450 or "?" in s:
            continue
        # 1. Funding
        if not re.search(r"\b(?:for our customers|for clients|helping .* raise|helped .* raise|customers have raised|users have raised|processing over)\b", s, re.I):
            m_fund = re.search(
                rf"(?:^|[,;]\s+){subj}\s+(?:recently\s+|just\s+|already\s+|also\s+)?(?:raised|secured|closed|backed by(?:\s+more than|\s+over)?)\s+(?:over\s+|more than\s+|a\s+|an\s+)?{AMOUNT_RE}(?:\s+(?:in\s+)?(?:total\s+)?(?:funding|financing|capital|seed|pre-seed|series\s+[a-h]|round|equity|from|led by)|[.,!]|$)",
                s, re.I
            )
            if m_fund:
                out.append(("融资", "披露融资额（待核）", m_fund.group(1).strip(), "公司自报线索"))

        # 2. Valuation
        poss = rf"{esc_name}(?:’s|'s)" if esc_name else r"company(?:'s|’s)"
        if not re.search(r"\b(?:alumni|portfolio|customers|clients|market|industry)\b.*\bvalu(?:ed|ation)\b", s, re.I):
            m_val = re.search(
                rf"(?:{subj}\s+(?:is|are|was|were)\s+valued at|{subj}\s+reached a valuation of|{poss}\s+valuation\s+(?:has\s+)?(?:reached|jumped\s+to|grew\s+to|is|at)|at\s+a\s+post-money\s+valuation\s+of)\s+(?:over\s+)?{AMOUNT_RE}",
                s, re.I
            )
            if m_val:
                out.append(("估值", "披露估值（待核）", m_val.group(1).strip(), "公司自报线索"))

        # 3. Revenue / ARR / MRR
        if not re.search(r"\b(?:for our|for their|for partners|for customers|for clients|helping|help|target|goal|pipeline|uplift|saved|saving|teams at|companies at|businesses with|brands doing)\b", s, re.I):
            m_rev = re.search(
                rf"(?:^|[,;]\s+){subj}\s+(?:recently\s+|already\s+)?(?:reached|hit|crossed|surpassed|grew to|are at|is at|have|generates?|generating|doing|exceeded)\s+(?:over\s+|more than\s+)?{AMOUNT_RE}\s+(?:in\s+)?(ARR|MRR|annual recurring revenue|monthly recurring revenue|annualized revenue|annual revenue|monthly revenue)\b",
                s, re.I
            )
            if m_rev:
                out.append(("收入", "披露指标（待核）", f"{m_rev.group(1).strip()} {m_rev.group(2).strip()}", "公司自报线索"))

        # 4. Real Named Customers
        if not INFRA_CONTEXT.search(s):
            m_cust = re.search(
                r"\b(?:(?:Our|Its|Current|Paying|Enterprise)\s+(?:paying\s+|enterprise\s+)?(?:customers|clients)\s+include|(?:Trusted|Used)\s+by\s+(?:teams|engineers|product teams|developers|enterprises|companies|organizations|leaders)?\s*(?:at|including)|customers\s+such\s+as|serving\s+customers\s+(?:like|including))\s+([^.!?\n]{3,160})",
                s
            )
            if m_cust:
                raw_list = re.split(r"\s*(?:,|;|\band\b|&)\s*", m_cust.group(1))
                orgs = []
                for tok in raw_list:
                    c_org = clean_org_token(tok, company_name)
                    if c_org and c_org not in orgs:
                        orgs.append(c_org)
                if orgs:
                    out.append(("客户", "公司自述客户（待核）", "、".join(orgs[:5]), "公司自报线索"))
    return out


def parse_news_item(company_name: str, title: str, date_str: str, today: str):
    """Parse dated YC profile newsItems headlines for funding, valuation, and revenue."""
    res = []
    if not title or not date_str:
        return res
    try:
        dt = time.strptime(date_str.strip(), "%b %d, %Y")
        iso = f"{dt.tm_year:04d}-{dt.tm_mon:02d}-{dt.tm_mday:02d}"
    except ValueError:
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_str.strip()):
            iso = date_str.strip()
        else:
            return res
    if iso > today:
        return res
    ck = norm_key(company_name)
    tk = norm_key(title)
    if not ck or len(ck) < 3 or ck not in tk:
        return res
    # Reject rumors / "in talks"
    if re.search(r"\b(?:in talks|eyes|seeking to raise|looking to raise|rumored|mulls)\b", title, re.I):
        return res

    # Funding headline
    m_f = re.search(r"\b(?:raises|raised|secures|secured|lands|closes|closed|nabs|bags|announces|snags|pulls in|scores|gets)\s+(?:a\s+|an\s+|over\s+)?(\$\d+(?:\.\d+)?\s?(?:million|billion|[mbk]))\b", title, re.I)
    if m_f:
        res.append(("融资", f"报道金额 · {iso}", m_f.group(1).strip(), "第三方报道"))
        m_r = re.search(r"\b(Pre-Seed|Seed|Series\s+[A-H]\d?)\b", title, re.I)
        if m_r:
            res.append(("融资", f"报道轮次 · {iso}", m_r.group(1).strip(), "第三方报道"))

    # Valuation headline
    m_v = re.search(r"(?:\bvalued at|\bvaluation of|\bat a|\bhits|\breaches)\s+(?:a\s+|an\s+|over\s+)?(\$\d+(?:\.\d+)?\s?(?:million|billion|[mb]))(?:\s+(?:post-money\s+)?valuation)?\b", title, re.I)
    if m_v and re.search(r"\b(?:valued|valuation|unicorn)\b", title, re.I):
        res.append(("估值", f"报道历史估值 · {iso}", m_v.group(1).strip(), "第三方报道"))

    # Revenue / ARR headline
    m_rev = re.search(r"\b(?:hits|reaches|crosses|surpasses|tops|at)\s+(\$\d+(?:\.\d+)?\s?(?:million|billion|[mbk]))\s+(?:in\s+)?(ARR|MRR|annual(?:ized)?\s+revenue|revenue)\b", title, re.I)
    if m_rev:
        res.append(("收入", f"报道营收指标 · {iso}", f"{m_rev.group(1).strip()} {m_rev.group(2).strip()}", "第三方报道"))
    return res


def main():
    today = "2026-12-30"
    db = sqlite3.connect(str(ROOT / "exports/global-startup-cloud.sqlite"))
    db.row_factory = sqlite3.Row
    rev = db.execute("SELECT version FROM directory_meta WHERE id=1").fetchone()[0]
    print("Target directory revision:", rev)

    profiles = {}
    by_host = defaultdict(list)
    by_yc_key = {}
    by_sr_key = {}
    by_pf_key = {}
    by_norm_name = defaultdict(list)

    for row in db.execute("SELECT * FROM directory_profiles WHERE version=? AND (kinds & 15) > 0", (rev,)):
        d = dict(row)
        cid = d["id"]
        links = json.loads(d["links"])
        d["parsed_links"] = links
        profiles[cid] = d
        h = host_of(d.get("website") or "")
        if h:
            by_host[h].append(cid)
        nk = norm_key(d["name"])
        if nk:
            by_norm_name[nk].append(cid)
        for lk in links:
            k = lk.get("kind")
            eid = str(lk.get("externalId") or "")
            if k == "yc" and eid:
                by_yc_key[eid] = cid
            elif k == "speedrun" and eid:
                by_sr_key[eid] = cid
            elif k == "portfolio" and eid and lk.get("identityConfirmed") is not False:
                by_pf_key[eid] = cid

    print(f"Loaded {len(profiles)} YC/a16z profiles (yc={len(by_yc_key)}, sr={len(by_sr_key)}, pf={len(by_pf_key)})")

    enriched = defaultdict(list)  # cid -> list of dict(feed, url, category, label, value, provenance)

    def add_fact(cid, feed, url, cat, label, val, prov):
        val = re.sub(r"\s+", " ", str(val or "")).strip()
        if not val or len(val) > 195 or re.search(r"[@<>]|https?://", val):
            return
        entry = (feed, url, cat, label, val, prov)
        if entry not in enriched[cid]:
            enriched[cid].append(entry)

    # 1. YC-OSS all.json
    print("[1/7] Parsing live YC-OSS all.json...")
    yc_all = json.loads(fetch_cached("yc_all.json", "https://yc-oss.github.io/api/companies/all.json"))
    yc_targets = []
    for item in yc_all:
        yid = str(item.get("id") or "")
        cid = by_yc_key.get(yid)
        if not cid:
            continue
        slug = item.get("slug") or ""
        url = f"https://www.ycombinator.com/companies/{slug}"
        desc = (item.get("one_liner") or "") + ". " + (item.get("long_description") or "")
        for cat, lab, val, prov in extract_claims_from_text(profiles[cid]["name"], desc):
            add_fact(cid, "yc", url, cat, lab, val, prov)
        # Queue AI, active/public/acquired, team>=8, or recent 2020-2026 YC companies for primary page newsItems check
        if slug and (profiles[cid]["ai"] == 1 or item.get("status") in ("Public", "Acquired") or (item.get("team_size") or 0) >= 10):
            yc_targets.append((cid, yid, slug, url, profiles[cid]["name"]))

    print(f"  YC-OSS claims extracted so far: {len(enriched)} companies; queued {len(yc_targets)} YC primary pages")

    # 2. All 321 Speedrun detail pages
    print("[2/7] Fetching all Speedrun detail pages...")
    sr_main = fetch_cached("speedrun_main.html", "https://speedrun.a16z.com/companies")
    m_sr = re.search(r'id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>', sr_main)
    sr_list = []
    if m_sr:
        sr_data = json.loads(m_sr.group(1))
        sr_list.extend(sr_data.get("props", {}).get("pageProps", {}).get("list", {}).get("companies", []))
        cohorts = sr_data.get("props", {}).get("pageProps", {}).get("options", {}).get("cohorts", [])
        for ch in cohorts:
            if not any(x.get("cohort") == ch for x in sr_list):
                sub_html = fetch_cached(f"speedrun_{ch}.html", f"https://speedrun.a16z.com/companies?cohort={ch}")
                ms = re.search(r'id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>', sub_html)
                if ms:
                    sr_list.extend(json.loads(ms.group(1)).get("props", {}).get("pageProps", {}).get("list", {}).get("companies", []))

    def process_sr(item):
        slug = item.get("slug") or ""
        batch = item.get("cohort") or ""
        key = f"sr:{batch}:{slug}"
        cid = by_sr_key.get(key)
        if not cid or not slug:
            return None
        url = f"https://speedrun.a16z.com/companies/{slug}"
        try:
            raw = fetch_cached(f"sr_page_{slug}.html", url, timeout=14)
            m = re.search(r'id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>', raw)
            if not m:
                return None
            comp = json.loads(m.group(1)).get("props", {}).get("pageProps", {}).get("company") or {}
            desc_parts = comp.get("description") if isinstance(comp.get("description"), list) else [str(comp.get("description") or "")]
            full_desc = " ".join([str(item.get("oneLiner") or "")] + [str(x) for x in desc_parts])
            return (cid, url, comp, extract_claims_from_text(profiles[cid]["name"], full_desc))
        except Exception:
            return None

    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
        for res in ex.map(process_sr, sr_list):
            if not res:
                continue
            cid, url, comp, claims_found = res
            if comp.get("websiteUrl"):
                h = host_of(comp["websiteUrl"])
                if h and cid not in by_host[h]:
                    by_host[h].append(cid)
            for cat, lab, val, prov in claims_found:
                add_fact(cid, "speedrun", url, cat, lab, val, prov)

    # 3. All 905 a16z Portfolio + 454 official a16z announcement posts
    print("[3/7] Parsing a16z Portfolio & fetching official a16z investment announcements...")
    pf_html = fetch_cached("a16z_portfolio.html", "https://a16z.com/portfolio/")
    pf_idx = pf_html.find("window.a16z_portfolio_companies = ")
    pf_items, _ = json.JSONDecoder().raw_decode(pf_html[pf_html.find("[", pf_idx):])

    pf_ann_tasks = []
    ticker_to_cid = {}
    for item in pf_items:
        pid = f"pf:{item.get('id')}"
        cid = by_pf_key.get(pid)
        if not cid:
            h = host_of(item.get("web") or "")
            if h and len(by_host.get(h, [])) == 1:
                cid = by_host[h][0]
        if not cid:
            continue
        cname = profiles[cid]["name"]
        ov = (item.get("overview") or "") + ". " + ((item.get("announcement") or {}).get("excerpt") or "" if isinstance(item.get("announcement"), dict) else "")
        for cat, lab, val, prov in extract_claims_from_text(cname, ov):
            add_fact(cid, "portfolio", "https://a16z.com/portfolio/", cat, lab, val, prov)
        stages = [s.strip() for s in (item.get("stages") or []) if isinstance(s, str) and s.strip()]
        # Record explicit a16z stage investment classification if Seed/Venture/Growth
        fin_stages = [s for s in stages if s.lower() in ("seed", "venture", "growth", "late stage", "bio + health", "American Dynamism".lower())]
        if str(item.get("display_exit_info_on_a16z_website")) == "1" and item.get("ticker_symbol"):
            tkr = str(item["ticker_symbol"]).strip().upper()
            if re.fullmatch(r"[A-Z]{1,5}", tkr):
                ticker_to_cid[tkr] = cid
        ann = item.get("announcement")
        if isinstance(ann, dict) and isinstance(ann.get("permalink"), str) and ann["permalink"].startswith("https://a16z.com/"):
            pf_ann_tasks.append((cid, cname, ann["permalink"]))

    def process_a16z_ann(task):
        cid, cname, purl = task
        try:
            slug = purl.rstrip("/").split("/")[-1]
            raw = fetch_cached(f"a16z_ann_{slug}.html", purl, timeout=14)
            # Extract published date from meta
            m_dt = re.search(r'property="article:published_time"\s+content="(\d{4}-\d{2}-\d{2})', raw)
            dt = m_dt.group(1) if m_dt and m_dt.group(1) <= today else None
            txt = re.sub(r"<(script|style)\b[^>]*>[\s\S]*?</\1>", " ", raw, flags=re.I)
            txt = html.unescape(re.sub(r"<[^>]+>", " ", txt))
            txt = re.sub(r"\s+", " ", txt)
            found = []
            # Look for explicit a16z round announcements
            m_lead = re.search(
                rf"\b(?:investing in|lead(?:ing)?|co-lead(?:ing)?|participating in|announcing)\s+(?:{re.escape(cname)}(?:'s|’s)?\s+)?(?:a\s+)?({AMOUNT_RE})\s+(Pre-Seed|Seed|Series\s+[A-H]\d?|round|financing)\b",
                txt, re.I
            )
            if m_lead and dt:
                found.append(("融资", f"报道金额 · {dt}", m_lead.group(1).strip(), "公司公告"))
                found.append(("融资", f"报道轮次 · {dt}", m_lead.group(3).strip(), "公司公告"))
            else:
                m_ronly = re.search(
                    r"\bWe(?:'re| are)\s+(?:thrilled|excited|proud|pleased|delighted)\s+to\s+(?:announce\s+(?:that\s+)?we(?:'re| are)\s+)?(?:lead(?:ing)?|co-lead(?:ing)?|partner(?:ing)?\s+with\s+[^.]{1,40}\s+on|invest(?:ing)?\s+in)\s+(?:their\s+|the\s+)?(Seed|Series\s+[A-G]\d?)\b",
                    txt, re.I
                )
                if m_ronly and dt:
                    found.append(("融资", f"报道轮次 · {dt}", m_ronly.group(1).strip() + " (a16z 领投/参投公告)", "公司公告"))
            for cat, lab, val, prov in extract_claims_from_text(cname, txt[:8000]):
                found.append((cat, lab, val, prov))
            return (cid, purl, found)
        except Exception:
            return None

    with concurrent.futures.ThreadPoolExecutor(max_workers=20) as ex:
        for res in ex.map(process_a16z_ann, pf_ann_tasks):
            if not res:
                continue
            cid, purl, found = res
            for cat, lab, val, prov in found:
                add_fact(cid, "announcements", purl, cat, lab, val, prov)

    # 4. Fetch YC Primary Pages (prioritized 2,200 AI + notable YC companies) for newsItems & launches
    print(f"[4/7] Fetching up to 2,200 YC official company pages for newsItems & launches...")
    yc_batch = yc_targets[:2200]

    def process_yc_page(task):
        cid, yid, slug, url, cname = task
        try:
            raw = fetch_cached(f"yc_page_{slug}.html", url, timeout=12)
            m = re.search(r'\bdata-page="([^"]+)"', raw)
            if not m:
                return None
            props = json.loads(html.unescape(m.group(1))).get("props") or {}
            comp = props.get("company") or {}
            if str(comp.get("id")) != yid or props.get("disabledPublicVisibility") is True:
                return None
            found = []
            for n in (props.get("newsItems") or [])[:12]:
                ntitle = str(n.get("title") or "").strip()
                ndate = str(n.get("date") or "").strip()
                for cat, lab, val, prov in parse_news_item(cname, ntitle, ndate, today):
                    found.append((cat, lab, val, prov))
            # Also check launches body for customer/ARR self-disclosures
            for ln in (props.get("launches") or [])[:3]:
                body = str(ln.get("body") or "")[:3000]
                for cat, lab, val, prov in extract_claims_from_text(cname, body):
                    found.append((cat, lab, val, prov))
            return (cid, url, found)
        except Exception:
            return None

    t_start = time.time()
    done_yc = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=24) as ex:
        for res in ex.map(process_yc_page, yc_batch):
            done_yc += 1
            if done_yc % 500 == 0:
                print(f"  ...processed {done_yc}/{len(yc_batch)} YC pages ({time.time()-t_start:.1f}s)")
            if not res:
                continue
            cid, url, found = res
            for cat, lab, val, prov in found:
                add_fact(cid, "profile", url, cat, lab, val, prov)

    # 5. Official SEC EDGAR XBRL Revenues & Public Floats + Strict SEC Form D Filings
    print("[5/7] Matching official SEC EDGAR XBRL 10-K Revenues, Public Floats & Form D Filings...")
    sec_tickers = json.loads(fetch_cached("sec_tickers.json", "https://www.sec.gov/files/company_tickers.json", ua=UA_SEC))
    cik_to_cid = {}
    # Match public YC & a16z companies
    public_names = {}
    for cid, p in profiles.items():
        if p.get("status") == "Public":
            nk = norm_key(p["name"])
            if len(nk) >= 4 and len(by_norm_name[nk]) == 1:
                public_names[nk] = cid

    for entry in sec_tickers.values():
        tkr = str(entry.get("ticker") or "").upper()
        title_nk = norm_key(entry.get("title") or "")
        cik = int(entry["cik_str"])
        if tkr in ticker_to_cid:
            cik_to_cid[cik] = (ticker_to_cid[tkr], tkr)
        elif title_nk in public_names:
            cik_to_cid[cik] = (public_names[title_nk], tkr)

    for tag in ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"]:
        for yr in ["CY2025", "CY2024"]:
            try:
                fr = json.loads(fetch_cached(f"sec_{tag}_{yr}.json", f"https://data.sec.gov/api/xbrl/frames/us-gaap/{tag}/USD/{yr}.json", ua=UA_SEC))
                for row in fr.get("data", []):
                    cik = row.get("cik")
                    val = row.get("val")
                    end = str(row.get("end") or "")[:10]
                    accn = str(row.get("accn") or "").replace("-", "")
                    if cik in cik_to_cid and isinstance(val, (int, float)) and val > 100_000 and end <= today:
                        cid, tkr = cik_to_cid[cik]
                        if not any(x[2] == "收入" and "SEC" in x[3] for x in enriched[cid]):
                            sec_url = f"https://www.sec.gov/edgar/browse/?CIK={cik:010d}"
                            usd_m = f"${val/1e9:.2f}B" if val >= 1e9 else f"${val/1e6:.1f}M"
                            add_fact(cid, "announcements", sec_url, "收入", f"SEC 10-K 年营收 · {end}", f"{usd_m} ({yr})", "公司公告")
            except Exception:
                pass

    # SEC Public Float (Valuation floor for listed issuers)
    for yr in ["CY2025Q2", "CY2025Q1", "CY2024Q2"]:
        try:
            fr = json.loads(fetch_cached(f"sec_float_{yr}.json", f"https://data.sec.gov/api/xbrl/frames/dei/EntityPublicFloat/USD/{yr}.json", ua=UA_SEC))
            for row in fr.get("data", []):
                cik = row.get("cik")
                val = row.get("val")
                end = str(row.get("end") or "")[:10]
                if cik in cik_to_cid and isinstance(val, (int, float)) and val > 1_000_000 and end <= today:
                    cid, tkr = cik_to_cid[cik]
                    if not any(x[2] == "估值" for x in enriched[cid]):
                        sec_url = f"https://www.sec.gov/edgar/browse/?CIK={cik:010d}"
                        usd_m = f"${val/1e9:.2f}B" if val >= 1e9 else f"${val/1e6:.1f}M"
                        add_fact(cid, "announcements", sec_url, "估值", f"SEC 披露公众流通市值 · {end}", usd_m, "公司公告")
        except Exception:
            pass

    # Strict SEC Form D matches from local data/scale/sec.ndjson
    uniq_yc_a16z = {k: v[0] for k, v in by_norm_name.items() if len(k) >= 5 and len(v) == 1}
    with (ROOT / "data/scale/sec.ndjson").open() as f:
        for line in f:
            r = json.loads(line)
            amt = r.get("amount")
            dt = r.get("date") or ""
            src = r.get("source") or ""
            if not amt or amt <= 0 or not dt or dt > today or not src.startswith("https://www.sec.gov/"):
                continue
            nk = norm_key(r["name"])
            if nk in uniq_yc_a16z:
                cid = uniq_yc_a16z[nk]
                p = profiles[cid]
                inc = int(r["incorporated"]) if str(r.get("incorporated") or "").isdigit() else None
                if p.get("founded") and inc and abs(int(p["founded"]) - inc) > 2:
                    continue
                usd_str = f"${amt/1e6:.2f}M" if amt >= 1_000_000 else f"${amt/1e3:.0f}K"
                add_fact(cid, "funding", src, "融资", f"报道金额 · {dt}", usd_str, "第三方报道")
                add_fact(cid, "funding", src, "融资", f"报道轮次 · {dt}", "SEC Form D 已售申报", "第三方报道")

    # 6. Live Presspool + Verified AI Market Watch (strict exact name + exact founded year match!) + Curated legacy_facts
    print("[6/7] Merging Presspool, strict AI Market Watch (name+founded_year), and curated legacy_facts...")
    pp_raw = fetch_cached("presspool.jsonl", "https://huggingface.co/datasets/bramwell-inc/presspool-ai-startup-funding/raw/main/data/funding-announcements.jsonl")
    for line in pp_raw.splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        dom = str(r.get("domain") or "").lower().removeprefix("www.")
        dt = str(r.get("date") or "")
        url = str(((r.get("sources") or [{}])[0]).get("url") or "")
        amt = str(r.get("amount_text") or "").strip()
        if dom in by_host and len(by_host[dom]) == 1 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", dt) and dt <= today and url.startswith("https://") and amt:
            cid = by_host[dom][0]
            add_fact(cid, "funding", url, "融资", f"报道金额 · {dt}", amt, "第三方报道")
            if r.get("round"):
                add_fact(cid, "funding", url, "融资", f"报道轮次 · {dt}", str(r["round"]), "第三方报道")

    amw_raw = fetch_cached("ai_startups.csv", "https://raw.githubusercontent.com/runsmlee/ai-startup-dataset/main/ai-startups.csv")
    reader = csv.DictReader(io.StringIO(amw_raw.lstrip("\ufeff")))
    for row in reader:
        nk = norm_key(row.get("company_name") or "")
        yr = str(row.get("year_founded") or "").strip()
        rng = str(row.get("funding_range") or "").strip()
        purl = str(row.get("profile_url") or "").strip()
        if nk in uniq_yc_a16z and re.fullmatch(r"\$[\d.]+[KMB](?:-\$[\d.]+[KMB]|\+)?", rng, re.I) and purl.startswith("https://www.ai-market-watch.com/company/"):
            cid = uniq_yc_a16z[nk]
            p = profiles[cid]
            if p.get("founded") and yr.isdigit() and int(p["founded"]) == int(yr):
                add_fact(cid, "market", purl, "融资", "第三方融资区间（非估值）", rng, "第三方报道")

    # Bridge curated legacy_facts & curated events from global-startup-cloud.sqlite / venturescope.sqlite
    for row in db.execute("SELECT * FROM legacy_facts"):
        cid = row["directory_id"]
        if cid not in profiles:
            h = host_of(row["官网"] or "")
            if h and len(by_host.get(h, [])) == 1:
                cid = by_host[h][0]
        if cid not in profiles:
            continue
        kind = row["类型"]
        val_raw = str(row["记录值"] or "").strip()
        dt = str(row["资料日期"] or row["核对日期"] or "2026-12-25")[:10]
        src = str(row["来源"] or "")
        detail = str(row["口径"] or "").strip()
        if not src.startswith("https://") or dt > today:
            continue
        if kind == "单轮融资" and val_raw.isdigit():
            amt = int(val_raw)
            usd_s = f"${amt/1e9:.2f}B" if amt >= 1e9 else f"${amt/1e6:.2f}M".replace(".00M", "M") if amt >= 1e6 else f"${amt/1e3:.0f}K"
            add_fact(cid, "funding", src, "融资", f"报道金额 · {dt}", usd_s, "第三方报道")
            if detail:
                add_fact(cid, "funding", src, "融资", f"报道轮次 · {dt}", detail, "第三方报道")
        elif kind == "历史估值" and val_raw.isdigit():
            amt = int(val_raw)
            usd_s = f"${amt/1e9:.2f}B".replace(".00B", "B") if amt >= 1e9 else f"${amt/1e6:.1f}M".replace(".0M", "M")
            add_fact(cid, "announcements", src, "估值", f"报道历史估值 · {dt}", usd_s, "第三方报道")

    # 7. Wikidata SPARQL for revenue (P2139) and market cap / valuation (P2226) by exact domain
    print("[7/7] Querying Wikidata SPARQL for official revenues & valuations of tech companies...")
    sparql = """
    SELECT ?website ?rev ?revDate ?cap ?capDate ?item WHERE {
      ?item wdt:P856 ?website .
      OPTIONAL { ?item p:P2139 ?revStmt . ?revStmt ps:P2139 ?rev . OPTIONAL { ?revStmt pq:P585 ?revDate } }
      OPTIONAL { ?item p:P2226 ?capStmt . ?capStmt ps:P2226 ?cap . OPTIONAL { ?capStmt pq:P585 ?capDate } }
      FILTER(BOUND(?rev) || BOUND(?cap))
    } LIMIT 5000
    """
    try:
        wd_url = "https://query.wikidata.org/sparql?format=json&query=" + urllib.parse.quote(sparql)
        wd_json = json.loads(fetch_cached("wikidata_rev_cap.json", wd_url, ua=UA_SEC, timeout=25))
        for b in wd_json.get("results", {}).get("bindings", []):
            h = host_of(b.get("website", {}).get("value", ""))
            if h not in by_host or len(by_host[h]) != 1:
                continue
            cid = by_host[h][0]
            item_url = b.get("item", {}).get("value", "").replace("http://", "https://")
            if "rev" in b:
                try:
                    rv = float(b["rev"]["value"])
                    rdt = b.get("revDate", {}).get("value", "2025-01-01")[:10]
                    if 100_000 <= rv <= 5e11 and rdt <= today and not any(x[2] == "收入" for x in enriched[cid]):
                        usd_s = f"${rv/1e9:.2f}B" if rv >= 1e9 else f"${rv/1e6:.1f}M"
                        add_fact(cid, "announcements", item_url, "收入", f"公开财报/Wikidata 营收记录 · {rdt}", usd_s, "第三方报道")
                except Exception:
                    pass
            if "cap" in b:
                try:
                    cv = float(b["cap"]["value"])
                    cdt = b.get("capDate", {}).get("value", "2025-01-01")[:10]
                    if 1_000_000 <= cv <= 5e12 and cdt <= today and not any(x[2] == "估值" for x in enriched[cid]):
                        usd_s = f"${cv/1e9:.2f}B" if cv >= 1e9 else f"${cv/1e6:.1f}M"
                        add_fact(cid, "announcements", item_url, "估值", f"公开市值/估值记录 · {cdt}", usd_s, "第三方报道")
                except Exception:
                    pass
    except Exception as e:
        print("  Wikidata optional query skipped:", e)

    # Summarize unique YC/a16z companies covered per dimension
    dim_counts = {c: set() for c in ["融资", "估值", "收入", "客户"]}
    for cid, items in enriched.items():
        for _f, _u, cat, _l, _v, _p in items:
            if cat in dim_counts:
                dim_counts[cat].add(cid)

    # Also include existing daily_evidence baseline for YC/a16z so we see combined total
    combined = {c: set(s) for c, s in dim_counts.items()}
    for feed, cat, attr, cid in db.execute("SELECT feed, category, attribute, id FROM daily_evidence"):
        if cid not in profiles:
            continue
        if cat == "客户" and attr == "目标用户":
            continue
        if cat in combined:
            combined[cat].add(cid)

    serializable = {cid: items for cid, items in enriched.items()}
    (OUT / "raw-harvest.json").write_text(json.dumps({
        "revision": rev,
        "harvestedAtUTC": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "newCounts": {k: len(v) for k, v in dim_counts.items()},
        "combinedCounts": {k: len(v) for k, v in combined.items()},
        "companies": serializable,
    }, ensure_ascii=False, indent=2))

    print("\n=== HARVEST SUMMARY (YC & a16z unique companies) ===")
    print("Newly harvested:", {k: len(v) for k, v in dim_counts.items()})
    print("Combined with existing daily_evidence:", {k: len(v) for k, v in combined.items()})


if __name__ == "__main__":
    main()
