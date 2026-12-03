/* Página de notícias: filtros, busca, assuntos e notícias salvas. */
(function () {
  let data = window.TGN_NEWS || { items: [] };
  const { esc } = TGN;
  TGN.indexNews(data.items);
  const qs = new URLSearchParams(location.search);
  const state = {
    cat: location.hash === "#salvas" ? "salvas" : qs.get("cat") || "all",
    q: qs.get("q") || "", topic: qs.get("assunto") || "", ptOnly: false, shown: 25,
  };
  const CHIPS = Object.assign({ all: "Todas", breaking: "Breaking" }, TGN.CATS, { salvas: "Salvas" });

  function list() {
    if (state.cat === "salvas") return TGN.saved.all();
    const q = state.q.trim().toLowerCase();
    const re = state.topic && TGN.topicRegex(state.topic);
    return data.items.filter((it) =>
      (state.cat === "all" || (state.cat === "breaking" ? it.breaking : it.category === state.cat)) &&
      (!state.ptOnly || it.lang === "pt") &&
      (!re || re.test(it.title + " " + (it.summary || ""))) &&
      (!q || (it.title + " " + (it.summary || "") + " " + it.source).toLowerCase().includes(q)));
  }

  function render() {
    document.querySelectorAll("#chips .chip").forEach((c) => c.setAttribute("aria-pressed", c.dataset.cat === state.cat));
    document.querySelectorAll("#topics .topic").forEach((c) => c.setAttribute("aria-pressed", c.dataset.topic === state.topic));
    const items = list();
    const head = document.getElementById("feed-title");
    head.textContent = state.cat === "salvas" ? "Notícias salvas" : state.topic ? `Assunto: ${state.topic}` : CHIPS[state.cat] === "Todas" ? "Todas as notícias" : CHIPS[state.cat];
    const feed = document.getElementById("feed");
    if (!items.length) {
      feed.innerHTML = `<div class="empty">${state.cat === "salvas" ? "Você ainda não salvou nenhuma notícia. Toque em Salvar em qualquer notícia para guardar aqui. Elas ficam só neste navegador." : "Nenhuma notícia encontrada. Tente outra palavra ou limpe os filtros."}</div>`;
    } else feed.innerHTML = items.slice(0, state.shown).map((i) => TGN.item(i, "feed")).join("");
    document.getElementById("count").textContent = `${items.length} ${items.length === 1 ? "notícia" : "notícias"}`;
    document.getElementById("more").hidden = items.length <= state.shown;
  }

  document.getElementById("chips").innerHTML = Object.entries(CHIPS).map(([k, v]) => `<button class="chip" type="button" data-cat="${k}">${v}</button>`).join("");
  document.getElementById("chips").addEventListener("click", (e) => {
    const c = e.target.closest(".chip"); if (!c) return;
    state.cat = c.dataset.cat; state.shown = 25; render();
  });
  function drawTopics() {
    const topics = TGN.topicCounts(data.items).slice(0, 14);
    document.getElementById("topics").innerHTML = topics.map((t) => `<button class="topic" type="button" data-topic="${esc(t.name)}">${esc(t.name)}<small>${t.n}</small></button>`).join("");
  }
  drawTopics();
  document.getElementById("topics").addEventListener("click", (e) => {
    const c = e.target.closest(".topic"); if (!c) return;
    state.topic = state.topic === c.dataset.topic ? "" : c.dataset.topic;
    if (state.cat === "salvas") state.cat = "all";
    state.shown = 25; render();
  });
  const q = document.getElementById("busca");
  q.value = state.q;
  q.addEventListener("input", () => { state.q = q.value; if (state.cat === "salvas") state.cat = "all"; render(); });
  document.getElementById("pt").addEventListener("change", (e) => { state.ptOnly = e.target.checked; render(); });
  document.getElementById("more").addEventListener("click", () => { state.shown += 25; render(); });
  document.addEventListener("tgn:saved", () => { if (state.cat === "salvas") render(); });
  if (location.hash === "#busca") setTimeout(() => q.focus(), 50);
  window.addEventListener("hashchange", () => { if (location.hash === "#salvas") { state.cat = "salvas"; render(); } if (location.hash === "#busca") q.focus(); });
  let live = false;
  function drawUpdated() {
    if (data.updated) document.getElementById("updated").textContent = `${live ? "Ao vivo · " : ""}Atualizado ${TGN.ago(data.updated)}. Fontes: ${(data.feeds || []).filter((f) => f.ok).length} veículos.`;
  }
  drawUpdated();
  setInterval(drawUpdated, 30000);
  render();
  /* Notícias ao vivo (ver TGN.live em common.js): troca a lista quando chega uma versão mais nova. */
  document.addEventListener("tgn:live", (e) => {
    const d = e.detail && e.detail.news;
    if (!d || !d.items || !d.items.length || (data.updated && d.updated <= data.updated)) return;
    data = d; live = true;
    TGN.indexNews(data.items); drawTopics(); drawUpdated();
    const reading = document.activeElement === q;
    render();
    if (reading) q.focus();
  });
})();
