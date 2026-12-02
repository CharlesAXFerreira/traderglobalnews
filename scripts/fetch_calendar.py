#!/usr/bin/env python3
"""Monta o calendário econômico do site e gera data/calendar.js (e data/calendar.json).

Fontes (todas grátis, sem chave):
- Forex Factory, exportação pública da semana (nfs.faireconomy.media): agenda,
  importância, projeção e valor anterior das principais moedas.
- IBGE, API de calendário de divulgações: agenda do Brasil (IPCA, PIB, desemprego...).
- Banco Central, SGS: valores do Brasil (anterior e atual) e meta da Selic.
- Resultados ("atual") dos outros países: RSS público do Myfxbook e manchetes de
  dados da FinancialJuice que o robô de notícias já baixou (data/breaking.js).

Roda no GitHub Actions a cada 15 minutos. Guarda um arquivo com os eventos dos
últimos dias e o histórico de divulgações de cada indicador, que cresce sozinho.
Se uma fonte falhar, mantém o que já estava salvo.
"""
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
STORE = OUT / "calendar.json"
UA = "Mozilla/5.0 (compatible; TraderGlobalNewsBot/1.0; +https://www.traderglobalnews.com.br)"
NOW = datetime.now(timezone.utc)
KEEP_DAYS = 10      # eventos passados que ficam na página
HIST_MAX = 36       # divulgações guardadas por indicador

FF_URL = "https://nfs.faireconomy.media/ff_calendar_thisweek.json"
MFX_URL = "https://www.myfxbook.com/rss/forex-economic-calendar-events"
IBGE_URL = "https://servicodados.ibge.gov.br/api/v3/calendario/?qtd=100&de={de}&ate={ate}"
SGS_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{code}/dados/ultimos/{n}?formato=json"

IMPACT = {"high": 3, "medium": 2, "low": 1, "holiday": 0, "non-economic": 1}

# Divulgações do IBGE que entram no calendário: título -> (nome, importância, série SGS)
IBGE_PICK = {
    "Índice Nacional de Preços ao Consumidor Amplo": ("IPCA, inflação ao consumidor (mensal)", 3, 433),
    "Índice Nacional de Preços ao Consumidor Amplo 15": ("IPCA-15, prévia da inflação (mensal)", 2, 7478),
    "Sistema de Contas Nacionais Trimestrais": ("PIB (trimestral)", 3, None),
    "Pesquisa Nacional por Amostra de Domicílios Contínua Mensal": ("Taxa de desemprego (PNAD Contínua)", 2, 24369),
    "Pesquisa Mensal de Comércio": ("Vendas no varejo (PMC)", 2, None),
    "Pesquisa Mensal de Serviços": ("Volume de serviços (PMS)", 1, None),
    "Pesquisa Industrial Mensal: Produção Física - Brasil": ("Produção industrial (PIM)", 2, None),
    "Índice Nacional de Preços ao Consumidor": ("INPC (mensal)", 1, None),
}

# Reuniões do Copom (decisão no 2º dia, 18h30 de Brasília = 21h30 UTC).
# Fonte: calendário oficial do Banco Central. Acrescentar as datas de 2028 quando saírem
# (e também em scripts/fetch_rates.py).
COPOM = ["2026-01-28", "2026-03-18", "2026-04-29", "2026-06-17", "2026-07-29",
         "2026-09-16", "2026-11-04", "2026-12-09",
         "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-16", "2027-08-04",
         "2027-09-22", "2027-10-27", "2027-12-08"]

# País (como aparece no Myfxbook e na FinancialJuice) -> moeda
COUNTRY_CUR = [
    ("united states", "USD"), ("us", "USD"), ("u.s.", "USD"), ("euro area", "EUR"), ("eurozone", "EUR"),
    ("eu", "EUR"), ("ez", "EUR"), ("germany", "EUR"), ("german", "EUR"), ("france", "EUR"), ("french", "EUR"),
    ("italy", "EUR"), ("italian", "EUR"), ("spain", "EUR"), ("spanish", "EUR"), ("united kingdom", "GBP"),
    ("uk", "GBP"), ("japan", "JPY"), ("japanese", "JPY"), ("jp", "JPY"), ("canada", "CAD"), ("canadian", "CAD"),
    ("ca", "CAD"), ("australia", "AUD"), ("australian", "AUD"), ("au", "AUD"), ("new zealand", "NZD"),
    ("nz", "NZD"), ("switzerland", "CHF"), ("swiss", "CHF"), ("ch", "CHF"), ("china", "CNY"), ("chinese", "CNY"),
    ("cn", "CNY"), ("brazil", "BRL"), ("brazilian", "BRL"),
]
CURS = {"USD", "EUR", "GBP", "JPY", "CAD", "AUD", "NZD", "CHF", "CNY", "BRL", "ALL"}


