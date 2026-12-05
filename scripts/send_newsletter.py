#!/usr/bin/env python3
"""Build and dispatch daily or weekly neurology newsletters to the Cloudflare Worker."""

from __future__ import annotations

import argparse
import html
import json
import os
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ALERTS_JSON = ROOT / "data" / "alerts.json"
WEEKLY_VIDEOS_JSON = ROOT / "data" / "weekly_videos.json"
SITE_URL = "https://a7662888.github.io/neurology-literature-alert/"
TAIPEI = timezone(timedelta(hours=8))

HIGH_IMPACT_KEYWORDS = (
    "n engl j med",
    "lancet",
    "jama",
    "nat med",
    "nat neurosci",
    "nature",
    "brain",
    "ann neurol",
    "neurology",
    "stroke",
    "mov disord",
    "alzheimers dement",
    "j neurol neurosurg psychiatry",
)


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def pubmed_url(pmid: str) -> str:
    return f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"


def render_article_html(article: dict, idx: int) -> str:
    title_zh = esc(article.get("titleZh") or article.get("title") or "未命名文獻")
    title_en = esc(article.get("title") or "")
    citation = esc(article.get("citation") or "")
    summary = esc(article.get("summaryZh") or "")
    clinical = esc(article.get("clinicalMeaning") or "")
    pmid = str(article.get("pmid") or "").strip()
    doi = str(article.get("doi") or "").strip()

    links = []
    if pmid and pmid != "尚待確認":
        links.append(f'<a href="{esc(pubmed_url(pmid))}" style="color:#0b5d53;font-weight:700;">PubMed {esc(pmid)}</a>')
    if doi and doi != "尚待確認":
        links.append(f'<a href="https://doi.org/{esc(doi)}" style="color:#0b5d53;font-weight:700;">DOI</a>')

    return f"""
    <div style="margin:0 0 18px;padding:18px;background:#fffef9;border:1px solid #d7d5cc;border-left:4px solid #0b5d53;">
      <div style="font-size:12px;color:#52605c;margin-bottom:6px;">#{idx} ｜ {citation}</div>
      <h3 style="margin:0 0 6px;font-size:18px;color:#10201d;line-height:1.4;">{title_zh}</h3>
      <div style="font-size:13px;color:#52605c;margin-bottom:10px;">{title_en}</div>
      <p style="margin:0 0 10px;font-size:14px;color:#10201d;line-height:1.65;">{summary}</p>
      {f'<p style="margin:0 0 10px;font-size:13px;color:#073d38;background:#eef6f4;padding:10px;"><strong>臨床意義：</strong>{clinical}</p>' if clinical else ''}
      <div style="font-size:13px;">{' &nbsp;｜&nbsp; '.join(links)}</div>
    </div>"""


def wrap_email_shell(kicker: str, title: str, lead: str, body_html: str) -> str:
    return f"""<!doctype html>
<html lang="zh-Hant">
<body style="margin:0;padding:24px 12px;background:#f3f0e8;color:#10201d;font-family:-apple-system,BlinkMacSystemFont,'Noto Sans TC',sans-serif;">
  <div style="max-width:680px;margin:0 auto;">
    <div style="padding:28px;background:#073d38;color:#f8f6ef;margin-bottom:20px;">
      <p style="margin:0 0 6px;color:#d6f06c;font-size:12px;font-weight:700;letter-spacing:0.12em;">{esc(kicker)}</p>
      <h1 style="margin:0 0 10px;font-size:26px;line-height:1.3;">{esc(title)}</h1>
      <p style="margin:0;color:rgba(255,255,255,0.82);font-size:14px;line-height:1.6;">{esc(lead)}</p>
    </div>
    {body_html}
    <div style="margin-top:20px;padding:16px;background:#fffef9;border:1px solid #d7d5cc;text-align:center;">
      <a href="{esc(SITE_URL)}" style="display:inline-block;padding:11px 22px;background:#0b5d53;color:#ffffff;text-decoration:none;font-weight:700;">前往《神經前沿》網站完整閱讀</a>
    </div>
  </div>
</body>
</html>"""


def build_daily_payload(data: dict) -> dict:
    issues = sorted(data.get("issues", []), key=lambda x: x.get("date", ""), reverse=True)
    if not issues:
        raise RuntimeError("alerts.json contains no issues")
    latest = issues[0]
    issue_date = latest["date"]
    articles = latest.get("articles", [])

    body_html = "".join(render_article_html(art, i + 1) for i, art in enumerate(articles))
    subject = f"🧠 神經前沿日報｜{issue_date}（{len(articles)} 篇驗證新文獻）"
    full_html = wrap_email_shell(
        "NEUROLOGY FRONTIER · DAILY",
        f"每日文獻速報｜{issue_date}",
        f"本期收錄 {len(articles)} 篇通過 PMID／DOI 驗證的神經科學與臨床神經學文獻。",
        body_html,
    )
    text_lines = [f"神經前沿日報｜{issue_date}", ""]
    for i, art in enumerate(articles, 1):
        text_lines.append(f"{i}. {art.get('titleZh') or art.get('title')}")
        text_lines.append(f"   {art.get('citation', '')}")
        text_lines.append(f"   {art.get('summaryZh', '')}")
        if art.get("pmid"):
            text_lines.append(f"   PubMed: {pubmed_url(str(art['pmid']))}")
        text_lines.append("")
    text_lines.append(f"完整閱讀：{SITE_URL}")

    return {
        "issueKey": f"daily-{issue_date}",
        "mode": "daily",
        "subject": subject,
        "html": full_html,
        "text": "\n".join(text_lines),
    }


