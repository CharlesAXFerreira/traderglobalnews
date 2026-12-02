/* Resumo do dia: lê data/resumo.js (gerado toda manhã por scripts/build_resumo.py) e escreve o texto.
   Tudo por regras simples, sem IA: notícias da noite, agenda do dia e viés de cada par. */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const R = window.TGN_RESUMO || { days: [] };
  const days = R.days || [];

  const CUR = {
    USD: ["o dólar", "m"], EUR: ["o euro", "m"], GBP: ["a libra", "f"], JPY: ["o iene", "m"], AUD: ["o dólar australiano", "m"],
    CAD: ["o dólar canadense", "m"], CHF: ["o franco suíço", "m"], NZD: ["o dólar neozelandês", "m"], BRL: ["o real", "m"],
    XAU: ["o ouro", "m"], OIL: ["o petróleo", "m"],
  };
  const PAIR = { XAUUSD: "Ouro (XAU/USD)", USDBRL: "Dólar/Real" };
  const pairName = (p) => PAIR[p] || p.slice(0, 3) + "/" + p.slice(3);
  const shortPair = (p) => (p === "XAUUSD" ? "ouro" : p.slice(0, 3) + "/" + p.slice(3));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1]);
  const nf = (v, d = 0) => (v == null ? "–" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const evName = (e) => e.pt || (TGN.cal ? TGN.cal.translate(e.en) : e.en) || e.en || "";
  const country = (c) => (TGN.cal && TGN.cal.COUNTRY[c]) || c;
  const dayLabel = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const biasWord = (b) => (b.bias > 0 ? "Alta" : b.bias < 0 ? "Baixa" : "Lateral") + (b.strength ? " " + b.strength : "");

  /* ---------------------------------------------------------------- texto corrido */
  function brief(d) {
    const out = [];
    const since = new Date(d.since);
    const sinceTxt = `${since.toLocaleDateString("pt-BR", { timeZone: TGN.tz, weekday: "long" })} às ${TGN.hhmm(d.since)}`;
    let p1 = `Bom dia. Desde ${sinceTxt} chegaram ${nf(d.news_total)} notícias ao site, ${nf(d.breaking_total)} delas urgentes.`;
    const cnt = {};
    (d.news || []).forEach((n) => (n.curs || []).forEach((c) => (cnt[c] = (cnt[c] || 0) + 1)));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
    if (top.length && top[0][1] >= 2) p1 += ` O tema que mais apareceu nas manchetes foi ${CUR[top[0][0]] ? CUR[top[0][0]][0] : top[0][0]}.`;
    const lead = (d.news || []).find((n) => n.top) || (d.news || [])[0];
    if (lead) p1 += ` Destaque: “${lead.title}” (${lead.source}).`;
    out.push(p1);

    const st = Object.entries(d.strength || {}).sort((a, b) => b[1] - a[1]);
    if (st.length >= 3 && st[0][1] - st[st.length - 1][1] >= 0.4) {
      const strong = st.filter(([, v]) => v >= 0.4).slice(0, 2).map(([c]) => CUR[c][0]);
      const weak = st.filter(([, v]) => v <= -0.4).slice(-2).reverse().map(([c]) => CUR[c][0]);
      let t = "Na força das moedas, ";
      if (strong.length) t += `${list(strong)} ${strong.length > 1 ? "lideram" : "lidera"}`;
      if (strong.length && weak.length) t += " e ";
      if (weak.length) t += `${list(weak)} ${weak.length > 1 ? "ficam" : "fica"} na lanterna`;
      if (!strong.length && !weak.length) t += `${CUR[st[0][0]][0]} está um pouco à frente, sem ninguém disparar`;
      out.push(t + ".");
    }

    const ps = d.pairs || [];
    const up = ps.filter((b) => b.bias > 0), dn = ps.filter((b) => b.bias < 0), flat = ps.filter((b) => !b.bias);
    const fmt = (a) => list(a.sort((x, y) => Math.abs(y.score) - Math.abs(x.score)).map((b) => shortPair(b.pair) + (b.strength === "forte" ? " (forte)" : "")));
    const parts = [];
    if (up.length) parts.push(`viés de alta em ${fmt(up)}`);
    if (dn.length) parts.push(`viés de baixa em ${fmt(dn)}`);
    if (flat.length) parts.push(`sem direção clara em ${fmt(flat)}`);
    if (parts.length) out.push(cap(parts.join("; ")) + ".");

    const evs = d.events || [];
    const hi = evs.filter((e) => e.imp === 3);
    const hol = evs.filter((e) => e.imp === 0);
    if (hi.length) {
      const items = hi.slice(0, 5).map((e) => `${country(e.cur)}, ${evName(e)}, ${e.allday ? "no dia todo" : "às " + TGN.hhmm(e.t)}`);
      out.push(`Na agenda, ${hi.length === 1 ? "um evento" : hi.length + " eventos"} de alto impacto: ${list(items)}${hi.length > 5 ? ", entre outros" : ""}. Evite abrir posição nas moedas envolvidas pouco antes da divulgação.`);
    } else {
      out.push(`Agenda sem eventos de alto impacto${evs.length ? ` (${evs.length} de impacto médio)` : ""}: dia em que o gráfico tende a falar mais alto que a notícia.`);
    }
    if (hol.length) out.push(`Feriado em ${list([...new Set(hol.map((e) => country(e.cur)))])}: liquidez menor nessas moedas.`);

    const caution = ps.filter((b) => (b.notes || []).some((n) => n.k === "esticado"));
    if (caution.length) out.push(`Cuidado com ${list(caution.map((b) => shortPair(b.pair)))}: o RSI diário está no extremo e um repique contra a tendência é comum.`);
    return out;
  }

  /* ---------------------------------------------------------------- blocos */
  function tfBar(v, lbl) {
    if (v == null) return "";
    const w = Math.abs(v) * 50;
    const cls = v > 0 ? "up-bg" : v < 0 ? "down-bg" : "";
    return `<div class="rs-tf"><span>${lbl}</span><div class="rs-tf-bar"><i class="${cls}" style="${v >= 0 ? "left:50%" : "right:50%"};width:${w}%"></i></div></div>`;
  }

  function pairs(d) {
    $("#rs-pairs").innerHTML = (d.pairs || []).map((b) => {
      const cls = b.bias > 0 ? "up" : b.bias < 0 ? "down" : "flat";
      const arrow = b.bias > 0 ? "▲" : b.bias < 0 ? "▼" : "◆";
      const notes = (b.notes || []).map((n) => `<li>${esc(cap(n.txt))}.</li>`).join("");
      const evs = (b.events || []).map((e) => `<li class="rs-ev">${TGN.hhmm(e.t)} · ${esc(evName(e))} (${esc(country(e.cur))})</li>`).join("");
      return `<article class="rs-pair ${cls}">
        <header><b>${esc(pairName(b.pair))}</b><span class="rs-bias ${cls}">${arrow} ${biasWord(b)}</span></header>
        <div class="rs-tfs">${tfBar(b.tf.D1, "Diário")}${tfBar(b.tf.H4, "4 h")}${tfBar(b.tf.H1, "1 h")}</div>
        <p class="small muted">Anda em média ${nf(b.avg_day_pips)} pips por dia${b.rsi_d1 != null ? ` · RSI diário ${nf(b.rsi_d1)}` : ""}</p>
        ${notes || evs ? `<ul>${notes}${evs}</ul>` : ""}
      </article>`;
    }).join("") || '<p class="empty">Sem dados do Painel neste dia.</p>';
  }

  function news(d) {
    $("#rs-news-sub").textContent = `As ${(d.news || []).length} mais relevantes desde ${TGN.hhmm(d.since)} do último dia útil, de ${nf(d.news_total)} recebidas.`;
    $("#rs-news").innerHTML = (d.news || []).map((n) => {
      const link = TGN.safeUrl(n.link);
      const tr = n.lang === "en" ? ` · <a href="https://translate.google.com/translate?sl=en&tl=pt&u=${encodeURIComponent(n.link)}" target="_blank" rel="noopener">Traduzir</a>` : "";
      const tags = (n.curs || []).filter((c) => CUR[c]).map((c) => `<span class="rs-tag">${c === "OIL" ? "Petróleo" : c}</span>`).join("");
      return `<li>${n.breaking ? '<span class="rs-brk">Urgente</span>' : ""}<a href="${link}" target="_blank" rel="noopener">${esc(n.title)}</a>
        <div class="small muted">${TGN.hhmm(n.date)} · ${esc(n.source)}${tr} ${tags}</div></li>`;
    }).join("") || '<li class="empty">Nenhuma notícia no período.</li>';
  }

  function events(d) {
    const evs = d.events || [];
    if (!evs.length) { $("#rs-events").innerHTML = '<p class="empty">Nenhum evento de impacto médio ou alto hoje.</p>'; return; }
    const c = TGN.cal;
    $("#rs-events").innerHTML = `<table class="data compact rs-ev-table"><thead><tr><th>Hora</th><th>Evento</th><th>Proj.</th><th>Ant.</th></tr></thead><tbody>` +
      evs.map((e) => `<tr class="${e.imp === 3 ? "rs-hi" : ""}"><td>${e.allday ? "Dia todo" : TGN.hhmm(e.t)}</td>
        <td><span class="rs-evname">${c ? c.flag(e.cur) : ""}${c ? c.bars(e.imp) : ""}<span>${esc(evName(e))}</span></span></td>
        <td>${esc(e.f || "–")}</td><td>${esc(e.p || "–")}</td></tr>`).join("") + "</tbody></table>";
  }

  /* ---------------------------------------------------------------- montar */
  let text = "";
  function show(i) {
    const d = days[i];
    if (!d) { $("#rs-text").innerHTML = '<p class="empty">O primeiro resumo sai na próxima manhã de dia útil, às 6 h de Brasília.</p>'; return; }
    const ps = brief(d);
    $("#rs-sub").innerHTML = `${esc(cap(dayLabel(d.date)))}. Gerado às ${TGN.hhmm(d.generated)} (${esc(TGN.tzName())}).`;
    $("#rs-text").innerHTML = ps.map((p) => `<p>${esc(p)}</p>`).join("");
    text = `Resumo do dia, ${dayLabel(d.date)} (TraderGlobalNews)\n\n${ps.join("\n\n")}\n\n${location.origin}${location.pathname}`;
    $("#rs-wa").href = "https://wa.me/?text=" + encodeURIComponent(text);
    pairs(d); news(d); events(d);
  }

  const sel = $("#rs-day");
  sel.innerHTML = days.map((d, i) => `<option value="${i}">${esc(cap(dayLabel(d.date)))}${i === 0 ? " (mais recente)" : ""}</option>`).join("") || "<option>Nenhum ainda</option>";
  sel.addEventListener("change", () => show(+sel.value));
  $("#rs-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); TGN.toast("Resumo copiado"); } catch (e) { TGN.toast("Não foi possível copiar"); }
  });
  show(0);
})();
