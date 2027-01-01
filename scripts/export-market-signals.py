"""Rebuild the 2026-12-30 UTC public market snapshot. No network or account data."""
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import csv
import io
import json
import re
import sqlite3
import unicodedata


ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "exports/global-startup-cloud.sqlite"
INDEX = ROOT / ".local/gs-field-iteration/index.json"
OBSERVATION = INDEX.with_name("current.json")
OUTPUT = ROOT / "exports/gs-market-20261230"
DAY = date(2026, 12, 30)
KINDS = {"yc": ("YC", 1), "speedrun": ("a16z Speedrun", 2), "portfolio": ("a16z Portfolio", 4)}
HOSTS = {"yc": {"www.ycombinator.com"}, "speedrun": {"speedrun.a16z.com", "speedrun.substack.com"},
         "portfolio": {"a16z.com"}}
STATES = {"Active": "运营中", "Acquired": "已收购", "Public": "上市",
          "Public listing recorded": "上市记录", "Inactive": "非活跃"}
FIELDS = {"YC 状态", "YC 细分行业", "产品标签", "Speedrun 赛道", "工作场景",
          "目标用户", "目录团队规模", "发展阶段", "投资组合分类"}
# Do not export arbitrary source fields, names of people, handles, revenue or customer lists.
PRIVATE = re.compile(r"[@＠$＄€¥￥]|https?://|(?:\d[ .()-]*){8,}|客户包括|营收额|融资额|"
                     r"\b(?:contact me|our customers include|raised|ARR|MRR)\b", re.I)


def normalize(value):
    s = unicodedata.normalize("NFKC", str(value))
    return " ".join("".join(" " if unicodedata.category(ch) in {"Cc", "Cf"} else ch
                            for ch in s).split())


def public_text(value):
    s = normalize(value or "")
    return "" if PRIVATE.search(s) else s


def cell(value):
    s = normalize(value if value is not None else "")
    return "'" + s if s.startswith(("=", "+", "-", "@")) else s


def source_url(kind, source):
    u = urlsplit(source)
    if (u.scheme != "https" or u.netloc not in HOSTS[kind] or u.query or u.fragment
            or not re.fullmatch(r"/[a-zA-Z0-9_./%-]+", u.path)):
        raise ValueError("Unexpected public directory reference")
    return source


def load_directory(revision):
    # Open the published snapshot read-only. Only metadata is used outside the public view.
    db = sqlite3.connect(DB.as_uri() + "?mode=ro&immutable=1", uri=True)
    db.row_factory = sqlite3.Row
    try:
        if not revision or db.execute("SELECT version FROM directory_meta WHERE id=1").fetchone()[0] != revision:
            raise ValueError("Directory and index revisions differ. No export written.")
        return db.execute("""
            SELECT id, name, slug, kind, year, batch, eventDate, source, identityConfirmed,
                   label, status, teamSize, summary, checked
            FROM directory_evidence
            WHERE ai=1 AND kind IN ('yc','speedrun','portfolio')
            ORDER BY id, kind, source
        """).fetchall()
    finally:
        db.close()


