#!/usr/bin/env python3
"""Busca os feeds RSS gratuitos e gera data/news.js (e data/news.json).

Roda sem dependências externas (só biblioteca padrão do Python 3.9+).
No GitHub Actions ele roda a cada 15 minutos (atualizar-noticias.yml), e o robô
ao vivo (live_news.py) usa as mesmas funções a cada minuto.
Para rodar no seu computador:  python3 scripts/fetch_news.py

Só guardamos título, link, data, fonte e um resumo curto. O leitor clica
e lê a matéria no site original. Isso respeita os termos de uso dos feeds
(não copiamos o texto completo das matérias).
"""
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FEEDS = json.loads((ROOT / "scripts" / "feeds.json").read_text(encoding="utf-8"))

MAX_PER_FEED = 15
MAX_TOTAL = 300
SUMMARY_CHARS = 220
MAX_BREAKING = 80
# Manchete com cara de urgente em qualquer fonte também entra no Breaking news.
BREAK_RE = re.compile(r"^(breaking|urgente|alerta|flash|exclusivo)\b|^(🔴|\*\*)", re.I)
UA = "Mozilla/5.0 (compatible; TraderGlobalNewsBot/1.0; +https://www.traderglobalnews.com.br)"

NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "media": "http://search.yahoo.com/mrss/",
    "content": "http://purl.org/rss/1.0/modules/content/",
    "dc": "http://purl.org/dc/elements/1.1/",
}


def clean(text, limit=None):
    if not text:
        return ""
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"\s*The post .{0,300}? appeared first on .{0,80}?\.?\s*$", "", text)
    if limit and len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text


def parse_date(value):
    if not value:
        return None
    value = value.strip()
    try:
        d = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        try:
            d = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return d.astimezone(timezone.utc)


def find_image(item):
    for tag in ("media:content", "media:thumbnail"):
        el = item.find(tag, NS)
        if el is not None and el.get("url"):
            return el.get("url")
    enc = item.find("enclosure")
    if enc is not None and (enc.get("type") or "").startswith("image") and enc.get("url"):
        return enc.get("url")
    desc = (item.findtext("description") or "") + (item.findtext("content:encoded", "", NS) or "")
    m = re.search(r'<img[^>]+src="([^"]+)"', desc)
    return m.group(1) if m else ""


def fetch(feed):
    req = urllib.request.Request(feed["url"], headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        raw = r.read()
    root = ET.fromstring(raw)
    out = []
    items = root.findall(".//item")
    atom = False
    if not items:
        items = root.findall(".//atom:entry", NS)
        atom = True
    for it in items[:feed.get("max", MAX_PER_FEED)]:
        if atom:
            title = it.findtext("atom:title", "", NS)
            link_el = it.find("atom:link", NS)
            link = link_el.get("href") if link_el is not None else ""
            date = it.findtext("atom:updated", "", NS) or it.findtext("atom:published", "", NS)
            summary = it.findtext("atom:summary", "", NS)
            image = ""
        else:
            title = it.findtext("title", "")
            link = it.findtext("link", "")
            date = it.findtext("pubDate", "") or it.findtext("dc:date", "", NS)
            summary = it.findtext("description", "")
            image = find_image(it)
        title = clean(title)
        if feed.get("strip"):
            title = re.sub(feed["strip"], "", title).strip()
        source = feed["name"]
        # Google Notícias põe " - Fonte" no fim do título; usamos como fonte real.
        if feed.get("google") and " - " in title:
            title, real = title.rsplit(" - ", 1)
            source = real.strip()
            summary = ""
        d = parse_date(date)
        if not title or not link:
            continue
        out.append({
            "title": title,
            "link": link.strip(),
            "date": d.isoformat() if d else None,
            "source": source,
            "category": feed["category"],
            "lang": feed.get("lang", "pt"),
            "summary": clean(summary, SUMMARY_CHARS),
            "image": image,
            "breaking": bool(feed.get("breaking") or BREAK_RE.search(title)),
        })
    return out


def collect(feeds):
    """Lê uma lista de feeds; devolve (itens, situação de cada feed)."""
    all_items, status = [], []
    for feed in feeds:
        try:
            items = fetch(feed)
            all_items.extend(items)
            status.append({"name": feed["name"], "ok": True, "count": len(items)})
            print(f"OK   {len(items):3d}  {feed['name']}")
        except Exception as e:  # um feed fora do ar não derruba os outros
            status.append({"name": feed["name"], "ok": False, "error": str(e)[:120]})
            print(f"ERRO      {feed['name']}: {e}", file=sys.stderr)
    return all_items, status


def build(all_items, status):
    """Tira repetidas, ordena e monta o pacote de notícias e o do Breaking news."""
    seen, unique = set(), []
    for it in sorted(all_items, key=lambda x: x["date"] or "", reverse=True):
        key = re.sub(r"\W+", "", it["title"].lower())[:80]
        if key in seen:
            continue
        seen.add(key)
        unique.append(it)
    breaking = [it for it in unique if it.get("breaking")][:MAX_BREAKING]
    unique = unique[:MAX_TOTAL]
    data = {
        "updated": datetime.now(timezone.utc).isoformat(),
        "items": unique,
        "feeds": status,
    }
    keep = ("title", "link", "date", "source", "lang")
    brk = {"updated": data["updated"], "items": [{k: it[k] for k in keep} for it in breaking]}
    return data, brk


def main():
    all_items, status = collect(FEEDS)
    data, brk = build(all_items, status)
    out_dir = ROOT / "data"
    out_dir.mkdir(exist_ok=True)
    js = json.dumps(data, ensure_ascii=False)
    (out_dir / "news.json").write_text(js, encoding="utf-8")
    (out_dir / "news.js").write_text("window.TGN_NEWS = " + js + ";\n", encoding="utf-8")
    # Arquivo pequeno só com o Breaking news, carregado em todas as páginas.
    bjs = json.dumps(brk, ensure_ascii=False)
    (out_dir / "breaking.js").write_text("window.TGN_BREAKING = " + bjs + ";\n", encoding="utf-8")
    print(f"{len(brk['items'])} no Breaking news.")
    ok = sum(1 for s in status if s["ok"])
    print(f"\n{len(data['items'])} notícias de {ok}/{len(status)} feeds.")
    if ok == 0:
        sys.exit(1)


if __name__ == "__main__":
    main()
