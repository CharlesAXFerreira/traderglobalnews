/* TV Trader: canais oficiais ao vivo no YouTube, mosaico e "Sua TV" (canais escolhidos pela pessoa). */
(function () {
  const CH = [
    { id: "UCvdwhh_fDyWccR42-rReZLw", n: "CNN Brasil", g: "br", d: "Notícias 24h" },
    { id: "UCqfm5IQhpMlfeAWMmVL_uNg", n: "CNN Brasil Money", g: "br", d: "Economia e mercados" },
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
  const ID_RE = /^UC[\w-]{22}$/;
  const st = (k, v) => v === undefined ? TGN.store.get(k) : TGN.store.set(k, v);
  const esc = TGN.esc;
  const VIDEOS = (window.TGN_TVVIDEOS && window.TGN_TVVIDEOS.ch) || {};

  /* Sua TV: lista guardada neste navegador. m = "live" (ao vivo) ou "last" (último vídeo publicado). */
  let mine = st("tgnTvMine");
  if (!Array.isArray(mine)) mine = [];
  mine = mine.filter(x => x && ID_RE.test(x.id)).map(x => ({ id: x.id, n: String(x.n || "Canal").slice(0, 60), m: x.m === "last" ? "last" : "live" }));
  const saveMine = () => { st("tgnTvMine", mine); st("tgnTvGroup", "mine"); };
  const cat = Object.fromEntries(CH.map(c => [c.id, c]));
  // Chave de cada tela: id do canal (catálogo) ou "my:<id>" (Sua TV). Um vídeo escolhido na lista fica em vids[tela].
  function info(key) {
    if (key && key.startsWith("my:")) {
      const id = key.slice(3), x = mine.find(y => y.id === id); if (!x) return null;
      const base = cat[id] || {};
      return { key, id, n: x.n, ch: base.ch, m: x.m, g: "mine", d: x.m === "last" ? "Último vídeo publicado" : "Ao vivo" };
    }
    const c = cat[key]; return c ? Object.assign({ key, m: "live" }, c) : null;
  }

  let group = st("tgnTvGroup") || "all";
  let mode = st("tgnTvMode") || "1";
  let cc = st("tgnTvCc") !== false; // legendas ligadas por padrão
  let slots = st("tgnTvSlots");
  if (!Array.isArray(slots) || slots.length !== 4 || !slots.every(s => info(s)))
    slots = ["UCvdwhh_fDyWccR42-rReZLw", "UCuiLR4p6wQ3xLEm15pEn1Xw", "UCIALMKvObZNtJ6AmdCLP7Lg", "UCEAZeUIeJs0IjQiqTCdVSIg"];
  let active = Math.min(st("tgnTvActive") || 0, 3);
  const vids = [null, null, null, null]; // {v, t} vídeo escolhido na lista da Sua TV
  let view = null; // na aba Sua TV: id do canal cujos vídeos estão abertos à direita
  const $s = document.getElementById("tv-screens"), $l = document.getElementById("tv-list"), $now = document.getElementById("tv-now");
  const watch = (c, v) => v ? "https://www.youtube.com/watch?v=" + v.v : "https://www.youtube.com/channel/" + c.id + (c.m === "last" ? "/videos" : "/live");
  const wantLive = (c, slot) => !vids[slot] && c.m !== "last";

  /* ch: canal 24h, o YouTube acha a live atual sozinho. Sem ch: lista de lives do canal (UULV).
     "Último vídeo": lista de envios do canal (UU), o mais novo primeiro. */
  function embed(c, v) {
    let u;
    if (v) u = "https://www.youtube.com/embed/" + v.v + "?";
    else if (c.m === "last") u = "https://www.youtube.com/embed/videoseries?list=UU" + c.id.slice(2) + "&";
    else if (c.ch) u = "https://www.youtube.com/embed/live_stream?channel=" + c.id + "&";
    else u = "https://www.youtube.com/embed/videoseries?list=UULV" + c.id.slice(2) + "&";
    return u + "autoplay=1&mute=1&playsinline=1&rel=0&hl=pt-BR&enablejsapi=1&origin=" + encodeURIComponent(location.origin) + (cc ? "&cc_load_policy=1&cc_lang_pref=pt" : "");
  }

  /* Controle dos players pela API oficial do YouTube:
     - só a tela escolhida tem som; as outras ficam mudas;
     - ao começar a tocar uma live, pula para o ponto ao vivo;
     - se a lista de lives começar num vídeo que não está ao vivo, avança para o próximo. */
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

  /* Mini TV das outras páginas: guarda o que a tela com som está tocando. */
  let offTimer = null;
  function remember(o, on) {
    const c = info(slots[o.slot]); if (!c) return;
    let sound = false; try { sound = !o.p.isMuted(); } catch (e) {}
    let tm = 0; try { if (vids[o.slot] && !(o.p.getVideoData() || {}).isLive) tm = Math.floor(o.p.getCurrentTime()); } catch (e) {}
    st("tgnTvMini", { id: c.id, n: c.n, ch: !!c.ch, m: c.m, v: vids[o.slot] ? vids[o.slot].v : "", tm, on, sound });
  }
  function playingNow() {
    for (const o of players.values()) {
      if (!soundFor(o.slot)) continue;
      try { const s = o.p.getPlayerState(); if (s === 1 || s === 3) return o; } catch (e) {}
    }
    return null;
  }
  // Ao sair da página, confirma o canal que estava tocando (o navegador pode pausar o vídeo antes de sair).
  window.addEventListener("pagehide", () => { clearTimeout(offTimer); const o = playingNow(); if (o) remember(o, true); });
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href]"); if (!a || a.target === "_blank") return;
    clearTimeout(offTimer); const o = playingNow(); if (o) remember(o, true);
  }, true);

  function attach(iframe, slot) {
    api().then(() => {
      if (!iframe.isConnected) return;
      const o = { slot, skips: 0, jumped: "" };
      o.p = new YT.Player(iframe, { events: {
        onReady: () => { try { soundFor(slot) ? o.p.unMute() : o.p.mute(); o.p.playVideo(); } catch (e) {} },
        onStateChange: ev => {
          if (soundFor(o.slot)) {
            if (ev.data === YT.PlayerState.PLAYING) { clearTimeout(offTimer); remember(o, true); }
            // Pausa de verdade só conta depois de um instante (sair da página também pausa).
            if (ev.data === YT.PlayerState.PAUSED) { clearTimeout(offTimer); offTimer = setTimeout(() => remember(o, false), 1500); }
          }
          if (ev.data !== YT.PlayerState.PLAYING) return;
          const c = info(slots[o.slot]);
          let d = {}; try { d = o.p.getVideoData() || {}; } catch (e) {}
          if (d.isLive) {
            if (o.jumped !== d.video_id) { o.jumped = d.video_id; try { o.p.seekTo(o.p.getDuration() + 60, true); } catch (e) {} }
          } else if (c && wantLive(c, o.slot) && !c.ch && o.skips < 8) {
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
    const c = info(slots[i]), four = mode === "4";
    const d = document.createElement("div");
    d.className = "tv-screen" + (four && i === active ? " on" : "");
    d.innerHTML = '<iframe title="' + esc(c.n) + '" src="' + embed(c, vids[i]) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>' +
      (four ? '<button class="tv-pick" data-i="' + i + '" aria-label="Escolher tela ' + (i + 1) + ' e ouvir o som dela">' + (i + 1) + ' · ' + esc(c.n) + (i === active ? " 🔊" : "") + '</button>' : "");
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
  function replaceActive() {
    if (mode === "4") { const old = $s.children[active]; detach(old); $s.replaceChild(screen(active), old); renderNow(); }
    else renderScreens();
  }
  function renderNow() {
    const c = info(slots[active]), v = vids[active];
    const pill = v ? '<span class="pill off">VÍDEO</span>' : c.m === "last" ? '<span class="pill off">ÚLTIMO VÍDEO</span>' : '<span class="pill">AO VIVO</span>';
    $now.innerHTML = '<div>' + pill + ' <strong>' + esc(c.n) + '</strong> <span class="muted">' + esc(v ? v.t : c.d) + '</span>' +
      (mode === "4" ? ' <span class="muted small">· o som sai só da tela marcada 🔊. Clique no nome de outra tela para ouvir ela, ou num canal da lista para trocar o canal dela</span>' : "") +
      '</div><a class="btn" href="' + watch(c, v) + '" target="_blank" rel="noopener">Abrir no YouTube</a>';
  }

  /* Lista da direita */
  function renderList() {
    if (group === "mine") return view ? renderVideos() : renderMine();
    const cur = slots[active];
    const list = CH.filter(c => group === "all" || c.g === group);
    $l.innerHTML = '<ul>' + list.map(c =>
      '<li><button data-id="' + c.id + '"' + (c.id === cur ? ' aria-current="true"' : "") + '><span class="tv-flag">' + (c.g === "br" ? "BR" : "INT") + '</span><span><strong>' + esc(c.n) + '</strong><em>' + esc(c.d) + '</em></span></button></li>').join("") + '</ul>';
  }
  let savedMsg = "";
  function renderMine() {
    const cur = slots[active];
    const opts = CH.filter(c => !mine.some(x => x.id === c.id)).map(c => '<option value="' + c.id + '">' + esc(c.n) + '</option>').join("");
    const form =
      '<form class="mine-add" id="mine-add"><strong>Adicionar canal à Sua TV</strong>' +
      (opts ? '<label>Da lista do site<select name="cat"><option value="">Escolha um canal</option>' + opts + '</select></label>' : "") +
      '<label>Ou cole o link do canal no YouTube<input name="link" placeholder="youtube.com/@nomedocanal ou @nomedocanal" autocomplete="off"></label>' +
      '<label>Nome para mostrar (opcional)<input name="nome" maxlength="60" autocomplete="off"></label>' +
      '<div class="seg" role="group" aria-label="O que tocar"><button type="button" data-addmode="live" aria-pressed="true">Ao vivo</button><button type="button" data-addmode="last" aria-pressed="false">Último vídeo</button></div>' +
      '<button class="btn mine-save" type="submit">Salvar na Sua TV</button><p class="mine-msg' + (savedMsg ? " ok" : "") + '" id="mine-msg" role="status">' + esc(savedMsg) + '</p>' +
      '<p class="mine-help">Vale o link do canal (youtube.com/@nome ou youtube.com/channel/UC...), só o @nome ou o ID do canal. Seus canais ficam salvos neste navegador e continuam aqui quando você voltar.</p></form>';
    savedMsg = "";
    $l.innerHTML = form +
      '<div class="mine-title">Seus canais <span>' + mine.length + '</span></div>' +
      (mine.length ? '<ul>' + mine.map(x =>
        '<li class="mine-row"><button data-my="' + x.id + '"' + ("my:" + x.id === cur ? ' aria-current="true"' : "") + '><span class="tv-flag">TV</span><span><strong>' + esc(x.n) + '</strong><em>Toque para assistir e ver os vídeos</em></span></button>' +
        '<div class="mine-ctl"><div class="seg" role="group" aria-label="O que tocar">' +
        '<button data-mode="live" data-id="' + x.id + '" aria-pressed="' + (x.m === "live") + '">Ao vivo</button>' +
        '<button data-mode="last" data-id="' + x.id + '" aria-pressed="' + (x.m === "last") + '">Último vídeo</button></div>' +
        '<button class="mine-x" data-del="' + x.id + '" aria-label="Tirar ' + esc(x.n) + ' da Sua TV">✕</button></div></li>').join("") + '</ul>'
        : '<p class="mine-empty">Nenhum canal ainda. Adicione acima os canais que você mais assiste e escolha, para cada um, a transmissão ao vivo ou o último vídeo publicado.</p>');
  }
  function renderVideos() {
    const x = mine.find(y => y.id === view);
    if (!x) { view = null; return renderMine(); }
    const list = VIDEOS[x.id] || [];
    const cur = vids[active] && slots[active] === "my:" + x.id ? vids[active].v : "";
    $l.innerHTML = '<div class="vid-head"><button class="vid-back" data-back="1">‹ Seus canais e adicionar</button><strong>' + esc(x.n) + '</strong>' +
      '<button class="chip vid-live" data-my="' + x.id + '">' + (x.m === "last" ? "Último vídeo" : "Ao vivo") + '</button></div>' +
      (list.length ? '<ul class="vid-list">' + list.map(v =>
        '<li><button data-v="' + esc(v.v) + '" data-t="' + esc(v.t) + '"' + (v.v === cur ? ' aria-current="true"' : "") + '>' +
        '<img src="https://i.ytimg.com/vi/' + esc(v.v) + '/mqdefault.jpg" alt="" loading="lazy" width="120" height="68">' +
        '<span><strong>' + esc(v.t) + '</strong><em>' + esc(TGN.ago(v.d)) + '</em></span></button></li>').join("") + '</ul>'
        : '<p class="mine-empty">A lista de vídeos deste canal ainda não está no site. O player já toca o canal: use o botão de lista dentro do player para escolher outros vídeos, ou "Abrir no YouTube". Para ter a lista aqui, peça para incluir o canal no robô do site.</p>');
  }

  /* Aceita ID (UC...), link com /channel/UC..., link com @nome ou só @nome. */
  function parseChannel(s) {
    s = (s || "").trim();
    const m = s.match(/(UC[\w-]{22})/);
    if (m && ID_RE.test(m[1])) return { id: m[1] };
    const h = s.match(/@([\w.\-]{3,40})/) || s.match(/^([\w.\-]{3,40})$/);
    return h ? { h: h[1].toLowerCase() } : null;
  }
  /* @nome -> ID: primeiro a lista do site, depois a API pública do Invidious (aceita chamadas do navegador). */
  const INV = ["https://inv.nadeko.net", "https://yewtu.be", "https://invidious.nerdvpn.de", "https://inv.tux.pizza"];
  async function resolveHandle(h) {
    const known = (window.TGN_TVVIDEOS && window.TGN_TVVIDEOS.handles) || {};
    if (known[h]) return known[h];
    for (const b of INV) {
      try {
        const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000);
        const r = await fetch(b + "/api/v1/resolveurl?url=" + encodeURIComponent("https://www.youtube.com/@" + h), { signal: c.signal });
        clearTimeout(t);
        if (!r.ok) continue;
        const j = await r.json(); const id = j.ucid || j.browseId;
        if (ID_RE.test(id || "")) return id;
      } catch (e) {}
    }
    return null;
  }
  function playKey(key, v) {
    slots[active] = key; vids[active] = v || null; save(); replaceActive(); renderList();
  }

  $l.addEventListener("click", e => {
    const t = e.target;
    let b;
    if ((b = t.closest("button[data-back]"))) { view = null; return renderList(); }
    if ((b = t.closest("button[data-del]"))) {
      const id = b.dataset.del; mine = mine.filter(x => x.id !== id); saveMine();
      if (slots.includes("my:" + id)) { slots = slots.map(s => s === "my:" + id ? (cat[id] ? id : CH[0].id) : s); save(); renderScreens(); }
      return renderList();
    }
    if ((b = t.closest("button[data-mode]"))) {
      const x = mine.find(y => y.id === b.dataset.id); if (!x) return;
      x.m = b.dataset.mode; saveMine();
      if (slots[active] === "my:" + x.id) playKey("my:" + x.id);
      return renderList();
    }
    if ((b = t.closest("button[data-addmode]"))) {
      b.parentNode.querySelectorAll("button").forEach(y => y.setAttribute("aria-pressed", y === b)); return;
    }
    if ((b = t.closest("button[data-v]"))) { playKey("my:" + view, { v: b.dataset.v, t: b.dataset.t }); return; }
    if ((b = t.closest("button[data-my]"))) { view = b.dataset.my; playKey("my:" + view); return; }
    if ((b = t.closest("button[data-id]"))) { playKey(b.dataset.id); }
  });
  $l.addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, msg = document.getElementById("mine-msg"), btn = f.querySelector('button[type="submit"]');
    msg.className = "mine-msg";
    let id = f.cat && f.cat.value, handle = "";
    if (!id) {
      const p = parseChannel(f.link.value);
      if (!p) { msg.textContent = f.link.value.trim() ? "Não reconheci esse link. Use o link do canal (com @nome ou /channel/UC...) ou só o @nome." : "Escolha um canal da lista ou cole o link do canal."; return; }
      if (p.id) id = p.id;
      else {
        handle = p.h; btn.disabled = true; msg.className = "mine-msg wait"; msg.textContent = "Procurando @" + handle + " no YouTube…";
        id = await resolveHandle(handle);
        btn.disabled = false;
        if (!id) { msg.className = "mine-msg"; msg.textContent = "Não consegui achar @" + handle + " agora. Confira o nome ou tente de novo em alguns minutos. Se preferir, cole o ID do canal (começa com UC)."; return; }
      }
    }
    if (mine.some(x => x.id === id)) { msg.textContent = "Esse canal já está na Sua TV."; return; }
    const m = f.querySelector('[data-addmode][aria-pressed="true"]').dataset.addmode;
    mine.push({ id, n: (f.nome.value.trim() || (cat[id] && cat[id].n) || (handle ? "@" + handle : "Meu canal")).slice(0, 60), m }); saveMine();
    const nm = mine[mine.length - 1].n;
    view = null; savedMsg = "✓ " + nm + " foi salvo na Sua TV. Pode adicionar outro.";
    playKey("my:" + id);
    TGN.toast && TGN.toast("Canal salvo na Sua TV");
  });
  $s.addEventListener("click", e => {
    const b = e.target.closest(".tv-pick"); if (!b) return;
    active = +b.dataset.i; save();
    [...$s.children].forEach((el, i) => {
      el.classList.toggle("on", i === active);
      const pk = el.querySelector(".tv-pick"); if (pk) pk.textContent = (i + 1) + " · " + info(slots[i]).n + (i === active ? " 🔊" : "");
    });
    applySound(); renderNow(); renderList();
  });
  document.getElementById("tv-groups").addEventListener("click", e => {
    const b = e.target.closest("button[data-g]"); if (!b) return;
    group = b.dataset.g; view = null; save();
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