def build():
    observed = json.loads(OBSERVATION.read_bytes())["observed"]
    stamp = datetime.fromisoformat(observed.replace("Z", "+00:00"))
    if stamp.utcoffset() != timedelta(0) or stamp.date() != DAY:
        raise ValueError("Wrong UTC date for this fixed snapshot")
    raw = INDEX.read_bytes()
    index = json.loads(raw)
    revision = index["revision"]
    directory = load_directory(revision)
    records, evidence = defaultdict(list), defaultdict(list)
    reasons, edge_drops = Counter(), Counter()
    for row in directory:
        records[row["id"]].append(row)
    for identity, name, _site, ai, bits, fields, pending in index["rows"]:
        if identity in records and pending is False and ai == 1 and type(bits) is int:
            evidence[identity].append((name, bits, fields))
    output = []
    for identity, rows in records.items():
        company = rows[0]
        if not re.fullmatch(r"[A-Za-z0-9:_-]{1,142}", identity):
            raise ValueError("Malformed directory ID")
        name = public_text(company["name"])
        if not name or any(r["name"] != company["name"] for r in rows):
            reasons["missing_or_ambiguous_name"] += 1
            continue
        if company["status"] == "Inactive":
            reasons["inactive_directory"] += 1
            continue
        links = {}
        for r in rows:
            if r["identityConfirmed"] == 0 or "主体待核" in r["label"]:
                edge_drops["unconfirmed_identity"] += 1
            elif (r["year"] or 0) > DAY.year or (r["eventDate"] or "") > DAY.isoformat():
                edge_drops["future_dated"] += 1
            elif r["kind"] in links:
                raise ValueError("Duplicate source type for one company")
            else:
                links[r["kind"]] = r
        if not links:
            reasons["no_eligible_source"] += 1
            continue
        entries = [(flags, fields) for n, flags, fields in evidence[identity] if n == company["name"]]
        if not entries:
            reasons["no_confirmed_index_match"] += 1
            continue
        by_key = defaultdict(set)
        for bits, fields in entries:
            if not any(bits & KINDS[k][1] for k in links):
                continue
            for item in fields:
                key, delim, value = item.partition(" · ")
                if delim and key in FIELDS and public_text(value):
                    by_key[key].add(public_text(value))
        if "非活跃" in by_key["YC 状态"]:
            reasons["inactive_index"] += 1
            continue
        if not any(any(flags & KINDS[k][1] for k in links) for flags, _ in entries):
            reasons["index_group_mismatch"] += 1
            continue

        def joined(key):
            return " | ".join(sorted(by_key[key]))

        def edge(kind, key):
            return (links[kind][key] or "") if kind in links else ""

        def link(kind):
            return source_url(kind, links[kind]["source"]) if kind in links else ""

        current = joined("YC 状态") if "yc" in links else ""
        previous = STATES.get(company["status"], "")
        tags = " | ".join(filter(None, [joined("YC 细分行业") if "yc" in links else "",
                                        joined("Speedrun 赛道") if "speedrun" in links else "",
                                        joined("产品标签") if "yc" in links else ""]))
        stage = joined("发展阶段") if "yc" in links else ""
        teams = {int(x[:-2]) for x in by_key["目录团队规模"] if re.fullmatch(r"[1-9]\d{0,6} 人", x)}
        size = next(iter(teams)) if len(teams) == 1 else ""
        past_size = company["teamSize"] if (company["teamSize"] or 0) > 0 else ""
        scenario, buyer = joined("工作场景"), joined("目标用户")
        recent = any(k in links and 2024 <= (links[k]["year"] or 0) <= 2026 for k in ("yc", "speedrun"))
        missing = [k for k, v in [("业务分类", tags), ("工作场景", scenario), ("目标客群", buyer),
                                  ("发展阶段", stage), ("索引团队人数", size),
                                  ("运营状态", current or previous)] if not v]
        checks = []
        if len(teams) > 1:
            checks.append("多条规模线索不一致")
        elif size and past_size and size != past_size:
            checks.append("团队人数口径待核")
        if current and previous and current != previous:
            checks.append("运营状态口径待核")
        if "已收购" in (current, previous):
            checks.append("已收购记录，独立经营待核")
        if not previous and not current:
            checks.append("经营状态待核")
        output.append({
            "公司ID": identity, "公司": name, "同名不同ID": "",
            "目录来源": " | ".join(KINDS[k][0] for k in KINDS if k in links),
            "2024–2026 YC或Speedrun入选": "是" if recent else "",
            "精研档案": "有" if company["slug"] == identity else "",
            "YC批次": edge("yc", "batch"), "Speedrun批次": edge("speedrun", "batch"),
            "a16z公告日期": edge("portfolio", "eventDate"),
            "目录业务摘要": public_text(company["summary"]), "业务分类线索": tags,
            "工作场景线索": scenario, "目标客群线索（非已签客户）": buyer,
            "YC发展阶段线索": stage, "a16z投资分类线索": joined("投资组合分类") if "portfolio" in links else "",
            "目录团队人数": past_size, "索引团队人数线索": size, "目录状态": previous, "YC状态线索": current,
            "缺证项目": "、".join(missing), "注意事项": "、".join(checks),
            "YC目录链接": link("yc"), "Speedrun目录链接": link("speedrun"), "a16z原始链接": link("portfolio"),
            "目录核对日": company["checked"], "索引读取UTC（非事件时间）": observed,
            "目录版本": revision,
        })
    names = Counter(r["公司"].casefold() for r in output)
    for r in output:
        if names[r["公司"].casefold()] > 1:
            r["同名不同ID"] = "是"
    output.sort(key=lambda r: (not r["2024–2026 YC或Speedrun入选"], r["公司"].casefold(), r["公司ID"]))
    if not output or len(output) + sum(reasons.values()) != len(records):
        raise ValueError("Company count mismatch")
    buf = io.StringIO(newline="")
    writer = csv.writer(buf)
    writer.writerow(output[0])
    writer.writerows([cell(v) for v in item.values()] for item in output)
    content = buf.getvalue().encode("utf-8-sig")
    readback = list(csv.DictReader(io.StringIO(content.decode("utf-8-sig"))))
    if (len(readback) != len(output) or len({r["公司ID"] for r in readback}) != len(output)
            or any(not v or set(v) != set(output[0]) or any(x.startswith(("=", "+", "-", "@"))
                                                          for x in v.values()) for v in readback)):
        raise ValueError("CSV round-trip validation failed")

    def coverage(subset):
        return {key: sum(bool(r[key]) for r in subset) for key in (
            "YC目录链接", "Speedrun目录链接", "a16z原始链接", "目录业务摘要", "业务分类线索", "工作场景线索",
            "目标客群线索（非已签客户）", "YC发展阶段线索", "a16z投资分类线索", "目录团队人数", "索引团队人数线索",
            "目录状态", "YC状态线索", "同名不同ID", "精研档案", "缺证项目", "注意事项")}

    recent = [r for r in output if r["2024–2026 YC或Speedrun入选"]]
    return content, {
        "project": "global-startup", "revision": revision, "index_observed_utc": observed,
        "index_rows": len(index["rows"]), "index_sha256": sha256(raw).hexdigest(),
        "directory_check_dates": sorted({r["目录核对日"] for r in output}),
        "ai_directory_ids_before_filter": len(records), "excluded_ids": dict(reasons),
        "excluded_source_edges": dict(edge_drops), "unique_companies": len(output),
        "coverage": coverage(output), "recent_yc_speedrun_unique": len(recent),
        "recent_yc_speedrun_coverage": coverage(recent),
        "csv": "market-signals.csv", "encoding": "UTF-8 BOM", "csv_sha256": sha256(content).hexdigest(),
        "notes": [
            "仅用已发布目录的 AI 线索标记，按公司 ID 去重。不同来源有交集，各列不能相加。AI 原生属性待核。",
            "仅收录有同 ID、同名称、非待核的索引记录。剔除目录或索引有非活跃记录的公司，另剔除未来批次和仅同名的投资关系。状态空白不代表正常经营。",
            "2024–2026 仅按 YC 与 Speedrun 入选年份筛选。Portfolio 记录不等于加速器批次、当前持股或融资到账。",
            "原始链接用于核实目录关联。合并索引不提供逐字段来源和时间，索引值仅供复查，读取日期不等于变更日期。多个值用竖线分隔。",
            "目标客群与场景是文本线索。未输出联系人、真实客户名单、估值、融资或收入金额。缺证指本表可用字段缺失，不代表行业或公司的实际状况。",
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="Check both outputs without writing files")
    args = parser.parse_args()
    content, summary = build()
    outputs = {"market-signals.csv": content, "summary.json": (json.dumps(summary, ensure_ascii=False, indent=2) + "\n").encode()}
    if not args.verify:
        OUTPUT.mkdir(parents=True, exist_ok=True)
    for name, payload in outputs.items():
        target = OUTPUT / name
        if not args.verify:
            target.write_bytes(payload)
        if target.read_bytes() != payload:
            raise ValueError("Export differs from the snapshot")
    print(summary["unique_companies"], summary["csv_sha256"])


if __name__ == "__main__":
    main()
