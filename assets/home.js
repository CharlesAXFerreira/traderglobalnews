/* Página inicial. */
(function () {
  const mk = window.TGN_MARKET || {};
  const { esc, item } = TGN;
  let cur = window.TGN_NEWS || { items: [] }, live = false;

  function drawNews() {
    const news = cur.items || [];
    TGN.indexNews(news);

    /* Faixa "Agora": notícia mais recente de bancos centrais ou geopolítica na última hora, senão a mais recente. */
    const hour = Date.now() - 90 * 60e3;
    const hot = news.find((i) => ["bancos", "geopolitica", "forex"].includes(i.category) && i.date && new Date(i.date) > hour) || news[0];
    if (hot && document.getElementById("now-bar")) document.getElementById("now-bar").innerHTML = `<div class="wrap"><b>Agora</b><a href="${TGN.safeUrl(hot.link)}" target="_blank" rel="noopener">${esc(hot.title)}</a><span class="muted small" style="flex:none">${esc(hot.source)}, ${TGN.ago(hot.date)}</span></div>`;

    /* Manchete e destaques: prioriza notícias em português com imagem. */
    const used = new Set();
    const pick = (fn) => { const x = news.find((i) => !used.has(i) && i.source !== "FinancialJuice" && fn(i)); if (x) used.add(x); return x; };
    const lead = pick((i) => i.image && i.lang === "pt") || pick((i) => i.image) || pick(() => true);
    const side = [pick((i) => i.category === "forex"), pick((i) => i.category === "bancos"), pick((i) => i.category === "geopolitica"), pick((i) => i.category === "mercados")].filter(Boolean);
    document.getElementById("lead").innerHTML = lead
      ? item(lead, "lead") + `<div class="lead-side">${side.map((i) => item(i, "side")).join("")}</div>`
      : `<p class="empty">As notícias aparecem aqui assim que o robô de atualização rodar.</p>`;

    /* Assuntos do momento */
    const topics = TGN.topicCounts(news).slice(0, 12);
    document.getElementById("topics").innerHTML = topics.map((t) => `<a class="topic" href="noticias.html?assunto=${encodeURIComponent(t.name)}">${esc(t.name)}<small>${t.n}</small></a>`).join("") || '<span class="muted">Sem dados ainda.</span>';

    /* Editorias */
    document.getElementById("sections").innerHTML = Object.entries(TGN.CATS).map(([k, v]) => {
      const list = news.filter((i) => i.category === k && !used.has(i) && i.source !== "FinancialJuice").slice(0, 5);
      return `<section class="block"><h2 class="section-title hl">${v}<a class="more-link" href="noticias.html?cat=${k}">Ver tudo</a></h2>
        <div class="sec-list">${list.map((i) => item(i, "list")).join("") || '<p class="muted">Sem notícias agora.</p>'}</div></section>`;
    }).join("");

    /* Tempo real */
    const last = news.slice(0, 10);
    document.getElementById("timeline").innerHTML = last.map((i) => item(i, "timeline")).join("");
    drawUpdated();
  }
  function drawUpdated() {
    const up = document.getElementById("updated");
    if (up && cur.updated) up.textContent = `${live ? "Ao vivo · " : ""}Atualizado ${TGN.ago(cur.updated)}`;
  }
  drawNews();
  setInterval(drawUpdated, 30000);
  /* Notícias ao vivo (ver TGN.live em common.js): redesenha quando chega uma versão mais nova. */
  document.addEventListener("tgn:live", (e) => {
    const d = e.detail && e.detail.news;
    if (!d || !d.items || !d.items.length || (cur.updated && d.updated <= cur.updated)) return;
    cur = d; live = true; drawNews();
  });

  /* Indicadores do Brasil */
  TGN.renderIndicators("ind", mk);
  /* Posição dos grandes (resumo) */
  TGN.renderCot("cot-mini", mk, ["EUR", "GBP", "JPY", "AUD", "CAD", "BRL", "XAU"]);

  TGN.tv("tv-cal", "events", { width: "100%", height: "100%", importanceFilter: "0,1", countryFilter: "us,eu,gb,jp,cn,br,ca,au,ch" });
  TGN.tv("tv-usdbrl", "symbol-overview", {
    symbols: [["Dólar", "FX_IDC:USDBRL|1D"], ["Euro", "FX_IDC:EURBRL|1D"]], chartOnly: false, width: "100%", height: "100%",
    showVolume: false, hideDateRanges: false, scalePosition: "right", scaleMode: "Normal", chartType: "area",
    lineWidth: 2, dateRanges: ["1d|1", "1m|30", "3m|60", "12m|1D", "60m|1W", "all|1M"],
  });
})();
