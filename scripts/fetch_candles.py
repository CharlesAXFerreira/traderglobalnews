#!/usr/bin/env python3
"""Calcula os dados do Painel a partir de candles gratuitos e gera data/painel.js.

Fonte dos candles: Twelve Data, plano grátis (precisa de uma chave grátis
guardada no GitHub como segredo TWELVEDATA_KEY). O plano grátis dá 800
consultas por dia, então o Painel é recalculado a cada 2 horas.
Sem a chave, ou se a fonte falhar, o script mantém o último arquivo bom.

Para cada par calcula: tamanho médio dos movimentos, radar de indicadores em
4 tempos gráficos, pressão compradora/vendedora, sessões dos últimos dias e o
mapa de volatilidade por dia da semana e horário (em UTC; o site converte).
"""
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"

PAIRS = [
    ("EURUSD", "EUR/USD", 0.0001), ("GBPUSD", "GBP/USD", 0.0001), ("USDJPY", "USD/JPY", 0.01),
    ("AUDUSD", "AUD/USD", 0.0001), ("USDCAD", "USD/CAD", 0.0001), ("USDCHF", "USD/CHF", 0.0001),
    ("NZDUSD", "NZD/USD", 0.0001), ("EURJPY", "EUR/JPY", 0.01), ("GBPJPY", "GBP/JPY", 0.01),
    ("EURGBP", "EUR/GBP", 0.0001), ("USDBRL", "USD/BRL", 0.0001), ("XAUUSD", "XAU/USD", 0.1),
]
KEY = os.environ.get("TWELVEDATA_KEY", "").strip()
EVERY_MIN = 110  # recalcula no máximo a cada ~2 horas para caber no plano grátis
CACHE = ROOT / ".cache" / "m5.json"  # candles de 5 min para o Monitor de impacto (não vai para o site)
M5 = {}
H1 = {}  # candles de 1 h de cada par, para a correlação (data/correl.js)
SESSIONS = [("Tóquio", "Asia/Tokyo", 9, 18), ("Europa", "Europe/London", 8, 17), ("EUA", "America/New_York", 8, 17)]


