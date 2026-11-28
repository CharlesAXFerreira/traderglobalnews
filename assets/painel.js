/* Painel do trader: tempo real no navegador + dados calculados pelo robô (data/painel.js). */
(function () {
  const { esc, nf } = TGN;
  const P = window.TGN_PAINEL || { pairs: [] };
  const byPair = Object.fromEntries(P.pairs.map((p) => [p.pair, p]));
  const fmtPair = (p) => (p === "XAUUSD" ? "Ouro" : p.slice(0, 3) + "/" + p.slice(3));
  let pair = TGN.store.get("tgnPair", "EURUSD");
  if (!byPair[pair] && P.pairs.length) pair = P.pairs[0].pair;

  /* ---------- relógio e fases do mercado ---------- */
  const PHASES = {
    closed: ["Mercado fechado", "Fim de semana. O forex volta domingo no fim da tarde, horário de Brasília."],
    gap: ["Intervalo entre sessões", "Nova York fechou e a Ásia ainda não abriu. Spreads costumam abrir e o volume é mínimo."],
    asia: ["Sessão asiática", "Movimentos menores. Iene, dólar australiano e neozelandês costumam ser os mais ativos."],
    london_open: ["Abertura de Londres", "Europa entra com volume enquanto Tóquio fecha. É comum o preço romper a faixa da madrugada."],
    europe: ["Sessão europeia", "Boa liquidez em euro, libra e franco suíço."],
    overlap: ["Londres e Nova York juntas", "Horário de maior liquidez e volatilidade do dia. Onde saem os dados americanos."],
    ny: ["Tarde de Nova York", "Europa fechou e a liquidez vai caindo até o fechamento às 17h de Nova York."],
  };
  function phaseOf(ss) {
    const o = Object.fromEntries(ss.map((s) => [s.name, s.isOpen]));
    if (TGN.closedNow) return "closed";
    if (o["Londres"] && o["Nova York"]) return "overlap";
    if (o["Londres"] && (o["Tóquio"] || o["Sydney"])) return "london_open";
    if (o["Londres"]) return "europe";
    if (o["Nova York"]) return "ny";
    if (o["Tóquio"] || o["Sydney"]) return "asia";
    return "gap";
  }
  function nextChange(now) {
    const cands = [];
    for (const dd of [0, 1, 2, 3]) {
      const ref = new Date(now.getTime() + dd * 864e5);
      TGN.sessions(ref).forEach((s) => cands.push({ t: s.openAt, txt: `abre ${s.name}` }, { t: s.closeAt, txt: `fecha ${s.name}` }));
    }
    return cands.filter((c) => c.t > now).sort((a, b) => a.t - b.t)[0];
  }
  const dur = (ms) => {
    const m = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(m / 60);
    return h ? `${h}h ${String(m % 60).padStart(2, "0")}min` : `${m}min`;
  };
  const clockParts = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((x) => String(x).padStart(2, "0"));
  };

  const EXCHANGES = [
    ["B3", "São Paulo", "America/Sao_Paulo", [10, 0], [17, 55]],
    ["NYSE", "Nova York", "America/New_York", [9, 30], [16, 0]],
    ["LSE", "Londres", "Europe/London", [8, 0], [16, 30]],
    ["Xetra", "Frankfurt", "Europe/Berlin", [9, 0], [17, 30]],
    ["JPX", "Tóquio", "Asia/Tokyo", [9, 0], [15, 30]],
    ["HKEX", "Hong Kong", "Asia/Hong_Kong", [9, 30], [16, 0]],
    ["SSE", "Xangai", "Asia/Shanghai", [9, 30], [15, 0]],
    ["ASX", "Sydney", "Australia/Sydney", [10, 0], [16, 0]],
  ];
  const at = (tz, ref, [h, m]) => new Date(TGN.atLocal(tz, ref, h).getTime() + m * 60000);
  function exchangeState(ex, now) {
    const [, , tz, o, c] = ex;
    for (let d = 0; d < 8; d++) {
      const ref = new Date(now.getTime() + d * 864e5);
      const wd = TGN.parts(tz, ref).wd;
      if (wd === "Sat" || wd === "Sun") continue;
      const open = at(tz, ref, o), close = at(tz, ref, c);
      if (now < open) return { open: false, t: open };
      if (now < close) return { open: true, t: close };
    }
    return { open: false, t: null };
  }

  function tick() {
    const now = new Date();
    const ss = TGN.sessions(now);
    const ny = TGN.parts("America/New_York", now);
    TGN.closedNow = ny.wd === "Sat" || (ny.wd === "Fri" && ny.h >= 17) || (ny.wd === "Sun" && ny.h < 17);
    const ph = phaseOf(ss);
    const nx = TGN.closedNow ? null : nextChange(now);
    let target = nx && nx.t, label = nx && nx.txt;
    if (TGN.closedNow) {
      const sun = new Date(now.getTime() + ((7 - ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(ny.wd)) % 7) * 864e5);
      target = TGN.atLocal("America/New_York", sun, 17); label = "abre o mercado";
    }
    const [h, m, s] = clockParts(target - now);
    document.getElementById("phase").innerHTML = `
      <div class="phase-name hl">${PHASES[ph][0]}</div>
      <p class="muted small" style="margin:6px 0 14px">${PHASES[ph][1]}</p>
      <div class="count" aria-label="Tempo até ${esc(label)}"><span>${h}</span><i>:</i><span>${m}</span><i>:</i><span>${s}</span></div>
      <div class="small muted">até ${esc(label)}, às ${TGN.brtTime(target)}${TGN.closedNow ? "" : ""}</div>`;
    document.getElementById("exch").innerHTML = EXCHANGES.map((ex) => {
      const st = exchangeState(ex, now);
      return `<tr><td><b>${ex[0]}</b> <span class="muted">${ex[1]}</span></td>
        <td class="r"><span class="pill ${st.open ? "on" : ""}">${st.open ? "Aberta" : "Fechada"}</span></td>
        <td class="r small muted">${st.t ? (st.open ? "fecha em " : "abre em ") + dur(st.t - now) : ""}</td></tr>`;
    }).join("");
  }

  /* ---------- blocos com dados do robô ---------- */
  function gauge(val, max, labels, title) {
    const v = Math.max(0, Math.min(max, val ?? 0));
    const a = Math.PI * (1 - v / max);
    const x = 100 + 78 * Math.cos(a), y = 100 - 78 * Math.sin(a);
    const arc = (from, to, cls) => {
      const a1 = Math.PI * (1 - from), a2 = Math.PI * (1 - to);
      return `<path class="${cls}" d="M${100 + 86 * Math.cos(a1)} ${100 - 86 * Math.sin(a1)} A86 86 0 0 1 ${100 + 86 * Math.cos(a2)} ${100 - 86 * Math.sin(a2)}"/>`;
    };
    return `<svg class="gauge" viewBox="0 -18 200 134" role="img" aria-label="${esc(title)}">
      ${arc(0, 0.333, "g1")}${arc(0.333, 0.666, "g2")}${arc(0.666, 1, "g3")}
      <line x1="100" y1="100" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="needle"/><circle cx="100" cy="100" r="6" class="hub"/>
      <text x="14" y="114">${labels[0]}</text><text x="100" y="-6" text-anchor="middle">${labels[1]}</text><text x="186" y="114" text-anchor="end">${labels[2]}</text></svg>`;
  }

  function renderPair() {
    const p = byPair[pair];
    document.querySelectorAll("#pairs .chip").forEach((c) => c.setAttribute("aria-pressed", c.dataset.p === pair));
    document.querySelectorAll(".pair-name").forEach((e) => (e.textContent = fmtPair(pair)));
    if (!p) {
      document.querySelectorAll(".needs-data").forEach((e) => (e.innerHTML = '<p class="empty">Os dados aparecem depois da próxima atualização automática (até 30 minutos).</p>'));
      return;
    }
    const dec = p.pip >= 0.01 ? (p.pip >= 0.1 ? 2 : 3) : 5;
    document.getElementById("pair-head").innerHTML = `<span class="hl" style="font-size:30px">${fmtPair(pair)}</span>
      <span style="font-size:22px;font-weight:700">${nf(p.price, dec)}</span>
      ${p.day_change_pips != null ? `<span class="${p.day_change_pips >= 0 ? "up" : "down"}">${p.day_change_pips >= 0 ? "▲" : "▼"} ${nf(Math.abs(p.day_change_pips), 1)} pips hoje</span>` : ""}
      <span class="small muted">dados de ${TGN.brtTime(new Date(p.time * 1000))}</span>`;

    // Volatilidade agora
    const act = p.activity || {};
    document.getElementById("vol").innerHTML = gauge(act.ratio, 2, ["Calmo", "Normal", "Agitado"], "Volatilidade da última hora") +
      `<div class="gauge-read"><b>${act.ratio != null ? nf(act.ratio * 100, 0) + "%" : "–"}</b> do normal</div>
       <p class="small muted center">A última hora andou ${nf(act.range, 1)} pips. O normal para esse dia e horário é ${nf(act.typical, 1)} pips.</p>`;

    // Movimento médio
    const r = p.ranges || {};
    const maxR = Math.max(...Object.values(r).filter((x) => x != null), 1);
    const tf = { M5: "5 minutos", H1: "1 hora", H4: "4 horas", D1: "Dia" };
    const todayPct = r.D1 ? (100 * p.today_range) / r.D1 : null;
    document.getElementById("ranges").innerHTML = Object.entries(tf).map(([k, n]) =>
      `<div class="rbar"><span>${n}</span><div class="bar"><i style="width:${(100 * (r[k] || 0)) / maxR}%"></i></div><b>${nf(r[k], 1)}</b></div>`).join("") +
      `<p class="small" style="margin:12px 0 0">Hoje já andou <b>${nf(p.today_range, 1)} pips</b>${todayPct != null ? `, ${nf(todayPct, 0)}% da média diária.` : "."}</p>`;

    // Pressão
    const pr = p.pressure || {};
    const pbar = (v, lbl) => v == null ? "" : `<div class="press"><div class="press-lbl"><span class="up">Compradores ${nf(v, 0)}%</span><span class="muted small">${lbl}</span><span class="down">${nf(100 - v, 0)}% Vendedores</span></div>
      <div class="press-bar"><i class="up-bg" style="width:${v}%"></i><i class="down-bg" style="width:${100 - v}%"></i></div></div>`;
    document.getElementById("press").innerHTML = gauge(pr.H3 != null ? pr.H3 / 50 : null, 2, ["Venda", "Equilíbrio", "Compra"], "Pressão das últimas 3 horas") +
      pbar(pr.H3, "últimas 3 horas") + pbar(pr.H24, "últimas 24 horas") +
      `<p class="small muted">Soma dos corpos dos candles de alta contra os de baixa. Não mostra volume real.</p>`;

    // Radar
    const IND = [["rsi", "RSI", 1], ["adx", "ADX", 1], ["cci", "CCI", 0], ["macd", "MACD", 1], ["atr", "ATR", 1], ["wpr", "Williams %R", 0]];
    const TFS = ["M15", "H1", "H4", "D1"];
    const word = (k, s) => k === "atr" ? (s > 0 ? "Expandindo" : s < 0 ? "Contraindo" : "Normal") : k === "adx" && s === 0 ? "Sem tendência" : s > 0 ? "Alta" : s < 0 ? "Baixa" : "Neutro";
    let score = 0, n = 0;
    const rows = IND.map(([k, name, d]) => `<tr><th scope="row">${name}</th>${TFS.map((t) => {
      const c = ((p.radar || {})[t] || {})[k] || {};
      if (k !== "atr" && c.s != null) { score += c.s; n++; }
      const cls = c.s == null ? "" : k === "atr" ? (c.s > 0 ? "rd-hot" : c.s < 0 ? "rd-cool" : "") : c.s > 0 ? "rd-up" : c.s < 0 ? "rd-down" : "";
      return `<td class="${cls}" title="${name} ${t}: ${c.v == null ? "–" : nf(c.v, d)}"><b>${c.v == null ? "–" : nf(c.v, d)}</b><small>${c.s == null ? "" : word(k, c.s)}</small></td>`;
    }).join("")}</tr>`).join("");
    const bias = n ? score / n : 0;
    document.getElementById("radar").innerHTML = `<div class="table-scroll"><table class="radar"><thead><tr><th></th>${TFS.map((t) => `<th>${{ M15: "15 min", H1: "1 hora", H4: "4 horas", D1: "Diário" }[t]}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>
      <p class="small" style="margin:10px 0 0">Leitura geral: <b class="${bias > 0.2 ? "up" : bias < -0.2 ? "down" : ""}">${bias > 0.4 ? "alta forte" : bias > 0.2 ? "alta" : bias < -0.4 ? "baixa forte" : bias < -0.2 ? "baixa" : "neutra"}</b>. ATR mostra se a volatilidade está acima ou abaixo da média.</p>`;

    // Sessões
    const ses = p.sessions || [];
    const dates = [...new Set(ses.map((s) => s.date))].sort().slice(-5).reverse();
    const cell = (d, name) => {
      const s = ses.find((x) => x.date === d && x.session === name);
      if (!s) return "<td class='muted'>–</td>";
      return `<td><b>${nf(s.range, 1)}</b> <span class="small muted">pips</span><br><span class="small ${s.move >= 0 ? "up" : "down"}">${s.move >= 0 ? "▲" : "▼"} ${nf(Math.abs(s.move), 1)} ${s.move >= 0 ? "alta" : "baixa"}</span></td>`;
    };
    const avg = (name) => { const xs = ses.filter((s) => s.session === name); return xs.length ? xs.reduce((a, b) => a + b.range, 0) / xs.length : null; };
    document.getElementById("sessions").innerHTML = `<div class="table-scroll"><table class="data"><thead><tr><th>Dia</th><th>Tóquio</th><th>Europa</th><th>EUA</th></tr></thead><tbody>
      ${dates.map((d) => `<tr><td>${new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })}</td>${["Tóquio", "Europa", "EUA"].map((n) => cell(d, n)).join("")}</tr>`).join("")}
      <tr><td class="muted">Média</td>${["Tóquio", "Europa", "EUA"].map((n) => `<td><b>${nf(avg(n), 1)}</b> <span class="small muted">pips</span></td>`).join("")}</tr>
      </tbody></table></div>`;

    // Mapa de volatilidade (convertido para o fuso escolhido)
    const hm = p.heatmap || [];
    const now = new Date();
    const lp = TGN.parts(TGN.tz, now);
    const off = Math.round(((Date.UTC(lp.y, lp.m - 1, lp.d) + lp.h * 3600e3) - Math.floor(now.getTime() / 60000) * 60000) / 3600e3);
    const grid = Array.from({ length: 7 }, () => Array(24).fill(null));
    hm.forEach((row, wd) => row.forEach((v, h) => {
      let lh = h + off, lw = wd;
      if (lh < 0) { lh += 24; lw = (wd + 6) % 7; } else if (lh > 23) { lh -= 24; lw = (wd + 1) % 7; }
      grid[lw][lh] = v;
    }));
    const vals = grid.slice(0, 5).flat().filter((v) => v != null);
    const mx = Math.max(...vals, 1);
    const nowW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(lp.wd), nowH = Math.floor(lp.h);
    const days = ["Seg", "Ter", "Qua", "Qui", "Sex"];
    document.getElementById("heat").innerHTML = `<div class="table-scroll"><table class="heat"><thead><tr><th></th>${Array.from({ length: 24 }, (_, h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>
      ${days.map((d, w) => `<tr><th scope="row">${d}</th>${grid[w].map((v, h) => `<td class="${w === nowW && h === nowH ? "now" : ""}" style="--k:${v == null ? 0 : Math.round((100 * v) / mx)}%" title="${d} ${h}h: ${v == null ? "sem dados" : nf(v, 1) + " pips em média"}"></td>`).join("")}</tr>`).join("")}
      </tbody></table></div>
      <div class="heat-legend small muted"><span>Menos movimento</span><i></i><span>Mais movimento</span><span style="margin-left:auto">Horas no fuso ${esc(TGN.tzName())}. Média de 60 dias.</span></div>`;
  }

  document.getElementById("pairs").innerHTML = (P.pairs.length ? P.pairs.map((p) => p.pair) : ["EURUSD", "GBPUSD", "USDJPY", "XAUUSD"])
    .map((p) => `<button class="chip" type="button" data-p="${p}">${fmtPair(p)}</button>`).join("");
  document.getElementById("pairs").addEventListener("click", (e) => {
    const c = e.target.closest(".chip"); if (!c) return;
    pair = c.dataset.p; TGN.store.set("tgnPair", pair); renderPair();
  });
  if (P.updated) document.getElementById("painel-upd").textContent = `Indicadores calculados ${TGN.ago(P.updated)}, com candles de até 30 minutos atrás.`;
  tick(); setInterval(tick, 1000);
  renderPair();
  TGN.tv("tv-impact", "events", { width: "100%", height: "100%", importanceFilter: "1", countryFilter: "us,eu,gb,jp,cn,br,ca,au,nz,ch" });
})();
