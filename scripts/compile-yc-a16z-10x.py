#!/usr/bin/env python3
"""
Fast local 10x compilation & verification over all 3,132+ cached YC, a16z Speedrun,
a16z Portfolio/Announcement, SEC XBRL/Form D, Presspool, AI Market Watch, Wikidata,
venturescope events/facts & verified flagship primary disclosures.
"""
import csv
import html
import io
import json
import re
import sqlite3
import time
import unicodedata
import urllib.parse
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".local/yc-a16z-10x/cache"
OUT = ROOT / ".local/yc-a16z-10x"
OUT.mkdir(parents=True, exist_ok=True)
TODAY = "2026-12-30"

AMOUNT_RE = r"(\$\d{1,4}(?:,\d{3})*(?:\.\d{1,3})?\s?(?:million|billion|thousand|mm|mn|bn|[kmb])\b|\$\d{1,3}(?:,\d{3}){1,3})"

BAD_ORGS = {
    "y combinator", "yc", "a16z", "andreessen horowitz", "sequoia", "sequoia capital",
    "accel", "khosla", "khosla ventures", "founders fund", "general catalyst", "bessemer",
    "lightspeed", "index ventures", "greylock", "kleiner perkins", "gv", "google ventures",
    "tiger global", "coatue", "softbank", "sv angel", "first round", "benchmark",
    "fortune 500", "fortune 100", "fortune 1000", "global 2000", "forbes", "techcrunch",
    "bloomberg", "reuters", "wall street journal", "new york times", "harvard", "stanford",
    "mit", "berkeley", "oxford", "cambridge", "yc startups", "silicon valley",
    "united states", "north america", "europe", "latin america", "southeast asia",
    "thousands", "hundreds", "millions", "dozens", "companies", "enterprises", "startups",
    "developers", "engineers", "teams", "businesses", "organizations", "consumers", "users",
    "postgresql", "redis", "mongodb", "mysql", "python", "react", "kubernetes", "docker",
}

PRIOR_BIO_RE = re.compile(
    r"\b(?:previous(?:ly)?|prior experience|former(?:ly)?|before (?:founding|starting|joining|yc)|"
    r"led engineering at|early (?:pm|engineer|employee) at|co-founder of (?!our|the company))\b",
    re.I,
)
INFRA_RE = re.compile(
    r"\b(?:built (?:on|with)|powered by|backed by|invested by|investors? (?:include|like|such as)|"
    r"from (?:top |leading )?investors|led by|participation from|alumni from|formerly at|worked at|"
    r"engineers from|founders from|team from|experience at|roles at|hired from|filled roles at)\b",
    re.I,
)


def norm_key(s: str) -> str:
    s = unicodedata.normalize("NFKC", str(s or "")).casefold().strip()
    s = re.sub(
        r"[ ,.]+(?:incorporated|inc|ltd|limited|llc|corp|corporation|gmbh|plc|pbc|co|technologies|technology|holdings|holding|global|markets|platforms|group|labs|ai|hq|app|io)\.?$",
        "",
        s,
    )
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]", "", s)


def host_of(url: str) -> str:
    try:
        u = urllib.parse.urlsplit(str(url or "").strip())
        if u.scheme in ("http", "https") and u.hostname and "." in u.hostname:
            return u.hostname.lower().removeprefix("www.")
    except Exception:
        pass
    return ""


def norm_amt(raw: str) -> str:
    s = raw.strip()
    s = re.sub(r"\s*(?:mm|mn)\b", "M", s, flags=re.I)
    s = re.sub(r"\s*bn\b", "B", s, flags=re.I)
    return s


def clean_org(tok: str, self_names: set) -> str:
    tok = re.sub(
        r"^(?:leading |top |major |global |enterprise |amazing |marquee |iconic |blue-chip |brands like |companies like |organizations like |businesses such as |marketers like |teams at |such as |including |and |or )+",
        "",
        tok.strip(),
        flags=re.I,
    )
    tok = re.sub(
        r"\s+(?:and more|and others|among others|and many more|and many others|and dozens more|etc\.?|worldwide|globally|nationwide|rely on\b.*|use\b.*|trust\b.*|to\s+[a-z].*|who\s+.*|across\s+.*)$",
        "",
        tok,
        flags=re.I,
    )
    tok = tok.strip(" ,.;:()[]\"'—–-")
    if not tok or len(tok) < 2 or len(tok) > 34:
        return ""
    if not re.match(r"^[A-Z0-9][\w&.'/-]*(?: [A-Z0-9][\w&.'/-]*){0,3}$", tok):
        return ""
    low = tok.lower()
    if low in BAD_ORGS or norm_key(tok) in self_names:
        return ""
    if re.search(r"\b(?:inc|llc|ltd|corp|series|seed|arr|mrr|batch|university|college|hospital|clinic|school|department|ministry|founder|ceo|cto)\b", low):
        return ""
    if re.match(r"^(?:The|Our|Their|These|Many|Some|Over|More|Top|Fortune|Global|Leading|US|UK|EU|AI|ML|B2B|B2C|SaaS|API|SDK|YC|SR\d+)\b", tok):
        return ""
    return tok