def chart(sym, interval, size):
    q = urllib.parse.urlencode({"symbol": sym, "interval": interval, "outputsize": size, "timezone": "UTC", "order": "ASC", "apikey": KEY})
    req = urllib.request.Request("https://api.twelvedata.com/time_series?" + q, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as r:
        j = json.loads(r.read().decode("utf-8"))
    if j.get("status") != "ok":
        raise ValueError(j.get("message", "resposta inválida")[:120])
    out = []
    for v in j.get("values", []):
        t = int(datetime.strptime(v["datetime"], "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp())
        o, h, l, c = (float(v[k]) for k in ("open", "high", "low", "close"))
        if h >= l:
            out.append((t, o, h, l, c))
    time.sleep(8.5)  # plano grátis: até 8 consultas por minuto
    return out


def resample(candles, seconds):
    out, cur = [], None
    for t, o, h, l, c in candles:
        b = t - t % seconds
        if cur and cur[0] == b:
            cur = (b, cur[1], max(cur[2], h), min(cur[3], l), c)
        else:
            if cur:
                out.append(cur)
            cur = (b, o, h, l, c)
    if cur:
        out.append(cur)
    return out


def daily(candles):
    """Dias de negociação do forex: fecham às 17h de Nova York."""
    ny = ZoneInfo("America/New_York")
    out, cur, key = [], None, None
    for t, o, h, l, c in candles:
        d = datetime.fromtimestamp(t, ny)
        k = (d.date().toordinal() + (1 if d.hour >= 17 else 0))
        if cur and key == k:
            cur = (cur[0], cur[1], max(cur[2], h), min(cur[3], l), c)
        else:
            if cur:
                out.append(cur)
            cur, key = (t, o, h, l, c), k
    if cur:
        out.append(cur)
    return out


# ---------- indicadores ----------
def ema(vals, n):
    k, e, out = 2 / (n + 1), None, []
    for v in vals:
        e = v if e is None else v * k + e * (1 - k)
        out.append(e)
    return out


def rsi(c, n=14):
    if len(c) <= n:
        return None
    g = l = 0.0
    for i in range(1, n + 1):
        d = c[i] - c[i - 1]
        g += max(d, 0); l += max(-d, 0)
    g, l = g / n, l / n
    for i in range(n + 1, len(c)):
        d = c[i] - c[i - 1]
        g = (g * (n - 1) + max(d, 0)) / n
        l = (l * (n - 1) + max(-d, 0)) / n
    return 100.0 if l == 0 else 100 - 100 / (1 + g / l)


def true_ranges(cs):
    return [cs[i][2] - cs[i][3] if i == 0 else max(cs[i][2] - cs[i][3], abs(cs[i][2] - cs[i - 1][4]), abs(cs[i][3] - cs[i - 1][4])) for i in range(len(cs))]


def wilder(vals, n):
    if len(vals) < n:
        return []
    s = sum(vals[:n]) / n
    out = [s]
    for v in vals[n:]:
        s = (s * (n - 1) + v) / n
        out.append(s)
    return out


def atr(cs, n=14):
    w = wilder(true_ranges(cs), n)
    return w[-1] if w else None


def adx(cs, n=14):
    if len(cs) < 2 * n + 2:
        return None, 0
    pdm, mdm = [], []
    for i in range(1, len(cs)):
        up, dn = cs[i][2] - cs[i - 1][2], cs[i - 1][3] - cs[i][3]
        pdm.append(up if up > dn and up > 0 else 0)
        mdm.append(dn if dn > up and dn > 0 else 0)
    tr = wilder(true_ranges(cs)[1:], n)
    p, m = wilder(pdm, n), wilder(mdm, n)
    dx, pdi, mdi = [], 0, 0
    for a, b, t in zip(p, m, tr):
        if t == 0:
            continue
        pdi, mdi = 100 * a / t, 100 * b / t
        dx.append(0 if pdi + mdi == 0 else 100 * abs(pdi - mdi) / (pdi + mdi))
    ax = wilder(dx, n)
    return (ax[-1] if ax else None), (1 if pdi > mdi else -1)


def cci(cs, n=20):
    if len(cs) < n:
        return None
    tp = [(x[2] + x[3] + x[4]) / 3 for x in cs[-n:]]
    m = sum(tp) / n
    md = sum(abs(v - m) for v in tp) / n
    return 0 if md == 0 else (tp[-1] - m) / (0.015 * md)


def macd_hist(c):
    if len(c) < 35:
        return None, None
    line = [a - b for a, b in zip(ema(c, 12), ema(c, 26))]
    sig = ema(line, 9)
    return line[-1] - sig[-1], line[-2] - sig[-2]


def willr(cs, n=14):
    if len(cs) < n:
        return None
    h, l = max(x[2] for x in cs[-n:]), min(x[3] for x in cs[-n:])
    return -50 if h == l else -100 * (h - cs[-1][4]) / (h - l)


def radar(cs, pip):
    c = [x[4] for x in cs]
    r, (a, adir), cc, (mh, mh_prev), w = rsi(c), adx(cs), cci(cs), macd_hist(c), willr(cs)
    tr = true_ranges(cs)
    at = wilder(tr, 14)
    atr_now = at[-1] if at else None
    atr_avg = (sum(at[-50:]) / len(at[-50:])) if at else None
    sig = lambda v, lo, hi: None if v is None else (1 if v >= hi else -1 if v <= lo else 0)
    return {
        "rsi": {"v": r, "s": sig(r, 40, 60)},
        "adx": {"v": a, "s": None if a is None else (adir if a >= 25 else 0)},
        "cci": {"v": cc, "s": sig(cc, -100, 100)},
        "macd": {"v": None if mh is None else mh / pip, "s": None if mh is None else (1 if mh > 0 and mh >= mh_prev else -1 if mh < 0 and mh <= mh_prev else 0)},
        "atr": {"v": None if atr_now is None else atr_now / pip, "s": None if atr_now is None else (1 if atr_now > atr_avg * 1.1 else -1 if atr_now < atr_avg * 0.9 else 0)},
        "wpr": {"v": w, "s": sig(w, -80, -20)},
    }


def avg_range(cs, pip, last):
    xs = cs[-last:]
    return None if not xs else sum(x[2] - x[3] for x in xs) / len(xs) / pip


def sessions(m5, pip, days=5):
    out = []
    for name, tz, h0, h1 in SESSIONS:
        z = ZoneInfo(tz)
        by = {}
        for t, o, h, l, c in m5:
            d = datetime.fromtimestamp(t, z)
            if d.weekday() >= 5 or not (h0 <= d.hour < h1):
                continue
            k = d.date().isoformat()
            if k in by:
                b = by[k]
                by[k] = (b[0], b[1], max(b[2], h), min(b[3], l), c)
            else:
                by[k] = (t, o, h, l, c)
        for k in sorted(by)[-days:]:
            t, o, h, l, c = by[k]
            out.append({"session": name, "date": k, "range": (h - l) / pip, "move": (c - o) / pip,
                        "start": t, "open_pos": None if h == l else round(100 * (o - l) / (h - l), 1)})
    return out


def heatmap(h1, pip):
    acc = [[[0, 0] for _ in range(24)] for _ in range(7)]
    for t, o, h, l, c in h1:
        d = datetime.fromtimestamp(t, timezone.utc)
        a = acc[d.weekday()][d.hour]
        a[0] += (h - l) / pip; a[1] += 1
    return [[round(a[0] / a[1], 1) if a[1] else None for a in row] for row in acc]


def analyse(name, sym, pip):
    m5 = chart(sym, "5min", 1500)
    M5[name] = {"pip": pip, "c": m5}
    h1 = chart(sym, "1h", 1440)
    if len(m5) < 100 or len(h1) < 200:
        raise ValueError("poucos candles")
    H1[name] = h1
    m15, h4, d1 = resample(m5, 900), resample(h1, 14400), daily(h1)
    last = h1[-1]
    d = datetime.fromtimestamp(last[0], timezone.utc)
    hm = heatmap(h1, pip)
    typical = hm[d.weekday()][d.hour]
    rng_last = (last[2] - last[3]) / pip
    recent = h1[-24:]
    up = sum(max(x[4] - x[1], 0) for x in recent)
    dn = sum(max(x[1] - x[4], 0) for x in recent)
    m5_recent = m5[-36:]
    up5 = sum(max(x[4] - x[1], 0) for x in m5_recent)
    dn5 = sum(max(x[1] - x[4], 0) for x in m5_recent)
    return {
        "pair": name, "pip": pip, "price": m5[-1][4], "time": m5[-1][0],
        "day_change_pips": (m5[-1][4] - d1[-1][1]) / pip if d1 else None,
        "ranges": {"M5": avg_range(m5, pip, 288), "H1": avg_range(h1, pip, 120), "H4": avg_range(h4, pip, 60), "D1": avg_range(d1[:-1], pip, 20)},
        "today_range": (d1[-1][2] - d1[-1][3]) / pip if d1 else None,
        "radar": {"M15": radar(m15, pip), "H1": radar(h1, pip), "H4": radar(h4, pip), "D1": radar(d1, pip)},
        "pressure": {"H24": None if up + dn == 0 else round(100 * up / (up + dn), 1), "H3": None if up5 + dn5 == 0 else round(100 * up5 / (up5 + dn5), 1)},
        "activity": {"last_hour_utc": last[0], "range": rng_last, "typical": typical, "ratio": None if not typical else round(rng_last / typical, 2)},
        "sessions": sessions(m5, pip),
        "heatmap": hm,
    }


def clean(o):
    if isinstance(o, float):
        return None if math.isnan(o) or math.isinf(o) else round(o, 5 if abs(o) < 10 else 2)
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, list):
        return [clean(v) for v in o]
    return o


def pearson(a, b):
    n = len(a)
    if n < 10:
        return None
    ma, mb = sum(a) / n, sum(b) / n
    sab = sum((x - ma) * (y - mb) for x, y in zip(a, b))
    saa = sum((x - ma) ** 2 for x in a)
    sbb = sum((y - mb) ** 2 for y in b)
    return None if saa == 0 or sbb == 0 else round(sab / math.sqrt(saa * sbb), 3)


def returns(candles):
    """Retorno log de cada candle, indexado pelo horário de abertura."""
    out = {}
    for prev, cur in zip(candles, candles[1:]):
        if prev[4] > 0 and cur[4] > 0:
            out[cur[0]] = math.log(cur[4] / prev[4])
    return out


def correlation(series):
    """Correlação de Pearson dos retornos em três janelas: 1 semana e 1 mês de
    candles de 1 h, e cerca de 3 meses de candles diários. Só entram os horários
    que existem nos dois pares."""
    names = [n for n, _, _ in PAIRS if n in series]
    out = {"pairs": names, "windows": {}}
    h1r = {n: returns(series[n]) for n in names}
    d1r = {n: returns(daily(series[n])[:-1]) for n in names}  # sem o dia em andamento
    for key, rets, size in (("1s", h1r, 120), ("1m", h1r, 480), ("3m", d1r, 70)):
        m, cnt = [], []
        for a in names:
            row, crow = [], []
            for b in names:
                if a == b:
                    row.append(1.0)
                    crow.append(None)
                    continue
                common = sorted(set(rets[a]) & set(rets[b]))[-size:]
                row.append(pearson([rets[a][t] for t in common], [rets[b][t] for t in common]))
                crow.append(len(common))
            m.append(row)
            cnt.append(crow)
        out["windows"][key] = {"m": m, "n": max((c for r in cnt for c in r if c), default=0)}
    return out


def main():
    OUT.mkdir(exist_ok=True)
    if not KEY:
        print("Sem TWELVEDATA_KEY: Painel não recalculado.")
        return
    old, prev = {}, {}
    try:
        prev = json.loads((OUT / "painel.json").read_text(encoding="utf-8"))
        old = {p["pair"]: p for p in prev.get("pairs", [])}
    except (OSError, ValueError):
        pass
    if prev.get("updated"):
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(prev["updated"])).total_seconds() / 60
        if age < EVERY_MIN:
            print(f"Painel calculado há {age:.0f} min; próxima vez depois de {EVERY_MIN} min.")
            return
    pairs, ok = [], 0
    for name, sym, pip in PAIRS:
        try:
            pairs.append(clean(analyse(name, sym, pip)))
            ok += 1
            print(f"OK   {name}")
        except Exception as e:
            print(f"ERRO {name}: {e}", file=sys.stderr)
            if name in old:
                pairs.append(old[name])
    if not pairs:
        sys.exit(1)
    data = {"updated": datetime.now(timezone.utc).isoformat(), "pairs": pairs}
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (OUT / "painel.json").write_text(js, encoding="utf-8")
    (OUT / "painel.js").write_text("window.TGN_PAINEL = " + js + ";\n", encoding="utf-8")
    print(f"{ok}/{len(PAIRS)} pares atualizados")
    if len(H1) >= 4:
        corr = correlation(H1)
        corr["updated"] = data["updated"]
        cj = json.dumps(corr, ensure_ascii=False, separators=(",", ":"))
        (OUT / "correl.json").write_text(cj, encoding="utf-8")
        (OUT / "correl.js").write_text("window.TGN_CORREL = " + cj + ";\n", encoding="utf-8")
        print(f"Correlação: {len(H1)} pares")
    if M5:
        CACHE.parent.mkdir(exist_ok=True)
        CACHE.write_text(json.dumps({"saved": data["updated"], "pairs": M5}), encoding="utf-8")


if __name__ == "__main__":
    main()
