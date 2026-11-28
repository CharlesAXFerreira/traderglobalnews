#!/usr/bin/env python3
"""Descobre a transmissão ao vivo atual de cada canal da TV Trader e gera data/tv.js.

Abre a página pública youtube.com/channel/<id>/live de cada canal e anota o id
do vídeo que está ao vivo (só se o canal permite exibir fora do YouTube).
Se um canal falhar, mantém o último dado salvo. A página tv.html usa esses ids
no player oficial do YouTube.
"""
import json
import re
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "tv.js"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"

# Mesma lista de assets/tv.js
CHANNELS = [
    "UCvdwhh_fDyWccR42-rReZLw", "UCxiZ3iYdxaZ8LIEPDuZb8rw", "UCxm0tptjIc76-i26EKQ9NpA",
    "UCt4iMhUHxnKfxJXIW36Y4Rw", "UCuiLR4p6wQ3xLEm15pEn1Xw", "UCP391YRAjSOdM_bwievgaZA",
    "UCoa-D_VfMkFrCYodrOC9-mA", "UCIALMKvObZNtJ6AmdCLP7Lg", "UCEAZeUIeJs0IjQiqTCdVSIg",
    "UCrp_UI8XtuYfpiqluWLD7Lw", "UCoMdktPbSTixAyNGwb-UYkQ", "UCNye-wNBqNL5ZzHSJj3l8Bg",
    "UCknLrEdhRCp1aegoMqRaCZg", "UCQfwfsi5VrQ8yKZ-UWmAEFg", "UCSrZ3UV4jOidv8ppoVuvW9Q",
    "UCBi2mrWuNuyYy4gbM6fU18Q",
]


def old():
    try:
        txt = OUT.read_text(encoding="utf-8")
        return json.loads(txt[txt.index("{"): txt.rindex("}") + 1]).get("live", {})
    except Exception:
        return {}


def check(cid):
    req = urllib.request.Request(
        f"https://www.youtube.com/channel/{cid}/live",
        headers={"User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8", "Cookie": "CONSENT=YES+1"},
    )
    html = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "ignore")
    m = re.search(r'<link rel="canonical" href="https://www\.youtube\.com/watch\?v=([\w-]{11})"', html) or \
        re.search(r'"videoDetails":\{"videoId":"([\w-]{11})"', html)
    if not m:
        c = re.search(r'<link rel="canonical"[^>]*>', html)
        ps = re.search(r'"playabilityStatus":\{"status":"(\w+)"(?:,"reason":"([^"]{0,80}))?', html)
        vids = re.findall(r'"videoId":"([\w-]{11})"', html)[:3]
        print(cid, len(html), c.group(0) if c else "sem canonical", ps.groups() if ps else None, vids)
        return None  # canal sem live agora
    live = '"isLiveNow":true' in html or '"isLive":true' in html
    embed = '"playableInEmbed":false' not in html
    return m.group(1) if live and embed else None


def main():
    prev = old()
    live, ok = {}, 0
    for cid in CHANNELS:
        try:
            live[cid] = check(cid)
            ok += 1
        except Exception as e:
            print("falhou", cid, e)
            live[cid] = prev.get(cid)
        time.sleep(1.5)
    if ok == 0:
        print("nenhum canal respondeu; mantendo arquivo antigo")
        return
    data = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "live": live}
    OUT.write_text("window.TGN_TV = " + json.dumps(data, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"{ok}/{len(CHANNELS)} canais lidos, {sum(1 for v in live.values() if v)} ao vivo")


if __name__ == "__main__":
    main()