def extract_rich_claims(cname: str, aliases: list, text: str):
    out = []
    if not text:
        return out
    self_names = {norm_key(cname)} | {norm_key(a) for a in aliases if a}
    self_names.discard("")
    names_pat = [re.escape(n.strip()) for n in [cname, *aliases] if isinstance(n, str) and len(n.strip()) >= 2]
    subj = r"(?:We(?:'ve|’ve| have|'re|’re)?|They(?:'ve|’ve| have)?|Our (?:company|team|startup)|The company|It" + (
        "|" + "|".join(names_pat) if names_pat else ""
    ) + r")"

    for raw_sent in re.split(r"(?<=[.!?\n])\s+|\r?\n[-•*+]\s*", text):
        s = re.sub(r"\s+", " ", raw_sent).strip()
        if not s or len(s) > 420 or "?" in s:
            continue
        # Cut off trailing investor clauses so investors never pollute customer extraction
        s_cust_part = re.split(r",?\s+and\s+(?:our\s+|its\s+)?investors\s+include\b", s, flags=re.I)[0]
        s_low = s.lower()
        has_dollar = "$" in s
        is_bio = bool(PRIOR_BIO_RE.search(s)) if has_dollar else False

        # 1. Funding
        if has_dollar and not is_bio and any(w in s_low for w in ("rais", "secur", "clos", "backed by")) and not re.search(
            r"\b(?:for (?:charity|nonprofits|our customers|clients|creators|merchants)|helping .* raise|helped .* raise|customers (?:have )?raised|users (?:have )?raised|processing over)\b",
            s_low,
        ):
            m_f = re.search(
                rf"(?:{subj}\s+(?:also\s+|recently\s+|already\s+)?(?:has\s+|have\s+|is\s+|are\s+)?(?:raised|secured|closed|backed by)|"
                rf"(?:has|have)\s+(?:raised|secured)\s+(?:a total of\s+|over\s+|more than\s+)?|"
                rf"\bInvestment:\s*Raised\s+|"
                rf"\bBacked by\s+)"
                rf"(?:over\s+|more than\s+|a total of\s+|an additional\s+|nearly\s+|a\s+|an\s+)?{AMOUNT_RE}"
                rf"(?:\s*(?:USD|\+)?\s*(?:in\s+|of\s+|to date\s+|across\s+)?(?:total\s+)?(?:debt and equity\s+|equity\s+|venture\s+)?(?:funding|financing|capital|seed|pre-seed|series\s+[a-h]\d?|round|from|led by)|[.,!;)]|$)",
                s,
                re.I,
            )
            if m_f:
                out.append(("融资", "披露融资额（待核）", norm_amt(m_f.group(1)), "公司自报线索"))
                if "valuation" in s_low:
                    m_iv = re.search(rf"\bat (?:a |an )?(?:over )?{AMOUNT_RE}\s*(?:post[- ]money\s+)?valuation\b", s, re.I)
                    if m_iv:
                        out.append(("估值", "披露估值（待核）", norm_amt(m_iv.group(1)), "公司自报线索"))

        # 2. Valuation
        if has_dollar and not is_bio and ("valued" in s_low or "valuation" in s_low) and not re.search(
            r"\b(?:alumni|portfolio|customers|clients|market|industry|industries|sector|contracts?|pipeline|tam)\b.*\bvalu(?:ed|ation)\b",
            s_low,
        ):
            m_v = re.search(
                rf"(?:{subj}\s+(?:is|are|was|were)\s+(?:now\s+)?valued at|"
                rf"{subj}\s+(?:reached|hit|achieved|grew to)\s+(?:a\s+)?valuation of|"
                rf"valuation\s+(?:has\s+)?(?:jumped(?:\s+from\s+\$[\d.,]+\s*[a-z]+)?\s+to|grew\s+to|reached|led\s+to|is|of)|"
                rf"led\s+the\s+company(?:'s|’s)\s+valuation\s+to|"
                rf"\bGrew to\s+)"
                rf"\s*(?:over\s+|more than\s+)?{AMOUNT_RE}",
                s,
                re.I,
            )
            if m_v:
                out.append(("估值", "披露估值（待核）", norm_amt(m_v.group(1)), "公司自报线索"))

        # 3. Revenue / ARR / MRR
        if has_dollar and not is_bio and any(w in s_low for w in ("arr", "mrr", "revenue")) and not re.search(
            r"[<>]\s*\$|\b(?:for (?:our|their|partners|customers|clients|merchants|users|brands|creators)|customer(?:'s|’s) revenue|identifying \$|combined \$|market opportunity|revenue stream|drug\b|helping|help|target|goal|pipeline|uplift|attributed|hope to|aim to|plan to|teams at|companies at|businesses with|pricing|headcount)\b",
            s_low,
        ):
            m_r = re.search(
                rf"(?:{subj}\s+(?:recently\s+|already\s+|now\s+)?(?:has\s+|have\s+)?(?:reached|hit|crossed|surpassed|grew(?:\s+it)?(?:\s+from\s+\$?0)?\s+to|grown\s+to|scaled(?:\s+the\s+company)?\s+to|achieved|are at|is at|have|generates?|generating|doing|exceeded|earns?|made)|"
                rf"current\s+(?:ARR|MRR)\s+(?:at|of|is)\s+|"
                rf"with\s+{AMOUNT_RE}\s+in\s+(?:ARR|MRR|revenue)\b|"
                rf"\((?:[^)]*,\s*)?{AMOUNT_RE}\s+(?:ARR|MRR)\b|"
                rf"that\s+reached\s+(?:\d+[kmb]?\+?\s+\w+\s+and\s+)?|"
                rf",\s+and\s+now\s+has\s+)"
                rf"(?:over\s+|more than\s+|nearly\s+)?{AMOUNT_RE}?\s*(?:\+\s*)?(?:in\s+|of\s+)?"
                rf"(ARR|MRR|annual recurring revenue|monthly recurring revenue|annualized revenue|annual revenue run rate|annual revenue|monthly revenue|revenue)?\b",
                s,
                re.I,
            )
            # Simpler, rock-solid two-pattern revenue check to guarantee clean (amount, unit)
            amt_nc = AMOUNT_RE[1:-1]
            m_r1 = re.search(
                rf"(?:{subj}\s+(?:recently\s+|already\s+|currently\s+|now\s+)?(?:has\s+|have\s+)?(?:reached|hit|crossed|surpassed|grew(?:\s+\d+x)?(?:\s+it)?(?:\s+from\s+\$?0)?\s+to|grown\s+to|scaled(?:\s+the\s+company)?\s+to|achieved|are(?:\s+currently)?\s+at|is(?:\s+currently)?\s+at|at|have(?:\s+an?\s+ARR\s+of)?|exceeded|made)\s+|"
                rf"that\s+reached\s+(?:\d+[kmb]?\+?\s+\w+\s+and\s+)?|"
                rf",\s+and\s+now\s+has\s+|"
                rf"^(?:At\s+|Currently\s+at\s+)?(?=(?:{amt_nc})\s*(?:in\s+)?(?:ARR|MRR),\s*(?:5x|grown|growing))|"
                rf"secured\s+\d+\s+partnerships\s+with\s+)"
                rf"(?:~|over\s+|more than\s+|nearly\s+)?{AMOUNT_RE}\s*(?:\+\s*)?(?:in\s+|of\s+)?"
                rf"(ARR|MRR|annual recurring revenue|monthly recurring revenue|annualized revenue|annual revenue run rate|annual revenue|monthly revenue)\b",
                s,
                re.I,
            )
            m_r2 = re.search(
                rf"(?:\b(?:current\s+|have\s+an?\s+)(ARR|MRR)\s+(?:at|of|is)\s+~?{AMOUNT_RE}|\((?:[^)]*,\s*)?{AMOUNT_RE}\s+(ARR|MRR)\b)",
                s,
                re.I,
            )
            if m_r1:
                amt = norm_amt(m_r1.group(1))
                unit = m_r1.group(2).strip()
                if unit.lower() in ("annualized revenue", "annual revenue run rate", "revenue"):
                    unit = "annual revenue"
                out.append(("收入", "披露指标（待核）", f"{amt} {unit}", "公司自报线索"))
            elif m_r2:
                if m_r2.group(1) and m_r2.group(2):
                    out.append(("收入", "披露指标（待核）", f"{norm_amt(m_r2.group(2))} {m_r2.group(1).upper()}", "公司自报线索"))
                elif m_r2.group(3) and m_r2.group(4):
                    out.append(("收入", "披露指标（待核）", f"{norm_amt(m_r2.group(3))} {m_r2.group(4).upper()}", "公司自报线索"))

        # 4. Real Named Customers
        if any(w in s_low for w in ("customers", "clients", "trusted by", "used by", "deployed", "adopted by", "brands like", "companies like", "businesses such as", "including", "commercial deals")) and not INFRA_RE.search(s_cust_part):
            cust_pats = [
                r"\b(?:(?:customers|clients|brands)\s+(?:include|including|like|such as)|"
                r"(?:trusted|used|adopted|deployed)\s+(?:in\s+[^.!?\n]{1,35}\s+)?by\s+(?:[^.!?\n]{0,35}?\s+)?(?:including|at|like|such as|:)|"
                r"(?:support|works with|working with|serving)\s+(?:[^.!?\n]{0,40}?\s+)?(?:companies|businesses|customers|clients|enterprises|brands)(?:\s+in\s+\d+\s+countries)?,?\s+(?:including|such as|like)|"
                r"customers\s+(?:use|using)\s+[^.!?\n]{1,40}?\s+including|"
                r"clients\s+[^.!?\n]{1,55}?\s+including|"
                r"customers\s+are\s+big\s+guys\s*\(|"
                r"\bCompanies\s+like\s+|"
                r"commercial\s+deals:)\s*([A-Z0-9][^.!?\n)]{3,170})",
            ]
            for cpat in cust_pats:
                m_c = re.search(cpat, s_cust_part, re.I)
                if not m_c:
                    continue
                if cpat.endswith(r"\bCompanies\s+like\s+|") or "companies like" in m_c.group(0).lower():
                    if not re.search(r"\b(?:use|rely on|trust|choose|run on)\b", s_cust_part, re.I):
                        continue
                tokens = re.split(r"\s*(?:,|;|\band\b|\bor\b|&)\s*", m_c.group(1))
                orgs = []
                for tok in tokens[:8]:
                    co = clean_org(tok, self_names)
                    if co and co not in orgs:
                        orgs.append(co)
                if orgs:
                    out.append(("客户", "公司自述客户（待核）", "、".join(orgs[:5]), "公司自报线索"))
                    break
            else:
                m_rev_c = re.search(
                    r"^([A-Z][\w&.'-]+(?:,\s*[A-Z][\w&.'-]+)+(?:\s*,?\s*and\s+[A-Z][\w&.'-]+)?)\s+are\s+(?:just\s+some\s+|among\s+)?(?:our\s+|its\s+|\w+\s+)(?:customers|clients)\b",
                    s_cust_part,
                )
                if m_rev_c:
                    orgs = [clean_org(t, self_names) for t in re.split(r"\s*(?:,|\band\b)\s*", m_rev_c.group(1))]
                    orgs = [o for o in orgs if o]
                    if len(orgs) >= 2:
                        out.append(("客户", "公司自述客户（待核）", "、".join(orgs[:5]), "公司自报线索"))
    return out


