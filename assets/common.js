/* Partes comuns: cabeçalho, régua das sessões, tema, widgets TradingView, utilidades de notícias. */
(function () {
  const TGN = (window.TGN = {});
  const NAV = [
    ["index.html", "Início"],
    ["painel.html", "Painel"],
    ["resumo.html", "Jornal"],
    ["noticias.html", "Notícias"],
    ["tv.html", "TV Trader"],
    ["escritorio.html", "Escritório"],
    ["jogo.html", "Jogo"],
    ["cotacoes.html", "Cotações"],
    ["graficos.html", "Gráficos"],
    ["calendario.html", "Calendário"],
    ["juros.html", "Juros"],
    ["impacto.html", "Impacto"],
    ["scanner.html", "Scanner"],
    ["sessoes.html", "Sessões"],
    ["sentimento.html", "Sentimento"],
    ["correlacao.html", "Correlação"],
    ["analise.html", "Análise"],
    ["ferramentas.html", "Ferramentas"],
    ["glossario.html", "Glossário"],
  ];
  const here = ((location.pathname.split("/").pop() || "index.html").toLowerCase()).replace(/^escritorio-.*\.html$/, "escritorio.html");
  const icon = {
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    news: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 20h18M5 16l4-5 4 3 6-8"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    bookmarkOn: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.4z"/></svg>',
  };
  TGN.icon = icon;

  /* ---------- utilidades ---------- */
  TGN.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  TGN.safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");
  TGN.ago = function (iso) {
    if (!iso) return "";
    const m = Math.round((Date.now() - new Date(iso)) / 60000);
    if (m < 1) return "agora";
    if (m < 60) return `há ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `há ${h} h`;
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
  };
  TGN.hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString("pt-BR", { timeZone: TGN.tz, hour: "2-digit", minute: "2-digit" }) : "");
  TGN.nf = (v, d = 2) => (v == null || isNaN(v) ? "–" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  TGN.CATS = { forex: "Forex", mercados: "Mercados", geopolitica: "Geopolítica", bancos: "Bancos centrais" };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  TGN.store = store;

  /* Fuso horário escolhido pelo visitante (padrão: Brasília). */
  TGN.TZS = [
    ["America/Sao_Paulo", "Brasília"], ["America/Manaus", "Manaus"], ["America/Rio_Branco", "Rio Branco"], ["America/Noronha", "Noronha"],
    ["Europe/Lisbon", "Lisboa"], ["Europe/London", "Londres"], ["America/New_York", "Nova York"], ["UTC", "UTC"],
    ["Europe/Berlin", "Frankfurt"], ["Asia/Tokyo", "Tóquio"], ["Australia/Sydney", "Sydney"],
  ];
  TGN.tz = store.get("tgnTz", "America/Sao_Paulo");
  if (!TGN.TZS.some((z) => z[0] === TGN.tz)) TGN.tz = "America/Sao_Paulo";
  TGN.tzName = () => (TGN.TZS.find((z) => z[0] === TGN.tz) || [, "Brasília"])[1];
  TGN.setTz = (tz) => { store.set("tgnTz", tz); location.reload(); };

  TGN.toast = function (msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
  };

  /* Notícias salvas (ficam só neste navegador). */
  TGN.saved = {
    all: () => store.get("tgnSaved", []),
    has: (link) => TGN.saved.all().some((x) => x.link === link),
    toggle(it) {
      let a = TGN.saved.all();
      if (a.some((x) => x.link === it.link)) { a = a.filter((x) => x.link !== it.link); TGN.toast("Removida das salvas"); }
      else { a.unshift(it); TGN.toast("Notícia salva"); }
      store.set("tgnSaved", a.slice(0, 200));
      document.dispatchEvent(new CustomEvent("tgn:saved"));
    },
  };

  /* Assuntos acompanhados pelo trader. Conta quantas manchetes citam cada um. */
  const TOPICS = [
    ["Fed", /\b(fed|federal reserve|powell|fomc)\b/i], ["BCE", /\b(bce|ecb|lagarde)\b/i], ["Copom e Selic", /\b(copom|selic|galípolo)\b/i],
    ["Dólar", /\b(dólar|dolar|dollar|usd)\b/i], ["Euro", /\b(euro|eur\/usd)\b/i], ["Iene", /\b(iene|yen|boj|usd\/jpy)\b/i], ["Libra", /\b(libra esterlina|pound|sterling|gbp)\b/i],
    ["Ouro", /\b(ouro|gold)\b/i], ["Petróleo", /\b(petróleo|petroleo|oil|opep|opec|brent)\b/i], ["Bitcoin", /\b(bitcoin|btc|cripto)/i],
    ["Inflação", /\b(inflação|inflation|ipca|cpi)\b/i], ["Juros", /\b(juros|rates?|treasur)/i], ["Tarifas", /\b(tarifa|tariff)/i],
    ["China", /\b(china|chinês|chinesa|pequim|beijing|xi jinping)\b/i], ["EUA", /\b(eua|trump|casa branca|white house|washington)\b/i],
    ["Rússia e Ucrânia", /\b(rússia|russia|ucrânia|ukraine|putin|zelensky|kremlin)\b/i], ["Oriente Médio", /\b(israel|gaza|irã|iran|hamas|hezbollah|líbano|síria|iêmen)\b/i],
    ["Japão", /\b(japão|japan|tóquio|tokyo)\b/i], ["Europa", /\b(europa|europe|alemanha|germany|frança|france|ue)\b/i],
    ["Ibovespa", /\b(ibovespa|b3)\b/i], ["Wall Street", /\b(wall street|s&p|nasdaq|dow jones)\b/i], ["Payroll e emprego", /\b(payroll|emprego|desemprego|jobs|nfp)\b/i],
    ["América Latina", /\b(argentina|milei|venezuela|maduro|méxico|mexico|chile|colômbia)\b/i], ["Governo Lula", /\b(lula|haddad|fiscal|arcabouço)\b/i],
  ];
  TGN.TOPICS = TOPICS;
  TGN.topicCounts = function (items, hours = 48) {
    const since = Date.now() - hours * 3600e3;
    const recent = items.filter((i) => !i.date || new Date(i.date) > since);
    return TOPICS.map(([name, re]) => ({ name, n: recent.filter((i) => re.test(i.title + " " + (i.summary || ""))).length }))
      .filter((t) => t.n > 1).sort((a, b) => b.n - a.n);
  };
  TGN.topicRegex = (name) => (TOPICS.find((t) => t[0] === name) || [])[1];

  /* HTML de uma notícia. variant: feed | list | timeline | lead | side */
  TGN.item = function (it, variant = "feed") {
    const { esc, safeUrl } = TGN;
    const link = safeUrl(it.link);
    const kicker = `<span class="kicker ${esc(it.category)}">${esc(TGN.CATS[it.category] || "")}</span>`;
    const meta = `<div class="meta">${variant === "timeline" ? "" : kicker}<span class="src">${esc(it.source)}</span>${variant === "timeline" ? "" : `<span>${TGN.ago(it.date)}</span>`}${it.lang === "en" ? '<span class="en" title="Em inglês">EN</span>' : ""}</div>`;
    const title = `<a href="${link}" target="_blank" rel="noopener">${esc(it.title)}</a>`;
    const saved = TGN.saved.has(it.link);
    const acts = `<div class="acts" data-link="${esc(it.link)}">
      <button type="button" data-act="save" aria-pressed="${saved}" class="${saved ? "saved" : ""}" title="Salvar para ler depois">${saved ? icon.bookmarkOn : icon.bookmark}<span>${saved ? "Salva" : "Salvar"}</span></button>
      <a href="https://wa.me/?text=${encodeURIComponent(it.title + " " + it.link)}" target="_blank" rel="noopener" title="Enviar no WhatsApp">${icon.wa}<span>WhatsApp</span></a>
      <button type="button" data-act="share" title="Compartilhar">${icon.share}<span class="sr">Compartilhar</span></button>
      ${it.lang === "en" ? `<a href="https://translate.google.com/translate?sl=en&tl=pt&u=${encodeURIComponent(it.link)}" target="_blank" rel="noopener">Traduzir</a>` : ""}
    </div>`;
    const summary = it.summary ? `<p>${esc(it.summary)}</p>` : "";
    if (variant === "timeline") return `<article><time datetime="${esc(it.date || "")}">${TGN.hhmm(it.date)}</time><div>${meta}<h3>${title}</h3>${summary}</div></article>`;
    if (variant === "list") return `<article>${meta}<h3>${title}</h3></article>`;
    if (variant === "side") return `<article>${meta}<h3 class="hl">${title}</h3></article>`;
    if (variant === "lead") return `<article class="lead-main">${it.image ? `<div class="pic" style="background-image:url('${esc(safeUrl(it.image))}')" role="img" aria-label=""></div>` : ""}${meta}<h2 class="hl">${title}</h2>${summary}${acts}</article>`;
    return `<article class="${it.image ? "" : "noimg"}">${it.image ? `<img class="thumb" loading="lazy" src="${esc(safeUrl(it.image))}" alt="" onerror="this.parentNode.classList.add('noimg');this.remove()">` : ""}<div>${meta}<h3>${title}</h3>${summary}${acts}</div></article>`;
  };
  TGN.byLink = {};
  TGN.indexNews = (items) => items.forEach((i) => (TGN.byLink[i.link] = i));
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".acts [data-act]");
    if (!b) return;
    const link = b.closest(".acts").dataset.link;
    const it = TGN.byLink[link] || TGN.saved.all().find((x) => x.link === link);
    if (!it) return;
    if (b.dataset.act === "save") {
      TGN.saved.toggle(it);
      const on = TGN.saved.has(link);
      b.setAttribute("aria-pressed", on); b.classList.toggle("saved", on);
      b.innerHTML = `${on ? icon.bookmarkOn : icon.bookmark}<span>${on ? "Salva" : "Salvar"}</span>`;
    } else if (b.dataset.act === "share") {
      if (navigator.share) { try { await navigator.share({ title: it.title, url: it.link }); } catch (err) {} }
      else { try { await navigator.clipboard.writeText(it.link); TGN.toast("Link copiado"); } catch (err) { TGN.toast("Não foi possível copiar o link"); } }
    }
  });

  /* ---------- tema ---------- */
  const root = document.documentElement;
  if (!root.dataset.theme) root.dataset.theme = store.get("tgnTheme", null) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  TGN.theme = () => root.dataset.theme;
  function setTheme(t) {
    root.dataset.theme = t; store.set("tgnTheme", t);
    document.querySelectorAll(".theme").forEach((b) => { b.innerHTML = t === "dark" ? icon.sun : icon.moon; b.title = t === "dark" ? "Usar tema claro" : "Usar tema escuro"; });
    TGN.widgets.forEach((w) => TGN.tv(w.target, w.name, w.config, true));
  }

  /* ---------- widgets TradingView (grátis, com crédito obrigatório) ---------- */
  TGN.widgets = [];
  TGN.tv = function (target, name, config, rerender) {
    const box = typeof target === "string" ? document.getElementById(target) : target;
    if (!box) return;
    if (!rerender) TGN.widgets.push({ target: box, name, config });
    box.innerHTML = "";
    const c = document.createElement("div");
    c.className = "tradingview-widget-container"; c.style.height = "100%";
    const w = document.createElement("div");
    w.className = "tradingview-widget-container__widget"; w.style.height = "100%";
    c.appendChild(w);
    const s = document.createElement("script");
    s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`; s.async = true;
    s.innerHTML = JSON.stringify(Object.assign({ locale: "br", colorTheme: TGN.theme(), isTransparent: true }, config));
    c.appendChild(s); box.appendChild(c);
  };
  /* Widget oficial e gratuito do FinancialJuice (manchetes urgentes em tempo real). */
  TGN.fj = function (id, height) {
    const el = document.getElementById(id);
    if (!el) return;
    const dark = TGN.theme() === "dark";
    const make = () => new window.FJWidgets.createWidget({
      container: id, mode: dark ? "Dark" : "Light", width: Math.max(280, el.clientWidth) + "px", height: (height || 520) + "px",
      backColor: dark ? "12201c" : "f7f9f6", fontColor: dark ? "e4ece7" : "13201c", widgetType: "NEWS",
    });
    if (window.FJWidgets) return make();
    const s = document.createElement("script");
    s.id = "FJ-Widgets"; s.src = "https://feed.financialjuice.com/widgets/widgets.js?r=" + Math.floor(Math.random() * 1e4);
    s.onload = make;
    document.head.appendChild(s);
  };

  TGN.SYMBOLS = [
    { proName: "FX:EURUSD", title: "EUR/USD" }, { proName: "FX:GBPUSD", title: "GBP/USD" }, { proName: "FX:USDJPY", title: "USD/JPY" },
    { proName: "FX_IDC:USDBRL", title: "USD/BRL" }, { proName: "FX:AUDUSD", title: "AUD/USD" }, { proName: "FX:USDCHF", title: "USD/CHF" },
    { proName: "FX:USDCAD", title: "USD/CAD" }, { proName: "CAPITALCOM:DXY", title: "Índice dólar" }, { proName: "OANDA:XAUUSD", title: "Ouro" },
    { proName: "TVC:USOIL", title: "Petróleo WTI" }, { proName: "FOREXCOM:SPXUSD", title: "S&P 500" }, { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
  ];
  window.TGN_SYMBOLS = TGN.SYMBOLS;

  /* ---------- sessões do mercado ---------- */
  const SESSIONS = [
    { name: "Sydney", tz: "Australia/Sydney", open: 7, close: 16, row: 0 },
    { name: "Tóquio", tz: "Asia/Tokyo", open: 9, close: 18, row: 1 },
    { name: "Londres", tz: "Europe/London", open: 8, close: 17, row: 0 },
    { name: "Nova York", tz: "America/New_York", open: 8, close: 17, row: 1 },
  ];
  function parts(tz, d) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
    return { wd: p.weekday, y: +p.year, m: +p.month, d: +p.day, h: (+p.hour % 24) + +p.minute / 60 };
  }
  // instante (Date) em que o relógio do fuso tz marca "hora" no dia local de "ref"
  function atLocal(tz, ref, hour) {
    const p = parts(tz, ref);
    const guess = Date.UTC(p.y, p.m - 1, p.d, hour);
    const q = parts(tz, new Date(guess));
    const off = Date.UTC(q.y, q.m - 1, q.d, Math.floor(q.h), Math.round((q.h % 1) * 60)) - guess;
    return new Date(guess - off);
  }
  const brtMin = (d) => { const p = parts(TGN.tz, d); return p.h * 60; };
  TGN.parts = parts; TGN.atLocal = (tz, ref, h) => atLocal(tz, ref, h); TGN.tzMin = brtMin;
  function weekendClosed(d) {
    const ny = parts("America/New_York", d);
    return ny.wd === "Sat" || (ny.wd === "Fri" && ny.h >= 17) || (ny.wd === "Sun" && ny.h < 17);
  }
  TGN.sessions = function (d = new Date()) {
    const wk = weekendClosed(d);
    return SESSIONS.map((s) => {
      const lp = parts(s.tz, d);
      const open = !wk && !["Sat", "Sun"].includes(lp.wd) && lp.h >= s.open && lp.h < s.close;
      const o = atLocal(s.tz, d, s.open), c = atLocal(s.tz, d, s.close);
      return { ...s, isOpen: open, startMin: brtMin(o), endMin: brtMin(c), openAt: o, closeAt: c };
    });
  };
  window.TGN_sessionStatus = (d) => TGN.sessions(d).map((s) => ({ ...s, open: s.isOpen }));
  TGN.brtTime = (d) => d.toLocaleTimeString("pt-BR", { timeZone: TGN.tz, hour: "2-digit", minute: "2-digit" });

  function renderRail() {
    const el = document.getElementById("rail-track");
    if (!el) return;
    const now = new Date();
    const ss = TGN.sessions(now);
    const pct = (m) => (m / 1440) * 100;
    const rows = [0, 1].map((r) => {
      const spans = ss.filter((s) => s.row === r).map((s) => {
        const segs = s.endMin > s.startMin ? [[s.startMin, s.endMin]] : [[s.startMin, 1440], [0, s.endMin]];
        const main = segs.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
        return segs.map((g) => `<span class="${s.isOpen ? "on" : ""}" style="left:${pct(g[0])}%;width:${pct(g[1] - g[0])}%"></span>${g === main ? `<em class="lb" style="left:${pct(g[0])}%">${s.name}</em>` : ""}`).join("");
      }).join("");
      return `<div class="rail-band r${r}">${spans}</div>`;
    }).join("");
    const hours = [0, 3, 6, 9, 12, 15, 18, 21].map((h) => `<i style="left:${pct(h * 60)}%">${h}h</i>`).join("");
    const wk = weekendClosed(now);
    el.innerHTML = rows + `<div class="rail-hours">${hours}</div>` + (wk ? `<div class="rail-weekend">Fim de semana: mercado de câmbio fechado</div>` : `<div class="rail-now" style="left:${pct(brtMin(now))}%" title="Agora"></div>`);
    const open = ss.filter((s) => s.isOpen).map((s) => s.name);
    let status;
    if (wk) {
      const ny = parts("America/New_York", now);
      const sunday = new Date(now.getTime() + ((7 - ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(ny.wd)) % 7) * 864e5);
      status = `Fechado. Abre domingo às ${TGN.brtTime(atLocal("America/New_York", sunday, 17))}`;
    } else status = open.length ? `Abertas: ${open.join(" e ")}` : "Entre sessões";
    const st = document.getElementById("rail-status");
    if (!st.querySelector("select")) {
      st.innerHTML = `<strong><label class="sr" for="tz-pick">Fuso horário</label><select id="tz-pick" class="tz-pick" title="Escolher fuso horário">${TGN.TZS.map(([z, n]) => `<option value="${z}"${z === TGN.tz ? " selected" : ""}>${n}</option>`).join("")}</select> <span id="rail-clock"></span></strong><span class="muted" id="rail-msg"></span>`;
      st.querySelector("select").addEventListener("change", (e) => TGN.setTz(e.target.value));
    }
    document.getElementById("rail-clock").textContent = TGN.brtTime(now);
    document.getElementById("rail-msg").textContent = status;
  }

  /* ---------- montagem da página ---------- */
  /* Menu em grupos: cada página do NAV entra no grupo indicado aqui. Página nova sem grupo cai em "Mercado". */
  const SOLO = ["index.html", "painel.html", "escritorio.html"];
  const GROUPS = [
    ["Notícias", ["noticias.html", "resumo.html", "calendario.html", "impacto.html", "tv.html"]],
    ["Mercado", ["cotacoes.html", "graficos.html", "scanner.html", "sessoes.html", "sentimento.html", "correlacao.html", "juros.html", "analise.html"]],
    ["Ferramentas", ["ferramentas.html", "glossario.html", "jogo.html"]],
  ];
  const groupOf = (h) => SOLO.includes(h) ? null : (GROUPS.find(([, hs]) => hs.includes(h)) || GROUPS[1])[0];
  const pagesOf = (g) => NAV.filter(([h]) => groupOf(h) === g).sort((a, b) => {
    const hs = GROUPS.find(([n]) => n === g)[1], ia = hs.indexOf(a[0]), ib = hs.indexOf(b[0]);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const SUB = { "noticias.html": "Todas as notícias", "ferramentas.html": "Calculadoras" };
  const cur = (h) => (h === here ? ' aria-current="page"' : "");
  /* Ordem do topo: Início, Painel, os grupos e, por último, o Escritório. */
  const solo = (h) => NAV.filter((n) => n[0] === h).map(([h, t]) => `<a href="${h}"${cur(h)}>${t}</a>`);
  const navItems = [...solo("index.html"), ...solo("painel.html"), ...GROUPS.map(([g]) => g).filter((g) => pagesOf(g).length), ...solo("escritorio.html")];
  const navLinks = navItems.map((it) => {
    if (it.startsWith("<a")) return it;
    const pages = pagesOf(it), on = pages.some(([h]) => h === here), id = "menu-" + it.normalize("NFD").replace(/[^a-z]/gi, "").toLowerCase();
    return `<div class="dd${on ? " on" : ""}"><button type="button" class="dd-btn" aria-expanded="false" aria-controls="${id}">${it}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>` +
      `<div class="dd-menu" id="${id}">${pages.map(([h, t]) => `<a href="${h}"${cur(h)}>${SUB[h] || t}</a>`).join("")}</div></div>`;
  }).join("");
  const themeBtn = () => `<button class="icon-btn theme" type="button" aria-label="Trocar tema">${TGN.theme() === "dark" ? icon.sun : icon.moon}</button>`;
  const header = `
  <a class="sr" href="#conteudo">Pular para o conteúdo</a>
  <header class="site"><div class="wrap mast">
    <a class="logo hl" href="index.html" aria-label="TraderGlobalNews, início">Trader<b>Global</b>News</a>
    <nav class="main" aria-label="Seções">${navLinks}</nav>
    <a class="icon-btn" href="noticias.html#busca" aria-label="Buscar notícias">${icon.search}</a>
    ${themeBtn()}
  </div></header>
  <div class="rail" aria-label="Sessões do mercado de câmbio no seu fuso horário"><div class="wrap">
    <div class="rail-status" id="rail-status"></div>
    <div class="rail-track" id="rail-track"></div>
  </div></div>
  <div class="ticker" id="ticker"></div>
  <div class="brk-bar" id="brk-bar" hidden></div>`;

  const bottom = [["index.html", "Início", icon.home], ["painel.html", "Painel", icon.cal], ["noticias.html", "Notícias", icon.news], ["cotacoes.html", "Cotações", icon.chart]];
  const bottomNav = `
  <nav class="bottom-nav" aria-label="Navegação rápida">
    ${bottom.map(([h, t, i]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ""}>${i}${t}</a>`).join("")}
    <button type="button" id="more-btn" aria-expanded="false" aria-controls="more-sheet">${icon.more}Mais</button>
  </nav>
  <div class="more-sheet" id="more-sheet">${[[null, NAV.filter(([h]) => !groupOf(h))], ...GROUPS.map(([g]) => [g, pagesOf(g)])].map(([g, ps]) => {
    const list = ps.filter(([h]) => !bottom.some((b) => b[0] === h)).map(([h, t]) => `<a href="${h}"${cur(h)}>${SUB[h] || t}</a>`);
    if (g === "Notícias") list.push(`<a href="noticias.html#salvas">Notícias salvas</a>`);
    return list.length ? `${g ? `<h5>${g}</h5>` : ""}${list.join("")}` : "";
  }).join("")}</div>`;

  const footer = `
  <footer class="site"><div class="wrap cols">
    <div>
      <h4 class="hl" style="font-size:22px">Trader<b style="color:var(--cedula)">Global</b>News</h4>
      <p>Notícias e ferramentas para quem opera câmbio. Atualizado a cada 30 minutos.</p>
      <p><strong>Aviso de risco.</strong> Operar forex e CFDs tem alto risco e pode levar à perda de todo o capital. Nada aqui é recomendação de investimento.</p>
    </div>
    <div><h4>Seções</h4><ul>${NAV.map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join("")}</ul></div>
    <div><h4>Fontes</h4>
      <p>As notícias pertencem aos veículos citados. Mostramos título, resumo curto e link para a matéria original.</p>
      <p>Cotações e gráficos: <a href="https://br.tradingview.com/" target="_blank" rel="noopener">TradingView</a>. Calendário econômico: Forex Factory, IBGE, Banco Central, Myfxbook e FinancialJuice. Indicadores do Brasil: Banco Central (SGS). Posição dos grandes: CFTC (EUA). Faixa de cotações: AwesomeAPI. Câmbio das calculadoras: Frankfurter (BCE). Breaking news: manchetes de <a href=\"https://www.financialjuice.com\" target=\"_blank\" rel=\"noopener\">FinancialJuice</a>, InvestingLive e dos feeds do site, com link para a fonte.</p>
    </div>
  </div></footer>`;

  const main = document.querySelector("main");
  if (main && !main.id) main.id = "conteudo";
  document.body.insertAdjacentHTML("afterbegin", header);
  document.body.insertAdjacentHTML("beforeend", footer + bottomNav);

  /* Breaking news do próprio site: data/breaking.js é gerado pelo robô (FinancialJuice, InvestingLive
     e manchetes marcadas como urgentes em qualquer fonte). A página relê o arquivo a cada 2 minutos. */
  const BRK = { items: [], listeners: [], seen: null };
  TGN.breaking = BRK;
  const isNew = (it) => it.date && Date.now() - new Date(it.date) < 20 * 60e3;
  BRK.row = (it) => `<li${isNew(it) ? ' class="new"' : ""}><time datetime="${TGN.esc(it.date || "")}">${TGN.hhmm(it.date)}</time><div>` +
    `<a href="${TGN.safeUrl(it.link)}" target="_blank" rel="noopener">${TGN.esc(it.title)}</a>` +
    `<span class="brk-meta">${isNew(it) ? '<b class="brk-new">NOVO</b> ' : ""}${TGN.esc(it.source)}${it.lang === "en" ? " · EN" : ""} · ${TGN.ago(it.date)}</span></div></li>`;
  BRK.render = function (id, n) {
    const draw = () => {
      const el = document.getElementById(id); if (!el) return;
      el.innerHTML = BRK.items.length ? `<ul class="brk-list">${BRK.items.slice(0, n || 25).map(BRK.row).join("")}</ul>` : '<p class="empty">Sem manchetes urgentes agora.</p>';
    };
    BRK.listeners.push(draw); draw();
  };
  let brkTimer = null;
  function brkBar() {
    const bar = document.getElementById("brk-bar"); if (!bar) return;
    const fresh = BRK.items.filter((it) => it.date && Date.now() - new Date(it.date) < 24 * 3600e3).slice(0, 6);
    if (!fresh.length) { bar.hidden = true; return; }
    bar.hidden = false;
    let i = 0;
    const show = () => {
      const it = fresh[i % fresh.length]; i++;
      bar.innerHTML = `<div class="wrap"><b>Breaking</b><span class="brk-time">${TGN.hhmm(it.date)}</span><a href="${TGN.safeUrl(it.link)}" target="_blank" rel="noopener">${TGN.esc(it.title)}</a><a class="brk-all" href="noticias.html?cat=breaking">Ver todas</a></div>`;
    };
    clearInterval(brkTimer); show(); brkTimer = setInterval(show, 7000);
  }
  function brkApply(d, first) {
    if (!d || !d.items) return;
    if (BRK.updated && d.updated && d.updated < BRK.updated) return; // nunca volta para um arquivo mais velho
    const top = d.items[0] && d.items[0].link;
    if (first || top !== BRK.seen) {
      BRK.items = d.items; BRK.seen = top; BRK.updated = d.updated;
      brkBar(); BRK.listeners.forEach((f) => f());
      if (!first) document.dispatchEvent(new CustomEvent("tgn:breaking"));
    } else BRK.updated = d.updated;
  }
  function brkLoad(first) {
    const s = document.createElement("script");
    s.src = "data/breaking.js?t=" + Math.floor(Date.now() / 120000);
    s.onload = () => { brkApply(window.TGN_BREAKING || { items: [] }, first); s.remove(); };
    s.onerror = () => s.remove();
    document.head.appendChild(s);
  }

  /* Notícias ao vivo: o robô "Notícias ao vivo" (scripts/live_news.py) lê os feeds rápidos a cada minuto
     e grava live.json no branch ao-vivo. Lemos pela API do GitHub, que entrega a versão nova na hora
     (o GitHub Pages e o raw.githubusercontent guardam cópia por 5 a 10 minutos). Sem login, a API aceita
     60 leituras por hora por internet; por isso as abas abertas dividem a mesma leitura (localStorage)
     e a página só lê quando está visível. Se a API recusar, o site segue com os arquivos do Pages. */
  const LIVE_URL = "https://api.github.com/repos/CharlesAXFerreira/traderglobalnews/contents/live.json?ref=ao-vivo";
  const LIVE = { data: null };
  TGN.live = LIVE;
  function liveUse(d) {
    if (!d || !d.updated || (LIVE.data && LIVE.data.updated >= d.updated)) return;
    LIVE.data = d;
    brkApply(d.breaking, false);
    document.dispatchEvent(new CustomEvent("tgn:live", { detail: d }));
  }
  let liveBusy = false;
  async function livePoll() {
    if (document.hidden || liveBusy) return;
    const now = Date.now();
    const block = store.get("tgnLiveBlock", 0);
    if (block > now) return;
    let c = null;
    try { c = JSON.parse(localStorage.getItem("tgnLive") || "null"); } catch (e) {}
    if (c && now - c.at < 75e3) { liveUse(c.d); return; }
    liveBusy = true;
    try { localStorage.setItem("tgnLive", JSON.stringify({ at: now, d: c && c.d })); } catch (e) {} // avisa as outras abas que esta vai ler
    try {
      const r = await fetch(LIVE_URL, { headers: { Accept: "application/vnd.github.raw+json" } });
      if (r.ok) {
        const d = await r.json();
        try { localStorage.setItem("tgnLive", JSON.stringify({ at: Date.now(), d })); } catch (e) {}
        liveUse(d);
      } else if (r.status === 403 || r.status === 429) {
        const reset = Number(r.headers.get("x-ratelimit-reset")) * 1000;
        store.set("tgnLiveBlock", reset > now ? reset : now + 10 * 60e3);
      }
    } catch (e) {} finally { liveBusy = false; }
  }

  /* Mini TV: quando a TV Trader estava tocando e a pessoa vai para outra página,
     o mesmo canal continua numa janelinha flutuante que dá para arrastar. */
  (function miniTv() {
    if (here === "tv.html") return;
    const m = store.get("tgnTvMini");
    if (!m || !m.on || !/^UC[\w-]{22}$/.test(m.id || "")) return;
    const big = store.get("tgnTvMiniBig", false);
    const box = document.createElement("div");
    box.className = "tv-mini" + (big ? " big" : "");
    box.setAttribute("role", "region"); box.setAttribute("aria-label", "TV Trader em miniatura");
    const vidOk = /^[\w-]{11}$/.test(m.v || "");
    const live = !vidOk && m.m !== "last";
    const src = (vidOk ? "https://www.youtube.com/embed/" + m.v + "?" + (m.tm > 5 ? "start=" + Math.floor(m.tm) + "&" : "") : m.m === "last" ? "https://www.youtube.com/embed/videoseries?list=UU" + m.id.slice(2) + "&" :
      m.ch ? "https://www.youtube.com/embed/live_stream?channel=" + m.id + "&" : "https://www.youtube.com/embed/videoseries?list=UULV" + m.id.slice(2) + "&") +
      "autoplay=1&mute=1&playsinline=1&rel=0&hl=pt-BR&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
    box.innerHTML = `<div class="tv-mini-bar" title="Arraste para mover"><span class="tv-mini-dot"></span><strong>${TGN.esc(m.n || "TV Trader")}</strong>
      <button type="button" data-a="som" aria-label="Ligar ou desligar o som">🔇</button>
      <button type="button" data-a="tam" aria-label="Aumentar ou diminuir">⤢</button>
      <a href="tv.html" aria-label="Abrir a TV Trader">↗</a>
      <button type="button" data-a="x" aria-label="Fechar a mini TV">✕</button></div>
      <div class="tv-mini-video"><iframe title="${TGN.esc(m.n || "TV")}" src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
    document.body.appendChild(box);

    /* Posição: canto inferior direito, ou onde a pessoa deixou. */
    function place(x, y) {
      const w = box.offsetWidth, h = box.offsetHeight, vw = innerWidth, vh = innerHeight;
      const bottomGap = getComputedStyle(document.querySelector(".bottom-nav") || document.body).display === "grid" ? 70 : 16;
      if (x == null) { x = vw - w - 16; y = vh - h - bottomGap; }
      x = Math.min(Math.max(8, x), vw - w - 8); y = Math.min(Math.max(8, y), vh - h - 8);
      box.style.left = x + "px"; box.style.top = y + "px";
      return [x, y];
    }
    const pos = store.get("tgnTvMiniPos");
    place(pos && pos[0], pos && pos[1]);
    addEventListener("resize", () => { const r = box.getBoundingClientRect(); place(r.left, r.top); });

    /* Arrastar pela barra (mouse e dedo). */
    const bar = box.querySelector(".tv-mini-bar");
    let drag = null;
    bar.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button,a")) return;
      const r = box.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      box.classList.add("drag"); bar.setPointerCapture(e.pointerId); e.preventDefault();
    });
    bar.addEventListener("pointermove", (e) => { if (drag) place(e.clientX - drag.dx, e.clientY - drag.dy); });
    const end = () => { if (!drag) return; drag = null; box.classList.remove("drag"); const r = box.getBoundingClientRect(); store.set("tgnTvMiniPos", [Math.round(r.left), Math.round(r.top)]); };
    bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);

    /* Controle do player pela API oficial do YouTube: entra no ponto ao vivo e liga o som. */
    let player = null, wantSound = !!m.sound;
    const btnSom = box.querySelector('[data-a="som"]');
    const setSound = (on) => {
      wantSound = on; btnSom.textContent = on ? "🔊" : "🔇";
      const mm = store.get("tgnTvMini"); if (mm) { mm.sound = on; store.set("tgnTvMini", mm); }
      if (!player) return;
      try { if (on) { player.unMute(); player.setVolume(100); player.playVideo(); } else player.mute(); } catch (e) {}
    };
    btnSom.textContent = "🔇";
    const go = () => {
      let skips = 0, jumped = "";
      player = new YT.Player(box.querySelector("iframe"), { events: {
        onReady: () => { try { player.playVideo(); } catch (e) {} },
        onStateChange: (ev) => {
          if (ev.data !== YT.PlayerState.PLAYING) return;
          let d = {}; try { d = player.getVideoData() || {}; } catch (e) {}
          if (d.isLive) { if (jumped !== d.video_id) { jumped = d.video_id; try { player.seekTo(player.getDuration() + 60, true); } catch (e) {} } }
          else if (live && !m.ch && skips < 8) { skips++; try { player.nextVideo(); } catch (e) {} return; }
          if (wantSound && player.isMuted()) {
            try { player.unMute(); } catch (e) {}
            /* Se o navegador não deixar tocar com som sem um clique, volta para o mudo e mostra o botão. */
            setTimeout(() => { try { if (player.getPlayerState() !== YT.PlayerState.PLAYING || player.isMuted()) { player.mute(); player.playVideo(); btnSom.textContent = "🔇"; box.classList.add("ask"); } else btnSom.textContent = "🔊"; } catch (e) {} }, 900);
          }
        },
      } });
    };
    /* Vídeo gravado: guarda o ponto para continuar na próxima página. */
    addEventListener("pagehide", () => {
      if (!vidOk || !player || !document.body.contains(box)) return;
      try { const mm = store.get("tgnTvMini"); if (mm && mm.v === m.v) { mm.tm = Math.floor(player.getCurrentTime()); store.set("tgnTvMini", mm); } } catch (e) {}
    });
    if (window.YT && window.YT.Player) go();
    else {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev && prev(); go(); };
      const t = document.createElement("script"); t.src = "https://www.youtube.com/iframe_api"; document.head.appendChild(t);
    }

    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-a]"); if (!b) return;
      if (b.dataset.a === "som") { box.classList.remove("ask"); setSound(btnSom.textContent !== "🔊"); }
      if (b.dataset.a === "tam") { box.classList.toggle("big"); store.set("tgnTvMiniBig", box.classList.contains("big")); const r = box.getBoundingClientRect(); place(r.left, r.top); }
      if (b.dataset.a === "x") {
        try { player && player.stopVideo(); } catch (e) {}
        box.remove(); const mm = store.get("tgnTvMini"); if (mm) { mm.on = false; store.set("tgnTvMini", mm); }
      }
    });
  })();
  brkLoad(true);
  setInterval(() => brkLoad(false), 120000);
  setTimeout(livePoll, 300);
  setInterval(livePoll, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) livePoll(); });
  document.querySelectorAll(".theme").forEach((b) => b.addEventListener("click", () => setTheme(TGN.theme() === "dark" ? "light" : "dark")));
  const mb = document.getElementById("more-btn");
  mb.addEventListener("click", () => { const s = document.getElementById("more-sheet"); const o = s.classList.toggle("open"); mb.setAttribute("aria-expanded", o); });
  /* Submenus do topo: abrem no clique (e ao passar o mouse, pelo CSS); fecham com Esc ou clique fora. */
  const dds = [...document.querySelectorAll("nav.main .dd")];
  const ddClose = (except) => dds.forEach((d) => { if (d !== except) { d.classList.remove("open"); d.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); } });
  dds.forEach((d) => {
    const b = d.querySelector(".dd-btn");
    b.addEventListener("click", (e) => { e.stopPropagation(); const o = d.classList.toggle("open"); b.setAttribute("aria-expanded", o); ddClose(d); });
    d.addEventListener("mouseleave", () => { if (d.classList.contains("open") && !d.contains(document.activeElement)) ddClose(); });
    d.addEventListener("focusout", (e) => { if (!d.contains(e.relatedTarget)) ddClose(); });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest("nav.main .dd")) ddClose(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const d = dds.find((x) => x.classList.contains("open")); ddClose();
    if (d) d.querySelector(".dd-btn").focus();
    const s = document.getElementById("more-sheet"); if (s.classList.contains("open")) { s.classList.remove("open"); mb.setAttribute("aria-expanded", "false"); }
  });
  renderRail();
  setInterval(renderRail, 30000);
  /* Faixa de cotações própria: AwesomeAPI (grátis, sem chave), atualiza a cada minuto. */
  const TICK = [
    ["EUR-USD", "EUR/USD", 4], ["GBP-USD", "GBP/USD", 4], ["USD-JPY", "USD/JPY", 2], ["USD-BRL", "USD/BRL", 4],
    ["EUR-BRL", "EUR/BRL", 4], ["AUD-USD", "AUD/USD", 4], ["USD-CHF", "USD/CHF", 4], ["USD-CAD", "USD/CAD", 4],
    ["NZD-USD", "NZD/USD", 4], ["USD-MXN", "USD/MXN", 4], ["XAU-USD", "Ouro", 2], ["XAG-USD", "Prata", 2],
    ["BTC-USD", "Bitcoin", 0], ["ETH-USD", "Ethereum", 0],
  ];
  async function loadTicker() {
    const box = document.getElementById("ticker");
    try {
      const r = await fetch("https://economia.awesomeapi.com.br/json/last/" + TICK.map((t) => t[0]).join(","));
      if (!r.ok) throw new Error(r.status);
      const j = await r.json();
      const items = TICK.map(([code, name, dec]) => {
        const q = j[code.replace("-", "")];
        if (!q) return "";
        const pct = parseFloat(q.pctChange), up = pct > 0, down = pct < 0;
        const cls = up ? "up" : down ? "down" : "muted";
        return `<span class="tk"><b>${name}:</b> ${TGN.nf(parseFloat(q.bid), dec)} <span class="${cls}">${up ? "▲" : down ? "▼" : "■"} ${TGN.nf(Math.abs(pct), 2)}%</span></span>`;
      }).join("");
      if (!items) throw new Error("vazio");
      const track = box.querySelector(".ticker-track");
      if (track && track.dataset.own) { track.querySelectorAll(".tt").forEach((el) => (el.innerHTML = items)); return; }
      box.innerHTML = `<div class="ticker-track" data-own="1"><div class="tt">${items}</div><div class="tt" aria-hidden="true">${items}</div></div>`;
      const w = box.querySelector(".tt").scrollWidth;
      box.querySelector(".ticker-track").style.animationDuration = Math.max(30, w / 40) + "s";
    } catch (e) {
      // Sem a API: volta para a faixa do TradingView.
      if (!box.querySelector("iframe")) box.style.height = "46px", TGN.tv("ticker", "ticker-tape", { symbols: TGN.SYMBOLS, showSymbolLogo: false, displayMode: "compact" });
    }
  }
  loadTicker();
  setInterval(() => { if (!document.hidden) loadTicker(); }, 60000);
  window.tvWidget = TGN.tv;
})();
