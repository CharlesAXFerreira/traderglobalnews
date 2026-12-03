#!/usr/bin/env python3
"""Alertas no Telegram: notícia forte, agenda de impacto alto e sinais do Scanner.

Roda a cada 2 minutos dentro do robô ao vivo (.github/workflows/noticias-ao-vivo.yml).
O alertas-telegram.yml ficou só com o botão Run workflow, para testar.
Precisa de dois segredos do repositório:
  TELEGRAM_TOKEN    token do robô (o BotFather entrega)
  TELEGRAM_CHAT_ID  número da conversa, grupo ou canal que recebe os avisos
Sem eles o script só avisa no log e sai sem erro.

O que vira alerta (cada tipo liga e desliga em scripts/alertas.json):
  1. Manchete urgente (FinancialJuice, InvestingLive) com palavra forte
     (banco central, guerra, ataque, tarifa...).
  2. Notícia de impacto alto do calendário do site: aviso X min antes e o
     resultado (atual x previsão x anterior) quando ele sai.
  3. Scanner de tendência: mesma leitura do scanner.html (15 sinais do
     TradingView em 15 min, 1 h e 4 h). Avisa quando um mercado entra em
     "Entrada a favor" com o gatilho do 15 min armado, ou em "Exaustão".

O que já foi enviado fica em .cache/alertas-estado.json, guardado entre as
execuções pelo cache do GitHub Actions (não gera commit no site). Na primeira
execução, ou se o cache sumir, o script só anota o que já existe e manda uma
mensagem "alertas ligados", sem despejar avisos antigos.

Teste local sem enviar nada:  python3 scripts/telegram_alerts.py --seco
"""
import json
import math
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
CFG = json.loads((ROOT / "scripts" / "alertas.json").read_text(encoding="utf-8"))
STATE = ROOT / ".cache" / "alertas-estado.json"
SITE = "https://www.traderglobalnews.com.br"
BRT = timezone(timedelta(hours=-3))
DRY = "--seco" in sys.argv
NOW = datetime.now(timezone.utc)
UA = "Mozilla/5.0 (compatible; TraderGlobalNewsBot/1.0; +https://www.traderglobalnews.com.br)"

FLAG = {"USD": "🇺🇸", "EUR": "🇪🇺", "GBP": "🇬🇧", "JPY": "🇯🇵", "CHF": "🇨🇭", "AUD": "🇦🇺", "CAD": "🇨🇦",
        "NZD": "🇳🇿", "CNY": "🇨🇳", "BRL": "🇧🇷", "ALL": "🌐"}


def esc(s):
    return str(s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def hhmm(dt):
    return dt.astimezone(BRT).strftime("%H:%M")


def parse_t(s):
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None


# ------------------------------------------------------------------ Telegram
def send(text):
    if DRY:
        print("---- [seco] mensagem:\n" + text + "\n")
        return True
    token, chat = os.environ.get("TELEGRAM_TOKEN", "").strip(), os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    body = urllib.parse.urlencode({"chat_id": chat, "text": text, "parse_mode": "HTML", "disable_web_page_preview": "true"}).encode()
    for i in range(3):
        try:
            req = urllib.request.Request(f"https://api.telegram.org/bot{token}/sendMessage", data=body)
            with urllib.request.urlopen(req, timeout=20) as r:
                return json.load(r).get("ok", False)
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "replace")[:200]
            if e.code == 429:  # limite do Telegram: espera o que ele pedir
                wait = (json.loads(msg).get("parameters") or {}).get("retry_after", 5) if msg.startswith("{") else 5
                time.sleep(min(30, wait))
                continue
            print(f"Telegram recusou ({e.code}): {msg}", file=sys.stderr)
            return False
        except Exception as e:
            print(f"Falha ao enviar: {e}", file=sys.stderr)
            time.sleep(3)
    return False


def quiet_now():
    q = CFG.get("silencio") or []
    if len(q) != 2:
        return False
    h, a, b = NOW.astimezone(BRT).hour, int(q[0]), int(q[1])
    return (a <= h < b) if a < b else (h >= a or h < b)


# ------------------------------------------------------------------ 1. notícias fortes
def _kw_re(words):
    parts = [re.escape(w.strip().lower()) for w in words if w.strip()]
    return re.compile(r"(?<![\w$])(" + "|".join(parts) + r")(s|'s|’s)?(?!\w)", re.I) if parts else None


