"""Jornal do trader: resumo automático em duas edições (sem IA paga, só regras sobre os dados do site).

Edições (dias úteis, horário de Brasília):
  - manhã: na primeira rodada depois das 06:00;
  - tarde: na primeira rodada depois das 13:30 (fechamento de Londres), com o que mudou desde a manhã.
Cada edição guarda também uma foto dos preços (scanner público do TradingView) e, quando há chave da
Twelve Data, as velas de 5 min de até 2 pares citados nas notícias, para a página marcar o minuto da notícia.

Lê data/news.json, data/calendar.json e data/painel.json e grava um retrato do dia em
data/resumo.json e data/resumo.js (window.TGN_RESUMO). A página resumo.html monta o texto.

Roda junto com o robô de notícias (a cada 15 min), mas só cria o resumo do dia uma vez:
na primeira rodada depois das 06:00 de Brasília, de segunda a sexta. Use --force para refazer o
resumo de hoje (por exemplo no botão "Run workflow" do GitHub).

O que entra:
  - notícias da noite: desde as 18:00 de Brasília do último dia útil até agora, as mais relevantes;
  - agenda do dia: eventos de impacto médio e alto do dia (horário de Brasília);
  - viés de cada par: soma dos sinais do radar do Painel (RSI, ADX, CCI, MACD, Williams %R)
    no diário, 4 h e 1 h, mais pressão, tamanho do dia e agenda das moedas do par.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
BRT = timezone(timedelta(hours=-3))  # Brasília não tem horário de verão desde 2019
START_HOUR = 6        # cria o resumo a partir desta hora (Brasília)
EDITIONS = (("manha", 6, 0), ("tarde", 13, 30))  # edição, hora e minuto de Brasília
KEEP_DAYS = 30        # quantos dias de edições guardar
TD_KEY = os.environ.get("TWELVEDATA_KEY", "").strip()
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
# quadro de preços (o mesmo da página): ticker do TradingView
BOARD = [
    "TVC:DXY", "FX:EURUSD", "FX:GBPUSD", "FX:USDJPY", "FX:AUDUSD", "FX:USDCAD", "FX:USDCHF", "FX:NZDUSD", "FX_IDC:USDBRL",
    "FX:EURGBP", "FX:EURJPY", "FX:GBPJPY", "FX:AUDJPY", "FX:EURCHF", "FX:USDMXN",
    "OANDA:XAUUSD", "TVC:SILVER", "TVC:USOIL", "TVC:UKOIL", "FOREXCOM:NATURALGAS", "FOREXCOM:COPPER",
    "FOREXCOM:SPXUSD", "FOREXCOM:NAS100", "FOREXCOM:US30", "FOREXCOM:GER40", "FOREXCOM:UK100", "FOREXCOM:JP225",
    "FOREXCOM:HK50", "BMFBOVESPA:IBOV", "TVC:VIX",
    "BITSTAMP:BTCUSD", "BITSTAMP:ETHUSD", "BINANCE:SOLUSDT",
]
# pares que podem ganhar gráfico com a notícia marcada (símbolo na Twelve Data, ticker do TradingView)
CHART_SYM = {
    "EURUSD": ("EUR/USD", "FX:EURUSD"), "GBPUSD": ("GBP/USD", "FX:GBPUSD"), "USDJPY": ("USD/JPY", "FX:USDJPY"),
    "AUDUSD": ("AUD/USD", "FX:AUDUSD"), "USDCAD": ("USD/CAD", "FX:USDCAD"), "USDCHF": ("USD/CHF", "FX:USDCHF"),
    "NZDUSD": ("NZD/USD", "FX:NZDUSD"), "USDBRL": ("USD/BRL", "FX_IDC:USDBRL"), "XAUUSD": ("XAU/USD", "OANDA:XAUUSD"),
}
CUR_CHART = {"USD": "EURUSD", "EUR": "EURUSD", "GBP": "GBPUSD", "JPY": "USDJPY", "AUD": "AUDUSD", "CAD": "USDCAD",
             "CHF": "USDCHF", "NZD": "NZDUSD", "BRL": "USDBRL", "XAU": "XAUUSD"}
MAX_NEWS = 8

# ---------------------------------------------------------------- moedas citadas nas manchetes
CUR_WORDS = {
    "USD": r"\bfed\b|fomc|powell|\bdollar|d[óo]lar|treasur|\bu\.?s\.?\b|\beua\b|estados unidos|trump|payroll|white house|casa branca|bessent|warsh",
    "EUR": r"\becb\b|\bbce\b|lagarde|\beuro\b|eurozone|zona do euro|germany|german|alemanha|france|fran[çc]a|\beu\b|uni[ãa]o europeia",
    "GBP": r"\bboe\b|bank of england|banco da inglaterra|bailey|\bpound|\blibra\b|sterling|\buk\b|britain|brit[âa]nic|reino unido|reeves|starmer",
    "JPY": r"\bboj\b|bank of japan|banco do jap[ãa]o|ueda|\byen\b|\biene\b|japan|jap[ãa]o|takaichi",
    "AUD": r"\brba\b|australia|austr[áa]lia|aussie|bullock",
    "CAD": r"\bboc\b|bank of canada|canad|macklem|\bloonie",
    "CHF": r"\bsnb\b|swiss|su[íi][çc]a|\bfranc\b|franco su",
    "NZD": r"\brbnz\b|new zealand|nova zel[âa]ndia|kiwi",
    "BRL": r"copom|selic|\breal\b|brasil|brazil|lula|ibovespa|haddad|galípolo|galipolo|banco central do brasil",
    "XAU": r"\bgold\b|\bouro\b|bullion",
    "OIL": r"\boil\b|petr[óo]leo|crude|\bopec|\bopep|brent|\bwti\b",
}
CUR_RE = {k: re.compile(v, re.I) for k, v in CUR_WORDS.items()}
HOT = re.compile(
    r"rate|juros|inflation|infla[çc][ãa]o|\bcpi\b|\bpce\b|\bgdp\b|\bpib\b|payroll|jobs|emprego|tariff|tarifa|"
    r"war\b|guerra|ceasefire|cessar-fogo|attack|ataque|missile|m[íi]ssil|sanction|san[çc]|strike|"
    r"intervention|interven[çc]|recession|recess[ãa]o|default|crisis|crise|election|elei[çc]",
    re.I,
)
CAT_W = {"forex": 2.0, "bancos": 2.0, "geopolitica": 1.5, "mercados": 1.0}

PAIRS_CUR = {
    "EURUSD": ("EUR", "USD"), "GBPUSD": ("GBP", "USD"), "USDJPY": ("USD", "JPY"), "AUDUSD": ("AUD", "USD"),
    "USDCAD": ("USD", "CAD"), "USDCHF": ("USD", "CHF"), "NZDUSD": ("NZD", "USD"), "EURJPY": ("EUR", "JPY"),
    "GBPJPY": ("GBP", "JPY"), "EURGBP": ("EUR", "GBP"), "USDBRL": ("USD", "BRL"), "XAUUSD": ("XAU", "USD"),
}
TF_W = {"D1": 1.0, "H4": 1.5, "H1": 1.0}
SIGNALS = ("rsi", "adx", "cci", "macd", "wpr")


def load(name):
    try:
        return json.loads((DATA / name).read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        print(f"aviso: não consegui ler {name}: {e}")
        return {}


def parse(ts):
    try:
        return datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
    except Exception:  # noqa: BLE001
        return None


def last_business_evening(day):
    """18:00 de Brasília do último dia útil antes de `day` (data)."""
    d = day - timedelta(days=1)
    while d.weekday() >= 5:
        d -= timedelta(days=1)
    return datetime(d.year, d.month, d.day, 18, 0, tzinfo=BRT)


def words(title):
    return {w for w in re.findall(r"[a-zà-ú0-9]{4,}", title.lower())}


# ---------------------------------------------------------------- notícias
def pick_news(items, since, until):
    cands = []
    for it in items:
        dt = parse(it.get("date"))
        if not dt or not (since <= dt <= until) or not it.get("title"):
            continue
        title = it["title"]
        curs = [k for k, rx in CUR_RE.items() if rx.search(title)]
        score = CAT_W.get(it.get("category"), 0.5)
        score += 1.5 if it.get("breaking") else 0
        score += 1.5 if HOT.search(title) else 0
        score += 0.5 * min(len(curs), 2)
        score += 0.5 * (dt - since).total_seconds() / max((until - since).total_seconds(), 1)  # mais recente pesa um pouco
        cands.append((score, dt, it, curs))
    cands.sort(key=lambda x: (-x[0], -x[1].timestamp()))
    out, seen, per_src = [], [], {}
    for score, dt, it, curs in cands:
        w = words(it["title"])
        if any(len(w & s) >= 3 and len(w & s) / max(min(len(w), len(s)), 1) >= 0.4 for s in seen):
            continue  # mesma notícia contada de novo ou por outra fonte
        src = it.get("source", "")
        if per_src.get(src, 0) >= 4:
            continue  # nenhuma fonte ocupa mais da metade do resumo
        per_src[src] = per_src.get(src, 0) + 1
        seen.append(w)
        out.append({
            "title": it["title"], "link": it.get("link", ""), "source": it.get("source", ""),
            "date": dt.astimezone(timezone.utc).isoformat(timespec="seconds"), "lang": it.get("lang", ""),
            "breaking": bool(it.get("breaking")), "category": it.get("category", ""), "curs": curs,
            "top": not out,  # a de maior nota vira o destaque do texto
        })
        if len(out) >= MAX_NEWS:
            break
    out.sort(key=lambda x: x["date"], reverse=True)
    total = len(cands)
    brk = sum(1 for c in cands if c[2].get("breaking"))
    return out, total, brk


# ---------------------------------------------------------------- agenda
def pick_events(events, day):
    start = datetime(day.year, day.month, day.day, tzinfo=BRT)
    end = start + timedelta(days=1)
    out = []
    for e in events:
        dt = parse(e.get("t"))
        imp = e.get("imp", 0)
        if not dt or not (start <= dt < end):
            continue
        if imp < 2 and imp != 0:  # impacto baixo fica de fora; feriado (0) entra
            continue
        out.append({k: e[k] for k in ("t", "cur", "en", "pt", "imp", "f", "p", "a", "allday") if e.get(k) not in (None, "")})
    out.sort(key=lambda e: (e["t"], -e.get("imp", 0)))
    return out


# ---------------------------------------------------------------- viés por par
def pair_bias(p, events):
    radar = p.get("radar") or {}
    tot = wsum = 0.0
    tf_score = {}
    for tf, w in TF_W.items():
        r = radar.get(tf) or {}
        ss = [r[k]["s"] for k in SIGNALS if isinstance(r.get(k), dict) and r[k].get("s") is not None]
        if not ss:
            continue
        tf_score[tf] = sum(ss) / len(ss)
        tot += w * sum(ss)
        wsum += w * len(ss)
    if not wsum:
        return None
    score = tot / wsum  # -1 a +1
    bias = 1 if score >= 0.25 else -1 if score <= -0.25 else 0
    strength = "forte" if abs(score) >= 0.5 else "moderado" if bias else ""

    notes = []
    big = [tf_score.get("D1"), tf_score.get("H4")]
    big = [x for x in big if x is not None]
    h1 = tf_score.get("H1")
    if bias and h1 is not None and h1 * bias < -0.2:
        notes.append({"k": "contra", "txt": "o gráfico de 1 h está indo contra a tendência maior, espere o curto prazo virar"})
    elif bias and tf_score.get("D1") is not None and tf_score["D1"] * bias <= -0.2:
        notes.append({"k": "contra", "txt": "o diário ainda aponta para o lado contrário, o movimento é de curto prazo"})
    elif not bias and big and h1 is not None and abs(sum(big) / len(big)) >= 0.3 and h1 * sum(big) < 0:
        notes.append({"k": "dividido", "txt": "diário e 4 h apontam para um lado e o 1 h para o outro"})
    rsi_d = ((radar.get("D1") or {}).get("rsi") or {}).get("v")
    if rsi_d is not None and rsi_d <= 30:
        notes.append({"k": "esticado", "txt": f"RSI diário em {rsi_d:.0f}, muito esticado para baixo: risco de repique"})
    elif rsi_d is not None and rsi_d >= 70:
        notes.append({"k": "esticado", "txt": f"RSI diário em {rsi_d:.0f}, muito esticado para cima: risco de correção"})
    pr = (p.get("pressure") or {}).get("H24")
    if pr is not None and (pr >= 60 or pr <= 40):
        lado = "compradores" if pr >= 60 else "vendedores"
        notes.append({"k": "pressao", "txt": f"{lado} dominaram as últimas 24 h ({max(pr, 100 - pr):.0f}%)"})

    curs = PAIRS_CUR.get(p["pair"], ())
    evs = [e for e in events if e.get("cur") in curs and e.get("imp") == 3]
    return {
        "pair": p["pair"], "price": p.get("price"), "pip": p.get("pip"),
        "bias": bias, "strength": strength, "score": round(score, 2),
        "tf": {k: round(v, 2) for k, v in tf_score.items()},
        "rsi_d1": None if rsi_d is None else round(rsi_d, 1),
        "day_change_pips": p.get("day_change_pips"), "avg_day_pips": (p.get("ranges") or {}).get("D1"),
        "notes": notes,
        "events": [{"t": e["t"], "cur": e["cur"], "en": e.get("en", ""), "pt": e.get("pt", "")} for e in evs][:3],
    }


def currency_strength(pairs):
    acc = {}
    for b in pairs:
        cs = PAIRS_CUR.get(b["pair"])
        if not cs:
            continue
        base, quote = cs
        acc.setdefault(base, []).append(b["score"])
        acc.setdefault(quote, []).append(-b["score"])
    return {k: round(sum(v) / len(v), 2) for k, v in acc.items() if k != "XAU"}



# ---------------------------------------------------------------- preços e gráficos
def board_snapshot():
    """Foto dos preços do quadro: fechamento, variação do dia, abertura, máxima e mínima."""
    cols = ["close", "change", "open", "high", "low"]
    body = json.dumps({"symbols": {"tickers": BOARD}, "columns": cols}).encode()
    req = urllib.request.Request("https://scanner.tradingview.com/global/scan", data=body,
                                 headers={"Content-Type": "text/plain", "User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            j = json.loads(r.read().decode("utf-8"))
    except Exception as e:  # noqa: BLE001
        print(f"aviso: sem foto dos preços: {e}")
        return None
    out = {}
    for x in j.get("data") or []:
        d = x.get("d") or []
        if len(d) == len(cols) and d[0] is not None:
            out[x["s"]] = [None if v is None else round(float(v), 6) for v in d]
    return out or None


def td_m5(sym, size):
    q = urllib.parse.urlencode({"symbol": sym, "interval": "5min", "outputsize": size, "timezone": "UTC", "order": "ASC", "apikey": TD_KEY})
    req = urllib.request.Request("https://api.twelvedata.com/time_series?" + q, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        j = json.loads(r.read().decode("utf-8"))
    if j.get("status") != "ok":
        raise ValueError(str(j.get("message", "resposta inválida"))[:120])
    out = []
    for v in j.get("values", []):
        t = int(datetime.strptime(v["datetime"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp())
        o, h, l, c = (float(v[k]) for k in ("open", "high", "low", "close"))
        out.append([t, o, h, l, c])
    return out


def news_charts(news, now, limit=2):
    """Até `limit` gráficos de 5 min com a notícia marcada: notícias das últimas 6 h que citam uma moeda."""
    if not TD_KEY:
        return []
    out, used = [], set()
    cands = sorted(news, key=lambda n: (not n.get("breaking"), not n.get("top"), -(parse(n["date"]) or now).timestamp()))
    for n in cands:
        dt = parse(n["date"])
        if not dt or (now - dt).total_seconds() > 6 * 3600 or (now - dt).total_seconds() < 600:
            continue
        pair = next((CUR_CHART[c] for c in n.get("curs") or [] if c in CUR_CHART and CUR_CHART[c] not in used), None)
        if not pair:
            continue
        sym, tv = CHART_SYM[pair]
        try:
            if out:
                time.sleep(8.5)  # plano grátis: até 8 consultas por minuto
            candles = td_m5(sym, 60)
        except Exception as e:  # noqa: BLE001
            print(f"aviso: sem velas de {sym}: {e}")
            continue
        ts = int(dt.timestamp())
        if len(candles) < 6 or candles[0][0] > ts:
            continue
        used.add(pair)
        out.append({"pair": pair, "tv": tv, "title": n["title"], "link": n.get("link", ""), "source": n.get("source", ""),
                    "t": n["date"], "c": candles})
        if len(out) >= limit:
            break
    return out


def next24(events, now):
    out = []
    for e in events:
        dt = parse(e.get("t"))
        if dt and now <= dt < now + timedelta(hours=24) and e.get("imp") == 3:
            out.append({k: e[k] for k in ("t", "cur", "en", "pt", "imp", "f", "p", "a", "allday") if e.get(k) not in (None, "")})
    out.sort(key=lambda e: e["t"])
    return out[:8]


# ---------------------------------------------------------------- principal
def due_edition(now_brt):
    """Última edição cujo horário já passou hoje (ou None antes das 6 h)."""
    due = None
    for ed, h, m in EDITIONS:
        if (now_brt.hour, now_brt.minute) >= (h, m):
            due = ed
    return due


def main():
    force = "--force" in sys.argv
    now = datetime.now(timezone.utc)
    now_brt = now.astimezone(BRT)
    today = now_brt.date()

    old = load("resumo.json")
    days = [d for d in (old.get("days") or []) if isinstance(d, dict) and d.get("date")]
    for d in days:
        d.setdefault("ed", "manha")  # resumos antigos eram só da manhã
    ed = due_edition(now_brt) or "manha"
    have = {(d["date"], d["ed"]) for d in days}
    if not force:
        if today.weekday() >= 5:
            print("fim de semana: sem edição")
            return
        if not due_edition(now_brt):
            print("antes das 06:00 de Brasília: sem edição")
            return
        if (today.isoformat(), ed) in have:
            print(f"edição {ed} de hoje já existe")
            return

    morning = next((d for d in days if d["date"] == today.isoformat() and d["ed"] == "manha"), None)
    if ed == "tarde" and morning:
        since = parse(morning["generated"]) or last_business_evening(today)
    else:
        since = last_business_evening(today)
    items = load("news.json").get("items") or []
    news, total, brk = pick_news(items, since, now)
    if len(news) < 4:  # robô de notícias atrasado ou período calmo: olha mais para trás
        since -= timedelta(hours=12 if ed == "manha" else 4)
        news, total, brk = pick_news(items, since, now)
    cal = load("calendar.json").get("events") or []
    events = pick_events(cal, today)
    painel = load("painel.json")
    pairs = [b for b in (pair_bias(p, events) for p in painel.get("pairs") or []) if b]

    snap = {
        "date": today.isoformat(),
        "ed": ed,
        "generated": now.isoformat(timespec="seconds"),
        "since": since.astimezone(timezone.utc).isoformat(timespec="seconds"),
        "news": news, "news_total": total, "breaking_total": brk,
        "events": events,
        "next24": next24(cal, now),
        "pairs": pairs,
        "strength": currency_strength(pairs),
        "prices": board_snapshot(),
        "charts": news_charts(news, now),
        "sources": {"news": load("news.json").get("updated"), "painel": painel.get("updated")},
    }
    days = [d for d in days if (d["date"], d["ed"]) != (today.isoformat(), ed)]
    days.append(snap)
    order = {e[0]: i for i, e in enumerate(EDITIONS)}
    days.sort(key=lambda d: (d["date"], order.get(d["ed"], 0)), reverse=True)
    keep = sorted({d["date"] for d in days}, reverse=True)[:KEEP_DAYS]
    days = [d for d in days if d["date"] in keep]
    out = {"updated": snap["generated"], "days": days}
    js = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
    (DATA / "resumo.json").write_text(js, encoding="utf-8")
    (DATA / "resumo.js").write_text("window.TGN_RESUMO = " + js + ";\n", encoding="utf-8")
    print(f"edição {ed} {today}: {len(news)} notícias de {total}, {len(events)} eventos, {len(pairs)} pares, "
          f"{len(snap['prices'] or {})} preços, {len(snap['charts'])} gráficos")


if __name__ == "__main__":
    main()
