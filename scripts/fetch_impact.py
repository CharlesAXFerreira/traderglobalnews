#!/usr/bin/env python3
"""Monitor de impacto: mede quanto cada notícia do calendário mexeu nos pares.

Não faz nenhuma consulta nova: usa os candles de 5 minutos que o
fetch_candles.py acabou de baixar (arquivo .cache/m5.json, que não vai para
o site) e os eventos de data/calendar.json. Gera data/impact.js e
data/impact.json, guardando o histórico das medições (cresce com o tempo).

Para cada evento de importância média ou alta e para cada par:
  base  = abertura do candle de 5 min da hora da divulgação
  m5    = fechamento 5 min depois, em pips, em relação à base
  m15   = fechamento 15 min depois
  m60   = fechamento 60 min depois
  hi/lo = máxima e mínima em até 60 min (em pips, em relação à base)
Nos eventos de importância alta também guardamos os candles de 30 min antes
até 90 min depois (só dos pares ligados à moeda do evento, para o arquivo
continuar leve).
"""
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
CACHE = ROOT / ".cache" / "m5.json"
STEP = 300
KEEP_DAYS = 400          # histórico das medições (dá para comparar com o ano anterior)
KEEP_CANDLES_DAYS = 45   # candles da janela do evento ficam só no último mês e meio
RELATED_EXTRA = {"ALL": ["XAUUSD", "EURUSD", "USDJPY"], "CNY": ["AUDUSD", "NZDUSD", "XAUUSD"], "BRL": ["USDBRL"], "USD": ["XAUUSD"]}


def related(cur, pairs):
    out = [p for p in pairs if cur in (p[:3], p[3:])]
    for p in RELATED_EXTRA.get(cur, []):
        if p in pairs and p not in out:
            out.append(p)
    return out


def side(cur, pair):
    """+1 se a alta do par significa a moeda do evento mais forte, -1 se mais fraca, 0 se não se aplica."""
    if pair[:3] == cur:
        return 1
    if pair[3:] == cur:
        return -1
    return 0


def measure(candles, pip, t):
    """candles: dict tempo -> (o, h, l, c). Devolve as medidas ou None se o mercado estava fechado."""
    t0 = t - t % STEP
    if t0 not in candles:
        return None
    base = candles[t0][0]
    win = [candles[x] for x in range(t0, t0 + 3600, STEP) if x in candles]
    if len(win) < 6:
        return None
    pp = lambda v: round((v - base) / pip, 1)
    at = lambda mins: candles.get(t0 + (mins - 5) * 60, (None, None, None, None))[3]
    m = {"m5": at(5), "m15": at(15), "m60": at(60)}
    out = {k: (pp(v) if v is not None else None) for k, v in m.items()}
    out["hi"] = pp(max(c[1] for c in win))
    out["lo"] = pp(min(c[2] for c in win))
    return out


def window(candles, pip, t):
    t0 = t - t % STEP
    base = candles[t0][0]
    rows = []
    for x in range(t0 - 1800, t0 + 5400, STEP):
        c = candles.get(x)
        rows.append(None if c is None else [round((v - base) / pip, 1) for v in c])
    return rows


def main():
    try:
        cal = json.loads((OUT / "calendar.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        print("Sem calendário: nada a fazer.")
        return
    try:
        old = json.loads((OUT / "impact.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        old = {}
    store = {e["id"]: e for e in old.get("events", [])}

    cache = {}
    try:
        raw = json.loads(CACHE.read_text(encoding="utf-8"))
        for name, v in raw.get("pairs", {}).items():
            cache[name] = (v["pip"], {c[0]: tuple(c[1:]) for c in v["c"]})
    except (OSError, ValueError, KeyError):
        pass
    span = {n: (min(c), max(c)) for n, (_, c) in cache.items() if c}
    pairs = list(cache) or sorted({p for e in store.values() for p in e.get("mv", {})})

    now = datetime.now(timezone.utc).timestamp()
    measured = 0
    for e in cal.get("events", []):
        if e.get("imp", 0) < 2 or e.get("allday"):
            continue
        t = datetime.fromisoformat(e["t"].replace("Z", "+00:00")).timestamp()
        rec = store.get(e["id"], {})
        # dados do evento sempre atualizados (o "atual" pode chegar depois)
        for k in ("t", "cur", "en", "pt", "imp", "f", "p", "a", "k", "ref"):
            if e.get(k) not in (None, ""):
                rec[k] = e[k]
        rec["id"] = e["id"]
        if t + 3600 <= now and not rec.get("done"):
            mv, cs = rec.get("mv", {}), rec.get("cs", {})
            complete = True
            for name, (pip, candles) in cache.items():
                lo_t, hi_t = span[name]
                if lo_t > t - 1800:
                    continue  # o evento já saiu da janela dos candles baixados
                if hi_t < t + 3600:
                    complete = False
                    continue
                r = measure(candles, pip, int(t))
                if r is None:
                    continue
                mv[name] = r
                if e.get("imp") == 3 and name in related(e["cur"], pairs):
                    cs[name] = window(candles, pip, int(t))
            if mv:
                rec["mv"] = mv
                measured += 1
            if cs:
                rec["cs"] = cs
            if complete and cache and all(span[n][1] >= t + 5400 for n in cache):
                rec["done"] = True  # janela de 90 min completa: não mede de novo
        store[e["id"]] = rec

    # força da moeda do evento: média dos pares ligados a ela, com sinal (positivo = moeda subiu)
    for rec in store.values():
        mv = rec.get("mv")
        if not mv:
            continue
        for k in ("m15", "m60"):
            vals = [side(rec["cur"], p) * v[k] for p, v in mv.items() if side(rec["cur"], p) and v.get(k) is not None]
            rec["s" + k[1:]] = round(sum(vals) / len(vals), 1) if vals else None

    cut = now - KEEP_DAYS * 86400
    cut_c = now - KEEP_CANDLES_DAYS * 86400
    events = []
    for rec in sorted(store.values(), key=lambda r: r.get("t", "")):
        t = datetime.fromisoformat(rec["t"].replace("Z", "+00:00")).timestamp()
        if t < cut:
            continue
        if t < cut_c:
            rec.pop("cs", None)
        # eventos que já passaram sem nenhuma medição não precisam ficar guardados
        if t + 86400 * 7 < now and not rec.get("mv"):
            continue
        events.append(rec)

    data = {"updated": old.get("updated"), "step": STEP, "pairs": pairs, "events": events}
    if json.dumps(data.get("events")) == json.dumps(old.get("events")) and data["pairs"] == old.get("pairs"):
        print("Monitor de impacto sem mudanças.")
        return
    data["updated"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (OUT / "impact.json").write_text(js, encoding="utf-8")
    (OUT / "impact.js").write_text("window.TGN_IMPACT = " + js + ";\n", encoding="utf-8")
    print(f"Monitor de impacto: {len(events)} eventos guardados, {measured} medidos agora.")


if __name__ == "__main__":
    main()