def headlines():
    """Manchetes urgentes direto dos feeds (mais fresco); se falhar, usa data/breaking.js.
    Dentro do robô ao vivo (live_news.py) usa as manchetes que ele acabou de ler, sem ler os feeds de novo."""
    items = []
    live = ROOT / ".cache" / "live-breaking.json"
    try:
        if live.exists() and time.time() - live.stat().st_mtime < 600:
            items = json.loads(live.read_text(encoding="utf-8")).get("items", [])
    except Exception as e:
        print(f"Não deu para ler {live.name}: {e}", file=sys.stderr)
    if items:
        return items
    try:
        import fetch_news
        for feed in fetch_news.FEEDS:
            if feed.get("breaking"):
                try:
                    items += fetch_news.fetch(feed)
                except Exception as e:
                    print(f"Feed {feed['name']} falhou: {e}", file=sys.stderr)
    except Exception as e:
        print(f"Não deu para ler os feeds: {e}", file=sys.stderr)
    if not items:
        p = ROOT / "data" / "breaking.js"
        if p.exists():
            raw = p.read_text(encoding="utf-8")
            items = json.loads(raw[raw.index("{"): raw.rindex("}") + 1]).get("items", [])
    return items


def news_alerts(S, first):
    seen = S.setdefault("news", {})
    hit, skip = _kw_re(CFG.get("palavras", [])), [w.lower() for w in CFG.get("ignorar", [])]
    out = []
    for it in headlines():
        title = (it.get("title") or "").strip()
        key = re.sub(r"\W+", "", title.lower())[:90]
        if not key or key in seen:
            continue
        seen[key] = NOW.isoformat()
        d = parse_t(it.get("date") or "")
        if first or not CFG.get("noticias_fortes", True) or (d and NOW - d > timedelta(minutes=45)):
            continue
        low = title.lower()
        if any(w in low for w in skip) or not hit or not hit.search(title):
            continue
        tr = "https://translate.google.com/?sl=auto&tl=pt&op=translate&text=" + urllib.parse.quote(title)
        out.append(f"🔴 <b>Notícia forte</b>{' · ' + hhmm(d) if d else ''}\n{esc(title)}\n"
                   f"<a href=\"{esc(it.get('link', ''))}\">{esc(it.get('source', 'fonte'))}</a>"
                   + (f" · <a href=\"{esc(tr)}\">traduzir</a>" if it.get("lang") == "en" else ""))
    out = out[: int(CFG.get("max_noticias_por_ciclo", 4))]
    # guarda só os últimos 3 dias para o arquivo não crescer sem fim
    lim = (NOW - timedelta(days=3)).isoformat()
    S["news"] = {k: v for k, v in seen.items() if v >= lim}
    return out


# ------------------------------------------------------------------ 2. agenda
def calendar_alerts(S, first):
    p = ROOT / "data" / "calendar.json"
    if not p.exists():
        return []
    ev = json.loads(p.read_text(encoding="utf-8")).get("events", [])
    pre, res = S.setdefault("cal_pre", {}), S.setdefault("cal_res", {})
    curs = set(CFG.get("agenda_moedas") or FLAG.keys())
    ahead = int(CFG.get("agenda_minutos_antes", 15))
    out = []
    for e in ev:
        if e.get("imp") != 3 or e.get("cur") not in curs:
            continue
        t = parse_t(e.get("t", ""))
        if not t:
            continue
        eid, name, cur = e.get("id") or (e.get("k", "") + "|" + e["t"]), e.get("pt") or e.get("en") or "?", e.get("cur")
        mins = (t - NOW).total_seconds() / 60
        if 0 < mins <= ahead and eid not in pre:
            pre[eid] = NOW.isoformat()
            if not first and CFG.get("agenda_aviso", True):
                nums = " · ".join(x for x in [f"previsão {e['f']}" if e.get("f") else "", f"anterior {e['p']}" if e.get("p") else ""] if x)
                out.append(f"⏰ <b>Em {max(1, round(mins))} min ({hhmm(t)})</b> · impacto alto\n{FLAG.get(cur, '')} {cur} · {esc(name)}"
                           + (f"\n{esc(nums)}" if nums else "") + "\nCuidado com spread e slippage na saída do número.")
        if e.get("a") and eid not in res and NOW - t < timedelta(hours=3):
            res[eid] = NOW.isoformat()
            if not first and CFG.get("agenda_resultado", True):
                out.append(f"📊 <b>Saiu: {FLAG.get(cur, '')} {cur} · {esc(name)}</b>\n"
                           f"Atual <b>{esc(e['a'])}</b>" + (f" · previsão {esc(e['f'])}" if e.get("f") else "")
                           + (f" · anterior {esc(e['p'])}" if e.get("p") else "")
                           + f"\n<a href=\"{SITE}/impacto.html\">Ver o impacto nos pares</a>")
    lim = (NOW - timedelta(days=8)).isoformat()
    S["cal_pre"] = {k: v for k, v in pre.items() if v >= lim}
    S["cal_res"] = {k: v for k, v in res.items() if v >= lim}
    return out


