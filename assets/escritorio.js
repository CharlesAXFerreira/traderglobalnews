/* Escritório virtual: cada conta MT5 vira uma mesa com um trader em 3D (three.js 0.128). */
(function () {
  "use strict";

  /* ---------- configuração ----------
     Depois de criar o projeto grátis no Supabase e rodar supabase/escritorio.sql,
     preencha os dois campos abaixo (Project URL e a chave "anon public", que é pública por natureza).
     Enquanto estiverem vazios, a página mostra contas de EXEMPLO. */
  const CONFIG = { url: "https://twioekostttbmgxiwcdd.supabase.co", anon: "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY" };
  const OFFLINE_MIN = 10;      // sem notícias da conta há mais que isso = cadeira vazia
  const ATUALIZA_SEG = 60;

  const esc = TGN.esc;
  const $ = (id) => document.getElementById(id);

  /* ---------- dados de exemplo ---------- */
  function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function exemplo() {
    const base = [
      ["Lobo do EURUSD", "Carlos", "real", "USD", 5000, 0.0019, 2, "EURUSD, GBPUSD", { pele: "#c68642", cabelo: "#2b1d14", camisa: "#2f6fb0" }],
      ["Mesa Ouro", "Fernanda", "real", "USD", 12000, 0.0011, 1, "XAUUSD", { pele: "#f1c27d", cabelo: "#7a4a22", camisa: "#b8892b" }],
      ["Scalper Tóquio", "Kenji", "demo", "USD", 10000, -0.0006, 0, "", { pele: "#e0ac69", cabelo: "#111111", camisa: "#c2412f" }],
      ["Swing Brasil", "Ana", "real", "BRL", 25000, 0.0008, 3, "USDJPY, EURJPY, AUDUSD", { pele: "#8d5524", cabelo: "#1d1209", camisa: "#17845a" }],
      ["Robô Tendência", "Paulo", "demo", "USD", 3000, 0.0024, 0, "", { pele: "#ffdbac", cabelo: "#d6b370", camisa: "#5b4fa8" }],
    ];
    const agora = Date.now();
    return base.map((b, i) => {
      const r = rnd(1000 + i * 77);
      const [apelido, trader, tipo, moeda, dep, drift, pos, simb, ap] = b;
      const curva = []; let saldo = dep, pico = dep, dd = 0;
      for (let d = 44; d >= 0; d--) {
        const dt = new Date(agora - d * 864e5); const wd = dt.getDay();
        if (wd === 0 || wd === 6) continue;
        saldo *= 1 + drift + (r() - 0.5) * 0.022;
        pico = Math.max(pico, saldo); dd = Math.max(dd, (pico - saldo) / pico * 100);
        curva.push([dt.toISOString().slice(0, 10), +saldo.toFixed(2)]);
      }
      const ult = curva[curva.length - 1][1];
      const mesIni = curva.find((c) => c[0].slice(0, 7) === curva[curva.length - 1][0].slice(0, 7));
      const ant = mesIni ? curva[Math.max(0, curva.indexOf(mesIni) - 1)][1] : dep;
      const trades = 40 + Math.round(r() * 160);
      const aberto = pos ? +((r() - 0.4) * dep * 0.01).toFixed(2) : 0;
      return {
        id: "ex" + i, apelido, trader, aparencia: ap, corretora: "Corretora exemplo", tipo, moeda, alavancagem: 500,
        saldo: ult, patrimonio: +(ult + aberto).toFixed(2), lucro_aberto: aberto, posicoes: pos,
        lucro_hoje: +(ult - curva[curva.length - 2][1]).toFixed(2),
        lucro_semana: +(ult - curva[Math.max(0, curva.length - 6)][1]).toFixed(2),
        lucro_mes: +(ult - ant).toFixed(2), lucro_total: +(ult - dep).toFixed(2), depositos: dep,
        drawdown_max_pct: +dd.toFixed(1), trades, trades_ganhos: Math.round(trades * (0.42 + r() * 0.25)),
        simbolos: simb, curva,
        atualizado_em: new Date(agora - (i === 2 ? 3 * 36e5 : (1 + i) * 40e3)).toISOString(),
      };
    });
  }

  let DADOS = { modo: "exemplo", contas: exemplo() };

  /* ---------- cálculos ---------- */
  function estado(c) {
    if (!c.atualizado_em || Date.now() - new Date(c.atualizado_em) > OFFLINE_MIN * 60e3) return "offline";
    return c.posicoes > 0 ? "operando" : "online";
  }
  const ESTADO_TXT = { operando: "Operando agora", online: "Conectado, sem posição", offline: "Desconectado" };
  const pct = (a, b) => (b && isFinite(a / b) ? (a / b) * 100 : null);
  function deriv(c) {
    const inicioMes = (c.saldo ?? 0) - (c.lucro_mes ?? 0);
    return {
      mesPct: pct(c.lucro_mes, inicioMes),
      totalPct: pct(c.lucro_total, c.depositos),
      hojePct: pct(c.lucro_hoje, (c.saldo ?? 0) - (c.lucro_hoje ?? 0)),
      acerto: c.trades ? (c.trades_ganhos / c.trades) * 100 : null,
    };
  }
  const sinal = (v, d = 2) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + TGN.nf(Math.abs(v), d));
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const dinheiro = (v, m) => (v == null ? "–" : `${TGN.nf(v)} ${esc(m || "")}`);
  const dinheiroS = (v, m) => (v == null ? "–" : `${sinal(v)} ${esc(m || "")}`);

  /* ---------- resumo, cartões e filtros ---------- */
  let selecionada = null;

  function resumo() {
    const cs = DADOS.contas;
    const est = cs.map(estado);
    const melhor = cs.slice().filter((c) => deriv(c).mesPct != null).sort((a, b) => deriv(b).mesPct - deriv(a).mesPct)[0];
    $("of-resumo").innerHTML = `
      <section class="tool"><div class="of-num">${cs.length}</div><div class="of-lbl">contas no escritório</div></section>
      <section class="tool"><div class="of-num">${est.filter((e) => e === "operando").length} <span class="of-lbl">operando</span> · ${est.filter((e) => e !== "offline").length} <span class="of-lbl">conectadas</span></div><div class="of-lbl">agora</div></section>
      <section class="tool"><div class="of-num ${melhor ? cls(deriv(melhor).mesPct) : ""}">${melhor ? sinal(deriv(melhor).mesPct, 1) + "%" : "–"}</div><div class="of-lbl">melhor do mês${melhor ? ": " + esc(melhor.apelido) : ""}</div></section>`;
    const b = $("of-modo");
    b.hidden = false;
    b.textContent = DADOS.modo === "exemplo" ? "exemplo" : "ao vivo";
    b.classList.toggle("live", DADOS.modo !== "exemplo");
  }

  function spark(curva) {
    if (!curva || curva.length < 2) return "";
    const ys = curva.map((p) => +p[1]);
    const min = Math.min(...ys), max = Math.max(...ys), w = 260, h = 54, pad = 3;
    const pts = ys.map((y, i) => `${(i / (ys.length - 1)) * w},${h - pad - ((y - min) / (max - min || 1)) * (h - pad * 2)}`).join(" ");
    const cor = ys[ys.length - 1] >= ys[0] ? "var(--up)" : "var(--down)";
    return `<svg class="of-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Saldo nos últimos ${ys.length} dias de pregão">
      <polyline points="0,${h} ${pts} ${w},${h}" fill="${cor}" fill-opacity=".1" stroke="none"/>
      <polyline points="${pts}" fill="none" stroke="${cor}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function cartoes() {
    const ordem = $("of-ordem").value, tipo = $("of-tipo").value;
    let cs = DADOS.contas.filter((c) => !tipo || c.tipo === tipo);
    const k = { mes: (c) => deriv(c).mesPct, total: (c) => deriv(c).totalPct, hoje: (c) => deriv(c).hojePct }[ordem];
    cs = cs.slice().sort(k ? (a, b) => (k(b) ?? -1e9) - (k(a) ?? -1e9) : (a, b) => a.apelido.localeCompare(b.apelido, "pt-BR"));
    if (!cs.length) { $("of-cards").innerHTML = `<p class="muted">Nenhuma conta com esse filtro.</p>`; return; }
    $("of-cards").innerHTML = cs.map((c) => {
      const d = deriv(c), e = estado(c);
      return `<article class="of-card${selecionada === c.id ? " sel" : ""}" id="conta-${esc(c.id)}">
        <header><span class="of-dot ${e}" title="${ESTADO_TXT[e]}"></span><h3>${esc(c.apelido)}</h3><span class="of-tag ${c.tipo === "real" ? "real" : ""}">${esc(c.tipo || "?")}</span></header>
        <p class="meta">${esc(c.trader || "")}${c.trader ? " · " : ""}${ESTADO_TXT[e]} · ${c.atualizado_em ? TGN.ago(c.atualizado_em) : "nunca enviou"}</p>
        <div class="of-big ${cls(d.mesPct)}">${d.mesPct == null ? "–" : sinal(d.mesPct, 1) + "%"}<small>no mês</small></div>
        ${spark(c.curva)}
        <dl>
          <dt>Hoje</dt><dd class="${cls(c.lucro_hoje)}">${dinheiroS(c.lucro_hoje, c.moeda)}</dd>
          <dt>Semana</dt><dd class="${cls(c.lucro_semana)}">${dinheiroS(c.lucro_semana, c.moeda)}</dd>
          <dt>Desde o início</dt><dd class="${cls(d.totalPct)}">${d.totalPct == null ? "–" : sinal(d.totalPct, 1) + "%"}</dd>
          <dt>Saldo</dt><dd>${dinheiro(c.saldo, c.moeda)}</dd>
          <dt>Patrimônio</dt><dd>${dinheiro(c.patrimonio, c.moeda)}</dd>
          <dt>Em aberto</dt><dd class="${cls(c.lucro_aberto)}">${c.posicoes ? `${dinheiroS(c.lucro_aberto, c.moeda)} <span class="muted small">(${c.posicoes})</span>` : "sem posição"}</dd>
          ${c.simbolos ? `<dt>Pares</dt><dd>${esc(c.simbolos)}</dd>` : ""}
          <dt>Acerto</dt><dd>${d.acerto == null ? "–" : TGN.nf(d.acerto, 0) + "% de " + c.trades}</dd>
          <dt>Queda máxima</dt><dd>${c.drawdown_max_pct == null ? "–" : TGN.nf(c.drawdown_max_pct, 1) + "%"}</dd>
        </dl>
        <button class="go" type="button" data-ver="${esc(c.id)}">Ver a mesa no escritório ↑</button>
      </article>`;
    }).join("");
  }

  function selecionar(id, origem) {
    selecionada = id;
    document.querySelectorAll(".of-card").forEach((el) => el.classList.toggle("sel", el.id === "conta-" + id));
    const c = DADOS.contas.find((x) => x.id === id);
    const box = $("of-pick");
    if (!c) { box.hidden = true; cena && cena.destacar(null); return; }
    const d = deriv(c), e = estado(c);
    box.hidden = false;
    box.innerHTML = `<button class="x" type="button" aria-label="Fechar">×</button>
      <h3 class="hl">${esc(c.apelido)}</h3>
      <div class="muted small">${ESTADO_TXT[e]}${c.simbolos ? " · " + esc(c.simbolos) : ""}</div>
      <div style="margin-top:6px">Mês <b class="${cls(d.mesPct)}">${d.mesPct == null ? "–" : sinal(d.mesPct, 1) + "%"}</b> · Hoje <b class="${cls(c.lucro_hoje)}">${dinheiroS(c.lucro_hoje, c.moeda)}</b></div>
      <a href="#conta-${esc(c.id)}">Ver todos os números ↓</a>`;
    box.querySelector(".x").onclick = () => selecionar(null);
    if (cena) cena.destacar(id, origem === "cartao");
  }

  $("of-ordem").addEventListener("change", cartoes);
  $("of-tipo").addEventListener("change", cartoes);
  $("of-cards").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ver]");
    if (!b) return;
    selecionar(b.dataset.ver, "cartao");
    document.querySelector(".of-stage").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  /* ---------- cena 3D (assets/escritorio3d.js) ---------- */
  let cena = null;
  function montarCena() {
    if (!window.TGNEscritorio3D) {
      $("office").innerHTML = `<div class="of-fail"><div><strong>O escritório em 3D não carregou.</strong><br>Os resultados das contas continuam logo abaixo.</div></div>`;
      return null;
    }
    return window.TGNEscritorio3D($("office"), { dados: () => DADOS, estado, deriv, sinal, selecionar, ESTADO_TXT });
  }

  /* ---------- dados ao vivo (Supabase) ---------- */
  async function carregar() {
    if (!CONFIG.url || !CONFIG.anon) return;
    try {
      const r = await fetch(CONFIG.url.replace(/\/$/, "") + "/rest/v1/rpc/escritorio", {
        method: "POST", body: "{}",
        // chave nova (sb_publishable_...) vai só no apikey; a antiga (eyJ...) também no Authorization
        headers: Object.assign({ apikey: CONFIG.anon, "Content-Type": "application/json" }, CONFIG.anon.startsWith("eyJ") ? { Authorization: "Bearer " + CONFIG.anon } : {}),
      });
      if (!r.ok) throw new Error(r.status);
      const contas = await r.json();
      if (!Array.isArray(contas)) throw new Error("formato");
      DADOS = { modo: "ao vivo", contas };
      const p = $("of-pedir"); if (p) p.textContent = "";
      desenharTudo();
    } catch (e) {
      console.warn("Escritório: não foi possível ler as contas", e);
    }
  }

  function desenharTudo() { resumo(); cartoes(); if (cena) cena.atualizar(); if (selecionada) selecionar(selecionada); }

  resumo(); cartoes();
  cena = montarCena();
  carregar();
  setInterval(() => { if (CONFIG.url) carregar(); else desenharTudo(); }, ATUALIZA_SEG * 1000);
})();