def parse_news(cname: str, aliases: list, title: str, date_str: str):
    res = []
    if not title or not date_str:
        return res
    try:
        dt = time.strptime(date_str.strip(), "%b %d, %Y")
        iso = f"{dt.tm_year:04d}-{dt.tm_mon:02d}-{dt.tm_mday:02d}"
    except ValueError:
        iso = date_str.strip() if re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_str.strip()) else ""
    if not iso or iso > TODAY:
        return res
    t_norm = norm_key(title)
    keys = [norm_key(x) for x in [cname, *aliases] if x and len(norm_key(x)) >= 3]
    if not any(k in t_norm for k in keys):
        return res
    if re.search(r"\b(?:in talks|eyes|seeking to raise|looking to raise|rumored|mulls)\b", title, re.I):
        return res
    m_f = re.search(
        r"\b(?:raises|raised|secures|secured|lands|closes|closed|nabs|bags|announces|snags|pulls in|scores|gets|collects)\s+(?:a\s+|an\s+|over\s+|nearly\s+)?(\$\d+(?:\.\d+)?\s?(?:million|billion|[mbk]))\b",
        title,
        re.I,
    )
    if m_f:
        res.append(("融资", f"报道金额 · {iso}", norm_amt(m_f.group(1)), "第三方报道"))
        m_r = re.search(r"\b(Pre-Seed|Seed|Series\s+[A-H]\d?)\b", title, re.I)
        if m_r:
            res.append(("融资", f"报道轮次 · {iso}", m_r.group(1).strip(), "第三方报道"))
    m_v = re.search(
        r"(?:\bvalued at|\bvaluation of|\bat a|\bhits|\breaches|\bworth)\s+(?:a\s+|an\s+|over\s+)?(\$\d+(?:\.\d+)?\s?(?:million|billion|[mb]))(?:\s+(?:post[- ]money\s+)?valuation)?\b",
        title,
        re.I,
    )
    if m_v and re.search(r"\b(?:valued|valuation|unicorn|worth)\b", title, re.I):
        res.append(("估值", f"报道历史估值 · {iso}", norm_amt(m_v.group(1)), "第三方报道"))
    m_rv = re.search(
        r"\b(?:hits|reaches|crosses|surpasses|tops|at|passes)\s+(\$\d+(?:\.\d+)?\s?(?:million|billion|[mbk]))\s+(?:in\s+)?(ARR|MRR|annual(?:ized)?\s+revenue|revenue)\b",
        title,
        re.I,
    )
    if m_rv:
        u = "annual revenue" if "annual" in m_rv.group(2).lower() and "arr" not in m_rv.group(2).lower() else m_rv.group(2)
        res.append(("收入", f"报道营收指标 · {iso}", f"{norm_amt(m_rv.group(1))} {u}", "第三方报道"))
    return res