# ------------------------------------------------------------------ 3. scanner (mesma lógica de assets/scanner.js)
MARKETS = [  # ticker, nome, moedas da agenda
    ("FX:EURUSD", "EUR/USD", "EUR USD"), ("FX:GBPUSD", "GBP/USD", "GBP USD"), ("FX:USDJPY", "USD/JPY", "USD JPY"),
    ("FX:USDCHF", "USD/CHF", "USD CHF"), ("FX:AUDUSD", "AUD/USD", "AUD USD"), ("FX:USDCAD", "USD/CAD", "USD CAD"),
    ("FX:NZDUSD", "NZD/USD", "NZD USD"), ("FX:EURJPY", "EUR/JPY", "EUR JPY"), ("FX:GBPJPY", "GBP/JPY", "GBP JPY"),
    ("FX_IDC:USDBRL", "Dólar/Real", "USD BRL"), ("OANDA:XAUUSD", "Ouro", "USD"), ("TVC:SILVER", "Prata", "USD"),
    ("FX:USOIL", "Petróleo WTI", "USD"), ("FX:UKOIL", "Petróleo Brent", "USD"), ("SP:SPX", "S&P 500", "USD"),
    ("NASDAQ:NDX", "Nasdaq 100", "USD"), ("OANDA:US30USD", "Dow Jones", "USD"), ("OANDA:DE30EUR", "DAX", "EUR"),
    ("BMFBOVESPA:IBOV", "Ibovespa", "BRL"), ("BINANCE:BTCUSDT", "Bitcoin", "USD"), ("BINANCE:ETHUSDT", "Ethereum", "USD"),
    ("BINANCE:SOLUSDT", "Solana", "USD"),
]
TF = [("240", "4 h"), ("60", "1 h"), ("15", "15 min")]
BEAR = ["ShootingStar", "Engulfing.Bearish", "EveningStar", "Doji.Gravestone", "HangingMan", "3BlackCrows"]
BULL = ["Hammer", "Engulfing.Bullish", "MorningStar", "Doji.Dragonfly", "InvertedHammer", "3WhiteSoldiers"]
CANDLE = {"ShootingStar": "estrela cadente", "Engulfing.Bearish": "engolfo de baixa", "EveningStar": "estrela da tarde",
          "Doji.Gravestone": "doji lápide", "HangingMan": "enforcado", "3BlackCrows": "três corvos", "Hammer": "martelo",
          "Engulfing.Bullish": "engolfo de alta", "MorningStar": "estrela da manhã", "Doji.Dragonfly": "doji libélula",
          "InvertedHammer": "martelo invertido", "3WhiteSoldiers": "três soldados"}
COLS = ["close", "change", "high", "low", "ADR", "update_mode", "volume", "relative_volume_intraday|5", "RSI[1]|60",
        "Stoch.K|15", "Stoch.D|15", "AO|15", "AO[1]|15"]
for _tf, _ in TF:
    COLS += [k + "|" + _tf for k in ["ADX", "ADX+DI", "ADX-DI", "EMA20", "EMA50", "MACD.macd", "MACD.signal", "RSI",
                                     "Recommend.All", "BB.upper", "BB.lower", "ATR"]]
COLS += ["Candle." + k + "|15" for k in BEAR + BULL]
NAN = float("nan")


def scan(tickers):
    body = json.dumps({"symbols": {"tickers": tickers}, "columns": COLS}).encode()
    req = urllib.request.Request("https://scanner.tradingview.com/global/scan", data=body,
                                 headers={"Content-Type": "text/plain", "User-Agent": UA,
                                          "Origin": "https://www.tradingview.com", "Referer": "https://www.tradingview.com/"})
    with urllib.request.urlopen(req, timeout=25) as r:
        j = json.load(r)
    return {x["s"]: dict(zip(COLS, x["d"])) for x in j.get("data") or []}


def num(q, k):
    v = q.get(k)
    try:
        return NAN if v is None else float(v)
    except (TypeError, ValueError):
        return NAN


def fin(x):
    return isinstance(x, float) and math.isfinite(x)


