/* Blocos de dados próprios: indicadores do Banco Central e relatório COT da CFTC. */
(function () {
  const { esc, nf } = TGN;

  function spark(values) {
    const v = (values || []).filter((x) => x != null);
    if (v.length < 2) return "";
    const min = Math.min(...v), max = Math.max(...v), r = max - min || 1;
    const pts = v.map((x, i) => `${((i / (v.length - 1)) * 100).toFixed(1)},${(24 - ((x - min) / r) * 22 - 1).toFixed(1)}`);
    return `<svg class="spark" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.join(" L")}" vector-effect="non-scaling-stroke"/></svg>`;
  }
  TGN.spark = spark;

  TGN.renderIndicators = function (id, mk) {
    const el = document.getElementById(id);
    if (!el) return;
    const b = mk.bcb;
    if (!b) { el.innerHTML = '<p class="empty">Os indicadores aparecem depois da próxima atualização automática.</p>'; return; }
    const cell = (k, dec, unitBefore) => {
      const s = b[k];
      if (!s) return "";
      const diff = s.value - s.prev;
      const cls = diff > 0 ? "up" : diff < 0 ? "down" : "muted";
      const chg = k === "selic"
        ? (diff ? `${diff > 0 ? "Subiu" : "Caiu"} de ${nf(s.prev, 2)}%` : `Mantida desde ${esc(s.prev_date)}`)
        : `${diff > 0 ? "+" : ""}${nf(diff, dec)} desde ${esc(s.prev_date)}`;
      const val = unitBefore ? `<small>${s.unit}</small> ${nf(s.value, dec)}` : `${nf(s.value, dec)}<small> ${s.unit}</small>`;
      return `<div><div class="lbl">${esc(s.name)}</div><div class="val">${val}</div><div class="chg ${cls}">${chg}</div>${k === "usd" || k === "eur" ? spark(s.history) : ""}<div class="small muted">${esc(s.date)}</div></div>`;
    };
    el.innerHTML = `<div class="ind">${cell("usd", 4, true)}${cell("eur", 4, true)}${cell("selic", 2)}${cell("ipca12", 2)}</div>
      <div class="src-note">Fonte: Banco Central do Brasil. PTAX é a taxa de referência do dia, não a cotação ao vivo.</div>`;
  };

  TGN.renderCot = function (id, mk, only) {
    const el = document.getElementById(id);
    if (!el) return;
    const c = mk.cot;
    if (!c) { el.innerHTML = '<p class="empty">O relatório aparece depois da próxima atualização automática.</p>'; return; }
    const rows = c.markets.filter((m) => !only || only.includes(m.symbol));
    const max = Math.max(...rows.map((m) => Math.abs(m.net)), 1);
    el.innerHTML = rows.map((m) => {
      const w = (Math.abs(m.net) / max) * 50;
      const bar = m.net >= 0 ? `<i class="up" style="left:50%;width:${w}%"></i>` : `<i class="down" style="left:${50 - w}%;width:${w}%"></i>`;
      return `<div class="cot-row" title="${esc(m.name)}: ${nf(m.long_pct, 0)}% comprados"><b>${esc(m.symbol)}</b><div class="cot-bar">${bar}</div><span class="n ${m.net >= 0 ? "up" : "down"}">${m.net > 0 ? "+" : ""}${nf(m.net / 1000, 0)} mil</span></div>`;
    }).join("") + `<div class="src-note">Contratos líquidos dos grandes especuladores. CFTC, relatório de ${new Date(c.date + "T12:00:00").toLocaleDateString("pt-BR")}.</div>`;
  };

  TGN.renderCotTable = function (id, mk) {
    const el = document.getElementById(id);
    if (!el) return;
    const c = mk.cot;
    if (!c) { el.innerHTML = '<p class="empty">O relatório aparece depois da próxima atualização automática.</p>'; return; }
    el.innerHTML = `<div class="table-scroll"><table class="data">
      <thead><tr><th>Mercado</th><th class="r">Comprados</th><th class="r">Vendidos</th><th class="r">Saldo</th><th class="r">Na semana</th><th class="r">% comprados</th><th>12 semanas</th></tr></thead>
      <tbody>${c.markets.map((m) => `<tr>
        <td><b>${esc(m.symbol)}</b> <span class="muted">${esc(m.name)}</span></td>
        <td class="r">${nf(m.long, 0)}</td><td class="r">${nf(m.short, 0)}</td>
        <td class="r ${m.net >= 0 ? "up" : "down"}"><b>${m.net > 0 ? "+" : ""}${nf(m.net, 0)}</b></td>
        <td class="r ${m.change >= 0 ? "up" : "down"}">${m.change == null ? "–" : (m.change > 0 ? "+" : "") + nf(m.change, 0)}</td>
        <td class="r">${nf(m.long_pct, 1)}%</td>
        <td style="min-width:110px">${spark(m.history)}</td></tr>`).join("")}</tbody></table></div>
      <div class="src-note">Fonte: CFTC, relatório Commitments of Traders (só futuros), posição de ${new Date(c.date + "T12:00:00").toLocaleDateString("pt-BR")}. Publicado às sextas com dados da terça.</div>`;
  };
})();
