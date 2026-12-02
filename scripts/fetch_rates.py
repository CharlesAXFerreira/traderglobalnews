#!/usr/bin/env python3
"""Juros dos bancos centrais: gera data/juros.js e data/juros.json.

Fontes grátis:
- BIS (Banco de Compensações Internacionais), série WS_CBPOL: taxa básica diária de cada país.
  Guardamos só os dias em que a taxa mudou (histórico desde 2022).
- Banco Central do Brasil, Focus (Olinda): mediana do mercado para a Selic em cada reunião do Copom.
- Datas das reuniões: tabela abaixo, tirada dos calendários oficiais de cada banco.
  Acrescentar as de 2028 quando os bancos divulgarem.

A página (assets/juros.js) ainda cruza com data/calendar.js: se um banco decidiu depois do
último dado do BIS, ela já mostra a taxa nova, e na semana da reunião mostra a projeção do consenso.

Só grava quando algo muda (o GitHub Pages tem limite de builds).
"""
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_JS = os.path.join(ROOT, "data", "juros.js")
OUT_JSON = os.path.join(ROOT, "data", "juros.json")
UA = "Mozilla/5.0 (compatible; TraderGlobalNewsBot/1.0; +https://www.traderglobalnews.com.br)"

BIS_URL = ("https://stats.bis.org/api/v1/data/WS_CBPOL/D.{areas}/all"
           "?startPeriod=2022-01-01&detail=dataonly")
FOCUS_URL = ("https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoSelic"
             "?$top=80&$filter=baseCalculo%20eq%200&$orderby=Data%20desc"
             "&$format=json&$select=Data,Reuniao,Mediana,Media,numeroRespondentes")

# Bancos: código BIS, moeda, nome, nome da taxa, site oficial e dias de decisão (horário local do banco).
BANKS = [
    {"id": "US", "cur": "USD", "bank": "Federal Reserve (Fed)", "short": "Fed", "rate": "Fed funds (faixa-alvo)",
     "url": "https://www.federalreserve.gov/monetarypolicy/openmarket.htm", "range": True,
     "meet": ["2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-10-28",
              "2026-12-09", "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15",
              "2027-11-17"]},
    {"id": "XM", "cur": "EUR", "bank": "Banco Central Europeu (BCE)", "short": "BCE", "rate": "Taxa de depósito",
     "url": "https://www.ecb.europa.eu/mopo/decisions/html/index.en.html",
     "meet": ["2026-10-29", "2026-12-17", "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-10", "2027-07-22",
              "2027-09-09", "2027-10-28", "2027-12-16"]},
    {"id": "GB", "cur": "GBP", "bank": "Banco da Inglaterra (BoE)", "short": "BoE", "rate": "Bank Rate",
     "url": "https://www.bankofengland.co.uk/monetary-policy/the-interest-rate-bank-rate",
     "meet": ["2026-11-05", "2026-12-17", "2027-02-04", "2027-03-18", "2027-04-29", "2027-06-17", "2027-07-29",
              "2027-09-16", "2027-11-04", "2027-12-16"]},
    {"id": "JP", "cur": "JPY", "bank": "Banco do Japão (BoJ)", "short": "BoJ", "rate": "Taxa overnight (call rate)",
     "url": "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm",
     "meet": ["2026-10-30", "2026-12-18", "2027-01-22", "2027-03-18", "2027-04-28", "2027-06-11", "2027-07-22",
              "2027-09-22", "2027-10-29", "2027-12-17"]},
    {"id": "CH", "cur": "CHF", "bank": "Banco Nacional Suíço (SNB)", "short": "SNB", "rate": "Taxa do SNB",
     "url": "https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy/decisions",
     "meet": ["2026-09-24", "2026-12-10", "2027-03-18", "2027-06-24", "2027-09-23", "2027-12-16"]},
    {"id": "CA", "cur": "CAD", "bank": "Banco do Canadá (BoC)", "short": "BoC", "rate": "Taxa overnight",
     "url": "https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/",
     "meet": ["2026-10-28", "2026-12-09", "2027-01-27", "2027-03-03", "2027-04-28", "2027-06-02", "2027-07-21",
              "2027-09-08", "2027-10-27", "2027-12-08"]},
    {"id": "AU", "cur": "AUD", "bank": "Reserve Bank of Australia (RBA)", "short": "RBA", "rate": "Cash rate",
     "url": "https://www.rba.gov.au/statistics/cash-rate/",
     "meet": ["2026-11-03", "2026-12-08", "2027-02-09", "2027-03-23", "2027-05-04", "2027-06-22", "2027-08-10",
              "2027-09-28", "2027-11-02", "2027-12-14"]},
    {"id": "NZ", "cur": "NZD", "bank": "Reserve Bank of New Zealand (RBNZ)", "short": "RBNZ", "rate": "OCR",
     "url": "https://www.rbnz.govt.nz/monetary-policy/about-monetary-policy/the-official-cash-rate",
     "meet": ["2026-10-28", "2026-12-09", "2027-02-10", "2027-03-17", "2027-05-05", "2027-06-16", "2027-08-04",
              "2027-09-15", "2027-10-27", "2027-12-08"]},
    {"id": "BR", "cur": "BRL", "bank": "Banco Central do Brasil (Copom)", "short": "Copom", "rate": "Selic (meta)",
     "url": "https://www.bcb.gov.br/controleinflacao/historicotaxasjuros",
     # mesmas datas de scripts/fetch_calendar.py (COPOM)
     "meet": ["2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29", "2026-09-16", "2026-11-04",
              "2026-12-09", "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-16", "2027-08-04", "2027-09-22",
              "2027-10-27", "2027-12-08"]},
]