def read_tf(q, tf):
    g = lambda k: num(q, k + "|" + tf)
    c, adx, e20, e50, rec = num(q, "close"), g("ADX"), g("EMA20"), g("EMA50"), g("Recommend.All")
    if not (fin(adx) and fin(e20) and fin(e50)):
        return {"ok": False, "d": 0, "sc": 0, "v": [0] * 5, "adx": NAN}
    v = [1 if g("ADX+DI") > g("ADX-DI") else -1, 1 if e20 > e50 else -1, 1 if c > e20 else -1,
         1 if g("MACD.macd") > g("MACD.signal") else -1, 1 if rec > 0.1 else -1 if rec < -0.1 else 0]
    sc = sum(v)
    return {"ok": True, "d": 1 if sc >= 3 else -1 if sc <= -3 else 0, "sc": sc, "v": v, "adx": adx}


def read_adr(q):
    adr, hi, lo, c = num(q, "ADR"), num(q, "high"), num(q, "low"), num(q, "close")
    if not (adr > 0) or not fin(hi) or not fin(lo) or hi < lo:
        return None
    top, bot = lo + adr, hi - adr
    return {"used": (hi - lo) / adr * 100, "broke": 1 if c > top else -1 if c < bot else 0,
            "rp": (c - lo) / (hi - lo) if hi > lo else 0.5}


def tired_signs(q, D):
    S, up, c, a = [], D > 0, num(q, "close"), read_adr(q)
    r, rp, k, d = num(q, "RSI|60"), num(q, "RSI[1]|60"), num(q, "Stoch.K|15"), num(q, "Stoch.D|15")
    ao, aop, bu, bl = num(q, "AO|15"), num(q, "AO[1]|15"), num(q, "BB.upper|60"), num(q, "BB.lower|60")
    if (r >= 70 and r < rp) if up else (r <= 30 and r > rp):
        S.append("RSI 1 h virando")
    if (d >= 80 and k < d) if up else (d <= 20 and k > d):
        S.append("estocástico 15 min cruzou")
    if bu > bl and (c >= bu if up else c <= bl):
        S.append("fora da Bollinger 1 h")
    if fin(ao) and fin(aop) and ((ao > 0 and ao < aop) if up else (ao < 0 and ao > aop)):
        S.append("momento perdendo força")
    cd = next((x for x in (BEAR if up else BULL) if fin(num(q, "Candle." + x + "|15")) and num(q, "Candle." + x + "|15") != 0), None)
    if cd:
        S.append("candle de " + CANDLE[cd])
    if a and a["used"] >= 100 and (a["rp"] >= 0.8 if up else a["rp"] <= 0.2):
        S.append("ADR do dia completo")
    return S


def read(q):
    T = {tf: read_tf(q, tf) for tf, _ in TF}
    t4, t1, t15, c, a = T["240"], T["60"], T["15"], num(q, "close"), read_adr(q)
    atr, e20 = num(q, "ATR|60"), num(q, "EMA20|60")
    z = (c - e20) / atr if atr > 0 and fin(e20) else None
    conflict = t4["d"] and t1["d"] and t4["d"] != t1["d"]
    D = t4["d"] if not conflict and t4["d"] and t1["d"] == t4["d"] else 0
    r = {"D": D, "net": t4["sc"] + t1["sc"] + t15["sc"], "z": z, "a": a, "adx": t1["adx"], "armed": False,
         "tired": tired_signs(q, D) if D else []}
    if not D:
        r["k"] = "range"
        return r
    late = (z is not None and z * D >= 2) or (a and a["broke"] == D) or \
           (a and a["used"] >= 100 and (a["rp"] >= 0.8 if D > 0 else a["rp"] <= 0.2))
    if len(r["tired"]) >= 3:
        r["k"] = "exh"
    elif late:
        r["k"] = "late"
    elif z is not None and -0.7 <= z * D <= 0.9:
        r["k"] = "entry"
        r["armed"] = (num(q, "MACD.macd|15") - num(q, "MACD.signal|15")) * D > 0 and (c - num(q, "EMA20|15")) * D > 0
    else:
        r["k"] = "wait"
    return r


def digits(p):
    return 1 if p >= 1000 else 2 if p >= 100 else 3 if p >= 10 else 4 if p >= 1 else 5


def strong_news_near(curs):
    p = ROOT / "data" / "calendar.json"
    if not p.exists():
        return None
    for e in json.loads(p.read_text(encoding="utf-8")).get("events", []):
        t = parse_t(e.get("t", ""))
        if e.get("imp") == 3 and t and (e.get("cur") in curs or e.get("cur") == "ALL") and -10 < (t - NOW).total_seconds() / 60 <= 45:
            return e
    return None