def score_article(art: dict) -> tuple[int, str]:
    cit = str(art.get("citation", "")).lower()
    score = 1
    for i, kw in enumerate(HIGH_IMPACT_KEYWORDS):
        if kw in cit:
            score = 100 - i
            break
    return (score, str(art.get("issueDate", "")))


def build_weekly_payload(data: dict) -> dict:
    issues = sorted(data.get("issues", []), key=lambda x: x.get("date", ""), reverse=True)
    if not issues:
        raise RuntimeError("alerts.json contains no issues")

    latest_date = date.fromisoformat(issues[0]["date"])
    cutoff = latest_date - timedelta(days=6)
    seen_pmids: set[str] = set()
    pool: list[dict] = []

    for iss in issues:
        d = date.fromisoformat(iss["date"])
        if d < cutoff:
            continue
        for art in iss.get("articles", []):
            pmid = str(art.get("pmid") or "")
            if pmid and pmid in seen_pmids:
                continue
            if pmid:
                seen_pmids.add(pmid)
            item = dict(art)
            item["issueDate"] = iss["date"]
            pool.append(item)

    pool.sort(key=score_article, reverse=True)
    top_articles = pool[:8]

    video_block = ""
    video_text = ""
    if WEEKLY_VIDEOS_JSON.exists():
        try:
            vids = json.loads(WEEKLY_VIDEOS_JSON.read_text(encoding="utf-8"))
            if isinstance(vids, list) and vids:
                v = vids[0]
                v_url = esc(v.get("url", ""))
                v_title = esc(v.get("title", ""))
                if v_url and v_title:
                    video_block = f"""
                    <div style="margin:0 0 22px;padding:20px;background:#10201d;color:#f8f6ef;border-left:4px solid #f5c518;">
                      <div style="font-size:12px;color:#f5c518;font-weight:700;letter-spacing:0.1em;margin-bottom:6px;">本週 YOUTUBE 影片導讀</div>
                      <h2 style="margin:0 0 10px;font-size:20px;color:#ffffff;">{v_title}</h2>
                      <a href="{v_url}" style="display:inline-block;padding:9px 16px;background:#f5c518;color:#10201d;text-decoration:none;font-weight:700;font-size:13px;">觀看本週《神經前沿週報》影片 ↗</a>
                    </div>"""
                    video_text = f"\n本週影片導讀：{v.get('title')}\n觀看連結：{v.get('url')}\n"
        except Exception:
            pass

    body_html = video_block + "".join(render_article_html(art, i + 1) for i, art in enumerate(top_articles))
    week_label = f"{cutoff.isoformat()} – {latest_date.isoformat()}"
    subject = f"🧠 神經前沿週報｜{latest_date.isoformat()}（本週精選 {len(top_articles)} 篇）"
    full_html = wrap_email_shell(
        "NEUROLOGY FRONTIER · WEEKLY",
        f"每週深度週報｜{week_label}",
        f"從過去一週 {len(pool)} 篇已驗證文獻中，精選 {len(top_articles)} 篇具臨床與研究指標性的重點發表。",
        body_html,
    )

    text_lines = [f"神經前沿週報｜{week_label}", video_text]
    for i, art in enumerate(top_articles, 1):
        text_lines.append(f"{i}. {art.get('titleZh') or art.get('title')}")
        text_lines.append(f"   {art.get('citation', '')}")
        text_lines.append(f"   {art.get('summaryZh', '')}")
        if art.get("pmid"):
            text_lines.append(f"   PubMed: {pubmed_url(str(art['pmid']))}")
        text_lines.append("")
    text_lines.append(f"完整閱讀：{SITE_URL}")

    return {
        "issueKey": f"weekly-{latest_date.isoformat()}",
        "mode": "weekly",
        "subject": subject,
        "html": full_html,
        "text": "\n".join(text_lines),
    }


def dispatch(url: str, secret: str, payload: dict) -> dict:
    endpoint = f"{url.rstrip('/')}/api/dispatch"
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        method="POST",
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "Authorization": f"Bearer {secret}",
            "User-Agent": "NeurologyNewsletterDispatcher/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=["daily", "weekly"], required=True)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--out", help="Write preview HTML to path in dry-run mode")
    args = ap.parse_args()

    data = json.loads(ALERTS_JSON.read_text(encoding="utf-8"))
    payload = build_daily_payload(data) if args.mode == "daily" else build_weekly_payload(data)

    if args.dry_run:
        if args.out:
            Path(args.out).write_text(payload["html"], encoding="utf-8")
            print(f"Dry-run HTML written to {args.out}")
        print(json.dumps({
            "issueKey": payload["issueKey"],
            "mode": payload["mode"],
            "subject": payload["subject"],
            "htmlLength": len(payload["html"]),
        }, ensure_ascii=False))
        return 0

    dispatch_url = os.environ.get("NEWSLETTER_DISPATCH_URL", "").strip()
    dispatch_secret = os.environ.get("NEWSLETTER_DISPATCH_SECRET", "").strip()
    if not dispatch_url or not dispatch_secret:
        print("NEWSLETTER_DISPATCH_URL or NEWSLETTER_DISPATCH_SECRET not set; skipping dispatch.")
        return 0

    result = dispatch(dispatch_url, dispatch_secret, payload)
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
