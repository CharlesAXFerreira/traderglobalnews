#!/usr/bin/env python3
"""Lista os vídeos mais recentes dos canais da TV Trader e gera data/tvvideos.js.

Usa o feed RSS público de cada canal no YouTube (feeds/videos.xml). Os canais
são lidos da lista em assets/tv.js, então basta mexer num lugar só.
Se um canal falhar, mantém a última lista salva dele.
"""
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "tvvideos.js"
UA = "Mozilla/5.0 (compatible; TraderGlobalNewsBot/1.0; +https://www.traderglobalnews.com.br)"
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}
PER_CHANNEL = 15


EXTRA = json.loads((ROOT / "scripts" / "tv_extra.json").read_text(encoding="utf-8")).get("handles", {})


def channels():
    js = (ROOT / "assets" / "tv.js").read_text(encoding="utf-8")
    return list(dict.fromkeys(re.findall(r'id: "(UC[\w-]{22})"', js) + list(EXTRA.values())))


def old():
    try:
        t = OUT.read_text(encoding="utf-8")
        return json.loads(t[t.index("{"): t.rindex("}") + 1]).get("ch", {})
    except Exception:
        return {}


def fetch(cid):
    req = urllib.request.Request(f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}", headers={"User-Agent": UA})
    root = ET.fromstring(urllib.request.urlopen(req, timeout=20).read())
    out = []
    for e in root.findall("a:entry", NS)[:PER_CHANNEL]:
        v = e.findtext("yt:videoId", "", NS)
        if re.fullmatch(r"[\w-]{11}", v or ""):
            out.append({"v": v, "t": (e.findtext("a:title", "", NS) or "").strip()[:160], "d": e.findtext("a:published", "", NS)})
    return out


def main():
    prev, data, ok = old(), {}, 0
    ids = channels()
    for cid in ids:
        try:
            data[cid] = fetch(cid); ok += 1
        except Exception as e:
            print("ERRO", cid, e)
            if cid in prev:
                data[cid] = prev[cid]
        time.sleep(0.5)
    if ok == 0:
        print("nenhum canal respondeu; mantendo arquivo antigo")
        return
    if data == prev and "handles" in (OUT.read_text(encoding="utf-8") if OUT.exists() else ""):
        print("sem vídeos novos")
        return
    OUT.write_text("window.TGN_TVVIDEOS = " + json.dumps({"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "handles": {k.lower(): v for k, v in EXTRA.items()}, "ch": data}, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"{ok}/{len(ids)} canais com vídeos")


if __name__ == "__main__":
    main()
