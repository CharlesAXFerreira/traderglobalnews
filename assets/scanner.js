/* Scanner de tendência: lê 15 sinais técnicos por mercado (5 em cada tempo gráfico: 15 min, 1 h e 4 h),
   mais volume, contrato futuro e calendário, e dá um veredito só quando os tempos gráficos concordam.
   Dados: indicadores calculados pelo TradingView (scanner público, lido do navegador a cada 15 s),
   futuros da CME/Eurex/B3 com o atraso da própria bolsa, e data/calendar.js (agenda do site). */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const EVERY = 15000;

  /* [ticker, nome, detalhe, futuro, futuro invertido?, moedas da agenda] */
  const GROUPS = [
    ["forex", "Forex", [
      ["FX:EURUSD", "EUR/USD", "", "CME:6E1!", 0, "EUR USD"],
      ["FX:GBPUSD", "GBP/USD", "", "CME:6B1!", 0, "GBP USD"],
      ["FX:USDJPY", "USD/JPY", "", "CME:6J1!", 1, "USD JPY"],
      ["FX:USDCHF", "USD/CHF", "", "CME:6S1!", 1, "USD CHF"],
      ["FX:AUDUSD", "AUD/USD", "", "CME:6A1!", 0, "AUD USD"],
      ["FX:USDCAD", "USD/CAD", "", "CME:6C1!", 1, "USD CAD"],
      ["FX:NZDUSD", "NZD/USD", "", "CME:6N1!", 0, "NZD USD"],
      ["FX:EURJPY", "EUR/JPY", "cruzado", "", 0, "EUR JPY"],
      ["FX:GBPJPY", "GBP/JPY", "cruzado", "", 0, "GBP JPY"],
      ["FX_IDC:USDBRL", "Dólar/Real", "USD/BRL", "BMFBOVESPA:WDO1!", 0, "USD BRL"],
    ]],
    ["commodities", "Metais e energia", [
      ["OANDA:XAUUSD", "Ouro", "XAU/USD", "COMEX:GC1!", 0, "USD"],
      ["TVC:SILVER", "Prata", "XAG/USD", "COMEX:SI1!", 0, "USD"],
      ["FX:USOIL", "Petróleo WTI", "USOIL", "NYMEX:CL1!", 0, "USD"],
      ["FX:UKOIL", "Petróleo Brent", "UKOIL", "", 0, "USD"],
    ]],
    ["indices", "Índices", [
      ["SP:SPX", "S&P 500", "atraso de 10 min", "CME_MINI:ES1!", 0, "USD"],
      ["NASDAQ:NDX", "Nasdaq 100", "atraso de 15 min", "CME_MINI:NQ1!", 0, "USD"],
      ["OANDA:US30USD", "Dow Jones", "US30", "CBOT_MINI:YM1!", 0, "USD"],
      ["OANDA:DE30EUR", "DAX", "DE40", "EUREX:FDAX1!", 0, "EUR"],
      ["BMFBOVESPA:IBOV", "Ibovespa", "atraso de 15 min", "BMFBOVESPA:WIN1!", 0, "BRL"],
    ]],
    ["cripto", "Cripto", [
      ["BINANCE:BTCUSDT", "Bitcoin", "BTC", "CME:BTC1!", 0, "USD"],
      ["BINANCE:ETHUSDT", "Ethereum", "ETH", "CME:ETH1!", 0, "USD"],
      ["BINANCE:SOLUSDT", "Solana", "SOL", "", 0, "USD"],
    ]],
  ];
  const ALL = GROUPS.flatMap(([g, gn, L]) => L.map((x) => ({ tk: x[0], nm: x[1], sub: x[2], fut: x[3], inv: !!x[4], cur: x[5].split(" "), g })));
  const BY = Object.fromEntries(ALL.map((s) => [s.tk, s]));

  const TF = [["240", "4 h"], ["60", "1 h"], ["15", "15 min"]];
  const SIG = [["DI", "Direcional (DI+ x DI−)"], ["MM", "Média 20 x média 50"], ["PR", "Preço x média 20"], ["MACD", "MACD x sinal"], ["TV", "Resumo técnico do TradingView"]];
  const BEAR = ["ShootingStar", "Engulfing.Bearish", "EveningStar", "Doji.Gravestone", "HangingMan", "3BlackCrows"];
  const BULL = ["Hammer", "Engulfing.Bullish", "MorningStar", "Doji.Dragonfly", "InvertedHammer", "3WhiteSoldiers"];
  const CANDLE = { ShootingStar: "estrela cadente", "Engulfing.Bearish": "engolfo de baixa", EveningStar: "estrela da tarde", "Doji.Gravestone": "doji lápide", HangingMan: "enforcado", "3BlackCrows": "três corvos", Hammer: "martelo", "Engulfing.Bullish": "engolfo de alta", MorningStar: "estrela da manhã", "Doji.Dragonfly": "doji libélula", InvertedHammer: "martelo invertido", "3WhiteSoldiers": "três soldados" };
  const COLS = (() => {
    const c = ["close", "change", "high", "low", "ADR", "update_mode", "volume", "relative_volume_intraday|5", "RSI[1]|60", "Stoch.K|15", "Stoch.D|15", "AO|15", "AO[1]|15"];
    TF.forEach(([tf]) => ["ADX", "ADX+DI", "ADX-DI", "EMA20", "EMA50", "MACD.macd", "MACD.signal", "RSI", "Recommend.All", "BB.upper", "BB.lower", "ATR"].forEach((k) => c.push(k + "|" + tf)));
    BEAR.concat(BULL).forEach((k) => c.push("Candle." + k + "|15"));
    return c;
  })();
  const FCOLS = ["close", "change", "relative_volume_10d_calc", "update_mode"];

  const VERD = {
    entry: { n: "Entrada a favor", s: "Tendência alinhada nos tempos maiores e preço perto da média: é o ponto de entrar junto com o movimento." },
    wait: { n: "Esperar recuo", s: "Direção definida, mas o preço está no meio do caminho. Melhor esperar voltar para a média." },
    late: { n: "Atrasado", s: "O movimento do dia já andou muito. Entrar agora é correr atrás do preço." },
    exh: { n: "Exaustão", s: "Esticado e com vários sinais de cansaço. Hora de proteger lucro, não de abrir nova posição a favor." },
    range: { n: "Fora do mercado", s: "Lateral ou tempos gráficos discordando. Melhor esperar o mercado escolher um lado." },
  };
  const ORDER = ["entry", "wait", "late", "exh", "range"];

  const st = {
    D: {}, R: {}, F: {}, prev: {}, at: 0, fat: 0, err: 0, busy: false, first: true,
    tab: TGN.store.get("tgnScanTab", "all"),
    view: TGN.store.get("tgnScanView", "cards"),
    hide: TGN.store.get("tgnScanHide", false),
    alerts: TGN.store.get("tgnScanAlerts", true),
  };

  // ------------------------------------------------------------ dados
  async function scan(tickers, cols) {
    const r = await fetch("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ symbols: { tickers }, columns: cols }) });
    if (!r.ok) throw new Error("scan " + r.status);
    const j = await r.json(), out = {};
    (j.data || []).forEach((x) => { const o = {}; cols.forEach((c, i) => { o[c] = x.d[i]; }); out[x.s] = o; });
    return out;
  }

  // ------------------------------------------------------------ leitura
  const n = (q, k) => (q[k] == null ? NaN : +q[k]);
  function readTf(q, tf) {
    const g = (k) => n(q, k + "|" + tf), c = n(q, "close");
    const adx = g("ADX"), e20 = g("EMA20"), e50 = g("EMA50"), rec = g("Recommend.All");
    if (!isFinite(adx) || !isFinite(e20) || !isFinite(e50)) return { ok: false, d: 0, sc: 0, v: [0, 0, 0, 0, 0], adx: NaN };
    const v = [g("ADX+DI") > g("ADX-DI") ? 1 : -1, e20 > e50 ? 1 : -1, c > e20 ? 1 : -1, g("MACD.macd") > g("MACD.signal") ? 1 : -1, rec > 0.1 ? 1 : rec < -0.1 ? -1 : 0];
    const sc = v.reduce((a, b) => a + b, 0);
    return { ok: true, d: sc >= 3 ? 1 : sc <= -3 ? -1 : 0, sc, v, adx, rsi: g("RSI") };
  }
  function readAdr(q) {
    const adr = n(q, "ADR"), hi = n(q, "high"), lo = n(q, "low"), c = n(q, "close");
    if (!(adr > 0) || !isFinite(hi) || !isFinite(lo) || hi < lo) return null;
    const top = lo + adr, bot = hi - adr;
    return { used: (hi - lo) / adr * 100, top, bot, broke: c > top ? 1 : c < bot ? -1 : 0, pos: Math.max(0, Math.min(100, (c - bot) / Math.max(1e-12, top - bot) * 100)), rp: hi > lo ? (c - lo) / (hi - lo) : 0.5, roomUp: (top - c) / adr, roomDn: (c - bot) / adr };
  }
  function tiredSigns(q, D) {
    const S = [], up = D > 0, c = n(q, "close"), a = readAdr(q);
    const r = n(q, "RSI|60"), rp = n(q, "RSI[1]|60"), k = n(q, "Stoch.K|15"), d = n(q, "Stoch.D|15"), ao = n(q, "AO|15"), aop = n(q, "AO[1]|15");
    const bu = n(q, "BB.upper|60"), bl = n(q, "BB.lower|60");
    if (up ? r >= 70 && r < rp : r <= 30 && r > rp) S.push("RSI 1 h virando");
    if (up ? d >= 80 && k < d : d <= 20 && k > d) S.push("estocástico 15 min cruzou");
    if (bu > bl && (up ? c >= bu : c <= bl)) S.push("fora da Bollinger 1 h");
    if (isFinite(ao) && isFinite(aop) && (up ? ao > 0 && ao < aop : ao < 0 && ao > aop)) S.push("momento perdendo força");
    const cd = (up ? BEAR : BULL).find((x) => +q["Candle." + x + "|15"]);
    if (cd) S.push("candle de " + CANDLE[cd]);
    if (a && a.used >= 100 && (up ? a.rp >= 0.8 : a.rp <= 0.2)) S.push("ADR do dia completo");
    return S;
  }
  function read(q) {
    const T = {}; TF.forEach(([tf]) => { T[tf] = readTf(q, tf); });
    const t4 = T["240"], t1 = T["60"], t15 = T["15"], c = n(q, "close"), a = readAdr(q);
    const net = t4.sc + t1.sc + t15.sc;
    const atr = n(q, "ATR|60"), e20 = n(q, "EMA20|60");
    const z = atr > 0 && isFinite(e20) ? (c - e20) / atr : null;
    const bw = atr > 0 ? (n(q, "BB.upper|60") - n(q, "BB.lower|60")) / atr : null;
    const squeeze = bw != null && bw < 2.6;
    const conflict = t4.d && t1.d && t4.d !== t1.d;
    const D = !conflict && t4.d && t1.d === t4.d ? t4.d : 0;
    const agree = D ? [t4, t1, t15].reduce((s, t) => s + t.v.filter((x) => x === D).length, 0) : 0;
    const r = { T, net, z, a, D, agree, squeeze, tired: D ? tiredSigns(q, D) : [], forming: !D && !conflict && (t4.d || t1.d) ? (t4.d || t1.d) : 0 };
    const lado = D > 0 ? "alta" : "baixa";

    const chk = [];
    TF.forEach(([tf, l]) => { const x = T[tf]; chk.push({ ok: D ? x.d === D : !x.d, t: `${l} ${x.d > 0 ? "em alta" : x.d < 0 ? "em baixa" : "sem direção"}${D && x.d && x.d !== D ? " (contra)" : ""}` }); });
    if (isFinite(t1.adx)) chk.push({ ok: D ? t1.adx >= 25 : t1.adx < 20, t: `Força 1 h (ADX) ${t1.adx.toFixed(0)}${t1.adx >= 25 ? ", tendência firme" : t1.adx < 20 ? ", fraca" : ""}` });
    if (z != null) chk.push({ ok: D ? Math.abs(z) < 1.5 : true, t: Math.abs(z) < 0.9 ? "Preço perto da média de 1 h" : `${z > 0 ? "+" : "−"}${Math.abs(z).toFixed(1)} ATR da média de 1 h` });
    if (a) chk.push({ ok: a.used < 80, t: `${a.used.toFixed(0)}% do ADR usado${D && (D > 0 ? a.roomUp : a.roomDn) > 0 ? `, espaço de ${Math.round((D > 0 ? a.roomUp : a.roomDn) * 100)}%` : ""}` });
    r.chk = chk;

    if (!D) {
      r.k = "range";
      r.t = conflict ? "Sem confluência" : squeeze ? "Lateral comprimido" : r.forming ? "Tendência se formando" : "Lateral";
      r.do = conflict ? "O 4 h e o 1 h apontam para lados opostos. Sem confluência, o melhor é ficar de fora."
        : squeeze ? "Preço espremido nas bandas de Bollinger: um rompimento pode vir. Espere a direção aparecer antes de entrar."
        : r.forming ? `O ${t4.d ? "4 h" : "1 h"} já aponta ${r.forming > 0 ? "alta" : "baixa"}, mas o outro tempo ainda não confirmou. Aguarde.`
        : "Sem tendência clara nos tempos maiores. Espere o mercado escolher um lado.";
      if (squeeze) chk.push({ ok: true, t: "Compressão na Bollinger 1 h" });
      return r;
    }
    const late = (z != null && z * D >= 2) || (a && a.broke === D) || (a && a.used >= 100 && (D > 0 ? a.rp >= 0.8 : a.rp <= 0.2));
    if (r.tired.length >= 3) { r.k = "exh"; r.t = "Exaustão"; r.do = `A ${lado} mostra ${r.tired.length} sinais de cansaço. Proteja o lucro de quem já está dentro; não é hora de entrar a favor, e ir contra uma tendência forte segue arriscado.`; return r; }
    if (late) { r.k = "late"; r.t = "Atrasado"; r.do = `A ${lado} já andou bastante hoje. Não corra atrás: espere um recuo até a média de 1 h.`; return r; }
    const pull = z != null && z * D <= 0.9 && z * D >= -0.7;
    const trig = (n(q, "MACD.macd|15") - n(q, "MACD.signal|15")) * D > 0 && (c - n(q, "EMA20|15")) * D > 0;
    if (pull) {
      r.k = "entry"; r.t = "Entrada a favor"; r.armed = trig;
      r.do = trig ? `Tendência de ${lado} no 4 h e no 1 h, preço na média e o 15 min já voltou a favor. Ponto de entrada a favor da tendência.` : `Tendência de ${lado} no 4 h e no 1 h e o preço recuando até a média. Espere o 15 min virar a favor para entrar.`;
      return r;
    }
    r.k = "wait"; r.t = "Esperar recuo"; r.do = `Tendência de ${lado} ativa, mas o preço está longe da média. O melhor ponto vem num recuo.`;
    return r;
  }

  // ------------------------------------------------------------ formatação
  const dg = (p) => (p >= 1000 ? 1 : p >= 100 ? 2 : p >= 10 ? 3 : p >= 1 ? 4 : 5);
  const pct = (v) => (v >= 0 ? "+" : "−") + TGN.nf(Math.abs(v), 2) + "%";
  const dir = (r) => (!r || r.k === "range" || !r.D ? "flat" : r.D > 0 ? "up" : "dn");
  const side = (r) => { const d = dir(r); return d === "up" ? (r.k === "entry" ? "▲ Compra" : "▲ Alta") : d === "dn" ? (r.k === "entry" ? "▼ Venda" : "▼ Baixa") : "↔ Lateral"; };

  function strength(D) {
    const P = { EUR: ["FX:EURUSD", 1], GBP: ["FX:GBPUSD", 1], AUD: ["FX:AUDUSD", 1], NZD: ["FX:NZDUSD", 1], JPY: ["FX:USDJPY", -1], CHF: ["FX:USDCHF", -1], CAD: ["FX:USDCAD", -1] };
    const v = {}; let sum = 0, k = 0;
    Object.keys(P).forEach((c) => { const q = D[P[c][0]]; if (q && isFinite(+q.change)) { v[c] = +q.change * P[c][1]; sum += v[c]; k++; } });
    if (k < 4) return null;
    v.USD = -sum / k;
    const mean = Object.values(v).reduce((a, b) => a + b, 0) / Object.keys(v).length;
    return Object.keys(v).map((c) => ({ c, s: v[c] - mean })).sort((a, b) => b.s - a.s);
  }
  function newsFor(s) {
    const ev = (window.TGN_CAL && window.TGN_CAL.events) || [], now = Date.now();
    return ev.filter((e) => e.imp === 3 && (s.cur.includes(e.cur) || e.cur === "ALL") && (() => { const dt = new Date(e.t) - now; return dt <= 45 * 6e4 && dt > -10 * 6e4; })())
      .sort((a, b) => new Date(a.t) - new Date(b.t))[0] || null;
  }
  function newsHTML(s, short) {
    const e = newsFor(s); if (!e) return "";
    const m = Math.round((new Date(e.t) - Date.now()) / 6e4), name = e.pt || TGN.cal.translate(e.en) || e.en;
    return `<p class="sc-news">${TGN.cal.flag(e.cur)} <b>${m > 0 ? `Notícia forte em ${m} min` : "Notícia forte agora"}:</b> ${esc(name)}${short ? "" : ". Espere o preço assentar antes de entrar."}</p>`;
  }

  // ------------------------------------------------------------ peças visuais
  function meter(r) {
    const v = Math.max(-15, Math.min(15, r.net)), x = 50 + v / 15 * 50;
    const cls = v >= 6 ? "up" : v <= -6 ? "dn" : "flat";
    return `<div class="sc-meter" title="Soma dos 15 sinais: ${v > 0 ? "+" : ""}${v}. À direita, compradores no controle; à esquerda, vendedores.">
      <div class="sc-meter-bar"><i class="z dn"></i><i class="z flat"></i><i class="z up"></i><b class="pin ${cls}" style="left:${x.toFixed(1)}%"></b></div>
      <div class="sc-meter-lbl"><span>vendedores</span><strong class="${cls}">${v > 0 ? "+" : ""}${v}</strong><span>compradores</span></div></div>`;
  }
  function matrix(r) {
    return `<table class="sc-mx" aria-label="Sinais por tempo gráfico"><thead><tr><th></th>${SIG.map(([a, t]) => `<th title="${t}">${a}</th>`).join("")}<th></th></tr></thead><tbody>
      ${TF.map(([tf, l]) => { const x = r.T[tf]; return `<tr class="${r.D && x.d && x.d !== r.D ? "contra" : ""}"><th>${l}</th>${x.v.map((v, i) => `<td><i class="${v > 0 ? "up" : v < 0 ? "dn" : "nt"}" title="${SIG[i][1]}: ${v > 0 ? "alta" : v < 0 ? "baixa" : "neutro"}"></i></td>`).join("")}<td class="d ${x.d > 0 ? "up" : x.d < 0 ? "dn" : ""}">${x.d > 0 ? "▲" : x.d < 0 ? "▼" : "–"}</td></tr>`; }).join("")}
    </tbody></table>`;
  }
  function adrBar(r, p) {
    const a = r.a; if (!a) return "";
    return `<div class="sc-adr${a.broke ? " out" : a.used >= 80 ? " near" : ""}"><div class="sc-adr-bar" title="Faixa provável do dia pelo ADR: ${TGN.nf(a.bot, p)} a ${TGN.nf(a.top, p)}"><i style="left:${a.pos.toFixed(1)}%"></i></div>
      <span>ADR <b>${a.used.toFixed(0)}%</b> usado${a.broke ? `, rompeu ${a.broke > 0 ? "por cima" : "por baixo"}` : ""}</span></div>`;
  }
  function flowHTML(s, q, r) {
    const out = [], rv = n(q, "relative_volume_intraday|5");
    if (isFinite(rv) && rv > 0 && +q.volume > 0) {
      const lv = Math.max(1, Math.min(5, Math.round(rv * 2.5)));
      out.push(`<div class="sc-flow" title="Volume dos últimos 5 minutos comparado com o normal deste horário${s.g === "cripto" ? "" : " (no CFD é o volume de negociações da corretora)"}"><span class="sc-vu">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= lv ? (rv >= 1.5 ? "hot" : rv >= 1 ? "on" : "lo") : ""}"></i>`).join("")}</span><span>Volume <b>${TGN.nf(rv, 1)}x</b> o normal${rv >= 1.5 ? ", forte" : rv < 0.6 ? ", fraco" : ""}</span></div>`);
    }
    const f = s.fut && st.F[s.fut];
    if (f && isFinite(+f.change)) {
      const ch = +f.change * (s.inv ? -1 : 1), fd = ch > 0.02 ? 1 : ch < -0.02 ? -1 : 0, ok = r.D && fd === r.D;
      const m = /(\d+)$/.exec(f.update_mode || ""), late = m ? Math.round(+m[1] / 60) : 10, rvd = +f.relative_volume_10d_calc;
      out.push(`<div class="sc-flow fut ${ok ? "ok" : r.D && fd && fd !== r.D ? "no" : ""}" title="Contrato futuro ${esc(s.fut.split(":")[1])}, com ${late} min de atraso da bolsa. Mostra se o dinheiro grande vai na mesma direção."><span class="sc-tag">Futuro</span><span>${fd > 0 ? "▲" : fd < 0 ? "▼" : "–"} ${pct(ch)}${r.D ? (ok ? ", confirma" : fd ? ", diverge" : "") : ""}${isFinite(rvd) && rvd > 0 ? ` · volume ${Math.round(rvd * 100)}% da média` : ""}</span></div>`);
    }
    return out.join("");
  }
  function fullChecklist(s, q, r) {
    const L = r.chk.slice(), rv = n(q, "relative_volume_intraday|5");
    if (r.D && isFinite(rv) && rv > 0 && +q.volume > 0) L.push({ ok: rv >= 1, t: rv >= 1 ? "Volume acima do normal" : "Volume abaixo do normal" });
    const f = s.fut && st.F[s.fut];
    if (r.D && f && isFinite(+f.change)) { const ch = +f.change * (s.inv ? -1 : 1); if (Math.abs(ch) > 0.02) L.push({ ok: Math.sign(ch) === r.D, t: Math.sign(ch) === r.D ? "Futuro confirma a direção" : "Futuro vai para o outro lado" }); }
    if (newsFor(s)) L.push({ ok: false, t: "Notícia de alto impacto por perto" });
    return L;
  }

  function card(s) {
    const q = st.D[s.tk], r = st.R[s.tk];
    if (!q || !r) return `<article class="sc-card k-na" data-tk="${esc(s.tk)}"><header><div class="sc-nm"><b>${esc(s.nm)}</b><small>${esc(s.sub)}</small></div></header><p class="muted small">Sem dados agora.</p></article>`;
    const c = +q.close, p = dg(c), ch = +q.change, prev = st.prev[s.tk], fl = prev != null && c !== prev ? (c > prev ? "fl-up" : "fl-dn") : "";
    const sub = r.k === "entry" ? (r.armed ? "gatilho do 15 min armado" : "recuo em andamento") : r.k === "range" ? (r.squeeze ? "compressão: rompimento pode vir" : "sem direção") : r.D > 0 ? "tendência de alta" : "tendência de baixa";
    return `<article class="sc-card k-${r.k} d-${dir(r)}${r.armed ? " armed" : ""}" data-tk="${esc(s.tk)}">
      <header><div class="sc-nm"><b>${esc(s.nm)}</b><small>${esc(s.sub)}</small></div><div class="sc-px"><b class="${fl}">${TGN.nf(c, p)}</b><small class="${ch >= 0 ? "up" : "dn"}">${pct(ch)}</small></div></header>
      <div class="sc-verdict"><div><b>${esc(r.t)}</b><small>${esc(sub)}</small></div><span class="sc-side ${dir(r)}">${side(r)}</span></div>
      ${newsHTML(s)}
      <div class="sc-hud">${meter(r)}${matrix(r)}</div>
      <p class="sc-do">${esc(r.do)}</p>
      ${adrBar(r, p)}
      ${flowHTML(s, q, r)}
      <ul class="sc-chk">${fullChecklist(s, q, r).map((w) => `<li class="${w.ok ? "ok" : "no"}">${w.ok ? "✓" : "✗"} ${esc(w.t)}</li>`).join("")}${r.tired.length && r.k !== "range" ? `<li class="tired">Cansaço: ${esc(r.tired.join(", "))}</li>` : ""}</ul>
    </article>`;
  }
  function row(s) {
    const q = st.D[s.tk], r = st.R[s.tk]; if (!q || !r) return "";
    const c = +q.close, ch = +q.change, rv = n(q, "relative_volume_intraday|5"), nw = newsFor(s);
    return `<tr class="k-${r.k} d-${dir(r)}" data-tk="${esc(s.tk)}"><td class="nm"><b>${esc(s.nm)}</b><small>${esc(s.sub)}</small></td>
      <td><span class="sc-chip k-${r.k} d-${dir(r)}">${esc(r.t)}</span>${nw ? ' <span class="sc-warn" title="Notícia de alto impacto por perto">!</span>' : ""}</td>
      <td><span class="sc-side ${dir(r)}">${side(r)}</span></td>
      <td class="num">${r.net > 0 ? "+" : ""}${r.net}</td>
      <td class="tfs">${TF.map(([tf, l]) => { const x = r.T[tf]; return `<span class="${x.d > 0 ? "up" : x.d < 0 ? "dn" : ""}" title="${l}: ${x.sc > 0 ? "+" : ""}${x.sc} de 5">${x.d > 0 ? "▲" : x.d < 0 ? "▼" : "–"}<small>${l.replace(" min", "m").replace(" h", "h")}</small></span>`; }).join("")}</td>
      <td class="num">${r.a ? r.a.used.toFixed(0) + "%" : "–"}</td>
      <td class="num">${isFinite(rv) && rv > 0 && +q.volume > 0 ? TGN.nf(rv, 1) + "x" : "–"}</td>
      <td class="num">${r.z == null ? "–" : (r.z > 0 ? "+" : "") + r.z.toFixed(1)}</td>
      <td class="num px"><b>${TGN.nf(c, dg(c))}</b><small class="${ch >= 0 ? "up" : "dn"}">${pct(ch)}</small></td>
      <td class="do">${esc(r.do)}</td></tr>`;
  }

  /* Mapa: cada mercado é um ponto. Eixo X = força (soma dos 15 sinais), eixo Y = distância da média de 1 h em ATRs.
     Zona boa: força forte para um lado e preço perto da média (faixa do meio, nas pontas). */
  function mapSVG() {
    const W = 560, H = 300, L = 34, R = 12, T = 14, B = 30, iw = W - L - R, ih = H - T - B;
    const X = (v) => L + (Math.max(-15, Math.min(15, v)) + 15) / 30 * iw;
    const Y = (z) => T + (1 - (Math.max(-3.5, Math.min(3.5, z)) + 3.5) / 7) * ih;
    const pts = ALL.map((s) => { const r = st.R[s.tk]; if (!r || r.z == null) return null; return { s, r, x: X(r.net), y: Y(r.z) }; }).filter(Boolean);
    const lblOf = (s) => s.nm.replace("Petróleo ", "").replace("Dólar/Real", "USD/BRL").replace("Nasdaq 100", "Nasdaq").replace("Dow Jones", "Dow").replace("Bitcoin", "BTC").replace("Ethereum", "ETH").replace("Solana", "SOL");
    // escolhe para cada rótulo a posição (direita, esquerda, acima, abaixo) que não bate em outro rótulo nem em outro ponto
    const boxes = [], hit = (b) => boxes.some((o) => b.x1 < o.x2 && b.x2 > o.x1 && b.y1 < o.y2 && b.y2 > o.y1) || pts.some((o) => o.x > b.x1 - 4 && o.x < b.x2 + 4 && o.y > b.y1 - 4 && o.y < b.y2 + 4);
    pts.sort((a, b) => Math.abs(b.r.net) - Math.abs(a.r.net)).forEach((p) => {
      const w = lblOf(p.s).length * 6.3, opts = [[8, 3.5, "start"], [-8, 3.5, "end"], [8, -8, "start"], [8, 15, "start"], [-8, -8, "end"], [-8, 15, "end"], [8, 26, "start"], [8, -19, "start"]];
      let best = null;
      for (const [dx, dy, an] of opts) { const x1 = an === "start" ? p.x + dx : p.x + dx - w, b = { x1, x2: x1 + w, y1: p.y + dy - 9, y2: p.y + dy + 2 }; if (b.x1 < L || b.x2 > W - 2) continue; if (!hit(b)) { best = [dx, dy, an, b]; break; } if (!best) best = [dx, dy, an, b]; }
      p.lx = p.x + best[0]; p.ly = p.y + best[1]; p.an = best[2]; boxes.push(best[3]);
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="sc-map" role="img" aria-label="Mapa de força x esticamento">
      <rect x="${X(6)}" y="${Y(0.9)}" width="${X(15) - X(6)}" height="${Y(-0.7) - Y(0.9)}" class="zone up"/>
      <rect x="${X(-15)}" y="${Y(0.7)}" width="${X(-6) - X(-15)}" height="${Y(-0.9) - Y(0.7)}" class="zone dn"/>
      <rect x="${L}" y="${T}" width="${iw}" height="${Y(2) - T}" class="zone hot"/><rect x="${L}" y="${Y(-2)}" width="${iw}" height="${T + ih - Y(-2)}" class="zone hot"/>
      ${[-15, -10, -5, 0, 5, 10, 15].map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${T + ih}" class="${v ? "grid" : "axis"}"/><text x="${X(v)}" y="${H - 14}" class="tick" text-anchor="middle">${v > 0 ? "+" : ""}${v}</text>`).join("")}
      ${[-3, -2, -1, 0, 1, 2, 3].map((z) => `<line x1="${L}" x2="${L + iw}" y1="${Y(z)}" y2="${Y(z)}" class="${z ? "grid" : "axis"}"/><text x="${L - 6}" y="${Y(z) + 4}" class="tick" text-anchor="end">${z > 0 ? "+" : ""}${z}</text>`).join("")}
      <text x="${L + iw}" y="${H - 1}" class="cap" text-anchor="end">força dos sinais →</text><text x="${L}" y="${H - 1}" class="cap">← vendedores</text>
      <text x="${L + 4}" y="${T + 11}" class="cap">esticado para cima</text><text x="${L + 4}" y="${T + ih - 4}" class="cap">esticado para baixo</text>
      ${pts.map((p) => { const { s, r, x, y } = p; return  `<g class="pt d-${dir(r)} k-${r.k}" data-go="${esc(s.tk)}" tabindex="0"><title>${esc(s.nm)}: ${esc(r.t)} (força ${r.net > 0 ? "+" : ""}${r.net}, ${r.z > 0 ? "+" : ""}${r.z.toFixed(1)} ATR)</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.k === "entry" ? 6.5 : 5}"/><text x="${p.lx.toFixed(1)}" y="${p.ly.toFixed(1)}" text-anchor="${p.an}">${esc(lblOf(s))}</text></g>`; }).join("")}
    </svg>`;
  }

  // ------------------------------------------------------------ pintura
  function stats(L) { const R = L.map((s) => st.R[s.tk]).filter(Boolean); return { n: L.length, up: R.filter((r) => r.k === "entry" && r.D > 0).length, dn: R.filter((r) => r.k === "entry" && r.D < 0).length, ex: R.filter((r) => r.k === "exh").length }; }
  function paint() {
    // mapa (só redesenha se algo mudou)
    const mk = ALL.map((s) => { const r = st.R[s.tk]; return r ? r.k + r.net + (r.z == null ? "" : r.z.toFixed(1)) : ""; }).join("|"), mb = $("#sc-map");
    if (mb.dataset.k !== mk) { mb.dataset.k = mk; mb.innerHTML = mapSVG(); }
    // vereditos em colunas
    $("#sc-lanes").innerHTML = ORDER.map((k) => { const L = ALL.filter((s) => st.R[s.tk] && st.R[s.tk].k === k);
      return `<div class="sc-lane k-${k}"><h3><span>${VERD[k].n}</span><em>${L.length}</em></h3><div>${L.length ? L.map((s) => { const r = st.R[s.tk]; return `<button type="button" class="d-${dir(r)}" data-go="${esc(s.tk)}">${esc(s.nm)}${r.D ? ` <i>${r.D > 0 ? "▲" : "▼"}</i>` : ""}</button>`; }).join("") : '<span class="muted small">nenhum</span>'}</div></div>`; }).join("");
    // força das moedas
    const fx = strength(st.D), fb = $("#sc-fx");
    if (fx) { const m = Math.max(0.05, ...fx.map((x) => Math.abs(x.s)));
      fb.innerHTML = fx.map((x) => `<div class="sc-fxr"><span class="c">${TGN.cal.flag(x.c)} ${x.c}</span><span class="b"><i class="${x.s >= 0 ? "up" : "dn"}" style="width:${(Math.abs(x.s) / m * 50).toFixed(1)}%;${x.s >= 0 ? "left:50%" : "right:50%"}"></i></span><b class="${x.s >= 0 ? "up" : "dn"}">${x.s >= 0 ? "+" : "−"}${Math.abs(x.s).toFixed(2)}</b></div>`).join("")
        + `<p class="small muted">Mais forte agora: <b>${fx[0].c}</b>. Mais fraca: <b>${fx[fx.length - 1].c}</b>. Um par entre as duas tende a ter o movimento mais limpo.</p>`; }
    // abas
    $("#sc-tabs").innerHTML = [["all", "Todos", GROUPS.flatMap((g) => g[2].map((x) => ({ tk: x[0] })))]].concat(GROUPS.map(([g, gn, L]) => [g, gn, L.map((x) => ({ tk: x[0] }))])).map(([g, gn, L]) => { const k = stats(L);
      return `<button type="button" data-tab="${g}" aria-pressed="${st.tab === g}">${gn} <em>${k.n}</em>${k.up ? `<i class="up" title="${k.up} com entrada de compra">▲${k.up}</i>` : ""}${k.dn ? `<i class="dn" title="${k.dn} com entrada de venda">▼${k.dn}</i>` : ""}${k.ex ? `<i class="ex" title="${k.ex} em exaustão">!${k.ex}</i>` : ""}</button>`; }).join("");
    // cartões ou tabela
    const groups = GROUPS.filter(([g]) => st.tab === "all" || st.tab === g);
    const show = (s) => !(st.hide && st.R[s.tk] && st.R[s.tk].k === "range");
    const list = (g) => ALL.filter((s) => s.g === g && show(s));
    let html;
    if (st.view === "table") {
      html = `<div class="sc-scroll"><table class="sc-tbl"><thead><tr><th>Ativo</th><th>Veredito</th><th>Lado</th><th title="Soma dos 15 sinais, de −15 a +15">Força</th><th>4h · 1h · 15m</th><th>ADR</th><th title="Volume dos últimos 5 min x o normal do horário">Volume</th><th title="Distância até a média de 20 no gráfico de 1 h, em ATRs">Esticado</th><th>Preço</th><th>O que fazer</th></tr></thead><tbody>
        ${groups.map(([g, gn]) => { const rows = list(g).map(row).join(""); return rows ? `<tr class="grp"><th colspan="10">${esc(gn)}</th></tr>${rows}` : ""; }).join("")}</tbody></table></div>`;
    } else {
      html = groups.map(([g, gn, L]) => { const k = stats(L.map((x) => ({ tk: x[0] }))), cards = list(g).map(card).join("");
        return cards ? `<section class="sc-sec"><h2 class="section-title hl">${esc(gn)}<span class="small muted">${k.n} mercados${k.up ? ` · <b class="up">▲ ${k.up} compra</b>` : ""}${k.dn ? ` · <b class="dn">▼ ${k.dn} venda</b>` : ""}${k.ex ? ` · ${k.ex} em exaustão` : ""}</span></h2><div class="sc-grid">${cards}</div></section>` : ""; }).join("");
    }
    $("#sc-box").innerHTML = html || '<p class="empty">Todos os mercados desta aba estão laterais agora.</p>';
    status();
  }
  function status() {
    const el = $("#sc-st"), age = st.at ? Math.round((Date.now() - st.at) / 1000) : null, bad = st.err >= 3 || age == null || age > 50;
    el.className = "sc-st " + (bad ? "bad" : "ok");
    el.innerHTML = bad ? `<i></i>${st.at ? `Sem atualização há ${age} s, os números podem estar velhos` : st.err ? "Não foi possível ler os dados. Tentando de novo…" : "Conectando aos dados…"}` : `<i></i>Ao vivo · atualizado há ${age} s`;
    const all = ALL.filter((s) => st.R[s.tk]), e = all.filter((s) => st.R[s.tk].k === "entry").length, nx = st.at ? Math.max(0, Math.ceil((st.at + EVERY - Date.now()) / 1000)) : null;
    $("#sc-sum").innerHTML = all.length ? `Lendo <b>${all.length}</b> mercados e <b>${all.length * 15}</b> sinais · ${e ? `<b class="up">${e} ${e > 1 ? "entradas" : "entrada"} a favor da tendência</b>` : "nenhuma entrada limpa agora"} · próxima leitura em ${nx == null ? "…" : nx + " s"}` : "";
    document.body.classList.toggle("sc-stale", st.err >= 3);
  }

  function toast(s, r, why) {
    if (!st.alerts) return;
    const box = $("#sc-toasts"), t = document.createElement("div");
    t.className = `sc-toast k-${r.k} d-${dir(r)}`;
    t.innerHTML = `<div><b>${esc(s.nm)}: ${esc(r.t)}${r.D ? ` (${r.D > 0 ? "alta" : "baixa"})` : ""}</b><small>${esc(why)}</small></div><button type="button" aria-label="Fechar">✕</button>`;
    t.querySelector("button").onclick = (e) => { e.stopPropagation(); t.remove(); };
    t.onclick = () => { go(s.tk); t.remove(); };
    box.prepend(t); while (box.children.length > 4) box.lastElementChild.remove();
    setTimeout(() => t.remove(), 40000);
  }
  function go(tk) {
    const s = BY[tk]; if (!s) return;
    let re = false;
    if (st.tab !== "all" && st.tab !== s.g) { st.tab = s.g; re = true; }
    if (st.view !== "cards") { st.view = "cards"; syncControls(); re = true; }
    if (st.hide && st.R[tk] && st.R[tk].k === "range") { st.hide = false; syncControls(); re = true; }
    if (re) paint();
    const c = document.querySelector(`.sc-card[data-tk="${CSS.escape(tk)}"]`);
    if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); c.classList.add("ping"); setTimeout(() => c.classList.remove("ping"), 1800); }
  }

  async function futTick() {
    if (Date.now() - st.fat < 60000) return false;
    st.fat = Date.now();
    try { Object.assign(st.F, await scan(ALL.map((s) => s.fut).filter(Boolean), FCOLS)); return true; } catch (e) { return false; }
  }
  async function tick() {
    if (st.busy || document.hidden) return;
    st.busy = true;
    try {
      const D = await scan(ALL.map((s) => s.tk), COLS);
      ALL.forEach((s) => {
        const q = D[s.tk]; if (!q) return;
        const old = st.R[s.tk];
        st.prev[s.tk] = st.D[s.tk] ? +st.D[s.tk].close : null;
        st.D[s.tk] = q;
        const r = read(q); st.R[s.tk] = r;
        if (!st.first && old) {
          if (r.k === "entry" && (old.k !== "entry" || (r.armed && !old.armed))) toast(s, r, r.armed ? "O 15 min voltou a favor: ponto de entrada a favor da tendência." : "Tendência alinhada e o preço recuando até a média. Prepare-se.");
          else if (r.k === "exh" && old.k !== "exh") toast(s, r, "Movimento esticado com sinais de cansaço: proteja o lucro.");
        }
      });
      st.first = false; st.at = Date.now(); st.err = 0;
    } catch (e) { st.err++; }
    finally { st.busy = false; }
    await futTick();
    paint();
  }

  function syncControls() {
    document.querySelectorAll("#sc-view button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === st.view));
    $("#sc-hide").checked = st.hide;
    $("#sc-alerts").checked = st.alerts;
  }
  function init() {
    syncControls();
    $("#sc-view").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; st.view = b.dataset.v; TGN.store.set("tgnScanView", st.view); syncControls(); paint(); });
    $("#sc-hide").addEventListener("change", (e) => { st.hide = e.target.checked; TGN.store.set("tgnScanHide", st.hide); paint(); });
    $("#sc-alerts").addEventListener("change", (e) => { st.alerts = e.target.checked; TGN.store.set("tgnScanAlerts", st.alerts); });
    $("#sc-tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; st.tab = b.dataset.tab; TGN.store.set("tgnScanTab", st.tab); paint(); });
    document.addEventListener("click", (e) => { const g = e.target.closest("[data-go]"); if (g) go(g.dataset.go); });
    document.addEventListener("keydown", (e) => { if (e.key === "Enter") { const g = e.target.closest && e.target.closest("[data-go]"); if (g) go(g.dataset.go); } });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
    paint();
    tick();
    setInterval(tick, EVERY);
    setInterval(status, 1000);
    // agenda: relê o calendário do site a cada 5 min (avisos de notícia forte)
    setInterval(() => { const x = document.createElement("script"); x.src = "data/calendar.js?t=" + Date.now(); x.onload = x.onerror = () => x.remove(); document.head.appendChild(x); }, 300000);
  }
  TGN.scanner = { read }; // exposto para testes
  init();
})();
