/* Correlação entre pares: matriz de quem anda junto, pares mais ligados, correlações que mudaram,
   conferência de risco das posições abertas e quem está fora do padrão hoje.
   Dados: data/correl.js (scripts/fetch_candles.py, candles de 1 h da Twelve Data, a cada ~2 h)
   e variação do dia lida do scanner público do TradingView a cada minuto. */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const C = window.TGN_CORREL;

  const NAMES = { XAUUSD: "Ouro", USDBRL: "USD/BRL" };
  const TICK = { USDBRL: "FX_IDC:USDBRL", XAUUSD: "OANDA:XAUUSD" };
  const WIN = [["1s", "1 semana", "candles de 1 h"], ["1m", "1 mês", "candles de 1 h"], ["3m", "3 meses", "candles diários"]];
  const nm = (p) => NAMES[p] || p.slice(0, 3) + "/" + p.slice(3);
  const legs = (p) => [p.slice(0, 3) === "XAU" ? "Ouro" : p.slice(0, 3), p.slice(3)];
  const fmt = (r) => (r == null ? "–" : (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(2).replace(".", ","));
  function level(r) {
    const a = Math.abs(r ?? 0);
    return a >= 0.8 ? "muito forte" : a >= 0.6 ? "forte" : a >= 0.4 ? "moderada" : a >= 0.2 ? "fraca" : "quase nenhuma";
  }
  function meaning(r) {
    if (r == null) return "sem dados";
    if (Math.abs(r) < 0.2) return "andam cada um por si";
    return r > 0 ? "andam juntos" : "andam em sentido contrário";
  }

  const st = {
    win: TGN.store.get("tgnCorWin", "1m"),
    pos: TGN.store.get("tgnCorPos", [{ p: "EURUSD", d: 1, l: 0.1 }, { p: "GBPUSD", d: 1, l: 0.1 }]),
    live: {},
    liveAt: 0,
  };
  if (!WIN.some((w) => w[0] === st.win)) st.win = "1m";

  const P = C ? C.pairs : [];
  const idx = Object.fromEntries(P.map((p, i) => [p, i]));
  const corr = (a, b, w = st.win) => {
    if (!C || idx[a] == null || idx[b] == null) return null;
    return a === b ? 1 : C.windows[w].m[idx[a]][idx[b]];
  };
  function pairsList(w) {
    const out = [];
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) out.push({ a: P[i], b: P[j], r: C.windows[w].m[i][j] });
    return out.filter((x) => x.r != null);
  }
  function cellStyle(r) {
    if (r == null) return "";
    const pct = Math.round(Math.min(1, Math.abs(r)) * 78);
    return `background:color-mix(in srgb, var(${r >= 0 ? "--up" : "--down"}) ${pct}%, var(--surface));${Math.abs(r) >= 0.55 ? "color:#fff" : ""}`;
  }

  // ------------------------------------------------------------ janela
  function renderWin() {
    $("#co-win").innerHTML = WIN.map(([k, n]) => `<button type="button" data-w="${k}" aria-pressed="${k === st.win}">${n}</button>`).join("");
    const w = WIN.find((x) => x[0] === st.win);
    const n = C ? C.windows[st.win].n : 0;
    $("#co-win-note").textContent = `${w[1]}: calculado com ${n} ${w[2]}.`;
  }
  $("#co-win").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-w]");
    if (!b) return;
    st.win = b.dataset.w;
    TGN.store.set("tgnCorWin", st.win);
    renderAll();
  });

  // ------------------------------------------------------------ matriz
  function renderMatrix() {
    const head = `<tr><th></th>${P.map((p) => `<th scope="col"><span>${esc(nm(p))}</span></th>`).join("")}</tr>`;
    const rows = P.map((a) => `<tr><th scope="row">${esc(nm(a))}</th>${P.map((b) => {
      if (a === b) return '<td class="self">·</td>';
      const r = corr(a, b);
      return `<td style="${cellStyle(r)}" title="${esc(`${nm(a)} x ${nm(b)}: ${fmt(r)}, correlação ${level(r)}, ${meaning(r)}`)}" data-a="${a}" data-b="${b}">${fmt(r).replace(/^([+−])0/, "$1")}</td>`;
    }).join("")}</tr>`).join("");
    $("#co-matrix").innerHTML = `<div class="co-mx-scroll"><table class="co-mx">${head}${rows}</table></div>`;
  }
  $("#co-matrix").addEventListener("click", (e) => {
    const td = e.target.closest("td[data-a]");
    if (td) showPair(td.dataset.a, td.dataset.b);
  });

  function showPair(a, b) {
    const vals = WIN.map(([k, n]) => [n, corr(a, b, k)]);
    const r = corr(a, b);
    let tip;
    if (Math.abs(r) >= 0.6) tip = r > 0
      ? `Comprar os dois é praticamente a mesma operação duas vezes. Se quiser os dois, divida o lote. Comprar um e vender o outro quase anula o resultado.`
      : `Comprar um e vender o outro é praticamente a mesma operação duas vezes. Comprar os dois tende a se anular.`;
    else if (Math.abs(r) >= 0.4) tip = `Ligação moderada: parte do risco se repete. Vale reduzir o lote se abrir os dois para o mesmo lado da correlação.`;
    else tip = `Pouca ligação: os dois diversificam bem o risco um do outro.`;
    $("#co-pair").innerHTML = `<p class="co-pair-t"><b>${esc(nm(a))} x ${esc(nm(b))}</b> · correlação ${esc(level(r))}, ${esc(meaning(r))}</p>
      <div class="co-pair-v">${vals.map(([n, v]) => `<span><small>${n}</small><b class="mono" style="${cellStyle(v)}">${fmt(v)}</b></span>`).join("")}</div>
      <p class="small">${esc(tip)}</p>`;
  }

  // ------------------------------------------------------------ mais ligados e mudanças
  function bar(r) {
    const w = Math.round(Math.abs(r ?? 0) * 50);
    return `<span class="co-bar"><i class="${r >= 0 ? "pos" : "neg"}" style="width:${w}%;${r >= 0 ? "left:50%" : `left:${50 - w}%`}"></i></span>`;
  }
  function renderTop() {
    const L = pairsList(st.win).sort((x, y) => Math.abs(y.r) - Math.abs(x.r)).slice(0, 10);
    $("#co-top").innerHTML = L.map((x) => `<button type="button" class="co-row" data-a="${x.a}" data-b="${x.b}">
      <span class="co-nm">${esc(nm(x.a))} <small>x</small> ${esc(nm(x.b))}</span>${bar(x.r)}<b class="mono ${x.r >= 0 ? "up" : "dn"}">${fmt(x.r)}</b></button>`).join("");

    const ref = st.win === "3m" ? "1s" : "3m";
    const refName = WIN.find((w) => w[0] === ref)[1];
    const ch = pairsList(st.win).map((x) => ({ ...x, o: corr(x.a, x.b, ref) }))
      .filter((x) => x.o != null && Math.abs(x.r - x.o) >= 0.35)
      .sort((x, y) => Math.abs(y.r - y.o) - Math.abs(x.r - x.o)).slice(0, 8);
    $("#co-chg-ref").textContent = refName;
    $("#co-chg").innerHTML = ch.length ? ch.map((x) => `<button type="button" class="co-row co-chg-row" data-a="${x.a}" data-b="${x.b}">
      <span class="co-nm">${esc(nm(x.a))} <small>x</small> ${esc(nm(x.b))}</span>
      <span class="mono co-from">${fmt(x.o)} → <b class="${x.r >= 0 ? "up" : "dn"}">${fmt(x.r)}</b></span></button>`).join("")
      : `<p class="empty">Nenhuma correlação mudou muito entre ${esc(WIN.find((w) => w[0] === st.win)[1])} e ${esc(refName)}. As relações estão estáveis.</p>`;
  }
  ["#co-top", "#co-chg"].forEach((s) => $(s).addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (b) { showPair(b.dataset.a, b.dataset.b); $("#co-pair").scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  }));

  // ------------------------------------------------------------ conferência de risco
  function renderPos() {
    const opts = (sel) => P.map((p) => `<option value="${p}"${p === sel ? " selected" : ""}>${esc(nm(p))}</option>`).join("");
    $("#co-pos").innerHTML = st.pos.map((x, i) => `<div class="co-pos-row" data-i="${i}">
      <select aria-label="Par" data-k="p">${opts(x.p)}</select>
      <div class="seg" role="group" aria-label="Direção"><button type="button" data-d="1" aria-pressed="${x.d === 1}">Compra</button><button type="button" data-d="-1" aria-pressed="${x.d === -1}">Venda</button></div>
      <label class="co-lot">Lotes <input type="number" min="0.01" step="0.01" value="${x.l}" data-k="l"></label>
      <button type="button" class="co-x" aria-label="Remover posição" data-rm>×</button></div>`).join("")
      || '<p class="empty">Nenhuma posição. Adicione as que você tem abertas ou pretende abrir.</p>';
    renderRisk();
  }
  function savePos() { TGN.store.set("tgnCorPos", st.pos); renderRisk(); }
  $("#co-pos").addEventListener("change", (e) => {
    const row = e.target.closest(".co-pos-row");
    if (!row) return;
    const x = st.pos[+row.dataset.i];
    if (e.target.dataset.k === "p") x.p = e.target.value;
    if (e.target.dataset.k === "l") x.l = Math.max(0.01, parseFloat(e.target.value) || 0.01);
    savePos();
  });
  $("#co-pos").addEventListener("click", (e) => {
    const row = e.target.closest(".co-pos-row");
    if (!row) return;
    const i = +row.dataset.i;
    if (e.target.closest("[data-rm]")) { st.pos.splice(i, 1); TGN.store.set("tgnCorPos", st.pos); renderPos(); return; }
    const b = e.target.closest("button[data-d]");
    if (b) { st.pos[i].d = +b.dataset.d; TGN.store.set("tgnCorPos", st.pos); renderPos(); }
  });
  $("#co-add").addEventListener("click", () => {
    const used = new Set(st.pos.map((x) => x.p));
    st.pos.push({ p: P.find((p) => !used.has(p)) || P[0], d: 1, l: 0.1 });
    TGN.store.set("tgnCorPos", st.pos);
    renderPos();
  });

  function renderRisk() {
    const pos = st.pos.filter((x) => idx[x.p] != null);
    const out = [];
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      const A = pos[i], B = pos[j];
      const r = A.p === B.p ? 1 : corr(A.p, B.p);
      if (r == null) continue;
      const s = A.d * B.d * r;
      const what = `${A.d > 0 ? "Compra" : "Venda"} ${nm(A.p)} + ${B.d > 0 ? "compra" : "venda"} ${nm(B.p)}`;
      if (s >= 0.6) out.push({ k: "dbl", s, t: what, m: `Risco dobrado (${fmt(r)}): as duas ganham e perdem juntas. Na prática é uma posição de ${TGN.nf(A.l + B.l)} lote.` });
      else if (s >= 0.4) out.push({ k: "mid", s, t: what, m: `Parte do risco se repete (${fmt(r)}). Considere reduzir o lote de uma delas.` });
      else if (s <= -0.6) out.push({ k: "hedge", s, t: what, m: `Uma anula a outra (${fmt(r)}). Você paga spread e swap das duas para quase não ter exposição.` });
    }
    out.sort((x, y) => Math.abs(y.s) - Math.abs(x.s));
    const ok = pos.length > 1 && !out.length;
    $("#co-risk").innerHTML = (pos.length < 2 ? '<p class="empty">Com duas posições ou mais aparece aqui se elas repetem ou anulam o risco.</p>'
      : ok ? '<p class="co-ok">Sem sobreposição relevante: as posições diversificam o risco entre si.</p>'
      : out.map((x) => `<div class="co-warn ${x.k}"><b>${esc(x.t)}</b><span>${esc(x.m)}</span></div>`).join(""));

    const ex = {};
    pos.forEach((x) => {
      const [b, q] = legs(x.p);
      ex[b] = (ex[b] || 0) + x.d * x.l;
      ex[q] = (ex[q] || 0) - x.d * x.l;
    });
    const E = Object.entries(ex).filter(([, v]) => Math.abs(v) > 1e-9).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const mx = Math.max(...E.map((e) => Math.abs(e[1])), 0.01);
    $("#co-exp").innerHTML = E.length ? E.map(([c, v]) => `<div class="co-exp-row"><b>${esc(c)}</b>
      <span class="co-bar"><i class="${v >= 0 ? "pos" : "neg"}" style="width:${Math.round((Math.abs(v) / mx) * 50)}%;${v >= 0 ? "left:50%" : `left:${50 - Math.round((Math.abs(v) / mx) * 50)}%`}"></i></span>
      <span class="mono ${v >= 0 ? "up" : "dn"}">${v > 0 ? "+" : "−"}${TGN.nf(Math.abs(v))}</span></div>`).join("")
      : '<p class="empty">As exposições se compensam.</p>';
  }

  // ------------------------------------------------------------ fora do padrão hoje
  async function live() {
    const tick = (p) => TICK[p] || "FX:" + p;
    try {
      const r = await fetch("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ symbols: { tickers: P.map(tick) }, columns: ["change"] }) });
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      const back = Object.fromEntries(P.map((p) => [tick(p), p]));
      (j.data || []).forEach((d) => { if (back[d.s] && d.d && d.d[0] != null) st.live[back[d.s]] = d.d[0]; });
      st.liveAt = Date.now();
      st.liveErr = false;
    } catch (e) { st.liveErr = true; /* mantém a última leitura */ }
    renderLive();
  }
  function renderLive() {
    const box = $("#co-live");
    if (!Object.keys(st.live).length) { box.innerHTML = `<p class="empty">${st.liveErr ? "Não deu para ler a variação de hoje agora. Tentamos de novo em 1 minuto." : "Lendo a variação de hoje…"}</p>`; return; }
    const L = [];
    pairsList("1m").forEach((x) => {
      const ca = st.live[x.a], cb = st.live[x.b];
      if (Math.abs(x.r) < 0.7 || ca == null || cb == null) return;
      if (Math.abs(ca) < 0.15 || Math.abs(cb) < 0.15) return;
      if (Math.sign(ca) * Math.sign(cb) !== Math.sign(x.r)) L.push({ ...x, ca, cb });
    });
    L.sort((x, y) => Math.abs(y.r) - Math.abs(x.r));
    const pc = (v) => `<b class="mono ${v >= 0 ? "up" : "dn"}">${v > 0 ? "+" : "−"}${TGN.nf(Math.abs(v))}%</b>`;
    box.innerHTML = (L.length ? L.slice(0, 6).map((x) => `<div class="co-div"><span class="co-nm">${esc(nm(x.a))} ${pc(x.ca)} <small>x</small> ${esc(nm(x.b))} ${pc(x.cb)}</span>
      <span class="small muted">Costumam andar ${x.r > 0 ? "juntos" : "em sentido contrário"} (${fmt(x.r)} no mês). Hoje fizeram o oposto: um deles pode estar com notícia própria, ou a relação está quebrando.</span></div>`).join("")
      : '<p class="co-ok">Hoje os pares estão se comportando como de costume. Nenhuma dupla muito ligada andou em sentido contrário ao esperado.</p>')
      + `<p class="small muted co-live-at">Variação do dia lida às ${TGN.brtTime(new Date(st.liveAt || Date.now()))} (${esc(TGN.tzName())}).</p>`;
  }

  // ------------------------------------------------------------ início
  function renderAll() { renderWin(); renderMatrix(); renderTop(); renderRisk(); }
  if (!C || P.length < 2) {
    document.body.classList.add("co-empty");
    $("#co-st").innerHTML = "<i></i>Aguardando o primeiro cálculo";
    $("#co-matrix").innerHTML = '<p class="empty">A correlação é recalculada junto com o Painel, a cada 2 horas. O primeiro cálculo aparece aqui em breve.</p>';
    return;
  }
  $("#co-st").classList.add("ok");
  $("#co-st").innerHTML = `<i></i>Atualizado ${esc(TGN.ago(C.updated))}`;
  renderAll();
  renderPos();
  const strongest = pairsList("1m").sort((x, y) => Math.abs(y.r) - Math.abs(x.r))[0];
  if (strongest) showPair(strongest.a, strongest.b);
  live();
  setInterval(() => { if (!document.hidden) live(); }, 60000);
})();
