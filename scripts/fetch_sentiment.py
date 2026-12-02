#!/usr/bin/env python3
"""Sentimento do varejo: % de traders comprados e vendidos em cada par.

Fonte: API oficial e gratuita da Myfxbook (Community Outlook), que exige uma
conta grátis. O robô só roda se os segredos MYFXBOOK_EMAIL e MYFXBOOK_PASSWORD
existirem no GitHub; sem eles, sai sem fazer nada e a página mostra apenas o
widget da Dukascopy.

Para não abusar da API, consulta no máximo a cada 30 minutos e faz logout no
fim. Gera data/sentiment.js e data/sentiment.json, guardando um histórico curto
(últimos 7 dias, um ponto por consulta) para mostrar a mudança do sentimento.
"""
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
API = "https://www.myfxbook.com/api/"
MIN_GAP = 25 * 60          # o workflow roda a cada 15 min; consulta a cada ~30
KEEP_HIST = 7 * 86400
UA = {"User-Agent": "Mozilla/5.0 (compatible; tgn-bot/1.0)"}


def call(path, **params):
    url = API + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        data = json.loads(r.read().decode("utf-8"))
    if data.get("error"):
        raise RuntimeError(f"{path}: {data.get('message')}")
    return data


def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def main():
    email, pwd = os.environ.get("MYFXBOOK_EMAIL"), os.environ.get("MYFXBOOK_PASSWORD")
    if not email or not pwd:
        print("Sentimento: sem MYFXBOOK_EMAIL/MYFXBOOK_PASSWORD, nada a fazer.")
        return
    old = {}
    f = OUT / "sentiment.json"
    if f.exists():
        try:
            old = json.loads(f.read_text(encoding="utf-8"))
        except ValueError:
            old = {}
    now = datetime.now(timezone.utc)
    if old.get("updated"):
        last = datetime.fromisoformat(old["updated"])
        if (now - last).total_seconds() < MIN_GAP:
            print("Sentimento: consultado há pouco, esperando a próxima rodada.")
            return

    session = call("login.json", email=email, password=pwd)["session"]
    try:
        outlook = call("get-community-outlook.json", session=session)
    finally:
        try:
            call("logout.json", session=session)
        except Exception:
            pass

    pairs = []
    for s in outlook.get("symbols", []):
        name = str(s.get("name", "")).upper().replace("/", "")
        lp, sp = num(s.get("longPercentage")), num(s.get("shortPercentage"))
        if not name or lp is None or sp is None:
            continue
        pairs.append({
            "s": name,
            "l": round(lp, 1), "sh": round(sp, 1),
            "lv": num(s.get("longVolume")), "sv": num(s.get("shortVolume")),
            "lp": int(num(s.get("longPositions")) or 0), "sp": int(num(s.get("shortPositions")) or 0),
            "al": num(s.get("avgLongPrice")), "as": num(s.get("avgShortPrice")),
        })
    if not pairs:
        print("Sentimento: resposta sem pares, mantendo o arquivo anterior.")
        return
    pairs.sort(key=lambda p: -(p["lp"] + p["sp"]))

    ts = int(now.timestamp())
    hist = {k: v for k, v in (old.get("hist") or {}).items()}
    for p in pairs:
        h = [x for x in hist.get(p["s"], []) if x[0] >= ts - KEEP_HIST]
        h.append([ts, p["l"]])
        hist[p["s"]] = h
    hist = {k: v for k, v in hist.items() if v and v[-1][0] >= ts - KEEP_HIST}

    data = {"updated": now.isoformat(timespec="seconds"), "source": "Myfxbook Community Outlook",
            "pairs": pairs, "hist": hist}
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    OUT.mkdir(exist_ok=True)
    f.write_text(js, encoding="utf-8")
    (OUT / "sentiment.js").write_text("window.TGN_SENT = " + js + ";\n", encoding="utf-8")
    print(f"Sentimento: {len(pairs)} pares gravados.")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # não derruba o workflow das notícias
        print("Sentimento: falhou:", e, file=sys.stderr)
        sys.exit(1)
