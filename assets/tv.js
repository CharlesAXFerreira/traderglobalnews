/* TV Trader: canais oficiais ao vivo no YouTube */
(function () {
  const CH = [
    { id: "UCvdwhh_fDyWccR42-rReZLw", n: "CNN Brasil", g: "br", d: "Notícias 24h" },
    { id: "UCxiZ3iYdxaZ8LIEPDuZb8rw", n: "Times Brasil CNBC", g: "br", d: "Economia e mercados" },
    { id: "UCxm0tptjIc76-i26EKQ9NpA", n: "InfoMoney", g: "br", d: "Mercado no horário do pregão" },
    { id: "UCt4iMhUHxnKfxJXIW36Y4Rw", n: "Bloomberg Línea", g: "br", d: "Negócios na América Latina" },
    { id: "UCuiLR4p6wQ3xLEm15pEn1Xw", n: "Record News", g: "br", d: "Notícias 24h" },
    { id: "UCP391YRAjSOdM_bwievgaZA", n: "Jovem Pan News", g: "br", d: "Notícias e política" },
    { id: "UCoa-D_VfMkFrCYodrOC9-mA", n: "Band Jornalismo", g: "br", d: "Notícias" },
    { id: "UCIALMKvObZNtJ6AmdCLP7Lg", n: "Bloomberg Television", g: "int", d: "Mercados globais, em inglês" },
    { id: "UCEAZeUIeJs0IjQiqTCdVSIg", n: "Yahoo Finance", g: "int", d: "Wall Street ao vivo, em inglês" },
    { id: "UCrp_UI8XtuYfpiqluWLD7Lw", n: "CNBC Television", g: "int", d: "Programas de mercado, em inglês" },
    { id: "UCoMdktPbSTixAyNGwb-UYkQ", n: "Sky News", g: "int", d: "Reino Unido e mundo, 24h" },
    { id: "UCNye-wNBqNL5ZzHSJj3l8Bg", n: "Al Jazeera English", g: "int", d: "Geopolítica e conflitos, 24h" },
    { id: "UCknLrEdhRCp1aegoMqRaCZg", n: "DW News", g: "int", d: "Europa e mundo, 24h" },
    { id: "UCQfwfsi5VrQ8yKZ-UWmAEFg", n: "France 24 English", g: "int", d: "Europa e mundo, 24h" },
    { id: "UCSrZ3UV4jOidv8ppoVuvW9Q", n: "Euronews", g: "int", d: "Europa, 24h" },
    { id: "UCBi2mrWuNuyYy4gbM6fU18Q", n: "ABC News", g: "int", d: "Estados Unidos, 24h" },
  ];
  const byId = Object.fromEntries(CH.map(c => [c.id, c]));
  const st = (k, v) => v === undefined ? TGN.store.get(k) : TGN.store.set(k, v);
  let group = st("tgnTvGroup") || "all";
  let mode = st("tgnTvMode") || "1";
  let slots = st("tgnTvSlots");
  if (!Array.isArray(slots) || slots.length !== 4 || !slots.every(s => byId[s]))
    slots = null;
  if (!slots) { const on = CH.filter(c => !known || (window.TGN_TV.live || {})[c.id]); const pool = on.length >= 4 ? on : CH; slots = [pool[0].id, pool[1].id, pool[2].id, pool[3].id]; }
  let active = Math.min(st("tgnTvActive") || 0, 3);
  const $s = document.getElementById("tv-screens"), $l = document.getElementById("tv-list"), $now = document.getElementById("tv-now");
  const watch = c => "https://www.youtube.com/channel/" + c.id + "/live";
  const LIVE = (window.TGN_TV && window.TGN_TV.live) || {};
  const known = Object.keys(LIVE).length > 0;
  const isOn = c => !known || !!LIVE[c.id];
  const src = (c, muted) => (LIVE[c.id] ? "https://www.youtube.com/embed/" + LIVE[c.id] + "?" : "https://www.youtube.com/embed/live_stream?channel=" + c.id + "&") +
    "autoplay=1&playsinline=1&rel=0" + (muted ? "&mute=1" : "");
  const save = () => { st("tgnTvGroup", group); st("tgnTvMode", mode); st("tgnTvSlots", slots); st("tgnTvActive", active); };

  function screen(i) {
    const c = byId[slots[i]], four = mode === "4";
    const d = document.createElement("div");
    d.className = "tv-screen" + (four && i === active ? " on" : "");
    d.innerHTML = '<iframe title="' + TGN.esc(c.n) + ' ao vivo" src="' + src(c, four && i !== 0) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      (four ? '<button class="tv-pick" data-i="' + i + '" aria-label="Escolher tela ' + (i + 1) + '">' + (i + 1) + ' · ' + TGN.esc(c.n) + '</button>' : "");
    return d;
  }
  function renderScreens() {
    $s.className = "tv-screens" + (mode === "4" ? " grid4" : "");
    $s.innerHTML = "";
    const n = mode === "4" ? 4 : 1;
    for (let i = 0; i < n; i++) $s.appendChild(screen(mode === "4" ? i : active));
    renderNow();
  }
  function renderNow() {
    const c = byId[slots[active]];
    $now.innerHTML = '<div>' + (isOn(c) ? '<span class="pill">AO VIVO</span>' : '<span class="pill off">FORA DO AR</span>') + ' <strong>' + TGN.esc(c.n) + '</strong> <span class="muted">' + TGN.esc(c.d) + '</span>' +
      (mode === "4" ? ' <span class="muted small">· clique numa tela e depois num canal para trocar</span>' : "") +
      (known ? '<br><span class="muted small">Lista de canais ao vivo atualizada ' + TGN.esc(TGN.ago(window.TGN_TV.updated)) + "</span>" : "") +
      '</div><a class="btn" href="' + watch(c) + '" target="_blank" rel="noopener">Abrir no YouTube</a>';
  }
  function renderList() {
    const cur = slots[active];
    const list = CH.filter(c => group === "all" || c.g === group);
    list.sort((a, b) => isOn(b) - isOn(a));
    $l.innerHTML = list.map(c =>
      '<li><button data-id="' + c.id + '"' + (c.id === cur ? ' aria-current="true"' : "") + (isOn(c) ? "" : ' class="off"') + '><span class="tv-flag">' + (c.g === "br" ? "BR" : "INT") + '</span><span><strong>' + TGN.esc(c.n) + '</strong><em>' + (known ? (isOn(c) ? '<b class="tv-on">● ao vivo</b> · ' : "fora do ar agora · ") : "") + TGN.esc(c.d) + '</em></span></button></li>').join("");
  }
  $l.addEventListener("click", e => {
    const b = e.target.closest("button[data-id]"); if (!b) return;
    slots[active] = b.dataset.id; save();
    if (mode === "4") {
      const old = $s.children[active]; $s.replaceChild(screen(active), old); renderNow();
    } else renderScreens();
    renderList();
  });
  $s.addEventListener("click", e => {
    const b = e.target.closest(".tv-pick"); if (!b) return;
    active = +b.dataset.i; save();
    [...$s.children].forEach((el, i) => el.classList.toggle("on", i === active));
    renderNow(); renderList();
  });
  document.getElementById("tv-groups").addEventListener("click", e => {
    const b = e.target.closest("button[data-g]"); if (!b) return;
    group = b.dataset.g; save();
    b.parentNode.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", x === b));
    renderList();
  });
  document.querySelectorAll(".tv-modes .chip").forEach(b => b.addEventListener("click", () => {
    mode = b.dataset.m; save();
    document.querySelectorAll(".tv-modes .chip").forEach(x => x.setAttribute("aria-pressed", x === b));
    renderScreens(); renderList();
  }));
  document.querySelectorAll("#tv-groups button").forEach(x => x.setAttribute("aria-selected", x.dataset.g === group));
  document.querySelectorAll(".tv-modes .chip").forEach(x => x.setAttribute("aria-pressed", x.dataset.m === mode));
  renderScreens(); renderList();
})();
