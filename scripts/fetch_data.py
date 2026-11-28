#!/usr/bin/env python3
"""Busca dados de mercado gratuitos e gera data/market.js (e data/market.json).

Fontes (todas grátis, sem chave):
- Banco Central do Brasil, SGS: Selic, IPCA 12 meses, CDI, dólar e euro PTAX.
- CFTC (EUA), relatório COT: posição dos grandes especuladores nos futuros de moedas.

Roda no GitHub Actions junto com o robô de notícias. Se uma fonte falhar,
mantém o último dado salvo dessa fonte.
"""
import json
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
UA = "Mozilla/5.0 (compatible; TraderGlobalNewsBot/1.0; +https://www.traderglobalnews.com.br)"

BCB_SERIES = {
    "selic": {"code": 432, "name": "Selic (meta)", "unit": "% a.a.", "n": 20, "days": 500},
    "ipca12": {"code": 13522, "name": "IPCA 12 meses", "unit": "%", "n": 20},
    "cdi": {"code": 4389, "name": "CDI", "unit": "% a.a.", "n": 20},
    "usd": {"code": 1, "name": "Dólar PTAX", "unit": "R$", "n": 20},
    "eur": {"code": 21619, "name": "Euro PTAX", "unit": "R$", "n": 20},
}

# Códigos de contrato da CFTC (relatório Legacy, só futuros).
COT_MARKETS = {
    "099741": ("EUR", "Euro"),
    "096742": ("GBP", "Libra esterlina"),
    "097741": ("JPY", "Iene japonês"),
    "092741": ("CHF", "Franco suíço"),
    "090741": ("CAD", "Dólar canadense"),
    "232741": ("AUD", "Dólar australiano"),
    "112741": ("NZD", "Dólar neozelandês"),
    "095741": ("MXN", "Peso mexicano"),
    "102741": ("BRL", "Real brasileiro"),
    "098662": ("DXY", "Índice dólar"),
    "088691": ("XAU", "Ouro"),
    "067651": ("WTI", "Petróleo WTI"),
}


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


def num(v):
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return None


def fetch_bcb():
    out = {}
    for key, s in BCB_SERIES.items():
        base = f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.{s['code']}/dados"
        if s.get("days"):  # o BCB limita "ultimos" a 20 pontos; para a Selic usamos um intervalo de datas
            today = datetime.now(timezone.utc).date()
            ini = (today - timedelta(days=s["days"])).strftime("%d/%m/%Y")
            url = f"{base}?formato=json&dataInicial={ini}&dataFinal={today.strftime('%d/%m/%Y')}"
        else:
            url = f"{base}/ultimos/{s['n']}?formato=json"
        try:
            rows = get_json(url)
        except Exception as e:
            print(f"ERRO BCB {s['name']}: {e}", file=sys.stderr)
            continue
        pts = [{"date": r["data"], "value": num(r["valor"])} for r in rows if num(r.get("valor")) is not None]
        if not pts:
            raise ValueError(f"série {s['code']} vazia")
        last = pts[-1]
        # Selic: mostra a última mudança de patamar, não o dia anterior.
        prev = next((p for p in reversed(pts[:-1]) if p["value"] != last["value"]), pts[-2] if len(pts) > 1 else last)
        out[key] = {
            "name": s["name"], "unit": s["unit"], "value": last["value"], "date": last["date"],
            "prev": prev["value"], "prev_date": prev["date"],
            "history": [p["value"] for p in pts[-30:]],
        }
        print(f"OK   BCB {s['name']}: {last['value']} ({last['date']})")
    if not out:
        raise ValueError("nenhuma série do BCB respondeu")
    return out


def fetch_cot():
    codes = ",".join(f"'{c}'" for c in COT_MARKETS)
    q = urllib.parse.urlencode({
        "$where": f"cftc_contract_market_code in({codes})",
        "$order": "report_date_as_yyyy_mm_dd DESC",
        "$limit": str(len(COT_MARKETS) * 14),
    })
    rows = get_json("https://publicreporting.cftc.gov/resource/6dca-aqww.json?" + q)
    by = {}
    for r in rows:
        by.setdefault(r.get("cftc_contract_market_code"), []).append(r)
    out, report_date = [], None
    for code, (sym, name) in COT_MARKETS.items():
        rs = sorted(by.get(code, []), key=lambda r: r.get("report_date_as_yyyy_mm_dd", ""))
        if not rs:
            continue
        hist = []
        for r in rs:
            lg, sh = num(r.get("noncomm_positions_long_all")), num(r.get("noncomm_positions_short_all"))
            if lg is not None and sh is not None:
                hist.append(lg - sh)
        last = rs[-1]
        lg, sh = num(last.get("noncomm_positions_long_all")) or 0, num(last.get("noncomm_positions_short_all")) or 0
        report_date = (last.get("report_date_as_yyyy_mm_dd") or "")[:10] or report_date
        out.append({
            "symbol": sym, "name": name, "long": lg, "short": sh, "net": lg - sh,
            "change": (hist[-1] - hist[-2]) if len(hist) > 1 else None,
            "long_pct": round(100 * lg / (lg + sh), 1) if lg + sh else None,
            "open_interest": num(last.get("open_interest_all")),
            "history": hist[-12:],
        })
    if not out:
        raise ValueError("COT sem dados")
    print(f"OK   CFTC COT: {len(out)} mercados ({report_date})")
    return {"date": report_date, "markets": out}


def main():
    OUT.mkdir(exist_ok=True)
    old = {}
    try:
        old = json.loads((OUT / "market.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        pass
    data = {"updated": datetime.now(timezone.utc).isoformat()}
    ok = 0
    for key, fn in (("bcb", fetch_bcb), ("cot", fetch_cot)):
        try:
            data[key] = fn()
            ok += 1
        except Exception as e:  # mantém o dado antigo dessa fonte
            print(f"ERRO {key}: {e}", file=sys.stderr)
            if key in old:
                data[key] = old[key]
    js = json.dumps(data, ensure_ascii=False)
    (OUT / "market.json").write_text(js, encoding="utf-8")
    (OUT / "market.js").write_text("window.TGN_MARKET = " + js + ";\n", encoding="utf-8")
    if ok == 0 and not old:
        sys.exit(1)


if __name__ == "__main__":
    main()