def scanner_alerts(S, first):
    if not (CFG.get("scanner_entrada", True) or CFG.get("scanner_exaustao", True)):
        return []
    want = set(CFG.get("scanner_mercados") or [])
    mk = [m for m in MARKETS if not want or m[1] in want]
    try:
        data = scan([m[0] for m in mk])
    except Exception as e:
        print(f"Scanner do TradingView não respondeu: {e}", file=sys.stderr)
        return []
    prev, last = S.setdefault("scan", {}), S.setdefault("scan_sent", {})
    gap = timedelta(minutes=int(CFG.get("scanner_espera_min", 60)))
    out = []
    for tk, nm, curs in mk:
        q = data.get(tk)
        if not q:
            continue
        r = read(q)
        state = r["k"] + ("+" if r["armed"] else "")
        old = prev.get(tk)
        prev[tk] = state
        if first or old is None or old == state:
            continue
        lado = "alta" if r["D"] > 0 else "baixa"
        msg = None
        if r["k"] == "entry" and r["armed"] and old != "entry+" and CFG.get("scanner_entrada", True):
            acao = "🟢 COMPRA" if r["D"] > 0 else "🔴 VENDA"
            msg = (f"🎯 <b>{esc(nm)}: entrada a favor</b> · {acao}\n"
                   f"Tendência de {lado} no 4 h e no 1 h, preço na média de 1 h e o 15 min já voltou a favor.")
        elif r["k"] == "exh" and not old.startswith("exh") and CFG.get("scanner_exaustao", True):
            msg = (f"⚠️ <b>{esc(nm)}: exaustão</b> da {lado}\n"
                   f"Sinais de cansaço: {esc(', '.join(r['tired']))}. Hora de proteger lucro, não de abrir a favor.")
        if not msg:
            continue
        sent = parse_t(last.get(tk, "")) if last.get(tk) else None
        if sent and NOW - sent < gap:
            continue
        last[tk] = NOW.isoformat()
        c = num(q, "close")
        info = [f"Preço {c:.{digits(c)}f}", f"força {r['net']:+d} de 15"]
        if fin(r["adx"]):
            info.append(f"ADX 1 h {r['adx']:.0f}")
        if r["a"]:
            info.append(f"ADR {r['a']['used']:.0f}% usado")
        msg += "\n" + " · ".join(info)
        e = strong_news_near(curs.split())
        if e:
            msg += f"\n❗ Notícia forte por perto: {FLAG.get(e.get('cur'), '')} {esc(e.get('pt') or e.get('en') or '')} às {hhmm(parse_t(e['t']))}"
        msg += f"\n<a href=\"{SITE}/scanner.html\">Abrir o Scanner</a> · não é recomendação de investimento"
        out.append(msg)
    return out


# ------------------------------------------------------------------ principal
def main():
    if not DRY and not (os.environ.get("TELEGRAM_TOKEN") and os.environ.get("TELEGRAM_CHAT_ID")):
        print("Segredos TELEGRAM_TOKEN e TELEGRAM_CHAT_ID não configurados: nada a enviar.")
        return
    try:
        S = json.loads(STATE.read_text(encoding="utf-8"))
    except Exception:
        S = {}
    first = not S.get("since")
    msgs = news_alerts(S, first) + calendar_alerts(S, first) + scanner_alerts(S, first)
    if first:
        S["since"] = NOW.isoformat()
        welcome = send("✅ <b>Alertas do TraderGlobalNews ligados</b>\nVocê vai receber aqui: notícias fortes, avisos da agenda de impacto alto "
             "(antes e quando o número sai) e sinais do Scanner (entrada a favor e exaustão).\n"
             f"<a href=\"{SITE}\">traderglobalnews.com.br</a>")
        if not welcome:
            S.pop("since", None)
    elif quiet_now():
        print(f"Horário de silêncio: {len(msgs)} aviso(s) não enviados.")
        msgs = []
    ok = sum(1 for m in msgs if send(m))
    print(f"{ok} de {len(msgs)} alerta(s) enviados{' (primeira execução: só anotei o que já existe)' if first else ''}.")
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(S, ensure_ascii=False), encoding="utf-8")
    if first and not welcome:
        sys.exit("Não consegui mandar a mensagem de teste. Confira o TELEGRAM_TOKEN e o TELEGRAM_CHAT_ID "
                 "(e se você já mandou /start para o robô).")


if __name__ == "__main__":
    main()
