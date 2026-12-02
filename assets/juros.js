/* Juros dos bancos centrais.
   Dados: data/juros.js (BIS + Focus + datas das reuniões, gerado por scripts/fetch_rates.py),
   data/calendar.js (decisões recentes e consenso da semana) e data/news.js (manchetes). */
(function () {
  const D = window.TGN_JUROS;
  const CAL = (window.TGN_CAL && window.TGN_CAL.events) || [];
  const NEWS = (window.TGN_NEWS && window.TGN_NEWS.items) || [];
  const $ = (id) => document.getElementById(id);
  const esc = TGN.esc;
  const flag = (c) => (TGN.cal ? TGN.cal.flag(c) : "");
  if (!D || !D.banks) { $("jr-agenda").innerHTML = '<p class="empty">Os dados de juros ainda não foram gerados.</p>'; return; }

  // Nome da decisão no calendário (Forex Factory) por moeda.
  const DECISION = {
    USD: /^federal funds rate$/i, EUR: /^(deposit facility rate|main refinancing rate)$/i, GBP: /^official bank rate$/i,
    JPY: /^boj policy rate$/i, CHF: /^snb policy rate$/i, CAD: /^overnight rate$/i, AUD: /^cash rate$/i, NZD: /^official cash rate$/i,
  };
  const NEWS_RE = {
    USD: /\b(fed|fomc|powell|federal reserve|fed funds)\b/i, EUR: /\b(ecb|bce|lagarde|banco central europeu)\b/i,
    GBP: /\b(boe|bank of england|banco da inglaterra)\b/i, JPY: /\b(boj|bank of japan|banco do japão|ueda)\b/i,
    CHF: /\b(snb|swiss national bank|banco nacional suíço)\b/i, CAD: /\b(boc|bank of canada|banco do canadá|macklem)\b/i,
    AUD: /\b(rba|reserve bank of australia|bullock)\b/i, NZD: /\b(rbnz|reserve bank of new zealand)\b/i,
    BRL: /\b(copom|selic|galípolo|banco central do brasil)\b/i,
  };
  const ORDER = ["USD", "EUR", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "BRL"];
  const num = (s) => { if (s == null || s === "") return null; const m = String(s).replace(",", ".").match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : null; };
  const pct = (v, d = 2) => (v == null ? "–" : TGN.nf(v, d) + "%");
  const pp = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + TGN.nf(Math.abs(v), 2);
  const DAY = 86400000;
  const dt = (s) => new Date(s + "T12:00:00Z");
  const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: TGN.tz });
  const fmtD = (s, yr) => dt(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: yr ? "numeric" : undefined, timeZone: "UTC" }).replace(/\./g, "");
  const evDay = (e) => e.t.slice(0, 10);

  function decisionEvents(b) {
    return CAL.filter((e) => e.cur === b.cur && (b.cur === "BRL" ? e.src === "bcb" && /copom/i.test(e.pt || "") : DECISION[b.cur] && DECISION[b.cur].test(e.en || "")))
      .sort((x, y) => x.t.localeCompare(y.t) || (/deposit/i.test(x.en) ? -1 : 1));
  }

  // ------------------------------------------------------------ monta o estado de cada banco
  const banks = D.banks.map((b) => {
    const hist = (b.hist || []).map(([d, v]) => [d, v]);
    let rate = hist.length ? hist[hist.length - 1][1] : null;
    const evs = decisionEvents(b);
    let lastDecision = null;
    // Decisão já saiu no calendário mas o BIS ainda não atualizou: aplica a variação.
    const seen = new Set();
    evs.forEach((e) => {
      const day = evDay(e); if (seen.has(day)) return;
      if (!e.a) return;
      seen.add(day);
      const a = num(e.a), p = num(e.p);
      lastDecision = { d: day, delta: p == null ? null : +(a - p).toFixed(3) };
      if (p == null || a === p || rate == null) return;
      const lim = new Date(dt(day).getTime() + 10 * DAY).toISOString().slice(0, 10);
      const bisHas = hist.some(([d]) => d >= day && d <= lim);
      if (bisHas || (b.asof && b.asof >= lim)) return;
      rate = +(rate + (a - p)).toFixed(4);
      hist.push([new Date(dt(day).getTime() + DAY).toISOString().slice(0, 10), rate]);
    });
    // Última mudança e ciclo de 12 meses
    let lastChange = null;
    for (let i = hist.length - 1; i > 0; i--) { if (hist[i][1] !== hist[i - 1][1]) { lastChange = { d: hist[i][0], delta: +(hist[i][1] - hist[i - 1][1]).toFixed(3) }; break; } }
    const yearAgo = new Date(Date.now() - 365 * DAY).toISOString().slice(0, 10);
    let ups = 0, downs = 0, sum = 0;
    for (let i = 1; i < hist.length; i++) if (hist[i][0] >= yearAgo) { const dlt = hist[i][1] - hist[i - 1][1]; if (dlt > 0) ups++; else if (dlt < 0) downs++; sum += dlt; }
    // Próxima reunião (pula a de hoje se o resultado já saiu)
    const decidedToday = evs.some((e) => e.a && evDay(e) === todayStr);
    const next = (b.meet || []).find((d) => d > todayStr || (d === todayStr && !decidedToday)) || null;
    const days = next ? Math.round((dt(next) - dt(todayStr)) / DAY) : null;
    // O que o mercado espera
    let exp = null;
    if (next) {
      const ev = evs.find((e) => !e.a && e.f && Math.abs(dt(evDay(e)) - dt(next)) <= 2 * DAY);
      if (ev) {
        const f = num(ev.f), p = num(ev.p);
        exp = { src: "Consenso dos analistas (calendário)", delta: p == null ? null : +(f - p).toFixed(3), level: f, raw: ev.f };
      } else if (b.focus && b.focus.path) {
        const fp = b.focus.path.find((x) => x.d === next);
        if (fp && rate != null) exp = { src: `Boletim Focus de ${fmtD(b.focus.date)} (mediana)`, delta: +(fp.v - rate).toFixed(3), level: fp.v };
      }
    }
    const news = NEWS.filter((n) => NEWS_RE[b.cur] && NEWS_RE[b.cur].test(n.title)).slice(0, 3);
    return { ...b, rname: b.rate, hist, rate, lastChange, lastDecision, ups, downs, sum, next, days, exp, news };
  }).sort((x, y) => ORDER.indexOf(x.cur) - ORDER.indexOf(y.cur));
  const byCur = Object.fromEntries(banks.map((b) => [b.cur, b]));

  const rateTxt = (b, v = b.rate) => (v == null ? "–" : b.range ? `${TGN.nf(v - 0.125)}–${TGN.nf(v + 0.125)}%` : pct(v));
  function moveTag(delta) {
    if (delta == null) return '<span class="tag-flat">sem dado</span>';
    if (Math.abs(delta) < 0.001) return '<span class="tag-flat">manutenção</span>';
    return delta > 0 ? `<span class="tag-up">alta de ${TGN.nf(delta)} p.p.</span>` : `<span class="tag-down">corte de ${TGN.nf(-delta)} p.p.</span>`;
  }
  const daysTxt = (n) => (n == null ? "" : n === 0 ? "hoje" : n === 1 ? "amanhã" : `em ${n} dias`);

  // ------------------------------------------------------------ agenda
  const agenda = banks.filter((b) => b.next).sort((x, y) => x.next.localeCompare(y.next));
  $("jr-agenda").innerHTML = agenda.map((b) => `
    <button class="jr-ag${b.days <= 7 ? " soon" : ""}" data-cur="${b.cur}" type="button">
      <div class="top">${flag(b.cur)} ${esc(b.short)}</div>
      <div class="when">${fmtD(b.next, true)}</div>
      <div class="days">${daysTxt(b.days)}</div>
      <div class="exp">${b.exp ? "Espera: " + (b.exp.delta == null ? esc(b.exp.raw) : moveTag(b.exp.delta)) : "Taxa atual " + rateTxt(b)}</div>
    </button>`).join("") || '<p class="empty">Sem reuniões cadastradas.</p>';
  $("jr-agenda").addEventListener("click", (ev) => {
    const btn = ev.target.closest(".jr-ag"); if (!btn) return;
    const card = document.getElementById("jr-" + btn.dataset.cur); if (!card) return;
    card.scrollIntoView({ behavior: "smooth", block: "start" });
    card.classList.remove("flash"); void card.offsetWidth; card.classList.add("flash");
  });

  // ------------------------------------------------------------ cartões
  function spark(b) {
    const pts = b.hist.filter(([d]) => d >= new Date(Date.now() - 3 * 365 * DAY).toISOString().slice(0, 10));
    const start = b.hist.filter(([d]) => d < (pts[0] || [todayStr])[0]).pop();
    const ser = (start ? [[new Date(Date.now() - 3 * 365 * DAY).toISOString().slice(0, 10), start[1]]] : []).concat(pts, [[todayStr, b.rate]]);
    if (ser.length < 2) return "";
    const t0 = dt(ser[0][0]).getTime(), t1 = dt(todayStr).getTime();
    const vs = ser.map((p) => p[1]); let lo = Math.min(...vs), hi = Math.max(...vs); if (hi - lo < 0.5) { hi += 0.25; lo -= 0.25; }
    const X = (d) => ((dt(d).getTime() - t0) / (t1 - t0 || 1)) * 300, Y = (v) => 34 - ((v - lo) / (hi - lo)) * 30;
    let path = `M${X(ser[0][0]).toFixed(1)},${Y(ser[0][1]).toFixed(1)}`;
    for (let i = 1; i < ser.length; i++) path += `H${X(ser[i][0]).toFixed(1)}V${Y(ser[i][1]).toFixed(1)}`;
    return `<svg class="jr-spark" viewBox="0 0 300 38" preserveAspectRatio="none" aria-label="Taxa nos últimos 3 anos"><path d="${path}" style="stroke:var(--s-${b.cur})" vector-effect="non-scaling-stroke"/></svg>`;
  }
  function cycle(b) {
    if (!b.ups && !b.downs) return "Sem mudança em 12 meses";
    const parts = [];
    if (b.ups) parts.push(`${b.ups} alta${b.ups > 1 ? "s" : ""}`);
    if (b.downs) parts.push(`${b.downs} corte${b.downs > 1 ? "s" : ""}`);
    return `${parts.join(" e ")} em 12 meses (${pp(b.sum)} p.p.)`;
  }
  function expBox(b) {
    if (!b.next) return "";
    let body;
    if (b.exp) {
      const lvl = b.exp.delta != null && b.rate != null ? ` para ${rateTxt(b, b.rate + b.exp.delta)}` : "";
      body = `${b.exp.delta == null ? esc(b.exp.raw) : moveTag(b.exp.delta)}${b.exp.delta ? lvl : ""}<small>${esc(b.exp.src)}</small>`;
    } else {
      body = `Consenso ainda não publicado<small>A projeção dos analistas aparece aqui na semana da reunião.</small>`;
    }
    let path = "";
    if (b.focus && b.focus.path) {
      const fut = b.focus.path.filter((x) => x.d && x.d >= todayStr).slice(0, 6);
      if (fut.length) path = `<div class="jr-path" aria-label="Selic esperada nas próximas reuniões">${fut.map((x) => `<span>${fmtD(x.d).replace(/ de /, " ")}${x.d.slice(0, 4) !== todayStr.slice(0, 4) ? "/" + x.d.slice(2, 4) : ""}: <b>${TGN.nf(x.v)}%</b></span>`).join("")}</div>`;
    }
    return `<div class="jr-exp"><small>O que o mercado espera na próxima reunião</small>${body}${path}</div>`;
  }
  $("jr-cards").innerHTML = banks.map((b) => `
    <article class="jr-card" id="jr-${b.cur}">
      <header>${flag(b.cur)}<b>${esc(b.bank)}</b><a href="${TGN.safeUrl(b.url)}" target="_blank" rel="noopener">Site oficial</a></header>
      <div class="jr-rate"><span class="v">${rateTxt(b)}</span><span class="lbl">${esc(b.rname)} · ${b.cur}</span></div>
      ${spark(b)}
      <div class="jr-meta">
        <div><small>Próxima decisão</small><b>${b.next ? fmtD(b.next, true) : "a definir"}</b>${b.next ? ` <small>${daysTxt(b.days)}</small>` : ""}</div>
        <div><small>Última mudança</small>${b.lastChange ? `<b class="${b.lastChange.delta > 0 ? "up" : "down"}">${pp(b.lastChange.delta)} p.p.</b> <small>${fmtD(b.lastChange.d, true)}</small>` : "<b>–</b>"}</div>
        <div style="grid-column:1/-1"><small>Ciclo</small><b>${cycle(b)}</b>${b.lastDecision && (!b.lastChange || b.lastDecision.d > b.lastChange.d) && b.lastDecision.delta === 0 ? ` <small>Manteve na última reunião (${fmtD(b.lastDecision.d)}).</small>` : ""}</div>
      </div>
      ${expBox(b)}
      ${b.news.length ? `<ul class="jr-news">${b.news.map((n) => `<li><a href="${TGN.safeUrl(n.link)}" target="_blank" rel="noopener">${esc(n.title)}</a> <small>${esc(n.source)} · ${TGN.ago(n.date)}</small></li>`).join("")}</ul>` : ""}
    </article>`).join("");

  // ------------------------------------------------------------ diferencial por par
  const PAIRS = ["EUR/USD", "GBP/USD", "USD/JPY", "USD/CHF", "USD/CAD", "AUD/USD", "NZD/USD", "EUR/JPY", "GBP/JPY", "AUD/JPY", "EUR/GBP", "AUD/NZD", "USD/BRL", "EUR/BRL"];
  const gaps = PAIRS.map((p) => { const [a, q] = p.split("/"); const A = byCur[a], Q = byCur[q]; return { p, a: A, q: Q, g: A && Q && A.rate != null && Q.rate != null ? A.rate - Q.rate : null }; }).filter((x) => x.g != null);
  const gmax = Math.max(1, ...gaps.filter((x) => !/BRL/.test(x.p)).map((x) => Math.abs(x.g)));
  $("jr-diff").innerHTML = `<thead><tr><th>Par</th><th class="r">Base</th><th class="r">Cotada</th><th class="r">Diferença</th><th><span class="sr">Gráfico</span></th></tr></thead><tbody>${gaps.map((x) => {
    const w = Math.min(100, Math.round((Math.abs(x.g) / gmax) * 100));
    const nxt = [x.a, x.q].filter((b) => b.next).sort((m, n) => m.next.localeCompare(n.next))[0];
    return `<tr><td><b>${x.p}</b>${nxt ? `<br><small class="muted">${esc(nxt.short)} ${fmtD(nxt.next)}</small>` : ""}</td><td class="r">${pct(x.a.rate)}</td><td class="r">${pct(x.q.rate)}</td><td class="r"><b class="${x.g > 0 ? "up" : x.g < 0 ? "down" : ""}">${pp(x.g)} p.p.</b></td>
      <td><div class="jr-gap" aria-hidden="true"><span>${x.g < 0 ? `<i class="n" style="width:${w}%"></i>` : ""}</span><span>${x.g > 0 ? `<i class="p" style="width:${w}%"></i>` : ""}</span></div></td></tr>`;
  }).join("")}</tbody>`;

  // ------------------------------------------------------------ gráfico do histórico
  const sel = new Set(TGN.store.get("tgnJurosSel", ["USD", "EUR", "GBP", "JPY"]).filter((c) => byCur[c]));
  if (!sel.size) sel.add("USD");
  let range = TGN.store.get("tgnJurosRange", "3a");
  const RANGES = [["1a", 1], ["3a", 3], ["tudo", 0]];
  $("jr-range").innerHTML = RANGES.map(([k]) => `<button type="button" data-r="${k}" aria-pressed="${k === range}">${k === "tudo" ? "Desde 2022" : k.replace("a", " ano" + (k === "1a" ? "" : "s"))}</button>`).join("");
  $("jr-range").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; range = b.dataset.r; TGN.store.set("tgnJurosRange", range); $("jr-range").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); });
  function pick() {
    $("jr-pick").innerHTML = banks.map((b) => `<button type="button" class="jr-pick-b${b.cur === "BRL" ? " brl" : ""}" data-cur="${b.cur}" aria-pressed="${sel.has(b.cur)}" style="--c:var(--s-${b.cur})"><i></i>${b.cur}</button>`).join("");
  }
  $("jr-pick").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const c = b.dataset.cur;
    if (sel.has(c)) { if (sel.size > 1) sel.delete(c); } else sel.add(c);
    TGN.store.set("tgnJurosSel", [...sel]); pick(); draw();
  });

  const box = $("jr-chart");
  function draw() {
    const W = Math.max(300, box.clientWidth || 600), H = Math.round(Math.min(340, Math.max(230, W * 0.55)));
    const L = 36, R = 52, T = 10, B = 24;
    const years = (RANGES.find((r) => r[0] === range) || RANGES[1])[1];
    const first = banks.reduce((m, b) => (b.hist[0] && b.hist[0][0] < m ? b.hist[0][0] : m), todayStr);
    const startStr = years ? new Date(Date.now() - years * 365 * DAY).toISOString().slice(0, 10) : first;
    const t0 = dt(startStr).getTime(), t1 = dt(todayStr).getTime();
    const series = banks.filter((b) => sel.has(b.cur)).map((b) => {
      const before = b.hist.filter(([d]) => d <= startStr).pop();
      const pts = (before ? [[startStr, before[1]]] : []).concat(b.hist.filter(([d]) => d > startStr && d <= todayStr));
      if (pts.length) pts.push([todayStr, b.rate]);
      return { b, pts };
    }).filter((s) => s.pts.length);
    const all = series.flatMap((s) => s.pts.map((p) => p[1]));
    let lo = Math.min(0, ...all), hi = Math.max(1, ...all);
    const step = hi - lo > 8 ? 2 : hi - lo > 3 ? 1 : 0.5;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const X = (d) => L + ((dt(d).getTime() - t0) / (t1 - t0 || 1)) * (W - L - R);
    const Y = (v) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
    let g = '<g class="grid axis">';
    for (let v = lo; v <= hi + 1e-9; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${TGN.nf(v, step < 1 ? 1 : 0)}%</text>`;
    const y0 = new Date(t0).getUTCFullYear(), y1 = new Date(t1).getUTCFullYear();
    for (let y = y0; y <= y1; y++) {
      const ds = years === 1 ? [`${y}-01-01`, `${y}-04-01`, `${y}-07-01`, `${y}-10-01`] : [`${y}-01-01`];
      ds.forEach((d) => { if (d >= startStr && d <= todayStr) { const x = X(d); g += `<text x="${x}" y="${H - 6}" text-anchor="middle">${years === 1 ? fmtD(d).replace(/^\d+ (de )?/, "") + (d.endsWith("01-01") ? "/" + String(y).slice(2) : "") : y}</text>`; } });
    }
    g += "</g>";
    if (lo < 0) g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    let lines = "", ends = [];
    series.forEach(({ b, pts }) => {
      let d = `M${X(pts[0][0]).toFixed(1)},${Y(pts[0][1]).toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) d += `H${X(pts[i][0]).toFixed(1)}V${Y(pts[i][1]).toFixed(1)}`;
      lines += `<path class="ln" d="${d}" style="stroke:var(--s-${b.cur})"${b.cur === "BRL" ? ' stroke-dasharray="6 4"' : ""}/>`;
      ends.push({ cur: b.cur, y: Y(b.rate) });
    });
    // rótulos no fim da linha sem sobrepor
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
    const endTxt = series.length <= 5 ? `<g class="end">${ends.map((e) => `<text x="${W - R + 6}" y="${e.y + 4}">${e.cur}</text>`).join("")}</g>` : "";
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Histórico das taxas de juros">${g}${lines}${endTxt}<g class="hov"></g><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/></svg><div class="jr-tip" hidden></div>`;
    const svg = box.querySelector("svg"), hov = svg.querySelector(".hov"), tip = box.querySelector(".jr-tip");
    const valAt = (pts, d) => { let v = null; for (const p of pts) { if (p[0] <= d) v = p[1]; else break; } return v; };
    function move(ev) {
      const r = svg.getBoundingClientRect();
      const px = ((ev.clientX - r.left) / r.width) * W;
      if (px < L || px > W - R) { hide(); return; }
      const t = t0 + ((px - L) / (W - L - R)) * (t1 - t0);
      const d = new Date(t).toISOString().slice(0, 10);
      const rows = series.map(({ b, pts }) => ({ b, v: valAt(pts, d) })).filter((x) => x.v != null).sort((a, c) => c.v - a.v);
      hov.innerHTML = `<line class="hair" x1="${px}" x2="${px}" y1="${T}" y2="${H - B}"/>` + rows.map((x) => `<circle class="dot" cx="${px}" cy="${Y(x.v)}" r="4.5" style="fill:var(--s-${x.b.cur})"/>`).join("");
      tip.innerHTML = `<div class="d">${fmtD(d, true)}</div>` + rows.map((x) => `<div class="r"><span><i style="--c:var(--s-${x.b.cur})"></i>${x.b.cur}</span><b>${rateTxt(x.b, x.v)}</b></div>`).join("");
      tip.hidden = false;
      const bx = box.getBoundingClientRect();
      const left = ev.clientX - bx.left; const tw = tip.offsetWidth;
      tip.style.left = (left + 14 + tw > bx.width ? left - tw - 14 : left + 14) + "px";
      tip.style.top = Math.max(0, ev.clientY - bx.top - tip.offsetHeight / 2) + "px";
    }
    function hide() { hov.innerHTML = ""; tip.hidden = true; }
    svg.addEventListener("pointermove", move);
    svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", hide);
  }
  pick(); draw();
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(draw, 150); });

  // ------------------------------------------------------------ fontes
  const asof = banks.map((b) => b.asof).filter(Boolean).sort().pop();
  $("jr-src").innerHTML = `Fontes: taxas do BIS (Banco de Compensações Internacionais)${asof ? `, dados até ${fmtD(asof, true)}` : ""}, corrigidas pelas decisões que já saíram no calendário econômico; consenso das reuniões da semana pelo calendário; expectativa da Selic pelo Boletim Focus do Banco Central; datas das reuniões nos calendários oficiais. A taxa do Fed é mostrada como faixa e a do BCE é a taxa de depósito. Não é recomendação de investimento.`;
})();
