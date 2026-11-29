/* TV Trader: canais oficiais ao vivo no YouTube */
(function () {
  const CH = [
    { id: "UCvdwhh_fDyWccR42-rReZLw", n: "CNN Brasil", g: "br", d: "Notícias 24h" },
    { id: "UCxiZ3iYdxaZ8LIEPDuZb8rw", ch: 1, n: "Times Brasil CNBC", g: "br", d: "Economia e mercados" },
    { id: "UCxm0tptjIc76-i26EKQ9NpA", n: "InfoMoney", g: "br", d: "Mercado no horário do pregão" },
    { id: "UCt4iMhUHxnKfxJXIW36Y4Rw", n: "Bloomberg Línea", g: "br", d: "Negócios na América Latina" },
    { id: "UCuiLR4p6wQ3xLEm15pEn1Xw", n: "Record News", g: "br", d: "Notícias 24h" },
    { id: "UCP391YRAjSOdM_bwievgaZA", n: "Jovem Pan News", g: "br", d: "Notícias e política" },
    { id: "UCoa-D_VfMkFrCYodrOC9-mA", n: "Band Jornalismo", g: "br", d: "Notícias" },
    { id: "UCIALMKvObZNtJ6AmdCLP7Lg", n: "Bloomberg Television", g: "int", d: "Mercados globais, em inglês" },
    { id: "UCEAZeUIeJs0IjQiqTCdVSIg", ch: 1, n: "Yahoo Finance", g: "int", d: "Wall Street ao vivo, em inglês" },
    { id: "UCrp_UI8XtuYfpiqluWLD7Lw", n: "CNBC Television", g: "int", d: "Programas de mercado, em inglês" },
    { id: "UCoMdktPbSTixAyNGwb-UYkQ", n: "Sky News", g: "int", d: "Reino Unido e mundo, 24h" },
    { id: "UCNye-wNBqNL5ZzHSJj3l8Bg", ch: 1, n: "Al Jazeera English", g: "int", d: "Geopolítica e conflitos, 24h" },
    { id: "UCknLrEdhRCp1aegoMqRaCZg", ch: 1, n: "DW News", g: "int", d: "Europa e mundo, 24h" },
    { id: "UCQfwfsi5VrQ8yKZ-UWmAEFg", ch: 1, n: "France 24 English", g: "int", d: "Europa e mundo, 24h" },
    { id: "UCSrZ3UV4jOidv8ppoVuvW9Q", ch: 1, n: "Euronews", g: "int", d: "Europa, 24h" },
    { id: "UCBi2mrWuNuyYy4gbM6fU18Q", n: "ABC News", g: "int", d: "Estados Unidos, 24h" },
  ];
  const byId = Object.fromEntries(CH.map(c => [c.id, c]));
  const st = (k, v) => v === undefined ? TGN.store.get(k) : TGN.store.set(k, v);
  let group = st("tgnTvGroup") || "all";
  let mode = st("tgnTvMode") || "1";
  let cc = st("tgnTvCc") !== false; // legendas ligadas por padrão
  let slots = st("tgnTvSlots");
  if (!Array.isArray(slots) || slots.length !== 4 || !slots.every(s => byId[s]))
    slots = null;
  if (!slots) slots = ["UCvdwhh_fDyWccR42-rReZLw", "UCuiLR4p6wQ3xLEm15pEn1Xw", "UCIALMKvObZNtJ6AmdCLP7Lg", "UCEAZeUIeJs0IjQiqTCdVSIg"];
  let active = Math.min(st("tgnTvActive") || 0, 3);
  const $s = document.getElementById("tv-screens"), $l = document.getElementById("tv-list"), $now = document.getElementById("tv-now");
  const watch = c => "https://www.youtube.com/channel/" + c.id + "/live";
  // ch: canal 24h, o YouTube acha a live atual sozinho. Sem ch: toca a lista de lives do canal (a mais recente primeiro).
  const src = c => (c.ch ? "https://www.youtube.com/embed/live_stream?channel=" + c.id + "&" : "https://www.youtube.com/embed/videoseries?list=UULV" + c.id.slice(2) + "&") +
    "autoplay=1&mute=1&playsinline=1&rel=0&hl=pt-BR&enablejsapi=1&origin=" + encodeURIComponent(location.origin) + (cc ? "&cc_load_policy=1&cc_lang_pref=pt" : "");

  /* Controle dos players pela API oficial do YouTube:
     - só a tela escolhida tem som; as outras ficam mudas;
     - ao começar a tocar uma live, pula para o ponto ao vivo;
     - se a lista do canal começar num vídeo que não está ao vivo, avança para o próximo. */
  let apiReady = null;
  function api() {
    if (apiReady) return apiReady;
    apiReady = new Promise(res => {
      if (window.YT && window.YT.Player) return res();
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev && prev(); res(); };
      const t = document.createElement("script"); t.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(t);
    });
    return apiReady;
  }
  const players = new Map(); // iframe -> {p, slot, skips, jumped}
  TGN.tvPlayers = players;
  function soundFor(slot) { return mode === "4" ? slot === active : true; }
  function applySound() {
    players.forEach(o => { try { if (soundFor(o.slot)) { o.p.unMute(); o.p.setVolume(100); } else o.p.mute(); } catch (e) {} });
  }
  function attach(iframe, slot) {
    api().then(() => {
      if (!iframe.isConnected) return;
      const o = { slot, skips: 0, jumped: "" };
      o.p = new YT.Player(iframe, { events: {
        onReady: () => { try { soundFor(slot) ? o.p.unMute() : o.p.mute(); o.p.playVideo(); } catch (e) {} },
        onStateChange: ev => {
          // Lembra o canal que está com som para o mini player das outras páginas.
          if (soundFor(o.slot) && (ev.data === YT.PlayerState.PLAYING || ev.data === YT.PlayerState.PAUSED)) {
            const c = byId[slots[o.slot]];
            TGN.store.set("tgnTvMini", { id: c.id, n: c.n, ch: !!c.ch, on: ev.data === YT.PlayerState.PLAYING, sound: (() => { try { return !o.p.isMuted(); } catch (e) { return false; } })() });
          }
          if (ev.data !== YT.PlayerState.PLAYING) return;
          let d = {}; try { d = o.p.getVideoData() || {}; } catch (e) {}
          if (d.isLive) {
            if (o.jumped !== d.video_id) { o.jumped = d.video_id; try { o.p.seekTo(o.p.getDuration() + 60, true); } catch (e) {} }
          } else if (!byId[slots[slot]].ch && o.skips < 8) {
            o.skips++; try { o.p.nextVideo(); } catch (e) {}
          }
          try { soundFor(o.slot) ? o.p.unMute() : o.p.mute(); } catch (e) {}
        },
      } });
      players.set(iframe, o);
    });
  }
  function detach(root) {
    root.querySelectorAll("iframe").forEach(f => { const o = players.get(f); if (o) { try { o.p.stopVideo(); o.p.destroy(); } catch (e) {} players.delete(f); } f.src = "about:blank"; });
  }
  const save = () => { st("tgnTvGroup", group); st("tgnTvMode", mode); st("tgnTvSlots", slots); st("tgnTvActive", active); };

  function screen(i) {
    const c = byId[slots[i]], four = mode === "4";
    const d = document.createElement("div");
    d.className = "tv-screen" + (four && i === active ? " on" : "");
    d.innerHTML = '<iframe title="' + TGN.esc(c.n) + ' ao vivo" src="' + src(c) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      (four ? '<button class="tv-pick" data-i="' + i + '" aria-label="Escolher tela ' + (i + 1) + ' e ouvir o som dela">' + (i + 1) + ' · ' + TGN.esc(c.n) + (i === active ? " 🔊" : "") + '</button>' : "");
    attach(d.querySelector("iframe"), i);
    return d;
  }
  function renderScreens() {
    $s.className = "tv-screens" + (mode === "4" ? " grid4" : "");
    detach($s); $s.innerHTML = "";
    const n = mode === "4" ? 4 : 1;
    for (let i = 0; i < n; i++) $s.appendChild(screen(mode === "4" ? i : active));
    renderNow();
  }
  function renderNow() {
    const c = byId[slots[active]];
    $now.innerHTML = '<div>' + '<span class="pill">AO VIVO</span>' + ' <strong>' + TGN.esc(c.n) + '</strong> <span class="muted">' + TGN.esc(c.d) + '</span>' +
      (mode === "4" ? ' <span class="muted small">· o som sai só da tela marcada 🔊. Clique no nome de outra tela para ouvir ela, ou num canal da lista para trocar o canal dela</span>' : "") +
      '</div><a class="btn" href="' + watch(c) + '" target="_blank" rel="noopener">Abrir no YouTube</a>';
  }
  function renderList() {
    const cur = slots[active];
    const list = CH.filter(c => group === "all" || c.g === group);
    $l.innerHTML = list.map(c =>
      '<li><button data-id="' + c.id + '"' + (c.id === cur ? ' aria-current="true"' : "") + '><span class="tv-flag">' + (c.g === "br" ? "BR" : "INT") + '</span><span><strong>' + TGN.esc(c.n) + '</strong><em>' + TGN.esc(c.d) + '</em></span></button></li>').join("");
  }
  $l.addEventListener("click", e => {
    const b = e.target.closest("button[data-id]"); if (!b) return;
    slots[active] = b.dataset.id; save();
    if (mode === "4") {
      const old = $s.children[active]; detach(old); $s.replaceChild(screen(active), old); renderNow();
    } else renderScreens();
    renderList();
  });
  $s.addEventListener("click", e => {
    const b = e.target.closest(".tv-pick"); if (!b) return;
    active = +b.dataset.i; save();
    [...$s.children].forEach((el, i) => {
      el.classList.toggle("on", i === active);
      const pk = el.querySelector(".tv-pick"); if (pk) pk.textContent = (i + 1) + " · " + byId[slots[i]].n + (i === active ? " 🔊" : "");
    });
    applySound(); renderNow(); renderList();
  });
  document.getElementById("tv-groups").addEventListener("click", e => {
    const b = e.target.closest("button[data-g]"); if (!b) return;
    group = b.dataset.g; save();
    b.parentNode.querySelectorAll("button").forEach(x => x.setAttribute("aria-selected", x === b));
    renderList();
  });
  const $cc = document.getElementById("tv-cc");
  $cc.setAttribute("aria-pressed", cc);
  $cc.addEventListener("click", () => { cc = !cc; st("tgnTvCc", cc); $cc.setAttribute("aria-pressed", cc); renderScreens(); });
  document.querySelectorAll(".tv-modes .chip[data-m]").forEach(b => b.addEventListener("click", () => {
    mode = b.dataset.m; save();
    document.querySelectorAll(".tv-modes .chip[data-m]").forEach(x => x.setAttribute("aria-pressed", x === b));
    renderScreens(); renderList();
  }));
  document.querySelectorAll("#tv-groups button").forEach(x => x.setAttribute("aria-selected", x.dataset.g === group));
  document.querySelectorAll(".tv-modes .chip[data-m]").forEach(x => x.setAttribute("aria-pressed", x.dataset.m === mode));
  renderScreens(); renderList();
})();
