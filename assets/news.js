/* Página de notícias: lê data/news.js (gerado pelo scripts/fetch_news.py). */
(function () {
  const CATS = { all: "Todas", forex: "Forex", mercados: "Mercados", geopolitica: "Geopolítica e guerras", bancos: "Bancos centrais" };
  const data = window.TGN_NEWS || { items: [], updated: null };
  const state = { cat: new URLSearchParams(location.search).get("cat") || "all", q: "", ptOnly: false, shown: 30 };

  const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");

  function ago(iso) {
    if (!iso) return "";
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return "agora";
    if (m < 60) return `há ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `há ${h} h`;
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
  }
  function meta(it) {
    const tr = it.lang === "en"
      ? ` · <a class="tr" target="_blank" rel="noopener" href="https://translate.google.com/translate?sl=en&tl=pt&u=${encodeURIComponent(it.link)}">traduzir</a>`
      : "";
    return `<span class="tag ${it.category}">${esc(CATS[it.category] || it.category)}</span>
      <span>${esc(it.source)}</span><span>${ago(it.date)}</span>
      ${it.lang === "en" ? '<span class="lang">EN</span>' : ""}${tr}`;
  }
  function filtered() {
    const q = state.q.trim().toLowerCase();
    return data.items.filter((it) =>
      (state.cat === "all" || it.category === state.cat) &&
      (!state.ptOnly || it.lang === "pt") &&
      (!q || (it.title + " " + it.summary + " " + it.source).toLowerCase().includes(q)));
  }

  function render() {
    document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.cat === state.cat));
    const items = filtered();
    const hero = document.getElementById("hero");
    const list = document.getElementById("list");
    if (!items.length) {
      hero.innerHTML = "";
      list.innerHTML = `<div class="empty">Nenhuma notícia encontrada${data.items.length ? " com esse filtro" : ". O atualizador ainda não rodou."}</div>`;
      document.getElementById("more").hidden = true;
      return;
    }
    let rest = items;
    if (!state.q && items.length > 4) {
      const main = items.find((i) => i.image) || items[0];
      const side = items.filter((i) => i !== main).slice(0, 3);
      hero.innerHTML = `
        <div class="hero-main" style="background-image:url('${esc(safeUrl(main.image))}')">
          <div class="shade"></div><div class="txt"><div class="meta">${meta(main)}</div>
          <h2><a href="${safeUrl(main.link)}" target="_blank" rel="noopener">${esc(main.title)}</a></h2></div></div>
        <div class="hero-side">${side.map((i) => `
          <div class="mini"><div class="meta">${meta(i)}</div>
          <h4><a href="${safeUrl(i.link)}" target="_blank" rel="noopener">${esc(i.title)}</a></h4></div>`).join("")}</div>`;
      rest = items.filter((i) => i !== main && !side.includes(i));
    } else hero.innerHTML = "";

    list.innerHTML = rest.slice(0, state.shown).map((i) => `
      <article class="news ${i.image ? "" : "noimg"}">
        ${i.image ? `<img class="thumb" loading="lazy" src="${esc(safeUrl(i.image))}" alt="" onerror="this.remove();this.parentNode&&this.parentNode.classList.add('noimg')">` : ""}
        <div><div class="meta">${meta(i)}</div>
        <h3><a href="${safeUrl(i.link)}" target="_blank" rel="noopener">${esc(i.title)}</a></h3>
        ${i.summary ? `<p>${esc(i.summary)}</p>` : ""}</div>
      </article>`).join("");
    document.getElementById("more").hidden = rest.length <= state.shown;
  }

  document.getElementById("chips").innerHTML = Object.entries(CATS)
    .map(([k, v]) => `<button class="chip" data-cat="${k}">${v}</button>`).join("");
  document.getElementById("chips").addEventListener("click", (e) => {
    const c = e.target.closest(".chip");
    if (!c) return;
    state.cat = c.dataset.cat; state.shown = 30; render();
  });
  document.getElementById("q").addEventListener("input", (e) => { state.q = e.target.value; render(); });
  document.getElementById("pt").addEventListener("change", (e) => { state.ptOnly = e.target.checked; render(); });
  document.getElementById("more").addEventListener("click", () => { state.shown += 30; render(); });
  const up = document.getElementById("updated");
  if (data.updated) up.textContent = `Atualizado ${ago(data.updated)} · ${data.items.length} notícias`;
  render();
})();
