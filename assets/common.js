/* Partes comuns a todas as páginas: cabeçalho, rodapé, sessões do mercado e widgets TradingView. */
(function () {
  const PAGES = [
    ["index.html", "Notícias"],
    ["calendario.html", "Calendário"],
    ["graficos.html", "Gráficos"],
    ["ferramentas.html", "Ferramentas"],
  ];
  const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();

  // Sessões em horário local de cada praça (o navegador cuida do horário de verão).
  const SESSIONS = [
    { name: "Sydney", tz: "Australia/Sydney", open: 7, close: 16 },
    { name: "Tóquio", tz: "Asia/Tokyo", open: 9, close: 18 },
    { name: "Londres", tz: "Europe/London", open: 8, close: 17 },
    { name: "Nova York", tz: "America/New_York", open: 8, close: 17 },
  ];

  function localParts(tz, d) {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit" });
    const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
    return { wd: p.weekday, h: (+p.hour % 24) + +p.minute / 60 };
  }
  // Forex fecha de sexta 17h até domingo 17h (horário de Nova York).
  function forexWeekendClosed(d) {
    const ny = localParts("America/New_York", d);
    return ny.wd === "Sat" || (ny.wd === "Fri" && ny.h >= 17) || (ny.wd === "Sun" && ny.h < 17);
  }
  window.TGN_sessionStatus = function (d = new Date()) {
    const weekend = forexWeekendClosed(d);
    return SESSIONS.map((s) => {
      const lp = localParts(s.tz, d);
      const isWeekday = !["Sat", "Sun"].includes(lp.wd);
      const open = !weekend && isWeekday && lp.h >= s.open && lp.h < s.close;
      return { ...s, open };
    });
  };

  function renderTopbar() {
    const now = new Date();
    const st = window.TGN_sessionStatus(now);
    const br = now.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
    const el = document.getElementById("sessions");
    if (el) {
      el.innerHTML = st.map((s) => `<span class="session"><i class="dot ${s.open ? "open" : ""}"></i>${s.name}</span>`).join("");
    }
    const clock = document.getElementById("clock");
    if (clock) clock.textContent = `Brasília ${br}`;
  }

  const header = `
  <div class="topbar"><div class="wrap">
    <div class="sessions" id="sessions" title="Sessões do mercado forex (verde = aberta)"></div>
    <div id="clock"></div>
  </div></div>
  <header class="site"><div class="wrap">
    <a class="logo" href="index.html">Trader<span>Global</span>News<small>Forex · Mercados · Geopolítica</small></a>
    <button class="menu-btn" aria-label="Menu" onclick="document.querySelector('nav.main').classList.toggle('open')">☰</button>
    <nav class="main">${PAGES.map(([h, t]) => `<a href="${h}" class="${h === here ? "active" : ""}">${t}</a>`).join("")}</nav>
  </div></header>
  <div class="ticker" id="ticker"></div>`;

  const footer = `
  <footer class="site"><div class="wrap">
    <div><strong>TraderGlobalNews</strong> · traderglobalnews.com.br</div>
    <div><strong>Aviso de risco:</strong> negociar forex e CFDs envolve alto risco e pode resultar na perda de todo o capital.
    O conteúdo deste site é informativo e não é recomendação de investimento.</div>
    <div>As notícias pertencem às fontes citadas; mostramos apenas título, resumo curto e link para a matéria original.
    Cotações, gráficos e calendário fornecidos por <a href="https://br.tradingview.com/" rel="noopener" target="_blank">TradingView</a>.
    Câmbio de referência por <a href="https://frankfurter.dev/" rel="noopener" target="_blank">Frankfurter</a> (dados do BCE).</div>
  </div></footer>`;

  document.body.insertAdjacentHTML("afterbegin", header);
  document.body.insertAdjacentHTML("beforeend", footer);
  renderTopbar();
  setInterval(renderTopbar, 30000);

  /* Insere um widget gratuito do TradingView. name = nome do arquivo embed-widget-XXX.js */
  window.tvWidget = function (target, name, config) {
    const box = typeof target === "string" ? document.getElementById(target) : target;
    if (!box) return;
    box.innerHTML = "";
    const c = document.createElement("div");
    c.className = "tradingview-widget-container";
    c.style.height = "100%";
    const w = document.createElement("div");
    w.className = "tradingview-widget-container__widget";
    w.style.height = "100%";
    c.appendChild(w);
    const s = document.createElement("script");
    s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`;
    s.async = true;
    s.innerHTML = JSON.stringify(Object.assign({ locale: "br", colorTheme: "dark", isTransparent: true }, config));
    c.appendChild(s);
    box.appendChild(c);
  };

  window.TGN_SYMBOLS = [
    { proName: "FX:EURUSD", title: "EUR/USD" },
    { proName: "FX:GBPUSD", title: "GBP/USD" },
    { proName: "FX:USDJPY", title: "USD/JPY" },
    { proName: "FX_IDC:USDBRL", title: "USD/BRL" },
    { proName: "FX:AUDUSD", title: "AUD/USD" },
    { proName: "FX:USDCHF", title: "USD/CHF" },
    { proName: "FX:USDCAD", title: "USD/CAD" },
    { proName: "TVC:DXY", title: "Índice Dólar" },
    { proName: "OANDA:XAUUSD", title: "Ouro" },
    { proName: "TVC:USOIL", title: "Petróleo WTI" },
    { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
    { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
  ];
  tvWidget("ticker", "ticker-tape", { symbols: window.TGN_SYMBOLS, showSymbolLogo: true, displayMode: "adaptive" });
})();
