/* Sentimento do varejo: cartões com sinal contrário (data/sentiment.js, robô Myfxbook).
   O widget da Dukascopy é o código de incorporação oficial, direto no sentimento.html. */
(function () {
  const esc = (window.TGN && TGN.esc) || ((s) => String(s));
  const $ = (id) => document.getElementById(id);

  /* ---------- cartões próprios ---------- */
  const data = window.TGN_SENT;
  if (!data || !data.pairs || !data.pairs.length) return;
  $("se-own").hidden = false;

  const fmtPair = (s) => (s.length === 6 ? s.slice(0, 3) + "/" + s.slice(3) : s);
  const dec = (v) => (v == null ? "–" : v >= 100 ? v.toFixed(2) : v >= 10 ? v.toFixed(3) : v.toFixed(5));
  function signal(l) {
    if (l >= 70) return ["sell", "Sinal contrário forte: venda"];
    if (l >= 60) return ["sell", "Viés contrário: venda"];
    if (l <= 30) return ["buy", "Sinal contrário forte: compra"];
    if (l <= 40) return ["buy", "Viés contrário: compra"];
    return ["", "Equilibrado, sem sinal"];
  }
  function change(sym, l) {
    const h = (data.hist || {})[sym];
    if (!h || h.length < 2) return "";
    const target = h[h.length - 1][0] - 86400;
    let ref = h[0];
    for (const p of h) { if (p[0] <= target) ref = p; }
    if (ref === h[h.length - 1]) return "";
    const d = Math.round((l - ref[1]) * 10) / 10;
    const hrs = Math.round((h[h.length - 1][0] - ref[0]) / 3600);
    return `Comprados ${d > 0 ? "+" : ""}${d} p.p. em ${hrs} h`;
  }

  let filter = "all";
  function render() {
    const list = data.pairs.filter((p) => filter === "all" || p.l >= 60 || p.l <= 40);
    $("se-grid").innerHTML = list.length ? list.map((p) => {
      const [cls, txt] = signal(p.l);
      const ch = change(p.s, p.l);
      return `<article class="se-card">
        <h3>${esc(fmtPair(p.s))}<small>${(p.lp + p.sp).toLocaleString("pt-BR")} posições</small></h3>
        <div class="se-bar" role="img" aria-label="${p.l}% comprados, ${p.sh}% vendidos"><i class="l" style="width:${p.l}%"></i><i class="s" style="width:${p.sh}%"></i></div>
        <div class="se-nums"><span class="l">${p.l}% comprados</span><span class="s">${p.sh}% vendidos</span></div>
        <span class="se-sig ${cls}">${txt}</span>
        <div class="se-meta">Preço médio: compra ${dec(p.al)} · venda ${dec(p.as)}${ch ? "<br>" + esc(ch) : ""}</div>
      </article>`;
    }).join("") : '<p class="empty">Nenhum par em extremo agora.</p>';
  }
  document.querySelectorAll("#se-filter button").forEach((b) => b.addEventListener("click", () => {
    filter = b.dataset.f;
    document.querySelectorAll("#se-filter button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  }));
  const when = new Date(data.updated);
  $("se-upd").textContent = `Comunidade Myfxbook (contas reais ligadas ao site). Atualizado ${TGN.ago ? TGN.ago(data.updated) : when.toLocaleString("pt-BR")}, a cada 30 minutos.`;
  render();
})();