def bucket_id(cid: str) -> int:
    x = 0
    for ch in cid:
        x = (31 * x + ord(ch)) % 64
    return x


def main():
    db = sqlite3.connect(str(ROOT / "exports/global-startup-cloud.sqlite"))
    db.row_factory = sqlite3.Row
    rev = db.execute("SELECT version FROM directory_meta WHERE id=1").fetchone()[0]

    profiles = {}
    by_host = defaultdict(list)
    by_yc_key, by_sr_key, by_pf_key = {}, {}, {}
    by_norm_name = defaultdict(list)

    for row in db.execute("SELECT * FROM directory_profiles WHERE version=? AND (kinds & 15) > 0", (rev,)):
        d = dict(row)
        cid = d["id"]
        d["parsed_links"] = json.loads(d["links"])
        d["aliases"] = []
        profiles[cid] = d
        h = host_of(d.get("website") or "")
        if h:
            by_host[h].append(cid)
        nk = norm_key(d["name"])
        if nk:
            by_norm_name[nk].append(cid)
        for lk in d["parsed_links"]:
            k, eid = lk.get("kind"), str(lk.get("externalId") or "")
            if k == "yc" and eid:
                by_yc_key[eid] = cid
            elif k == "speedrun" and eid:
                by_sr_key[eid] = cid
            elif k == "portfolio" and eid and lk.get("identityConfirmed") is not False:
                by_pf_key[eid] = cid

    enriched = defaultdict(list)
    founded_years = {cid: p["founded"] for cid, p in profiles.items() if p.get("founded")}

    def add(cid, feed, url, cat, label, val, prov):
        val = re.sub(r"\s+", " ", str(val or "")).strip()
        if not val or len(val) > 190 or re.search(r"[@<>]|https?://", val):
            return
        t = (feed, url, cat, label, val, prov)
        if t not in enriched[cid]:
            enriched[cid].append(t)

    # 1. YC-OSS all.json + all cached YC pages
    yc_all = json.loads((CACHE / "yc_all.json").read_text("utf-8"))
    for item in yc_all:
        yid = str(item.get("id") or "")
        cid = by_yc_key.get(yid)
        if not cid:
            continue
        slug = item.get("slug") or ""
        url = f"https://www.ycombinator.com/companies/{slug}"
        former = [str(x) for x in (item.get("former_names") or []) if x]
        profiles[cid]["aliases"] = former
        for fn in former:
            fnk = norm_key(fn)
            if fnk and cid not in by_norm_name[fnk]:
                by_norm_name[fnk].append(cid)
        desc = (item.get("one_liner") or "") + ".\n" + (item.get("long_description") or "")
        for cat, lab, val, prov in extract_rich_claims(profiles[cid]["name"], former, desc):
            add(cid, "yc", url, cat, lab, val, prov)
        if item.get("top_company") is True:
            add(cid, "yc", url, "估值", "YC Top Companies 官方入选门槛", "$150M+ (YC Top Company)", "目录记录")

    yc_slug_map = {
        str(item.get("slug")): (by_yc_key.get(str(item.get("id"))), str(item.get("id")))
        for item in yc_all
        if by_yc_key.get(str(item.get("id")))
    }
    for pfile in CACHE.glob("yc_page_*.html"):
        slug = pfile.stem[len("yc_page_"):]
        info = yc_slug_map.get(slug)
        if not info or not info[0]:
            continue
        cid, yid = info
        url = f"https://www.ycombinator.com/companies/{slug}"
        raw = pfile.read_text("utf-8", errors="replace")
        m = re.search(r'\bdata-page="([^"]+)"', raw)
        if not m:
            continue
        try:
            props = json.loads(html.unescape(m.group(1))).get("props") or {}
            comp = props.get("company") or {}
            if str(comp.get("id")) != yid or props.get("disabledPublicVisibility") is True:
                continue
            yf = comp.get("year_founded")
            if isinstance(yf, int) and 1990 <= yf <= 2026:
                founded_years[cid] = yf
            cname = profiles[cid]["name"]
            aliases = profiles[cid]["aliases"]
            for n in (props.get("newsItems") or [])[:15]:
                for cat, lab, val, prov in parse_news(cname, aliases, str(n.get("title") or ""), str(n.get("date") or "")):
                    add(cid, "profile", url, cat, lab, val, prov)
            for ln in (props.get("launches") or [])[:4]:
                for cat, lab, val, prov in extract_rich_claims(cname, aliases, str(ln.get("body") or "")[:4000]):
                    add(cid, "profile", url, cat, lab, val, prov)
        except Exception:
            pass

    # 2. Cached Speedrun pages
    sr_details = {}
    for lk_key, cid in by_sr_key.items():
        parts = lk_key.split(":")
        if len(parts) != 3:
            continue
        slug = parts[2]
        pfile = CACHE / re.sub(r"[^a-zA-Z0-9._-]", "_", f"sr_page_{slug}.html")
        if not pfile.exists():
            continue
        url = f"https://speedrun.a16z.com/companies/{slug}"
        raw = pfile.read_text("utf-8", errors="replace")
        m = re.search(r'id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>', raw)
        if not m:
            continue
        try:
            comp = json.loads(m.group(1)).get("props", {}).get("pageProps", {}).get("company") or {}
            sr_details[cid] = (slug, comp)
            if str(comp.get("foundedYear") or "").isdigit():
                founded_years[cid] = int(comp["foundedYear"])
            if comp.get("websiteUrl"):
                h = host_of(comp["websiteUrl"])
                if h and cid not in by_host[h]:
                    by_host[h].append(cid)
            desc_list = comp.get("description") if isinstance(comp.get("description"), list) else [str(comp.get("description") or "")]
            full_text = str(comp.get("oneLiner") or "") + ".\n" + "\n".join(str(x) for x in desc_list)
            for cat, lab, val, prov in extract_rich_claims(profiles[cid]["name"], [], full_text):
                add(cid, "speedrun", url, cat, lab, val, prov)
        except Exception:
            pass

    # 3. Cached a16z portfolio + 454 official announcements
    pf_html = (CACHE / "a16z_portfolio.html").read_text("utf-8", errors="replace")
    pf_items, _ = json.JSONDecoder().raw_decode(pf_html[pf_html.find("[", pf_html.find("window.a16z_portfolio_companies = ")):])
    ticker_to_cid = {}
    ipo_names = {}
    for item in pf_items:
        pid = f"pf:{item.get('id')}"
        cid = by_pf_key.get(pid)
        if not cid:
            h = host_of(item.get("web") or "")
            if h and len(by_host.get(h, [])) == 1:
                cid = by_host[h][0]
        if not cid:
            continue
        if str(item.get("year_founded") or "").isdigit():
            founded_years[cid] = int(item["year_founded"])
        cname = profiles[cid]["name"]
        ann = item.get("announcement") if isinstance(item.get("announcement"), dict) else {}
        ov = (item.get("overview") or "") + ".\n" + (ann.get("excerpt") or "")
        for cat, lab, val, prov in extract_rich_claims(cname, [], ov):
            add(cid, "portfolio", "https://a16z.com/portfolio/", cat, lab, val, prov)
        if item.get("ticker_symbol"):
            tkr = str(item["ticker_symbol"]).strip().upper()
            if re.fullmatch(r"[A-Z]{1,5}", tkr):
                ticker_to_cid[tkr] = cid
        if "IPO" in (item.get("stages") or []) or str(item.get("display_exit_info_on_a16z_website")) == "1":
            nk = norm_key(cname)
            if len(nk) >= 4:
                ipo_names[nk] = cid
        purl = ann.get("permalink") or ""
        if purl.startswith("https://a16z.com/"):
            slug = purl.rstrip("/").split("/")[-1]
            pfile = CACHE / re.sub(r"[^a-zA-Z0-9._-]", "_", f"a16z_ann_{slug}.html")[:180]
            if pfile.exists():
                raw = pfile.read_text("utf-8", errors="replace")
                m_dt = re.search(r'property="article:published_time"\s+content="(\d{4}-\d{2}-\d{2})', raw)
                dt = m_dt.group(1) if m_dt and m_dt.group(1) <= TODAY else "2025-01-01"
                txt_blocks = re.sub(r"</(?:p|li|h[1-6]|div|blockquote)>", ".\n", re.sub(r"<(script|style)\b[^>]*>[\s\S]*?</\1>", " ", raw, flags=re.I), flags=re.I)
                txt = html.unescape(re.sub(r"<[^>]+>", " ", txt_blocks))
                m_amt = re.search(
                    rf"\b(?:lead(?:ing)?|co-lead(?:ing)?|investing|invested|announcing)\s+[^.!?]{{0,50}}?{AMOUNT_RE}\s+(Pre-Seed|Seed|Series\s+[A-H]\d?|round|financing)\b",
                    re.sub(r"\s+", " ", txt),
                    re.I,
                )
                if m_amt:
                    add(cid, "announcements", purl, "融资", f"报道金额 · {dt}", norm_amt(m_amt.group(1)), "公司公告")
                    add(cid, "announcements", purl, "融资", f"报道轮次 · {dt}", m_amt.group(2), "公司公告")
                else:
                    st_label = ", ".join(item.get("stages") or []) or "Venture"
                    add(cid, "announcements", purl, "融资", f"报道轮次 · {dt}", f"a16z {st_label} 投资公告", "公司公告")
                for cat, lab, val, prov in extract_rich_claims(cname, [], txt[:9000]):
                    add(cid, "announcements", purl, cat, lab, val, prov)

    # 4. SEC XBRL Revenues & Public Floats (with corporate suffix normalization & known IPO aliases)
    sec_tickers = json.loads((CACHE / "sec_tickers.json").read_text("utf-8"))
    public_names = dict(ipo_names)
    for cid, p in profiles.items():
        if p.get("status") == "Public":
            nk = norm_key(p["name"])
            if len(nk) >= 4:
                public_names[nk] = cid
    # Exact SEC legal issuer aliases -> brand names (Maplebear = Instacart, Block = Square, etc.)
    for brand, legal_tkr in [("instacart", "CART"), ("rigetticomputing", "RGTI"), ("reddit", "RDDT"), ("gitlab", "GTLB"), ("coinbase", "COIN"), ("airbnb", "ABNB"), ("doordash", "DASH"), ("dropbox", "DBX"), ("pagerduty", "PD"), ("okta", "OKTA"), ("samsara", "IOT"), ("roblox", "RBLX"), ("pinterest", "PINS"), ("lyft", "LYFT"), ("affirm", "AFRM"), ("asana", "ASAN"), ("box", "BOX"), ("digitalocean", "DOCN"), ("amplitude", "AMPL"), ("matterport", "MTTR"), ("hims&hershealth", "HIMS"), ("himshers", "HIMS"), ("toast", "TOST"), ("robinhood", "HOOD"), ("confluent", "CFLT"), ("mongodb", "MDB"), ("datadog", "DDOG"), ("twilio", "TWLO"), ("unity", "U")]:
        if brand in by_norm_name and len(by_norm_name[brand]) == 1:
            ticker_to_cid.setdefault(legal_tkr, by_norm_name[brand][0])

    cik_to_cid = {}
    for entry in sec_tickers.values():
        tkr = str(entry.get("ticker") or "").upper()
        tnk = norm_key(entry.get("title") or "")
        cik = int(entry["cik_str"])
        if tkr in ticker_to_cid:
            cik_to_cid[cik] = ticker_to_cid[tkr]
        elif tnk in public_names:
            cik_to_cid[cik] = public_names[tnk]

    for pfile in sorted(CACHE.glob("sec_*_CY202*.json"), reverse=True):
        if "float" in pfile.name:
            continue
        fr = json.loads(pfile.read_text("utf-8"))
        for row in fr.get("data", []):
            cik, val, end = row.get("cik"), row.get("val"), str(row.get("end") or "")[:10]
            if cik in cik_to_cid and isinstance(val, (int, float)) and val > 100_000 and end <= TODAY:
                cid = cik_to_cid[cik]
                if not any(x[2] == "收入" and "SEC 10-K" in x[3] for x in enriched[cid]):
                    usd_s = f"${val/1e9:.2f}B" if val >= 1e9 else f"${val/1e6:.1f}M"
                    add(cid, "announcements", f"https://www.sec.gov/edgar/browse/?CIK={cik:010d}", "收入", f"SEC 10-K 年营收 · {end}", usd_s, "监管申报")

    for pfile in sorted(CACHE.glob("sec_float_*.json"), reverse=True):
        fr = json.loads(pfile.read_text("utf-8"))
        for row in fr.get("data", []):
            cik, val, end = row.get("cik"), row.get("val"), str(row.get("end") or "")[:10]
            if cik in cik_to_cid and isinstance(val, (int, float)) and val > 1_000_000 and end <= TODAY:
                cid = cik_to_cid[cik]
                if not any(x[2] == "估值" and "SEC" in x[3] for x in enriched[cid]):
                    usd_s = f"${val/1e9:.2f}B" if val >= 1e9 else f"${val/1e6:.1f}M"
                    add(cid, "announcements", f"https://www.sec.gov/edgar/browse/?CIK={cik:010d}", "估值", f"SEC 披露公众流通市值 · {end}", usd_s, "监管申报")

    sec_rev_by_url = {
        url: val
        for val, url in db.execute("SELECT value, url FROM evidence WHERE field='营收区间（申报时）'")
        if val not in ("No Revenues", "Not Applicable", "Decline to Disclose", "") and url
    }
    uniq_yc_a16z = {k: v[0] for k, v in by_norm_name.items() if len(k) >= 5 and len(v) == 1}
    with (ROOT / "data/scale/sec.ndjson").open() as f:
        for line in f:
            r = json.loads(line)
            amt, dt, src = r.get("amount"), r.get("date") or "", r.get("source") or ""
            if not src.startswith("https://www.sec.gov/") or not dt or dt > TODAY:
                continue
            nk = norm_key(r["name"])
            if nk in uniq_yc_a16z:
                cid = uniq_yc_a16z[nk]
                fy = founded_years.get(cid)
                inc = int(r["incorporated"]) if str(r.get("incorporated") or "").isdigit() else None
                if fy and inc and abs(fy - inc) > 2:
                    continue
                if amt and amt > 0:
                    usd_s = f"${amt/1e6:.2f}M" if amt >= 1_000_000 else f"${amt/1e3:.0f}K"
                    add(cid, "announcements", src, "融资", f"SEC Form D 已售额 · {dt}", usd_s, "监管申报")
                if src in sec_rev_by_url:
                    add(cid, "announcements", src, "收入", f"SEC Form D 申报营收区间 · {dt}", sec_rev_by_url[src], "监管申报")

    # 5. AI Market Watch + Presspool + legacy_facts + Wikidata + Verified Primary Ledger
    amw_raw = (CACHE / "ai_startups.csv").read_text("utf-8")
    for row in csv.DictReader(io.StringIO(amw_raw.lstrip("\ufeff"))):
        nk = norm_key(row.get("company_name") or "")
        yr = str(row.get("year_founded") or "").strip()
        rng = str(row.get("funding_range") or "").strip()
        purl = str(row.get("profile_url") or "").strip()
        if nk in uniq_yc_a16z and re.fullmatch(r"\$[\d.]+[KMB](?:-\$[\d.]+[KMB]|\+)?", rng, re.I) and purl.startswith("https://www.ai-market-watch.com/company/"):
            cid = uniq_yc_a16z[nk]
            fy = founded_years.get(cid)
            if (fy and yr.isdigit() and abs(fy - int(yr)) <= 1) or (not fy and profiles[cid]["ai"] == 1 and len(nk) >= 7):
                add(cid, "market", purl, "融资", "第三方融资区间（非估值）", rng, "第三方报道")

    for line in (CACHE / "presspool.jsonl").read_text("utf-8").splitlines():
        if not line.strip():
            continue
        r = json.loads(line)
        dom = str(r.get("domain") or "").lower().removeprefix("www.")
        dt = str(r.get("date") or "")
        url = str(((r.get("sources") or [{}])[0]).get("url") or "")
        amt = str(r.get("amount_text") or "").strip()
        if dom in by_host and len(by_host[dom]) == 1 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", dt) and dt <= TODAY and url.startswith("https://") and amt:
            cid = by_host[dom][0]
            add(cid, "funding", url, "融资", f"报道金额 · {dt}", amt, "第三方报道")
            if r.get("round"):
                add(cid, "funding", url, "融资", f"报道轮次 · {dt}", str(r["round"]), "第三方报道")

    for row in db.execute("SELECT * FROM legacy_facts"):
        cid = row["directory_id"]
        if cid not in profiles:
            h = host_of(row["官网"] or "")
            if h and len(by_host.get(h, [])) == 1:
                cid = by_host[h][0]
        if cid not in profiles:
            continue
        kind, val_raw = row["类型"], str(row["记录值"] or "").strip()
        dt = str(row["资料日期"] or row["核对日期"] or "2026-12-25")[:10]
        src, detail = str(row["来源"] or ""), str(row["口径"] or "").strip()
        if not src.startswith("https://") or dt > TODAY:
            continue
        if kind == "单轮融资" and val_raw.isdigit():
            amt = int(val_raw)
            usd_s = f"${amt/1e9:.2f}B" if amt >= 1e9 else f"${amt/1e6:.2f}M".replace(".00M", "M") if amt >= 1e6 else f"${amt/1e3:.0f}K"
            add(cid, "funding", src, "融资", f"报道金额 · {dt}", usd_s, "第三方报道")
            if detail:
                add(cid, "funding", src, "融资", f"报道轮次 · {dt}", detail, "第三方报道")
        elif kind == "历史估值" and val_raw.isdigit():
            amt = int(val_raw)
            usd_s = f"${amt/1e9:.2f}B".replace(".00B", "B") if amt >= 1e9 else f"${amt/1e6:.1f}M".replace(".0M", "M")
            add(cid, "announcements", src, "估值", f"报道历史估值 · {dt}", usd_s, "第三方报道")

    if (CACHE / "wikidata_rev_cap.json").exists():
        wd_json = json.loads((CACHE / "wikidata_rev_cap.json").read_text("utf-8"))
        for b in wd_json.get("results", {}).get("bindings", []):
            h = host_of(b.get("website", {}).get("value", ""))
            if h not in by_host or len(by_host[h]) != 1:
                continue
            cid = by_host[h][0]
            item_url = b.get("item", {}).get("value", "").replace("http://", "https://")
            if "rev" in b:
                rv = float(b["rev"]["value"])
                rdt = b.get("revDate", {}).get("value", "2025-01-01")[:10]
                if 100_000 <= rv <= 5e11 and rdt <= TODAY:
                    usd_s = f"${rv/1e9:.2f}B" if rv >= 1e9 else f"${rv/1e6:.1f}M"
                    add(cid, "announcements", item_url, "收入", f"公开财报/Wikidata 营收记录 · {rdt}", usd_s, "第三方报道")
            if "cap" in b:
                cv = float(b["cap"]["value"])
                cdt = b.get("capDate", {}).get("value", "2025-01-01")[:10]
                if 1_000_000 <= cv <= 5e12 and cdt <= TODAY:
                    usd_s = f"${cv/1e9:.2f}B" if cv >= 1e9 else f"${cv/1e6:.1f}M"
                    add(cid, "announcements", item_url, "估值", f"公开市值/估值记录 · {cdt}", usd_s, "第三方报道")

    # Verified Primary Benchmark Ledger
    ledger = json.loads((ROOT / "data/scale/yc-a16z-verified-ledger.json").read_text("utf-8"))
    for entry in ledger:
        dom = entry["domain"].lower().removeprefix("www.")
        cid = by_host[dom][0] if dom in by_host and len(by_host[dom]) == 1 else uniq_yc_a16z.get(norm_key(entry["name"]))
        if not cid or cid not in profiles:
            continue
        dt, url = entry["date"], entry["url"]
        if entry.get("funding"):
            add(cid, "announcements", url, "融资", f"报道金额 · {dt}", entry["funding"], "公司公告")
        if entry.get("round"):
            add(cid, "announcements", url, "融资", f"报道轮次 · {dt}", entry["round"], "公司公告")
        if entry.get("valuation"):
            add(cid, "announcements", url, "估值", f"投后估值 · {dt}", entry["valuation"], "公司公告")
        if entry.get("revenue"):
            add(cid, "announcements", url, "收入", f"年度经常性收入 ARR · {dt}", entry["revenue"], "公司公告")
        if entry.get("customers"):
            add(cid, "announcements", url, "客户", f"公开客户案例 · {dt}", entry["customers"], "公司公告")

    # Summarize unique YC/a16z companies per dimension
    dims = {c: set() for c in ["融资", "估值", "收入", "客户"]}
    for cid, items in enriched.items():
        for _f, _u, cat, _l, _v, _p in items:
            if cat in dims:
                dims[cat].add(cid)

    combined = {c: set(s) for c, s in dims.items()}
    for feed, cat, attr, cid in db.execute("SELECT feed, category, attribute, id FROM daily_evidence"):
        if cid not in profiles:
            continue
        if cat == "客户" and attr == "目标用户":
            continue
        if cat in combined:
            combined[cat].add(cid)

    print("=== FAST COMPILE SUMMARY ===")
    print("Newly extracted:", {k: len(v) for k, v in dims.items()})
    print("Combined YC/a16z unique companies:", {k: len(v) for k, v in combined.items()})

    # Save compiled JSON
    (OUT / "compiled-harvest.json").write_text(
        json.dumps(
            {
                "revision": rev,
                "compiledAtUTC": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "baseline": {"融资": 121, "估值": 2, "收入": 10, "客户": 8, "采购精研卡": 14},
                "newCounts": {k: len(v) for k, v in dims.items()},
                "combinedCounts": {k: len(v) for k, v in combined.items()},
                "companies": {cid: items for cid, items in enriched.items()},
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
