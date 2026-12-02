/* Sessões do mercado ao vivo: relógios, contagem regressiva, sobreposições e horários de maior volume. */
(function () {
  const { esc, nf } = TGN;
  const P = window.TGN_PAINEL || { pairs: [] };
  const H = 3600e3, D = 864e5;

  const SES = [
    { key: "syd", name: "Sydney", tz: "Australia/Sydney", open: 7, close: 16, data: null,
      pairs: ["AUD/USD", "NZD/USD", "AUD/JPY"],
      note: "Abre a semana. Movimento calmo, com dados da Austrália e da Nova Zelândia." },
    { key: "tyo", name: "Tóquio", tz: "Asia/Tokyo", open: 9, close: 18, data: "Tóquio",
      pairs: ["USD/JPY", "EUR/JPY", "AUD/JPY"],
      note: "Iene em foco, com dados do Japão e da China. A faixa da madrugada vira referência para o resto do dia." },
    { key: "lon", name: "Londres", tz: "Europe/London", open: 8, close: 17, data: "Europa",
      pairs: ["EUR/USD", "GBP/USD", "EUR/GBP", "USD/CHF"],
      note: "Maior centro de câmbio do mundo, com cerca de um terço do volume. É comum romper a faixa da Ásia logo na abertura." },
    { key: "nyc", name: "Nova York", tz: "America/New_York", open: 8, close: 17, data: "EUA",
      pairs: ["EUR/USD", "USD/JPY", "USD/CAD", "Ouro"],
      note: "Dados americanos às 8h30 de Nova York e estoques de petróleo. A liquidez cai depois que Londres fecha." },
  ];
  const OVERLAPS = [
    ["syd", "tyo", "Sydney e Tóquio", "Ásia completa. Bom para iene e dólar australiano, mas ainda com pouco volume."],
    ["tyo", "lon", "Tóquio e Londres", "Uma hora curta em que a Europa chega e a Ásia sai. Costuma ter os primeiros rompimentos do dia."],
    ["lon", "nyc", "Londres e Nova York", "O período mais forte do dia, com mais da metade do volume. Saem os dados americanos."],
  ];
  const PHASES = {
    closed: ["Mercado fechado", "Fim de semana. O forex reabre domingo às 17h de Nova York, com a abertura de Sydney."],
    gap: ["Intervalo entre sessões", "Nova York fechou e a Ásia ainda não abriu. Spreads abertos e volume mínimo."],
    asia: ["Sessão asiática", "Movimentos menores. Iene, dólar australiano e neozelandês costumam ser os mais ativos."],
    london_open: ["Abertura de Londres", "Europa entra com volume enquanto a Ásia fecha. É comum o preço romper a faixa da madrugada."],
    europe: ["Sessão europeia", "Boa liquidez em euro, libra e franco suíço."],
    overlap: ["Londres e Nova York juntas", "Horário de maior liquidez e volatilidade do dia. Onde saem os dados americanos."],
    ny: ["Tarde de Nova York", "A Europa fechou e a liquidez vai caindo até o fechamento às 17h de Nova York."],
  };
  const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const WD_PT = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

  /* ---------- relógio de mercado ---------- */
  const fmtCache = {};
  const fmt = (tz, o) => fmtCache[tz + JSON.stringify(o)] || (fmtCache[tz + JSON.stringify(o)] = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, ...o }));
  const hm = (d) => fmt(TGN.tz, { hour: "2-digit", minute: "2-digit" }).format(d);
  const clock = (tz, d) => fmt(tz, { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(d);
  const nyClosed = (d) => { const p = TGN.parts("America/New_York", d); return p.wd === "Sat" || (p.wd === "Fri" && p.h >= 17) || (p.wd === "Sun" && p.h < 17); };
  const dayStart = (ref) => TGN.atLocal(TGN.tz, ref, 0);

  // Janelas [início, fim] de cada sessão em torno de "now", já cortadas pelo fim de semana do forex.
  function windows(s, now) {
    const out = [];
    for (let k = -2; k <= 9; k++) {
      const ref = new Date(now.getTime() + k * D);
      let o = TGN.atLocal(s.tz, ref, s.open), c = TGN.atLocal(s.tz, ref, s.close);
      if (["Sat", "Sun"].includes(TGN.parts(s.tz, o).wd)) continue;
      const cEnd = new Date(c.getTime() - 60e3);
      if (nyClosed(o) && nyClosed(cEnd)) continue;
      if (nyClosed(o)) o = TGN.atLocal("America/New_York", o, 17);
      if (nyClosed(cEnd)) c = TGN.atLocal("America/New_York", cEnd, 17);
      if (!out.some((w) => w[0].getTime() === o.getTime())) out.push([o, c]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  }
  let W = {};
  function status(s, now) {
    const ws = W[s.key];
    const cur = ws.find((w) => w[0] <= now && now < w[1]);
    const nxt = ws.find((w) => w[0] > now);
    return { open: !!cur, cur, nxt };
  }
  function phaseOf(now) {
    if (nyClosed(now)) return "closed";
    const o = Object.fromEntries(SES.map((s) => [s.key, status(s, now).open]));
    if (o.lon && o.nyc) return "overlap";
    if (o.lon && (o.tyo || o.syd)) return "london_open";
    if (o.lon) return "europe";
    if (o.nyc) return "ny";
    if (o.tyo || o.syd) return "asia";
    return "gap";
  }
  function nextEvent(now) {
    const ev = [];
    SES.forEach((s) => W[s.key].forEach(([o, c]) => ev.push({ t: o, txt: `abre ${s.name}`, s }, { t: c, txt: `fecha ${s.name}`, s })));
    return ev.filter((e) => e.t > now).sort((a, b) => a.t - b.t)[0];
  }
  const hms = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400);
    return (d ? d + "d " : "") + [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0")).join(":");
  };
  const dur = (ms) => {
    const m = Math.max(0, Math.ceil(ms / 60000)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d) return `${d}d ${h % 24}h`;
    return h ? `${h}h ${String(m % 60).padStart(2, "0")}min` : `${m}min`;
  };

  /* ---------- volume estimado (tamanho médio do candle de 1 h, por dia da semana e hora UTC) ---------- */
  const PAIRS = P.pairs.filter((p) => Array.isArray(p.heatmap) && p.heatmap.length === 7);
  const fmtPair = (p) => (p === "avg" ? "média dos pares" : p === "XAUUSD" ? "Ouro" : p.slice(0, 3) + "/" + p.slice(3));
  function normalized(p) {
    const wk = p.heatmap.slice(0, 5).flat().filter((v) => v != null);
    const mean = wk.reduce((a, b) => a + b, 0) / (wk.length || 1);
    return p.heatmap.map((row) => row.map((v) => (v == null || !mean ? null : v / mean)));
  }
  const NORM = Object.fromEntries(PAIRS.map((p) => [p.pair, normalized(p)]));
  const AVG_SET = PAIRS.filter((p) => p.pair !== "USDBRL").map((p) => p.pair);
  NORM.avg = AVG_SET.length ? Array.from({ length: 7 }, (_, w) => Array.from({ length: 24 }, (_, h) => {
    const xs = AVG_SET.map((k) => NORM[k][w][h]).filter((v) => v != null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  })) : null;
  let pair = TGN.store.get("tgnSesPair", "avg");
  if (!NORM[pair]) pair = "avg";
  const volAt = (t) => {
    const m = NORM[pair];
    if (!m) return null;
    const d = new Date(t);
    return m[(d.getUTCDay() + 6) % 7][d.getUTCHours()];
  };
  const openAt = (t) => (nyClosed(new Date(t)) ? [] : SES.filter((s) => W[s.key].some((w) => w[0] <= t && t < w[1])));

  /* ---------- desenho ---------- */
  const $ = (id) => document.getElementById(id);
  let refDay, rendered = 0;

  function chooseDay(now) {
    // No fim de semana mostra a segunda-feira seguinte.
    if (!nyClosed(now)) return dayStart(now);
    for (let k = 0; k < 4; k++) {
      const ref = new Date(now.getTime() + k * D);
      if (TGN.parts(TGN.tz, ref).wd === "Mon") return dayStart(ref);
    }
    return dayStart(now);
  }

  function renderStatic(now) {
    W = Object.fromEntries(SES.map((s) => [s.key, windows(s, now)]));
    refDay = chooseDay(now);
    const isToday = refDay.getTime() === dayStart(now).getTime();
    const wdName = WD_PT[WD.indexOf(TGN.parts(TGN.tz, new Date(refDay.getTime() + 12 * H)).wd)];
    $("ss-day-title").textContent = isToday ? "O dia de hoje, hora a hora" : `Próximo dia de mercado: ${wdName}-feira`.replace("sábado-feira", "sábado").replace("domingo-feira", "domingo");
    renderTimeline(now);
    renderBest();
    renderOverlaps(now);
    renderWeek(now);
    rendered = now.getTime();
  }

  function renderTimeline(now) {
    const t0 = refDay.getTime(), t1 = t0 + 24 * H;
    const pct = (t) => ((Math.min(Math.max(t, t0), t1) - t0) / (t1 - t0)) * 100;
    const bars = (list, cls, label) => list.filter(([o, c]) => c > t0 && o < t1)
      .map(([o, c], i) => `<span class="ss-bar ${cls}" style="left:${pct(o)}%;width:${pct(c) - pct(o)}%" title="${esc(label)}: ${hm(o)} às ${hm(c)}">${i === 0 ? `<em>${hm(o)}–${hm(c)}</em>` : ""}</span>`).join("");
    const rows = SES.map((s) => `<div class="ss-row"><b class="ss-lbl"><i class="ss-dot ${s.key}"></i>${s.name}</b><div class="ss-lane">${bars(W[s.key], s.key, s.name)}</div></div>`).join("");
    const ov = OVERLAPS.map(([a, b, name]) => {
      const list = [];
      W[a].forEach((x) => W[b].forEach((y) => { const o = Math.max(x[0], y[0]), c = Math.min(x[1], y[1]); if (c > o) list.push([new Date(o), new Date(c)]); }));
      return bars(list, "ov " + (a === "lon" ? "hot" : ""), name);
    }).join("");
    const vols = Array.from({ length: 24 }, (_, h) => { const t = t0 + h * H + 30 * 60e3; return { h, t, v: openAt(t).length ? volAt(t) : null }; });
    const vmax = Math.max(1.6, ...vols.map((x) => x.v || 0));
    const volRow = NORM[pair] ? `<div class="ss-row ss-volrow"><b class="ss-lbl">Volume</b><div class="ss-lane ss-vols">${vols.map((x) => {
      const hgt = x.v == null ? 0 : Math.max(4, (x.v / vmax) * 100);
      const lvl = x.v == null ? "off" : x.v >= 1.3 ? "hi" : x.v >= 0.8 ? "mid" : "lo";
      const tip = x.v == null ? `${hm(new Date(x.t - 30 * 60e3))}: mercado fechado` : `${hm(new Date(x.t - 30 * 60e3))}: ${nf(x.v * 100, 0)}% da média`;
      return `<span class="ss-v ${lvl}" title="${tip}"><i style="height:${hgt}%"></i></span>`;
    }).join("")}<span class="ss-avgline" style="bottom:${(1 / vmax) * 100}%" title="Média"></span></div></div>` : "";
    const hours = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => `<i style="left:${(h / 24) * 100}%">${String(h).padStart(2, "0")}h</i>`).join("");
    const nowLine = now.getTime() >= t0 && now.getTime() < t1 ? `<div class="ss-nowwrap"><div class="ss-nowline" id="ss-nowline" style="left:${pct(now.getTime())}%"><span>agora</span></div></div>` : "";
    $("ss-timeline").innerHTML = `<div class="ss-tl">${rows}<div class="ss-row"><b class="ss-lbl">Juntas</b><div class="ss-lane">${ov}</div></div>${volRow}
      <div class="ss-row"><b class="ss-lbl"></b><div class="ss-lane ss-hours">${hours}</div></div>${nowLine}</div>`;
    $("ss-vol-note").textContent = NORM[pair]
      ? `Barras de volume: tamanho médio do candle de 1 hora de ${fmtPair(pair)} neste dia da semana, comparado com a média da semana. A linha tracejada é a média.`
      : "Os dados de volume ainda não foram carregados. As faixas das sessões continuam valendo.";
  }

  function hourLabel(t) { return `${hm(new Date(t))}–${hm(new Date(t + H))}`; }
  function renderBest() {
    const el = $("ss-best");
    if (!NORM[pair]) { el.innerHTML = `<p class="empty">Sem dados de volume no momento.</p>`; return; }
    const t0 = refDay.getTime();
    const hrs = Array.from({ length: 24 }, (_, h) => { const t = t0 + h * H; const mid = t + 30 * 60e3; const o = openAt(mid); return { t, v: o.length ? volAt(mid) : null, o }; }).filter((x) => x.v != null);
    const top = [...hrs].sort((a, b) => b.v - a.v).slice(0, 5);
    const low = [...hrs].sort((a, b) => a.v - b.v).slice(0, 3);
    const mx = top[0] ? top[0].v : 1;
    const li = (x, cls) => `<li class="${cls}"><span class="ss-bh">${hourLabel(x.t)}</span><span class="ss-bbar"><i style="width:${(x.v / mx) * 100}%"></i></span><b>${nf(x.v * 100, 0)}%</b><span class="small muted ss-bses">${x.o.map((s) => s.name).join(" + ")}</span></li>`;
    el.innerHTML = `<p class="small muted" style="margin:0 0 8px">Em ${esc(fmtPair(pair))}, comparado com a média da semana.</p><ol class="ss-blist">${top.map((x) => li(x, "")).join("")}</ol>
      <h3 class="ss-h3">Horários mais fracos</h3><ol class="ss-blist weak">${low.map((x) => li(x, "weak")).join("")}</ol>`;
  }

  function renderOverlaps(now) {
    $("ss-overlaps").innerHTML = `<ul class="ss-ov">${OVERLAPS.map(([a, b, name, txt]) => {
      const A = SES.find((s) => s.key === a), B = SES.find((s) => s.key === b);
      let win = null;
      W[a].forEach((x) => W[b].forEach((y) => { const o = Math.max(x[0], y[0]), c = Math.min(x[1], y[1]); if (c > o && c > now && (!win || o < win[0])) win = [o, c]; }));
      const live = win && win[0] <= now;
      const when = !win ? "" : live ? `<span class="pill on">Agora</span> até ${hm(new Date(win[1]))}` : `${hm(new Date(win[0]))} às ${hm(new Date(win[1]))} <span class="small muted">· começa em ${dur(win[0] - now)}</span>`;
      return `<li class="${live ? "live" : ""}"><div class="ss-ovhead"><span><i class="ss-dot ${A.key}"></i><i class="ss-dot ${B.key}"></i><b>${name}</b></span><span>${when}</span></div><p>${txt}</p></li>`;
    }).join("")}</ul>`;
  }

  function renderWeek(now) {
    const el = $("ss-week");
    if (!NORM[pair]) { el.innerHTML = `<p class="empty">Sem dados de volume no momento.</p>`; return; }
    const todayWd = WD.indexOf(TGN.parts(TGN.tz, now).wd);
    const monday = dayStart(new Date(dayStart(now).getTime() - todayWd * D + 12 * H));
    const rows = [0, 1, 2, 3, 4].map((w) => {
      const base = TGN.atLocal(TGN.tz, new Date(monday.getTime() + w * D + 12 * H), 0).getTime();
      const cells = Array.from({ length: 24 }, (_, h) => { const mid = base + h * H + 30 * 60e3; return openAt(mid).length ? volAt(mid) : null; });
      const xs = cells.filter((v) => v != null);
      const avg = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
      const best = cells.reduce((bi, v, i) => (v != null && (bi < 0 || v > cells[bi]) ? i : bi), -1);
      return { w, cells, avg, best, base };
    });
    const mx = Math.max(...rows.flatMap((r) => r.cells.filter((v) => v != null)), 1);
    el.innerHTML = `<div class="ss-wk"><div class="ss-wkrow ss-wkhead"><b></b><div class="ss-wkcells">${Array.from({ length: 24 }, (_, h) => `<i>${h % 3 === 0 ? String(h).padStart(2, "0") : ""}</i>`).join("")}</div><span>média</span><span>pico</span></div>
      ${rows.map((r) => `<div class="ss-wkrow${r.w === todayWd ? " today" : ""}"><b>${WD_PT[r.w]}</b><div class="ss-wkcells">${r.cells.map((v, h) => `<i class="${v == null ? "off" : ""}" style="${v == null ? "" : `--a:${(0.12 + 0.88 * (v / mx)).toFixed(2)}`}" title="${WD_PT[r.w]} ${String(h).padStart(2, "0")}h: ${v == null ? "fechado" : nf(v * 100, 0) + "% da média"}"></i>`).join("")}</div>
        <span>${r.avg == null ? "–" : nf(r.avg * 100, 0) + "%"}</span><span>${r.best < 0 ? "–" : String(r.best).padStart(2, "0") + "h"}</span></div>`).join("")}</div>`;
  }

  function renderPairSelect() {
    const sel = $("ss-pair");
    if (!PAIRS.length) { sel.closest("label").hidden = true; return; }
    sel.innerHTML = [`<option value="avg">Média dos pares</option>`, ...PAIRS.map((p) => `<option value="${p.pair}">${fmtPair(p.pair)}</option>`)].join("");
    sel.value = pair;
    sel.addEventListener("change", () => { pair = sel.value; TGN.store.set("tgnSesPair", pair); renderStatic(new Date()); tick(); });
  }

  function sessionRange(s) {
    if (!s.data || pair === "avg") return null;
    const p = P.pairs.find((x) => x.pair === pair);
    const xs = (p && p.sessions || []).filter((x) => x.session === s.data);
    return xs.length ? xs.reduce((a, b) => a + b.range, 0) / xs.length : null;
  }

  function renderCards(now) {
    $("ss-cards").innerHTML = SES.map((s) => {
      const st = status(s, now);
      const win = st.cur || st.nxt;
      const soon = !st.open && st.nxt && st.nxt[0] - now < H;
      const prog = st.open ? (now - st.cur[0]) / (st.cur[1] - st.cur[0]) : 0;
      const rng = sessionRange(s);
      return `<article class="ss-card ${s.key}${st.open ? " open" : ""}">
        <header><h3 class="hl">${s.name}</h3><span class="pill${st.open ? " on" : soon ? " soon" : ""}">${st.open ? "Aberta" : soon ? "Abre em breve" : "Fechada"}</span></header>
        <div class="ss-clock" data-tz="${s.tz}">${clock(s.tz, now)}</div>
        <p class="small muted ss-local">hora local · ${s.open}h às ${s.close}h</p>
        <div class="ss-prog"><i style="width:${(prog * 100).toFixed(1)}%"></i></div>
        <p class="ss-cd" data-k="${s.key}">${st.open ? `Fecha em <b>${dur(st.cur[1] - now)}</b>` : st.nxt ? `Abre em <b>${dur(st.nxt[0] - now)}</b>` : ""}</p>
        <p class="small ss-yours">${win ? `No seu horário: <b>${hm(win[0])}</b> às <b>${hm(win[1])}</b>` : ""}</p>
        <p class="small ss-note">${s.note}</p>
        <p class="small ss-pairs">${s.pairs.map((x) => `<span>${x}</span>`).join("")}</p>
        ${rng != null ? `<p class="small muted">${fmtPair(pair)} anda em média <b>${nf(rng, 1)} pips</b> nesta sessão.</p>` : ""}
      </article>`;
    }).join("");
  }

  function renderNow(now) {
    const ph = phaseOf(now);
    const [title, txt] = PHASES[ph];
    const nx = nextEvent(now);
    const open = SES.filter((s) => status(s, now).open);
    const curVol = !nyClosed(now) && NORM[pair] ? volAt(now.getTime()) : null;
    $("ss-now").innerHTML = `<div class="ss-now-main"><p class="ss-kicker"><span class="ss-pulse${ph === "closed" ? " off" : ""}"></span>${ph === "closed" ? "Fechado agora" : "Ao vivo"} · ${esc(TGN.tzName())} ${hm(now)}</p>
        <h2 class="hl">${title}</h2><p>${txt}</p>
        <p class="ss-open">${open.length ? open.map((s) => `<span class="ss-chip ${s.key}">${s.name}</span>`).join("") : `<span class="muted">Nenhuma sessão aberta</span>`}</p></div>
      <div class="ss-now-side">${nx ? `<p class="small muted">Próximo: ${esc(nx.txt)} às ${hm(nx.t)}</p><div class="ss-count" id="ss-count">${hms(nx.t - now)}</div>` : ""}
        ${curVol != null ? `<p class="small">Volume nesta hora: <b class="${curVol >= 1.3 ? "up" : curVol < 0.8 ? "down" : ""}">${nf(curVol * 100, 0)}%</b> da média</p>` : ""}</div>`;
  }

  let lastMin = -1, lastPhase = "", nextT = 0;
  function tick() {
    const now = new Date();
    if (now - rendered > 10 * 60e3 || now.getTime() >= nextT) renderStatic(now);
    const nx = nextEvent(now);
    const min = Math.floor(now.getTime() / 60e3);
    if (min !== lastMin || phaseOf(now) !== lastPhase || (nx && nx.t.getTime() !== nextT)) {
      lastMin = min; lastPhase = phaseOf(now); nextT = nx ? nx.t.getTime() : Infinity;
      renderNow(now); renderCards(now); renderOverlaps(now);
      const nl = $("ss-nowline");
      if (nl) { const t0 = refDay.getTime(); nl.style.left = `${((now - t0) / (24 * H)) * 100}%`; }
      if (refDay.getTime() !== chooseDay(now).getTime()) renderStatic(now);
    }
    document.querySelectorAll(".ss-clock").forEach((el) => { el.textContent = clock(el.dataset.tz, now); });
    const c = $("ss-count");
    if (c && nx) c.textContent = hms(nx.t - now);
  }

  $("ss-tzname").textContent = "de " + TGN.tzName();
  renderPairSelect();
  renderStatic(new Date());
  tick();
  setInterval(tick, 1000);
})();