def get(url, accept="application/json"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def iso(dt):
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def norm_key(title):
    """Chave estável do indicador, sem mês de referência nem pontuação."""
    t = title.lower()
    t = re.sub(r"\((jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|q[1-4])[^)]*\)", "", t)
    t = t.replace("m/m", "mom").replace("y/y", "yoy").replace("q/q", "qoq")
    t = re.sub(r"[^a-z0-9à-ú%]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


WORD_ALIASES = {"mom": "mom", "yoy": "yoy", "qoq": "qoq", "cpi": "cpi", "consumer": "cpi", "price": "price",
                "prelim": "flash", "preliminary": "flash", "flash": "flash", "nonfarm": "nfp", "non": "nfp",
                "farm": "nfp", "payrolls": "nfp", "employment": "employment", "change": "change"}
STOP = {"the", "of", "s", "a", "and", "index", "rate", "final", "sa", "nsa", "n", "adj", "ex"}


def tokens(title):
    words = norm_key(title).split()
    return {WORD_ALIASES.get(w, w) for w in words if w not in STOP}


def similar(a, b):
    ta, tb = tokens(a), tokens(b)
    if not ta or not tb:
        return 0.0
    # Indicadores mensais e anuais não podem se misturar.
    for p in ("mom", "yoy", "qoq"):
        if (p in ta) != (p in tb) and ({"mom", "yoy", "qoq"} & ta) and ({"mom", "yoy", "qoq"} & tb):
            return 0.0
    return len(ta & tb) / len(ta | tb)


def split_country(text):
    low = text.lower().strip()
    for name, cur in COUNTRY_CUR:
        if low.startswith(name + " ") or low.startswith(name + ":"):
            return cur, text[len(name):].strip(" :")
    return None, text


# ---------------------------------------------------------------- fontes
def fetch_ff():
    rows = json.loads(get(FF_URL))
    out = []
    for r in rows:
        cur = (r.get("country") or "").upper()
        cur = "ALL" if cur == "ALL" else cur
        if cur not in CURS:
            continue
        dt = datetime.fromisoformat(r["date"]).astimezone(timezone.utc)
        imp = IMPACT.get((r.get("impact") or "").lower(), 1)
        title = html.unescape(r.get("title") or "").strip()
        out.append({
            "t": iso(dt), "cur": cur, "en": title, "imp": imp,
            "f": (r.get("forecast") or "").strip(), "p": (r.get("previous") or "").strip(),
            "a": (r.get("actual") or "").strip(), "src": "ff",
            "allday": dt.strftime("%H:%M") == "05:00" and imp == 0,
        })
    return out


def sgs(code, n=20):  # o BCB recusa "ultimos" acima de 20
    rows = json.loads(get(SGS_URL.format(code=code, n=n)))
    out = []
    for r in rows:
        try:
            d = datetime.strptime(r["data"], "%d/%m/%Y")
            out.append((d, float(str(r["valor"]).replace(",", "."))))
        except (KeyError, ValueError):
            pass
    return out


def fmt_pct(v):
    return f"{v:.2f}%" if v is not None else ""


def fetch_brazil():
    out, hist = [], {}
    de = (NOW - timedelta(days=KEEP_DAYS)).strftime("%m-%d-%Y")
    ate = (NOW + timedelta(days=21)).strftime("%m-%d-%Y")
    data = json.loads(get(IBGE_URL.format(de=de, ate=ate)))
    series_cache = {}
    for it in data.get("items", []):
        pick = IBGE_PICK.get((it.get("titulo") or "").strip())
        if not pick:
            continue
        name, imp, code = pick
        dt = datetime.strptime(it["data_divulgacao"], "%d/%m/%Y %H:%M:%S").replace(tzinfo=timezone.utc)
        mes = it.get("mes_referencia_inicio") or 0
        ano = it.get("ano_referencia_inicio") or dt.year
        ev = {"t": iso(dt), "cur": "BRL", "en": "", "pt": name, "imp": imp, "f": "", "p": "", "a": "", "src": "ibge"}
        if code:
            if code not in series_cache:
                try:
                    series_cache[code] = sgs(code)
                except Exception as e:
                    print(f"ERRO SGS {code}: {e}", file=sys.stderr)
                    series_cache[code] = []
            pts = series_cache[code]
            if pts and mes:
                ref = datetime(ano, mes, 1)
                before = [v for d, v in pts if d < ref]
                same = [v for d, v in pts if d.year == ref.year and d.month == ref.month]
                ev["p"] = fmt_pct(before[-1]) if before else ""
                if same and dt <= NOW:
                    ev["a"] = fmt_pct(same[-1])
                ev["ref"] = f"{mes:02d}/{ano}"
            # histórico (só o valor divulgado; o Brasil não tem projeção grátis aqui)
            key = "BRL|" + norm_key(name)
            hist.setdefault(key, [])
            for d, v in pts[-HIST_MAX:]:
                hist[key].append({"d": d.strftime("%Y-%m-%d"), "a": fmt_pct(v), "f": ""})
        ev["k"] = "BRL|" + norm_key(name)
        out.append(ev)

    # Copom
    selic = []
    try:
        today = NOW.date()
        rows = json.loads(get(
            f"https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados?formato=json"
            f"&dataInicial={(today - timedelta(days=420)).strftime('%d/%m/%Y')}&dataFinal={today.strftime('%d/%m/%Y')}"))
        selic = [(datetime.strptime(r["data"], "%d/%m/%Y"), float(r["valor"])) for r in rows]
    except Exception as e:
        print(f"ERRO Selic: {e}", file=sys.stderr)
    name = "Decisão de juros do Copom (Selic)"
    key = "BRL|" + norm_key(name)
    for day in COPOM:
        dt = datetime.fromisoformat(day + "T21:30:00+00:00")
        if not (NOW - timedelta(days=KEEP_DAYS) <= dt <= NOW + timedelta(days=21)):
            continue
        ev = {"t": iso(dt), "cur": "BRL", "en": "", "pt": name, "imp": 3, "f": "", "p": "", "a": "", "src": "bcb", "k": key}
        if selic:
            before = [v for d, v in selic if d.date() <= dt.date()]
            after = [v for d, v in selic if d.date() > dt.date()]
            ev["p"] = fmt_pct(before[-1]) if before else ""
            if after:
                ev["a"] = fmt_pct(after[0])
        out.append(ev)
    if selic:  # histórico: cada mudança/decisão
        h = []
        for day in COPOM:
            dd = datetime.fromisoformat(day)
            after = [v for d, v in selic if d.date() > dd.date()]
            if after and dd <= NOW.replace(tzinfo=None):
                h.append({"d": day, "a": fmt_pct(after[0]), "f": ""})
        hist[key] = h
    return out, hist


def fetch_myfxbook():
    """Resultados recentes. O RSS mostra poucos eventos por vez, por isso roda a cada 15 min."""
    root = ET.fromstring(get(MFX_URL, "application/rss+xml"))
    out = []
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        pub = it.findtext("pubDate")
        desc = it.findtext("description") or ""
        try:
            dt = parsedate_to_datetime(pub).astimezone(timezone.utc)
        except Exception:
            continue
        cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<td[^>]*>(.*?)</td>", desc, re.S)]
        imp_m = re.search(r"sprite-(\w+)-impact", desc)
        cur, name = split_country(title)
        if not cur or len(cells) < 5:
            continue
        out.append({"t": dt, "cur": cur, "name": name, "p": cells[2], "f": cells[3], "a": cells[4],
                    "imp": {"high": 3, "medium": 2, "low": 1}.get(imp_m.group(1) if imp_m else "", 1)})
    return out


FJ_RE = re.compile(
    r"^(?P<name>.+?)\s+Actual:?\s*(?P<a>[^\s(]+)\s*\((?:Forecast|Fcast|Expected|Exp\.?|Consensus):?\s*(?P<f>[^,)]*)"
    r"(?:,\s*Previous:?\s*(?P<p>[^)]*))?\)", re.I)


FJ_URL = "https://www.financialjuice.com/feed.ashx?xy=rss"


def fetch_fj_actuals():
    """Manchetes de dados da FinancialJuice: o RSS ao vivo e o que o robô de notícias já salvou."""
    out = []

    def take(title, date):
        m = FJ_RE.match(title or "")
        if not m or not date:
            return
        cur, name = split_country(m.group("name"))
        if cur:
            out.append({"t": date.astimezone(timezone.utc), "cur": cur, "name": name,
                        "a": m.group("a").strip(), "f": (m.group("f") or "").strip(), "p": (m.group("p") or "").strip()})

    try:
        root = ET.fromstring(get(FJ_URL, "application/rss+xml"))
        for it in root.iter("item"):
            try:
                d = parsedate_to_datetime(it.findtext("pubDate"))
            except Exception:
                continue
            title = re.sub(r"^FinancialJuice:\s*", "", html.unescape(it.findtext("title") or "").strip())
            take(title, d)
    except Exception as e:
        print(f"ERRO FinancialJuice RSS: {e}", file=sys.stderr)
    for fn, var in (("breaking.js", "TGN_BREAKING"), ("news.json", None)):
        path = OUT / fn
        if not path.exists():
            continue
        txt = path.read_text(encoding="utf-8")
        if var:
            txt = txt.split("=", 1)[1].strip().rstrip(";")
        try:
            items = json.loads(txt).get("items", [])
        except Exception:
            continue
        for it in items:
            if it.get("date"):
                take(re.sub(r"^FinancialJuice:\s*", "", it.get("title") or ""), datetime.fromisoformat(it["date"]))
    return out


# ---------------------------------------------------------------- junção
def main():
    old = {}
    if STORE.exists():
        try:
            old = json.loads(STORE.read_text(encoding="utf-8"))
        except Exception:
            old = {}
    snap = json.dumps({"events": old.get("events"), "hist": old.get("hist")}, sort_keys=True, ensure_ascii=False)
    events = {e["id"]: e for e in old.get("events", [])}
    before = dict(events)
    hist = old.get("hist", {})

    def add(ev):
        ev.setdefault("k", ev["cur"] + "|" + norm_key(ev.get("en") or ev.get("pt") or ""))
        ev["id"] = ev["k"] + "|" + ev["t"]
        prev = events.get(ev["id"]) or before.get(ev["id"])
        if prev:
            for f in ("a", "f", "p"):  # não apaga um valor que já tínhamos
                if not ev.get(f) and prev.get(f):
                    ev[f] = prev[f]
        events[ev["id"]] = ev

    ok = []
    try:
        ff = fetch_ff()
        # some da semana o que o Forex Factory tirou da agenda (mudança de data, por exemplo)
        if ff:
            first = min(e["t"] for e in ff)
            for k in [k for k, e in events.items() if e.get("src") == "ff" and e["t"] >= first]:
                del events[k]
        for e in ff:
            add(e)
        ok.append(f"ForexFactory {len(ff)}")
    except Exception as e:
        print(f"ERRO Forex Factory: {e}", file=sys.stderr)

    try:
        br, brh = fetch_brazil()
        for k in [k for k, e in events.items() if e["cur"] == "BRL" and e.get("src") in ("ibge", "bcb")]:
            del events[k]
        for e in br:
            add(e)
        hist.update(brh)
        ok.append(f"Brasil {len(br)}")
    except Exception as e:
        print(f"ERRO Brasil: {e}", file=sys.stderr)

    results = []
    for name, fn in (("Myfxbook", fetch_myfxbook), ("FinancialJuice", fetch_fj_actuals)):
        try:
            r = fn()
            results += [dict(x, via=name) for x in r]
            ok.append(f"{name} {len(r)}")
        except Exception as e:
            print(f"ERRO {name}: {e}", file=sys.stderr)

    # Encaixa cada resultado no evento mais parecido da mesma moeda e horário.
    matched = 0
    for r in results:
        if not r.get("a"):
            continue
        best, score = None, 0.0
        for e in events.values():
            if e["cur"] != r["cur"] or e.get("a"):
                continue
            dt = datetime.fromisoformat(e["t"].replace("Z", "+00:00"))
            gap = (r["t"] - dt).total_seconds()
            win = (-180, 2700) if r["via"] == "FinancialJuice" else (-300, 300)
            if not (win[0] <= gap <= win[1]):
                continue
            s = similar(e.get("en") or "", r["name"])
            if s > score:
                best, score = e, s
        if best and score >= 0.5:
            best["a"] = r["a"]
            if not best.get("f") and r.get("f"):
                best["f"] = r["f"]
            if not best.get("p") and r.get("p"):
                best["p"] = r["p"]
            matched += 1
    ok.append(f"{matched} resultados encaixados")

    # Histórico por indicador (o Brasil já vem pronto do SGS).
    for e in events.values():
        if e["cur"] == "BRL" or not e.get("a"):
            continue
        h = hist.setdefault(e["k"], [])
        d = e["t"][:10]
        h[:] = [x for x in h if x["d"] != d] + [{"d": d, "a": e["a"], "f": e.get("f", "")}]
        h.sort(key=lambda x: x["d"])
        del h[:-HIST_MAX]

    cutoff = iso(NOW - timedelta(days=KEEP_DAYS))
    evs = sorted((e for e in events.values() if e["t"] >= cutoff), key=lambda e: (e["t"], -e["imp"], e["cur"]))
    used = {e["k"] for e in evs}
    old_cut = iso(NOW - timedelta(days=400))[:10]
    hist = {k: v for k, v in hist.items() if v and (k in used or v[-1]["d"] >= old_cut)}

    # Só grava quando algo mudou: cada gravação vira um commit e uma nova publicação do site.
    if snap == json.dumps({"events": evs, "hist": hist}, sort_keys=True, ensure_ascii=False):
        print("Calendário sem mudanças;", ", ".join(ok))
        return
    data = {"updated": iso(NOW), "events": evs, "hist": hist}
    OUT.mkdir(exist_ok=True)
    STORE.write_text(json.dumps(data, ensure_ascii=False, indent=0), encoding="utf-8")
    (OUT / "calendar.js").write_text("window.TGN_CAL = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    print("Calendário:", len(evs), "eventos;", ", ".join(ok))


if __name__ == "__main__":
    main()