def get(url, accept="application/json"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8")


def fetch_bis():
    """{area: {"pts": [[data, taxa], ...só mudanças], "lastD": último dia com dado}}"""
    areas = "+".join(b["id"] for b in BANKS)
    xml = get(BIS_URL.format(areas=areas), accept="application/xml")
    out = {}
    for m in re.finditer(r'<Series[^>]*REF_AREA="(\w+)"[^>]*>(.*?)</Series>', xml, re.S):
        pts, last, last_d = [], None, None
        for d, v in re.findall(r'TIME_PERIOD="([\d-]+)" OBS_VALUE="([-\d.]+)"', m.group(2)):
            v = round(float(v), 4)
            if v != last:
                pts.append([d, v])
                last = v
            last_d = d
        if pts:
            out[m.group(1)] = {"pts": pts, "lastD": last_d}
    if len(out) < len(BANKS) // 2:
        raise RuntimeError(f"BIS devolveu poucas séries: {list(out)}")
    return out


def fetch_focus():
    rows = json.loads(get(FOCUS_URL))["value"]
    if not rows:
        return None
    day = rows[0]["Data"]
    path = []
    for r in rows:
        if r["Data"] != day:
            continue
        m = re.match(r"R(\d)/(\d{4})", r.get("Reuniao") or "")
        if not m:
            continue
        path.append({"n": int(m.group(1)), "y": int(m.group(2)), "med": r["Mediana"]})
    path.sort(key=lambda x: (x["y"], x["n"]))
    return {"date": day, "path": path}


def build(bis, focus, old):
    banks = []
    old_banks = {b["id"]: b for b in (old or {}).get("banks", [])}
    for b in BANKS:
        s = bis.get(b["id"]) if bis else None
        if not s and b["id"] in old_banks:  # BIS falhou para este país: mantém o que já tinha
            ob = old_banks[b["id"]]
            s = {"pts": ob.get("hist", []), "lastD": ob.get("asof")}
        item = {k: b[k] for k in ("id", "cur", "bank", "short", "rate", "url", "meet")}
        if b.get("range"):
            item["range"] = True
        item["hist"] = s["pts"] if s else []
        item["asof"] = s["lastD"] if s else None
        if b["id"] == "BR" and focus:
            # Rn/AAAA -> data da reunião
            by_year = {}
            for d in b["meet"]:
                by_year.setdefault(int(d[:4]), []).append(d)
            fp = []
            for p in focus["path"]:
                ds = by_year.get(p["y"], [])
                fp.append({"r": f"R{p['n']}/{p['y']}", "d": ds[p["n"] - 1] if p["n"] <= len(ds) else None, "v": p["med"]})
            item["focus"] = {"date": focus["date"], "path": fp}
        elif b["id"] == "BR" and old_banks.get("BR", {}).get("focus"):
            item["focus"] = old_banks["BR"]["focus"]
        banks.append(item)
    return {"banks": banks}


def main():
    old = None
    if os.path.exists(OUT_JSON):
        try:
            old = json.load(open(OUT_JSON, encoding="utf-8"))
        except Exception:
            old = None

    seed_bis, seed_focus = os.environ.get("TGN_SEED_BIS"), os.environ.get("TGN_SEED_FOCUS")
    bis = focus = None
    try:
        bis = json.load(open(seed_bis)) if seed_bis else fetch_bis()
    except Exception as e:
        print(f"ERRO BIS: {e}", file=sys.stderr)
    try:
        if seed_focus:
            rows = json.load(open(seed_focus))
            focus = {"date": rows[0]["Data"], "path": sorted(
                [{"n": int(r["Reuniao"][1]), "y": int(r["Reuniao"][3:]), "med": r["Mediana"]} for r in rows],
                key=lambda x: (x["y"], x["n"]))}
        else:
            focus = fetch_focus()
    except Exception as e:
        print(f"ERRO Focus: {e}", file=sys.stderr)

    if not bis and not old:
        print("Sem dados do BIS e sem arquivo anterior; nada a gravar.", file=sys.stderr)
        return 1

    data = build(bis, focus, old)
    if old and json.dumps(old.get("banks"), sort_keys=True) == json.dumps(data["banks"], sort_keys=True):
        print("Juros: nada mudou.")
        return 0
    data = {"updated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), **data}
    txt = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        f.write(txt)
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("window.TGN_JUROS = " + txt + ";\n")
    print(f"Juros: {len(data['banks'])} bancos gravados.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
