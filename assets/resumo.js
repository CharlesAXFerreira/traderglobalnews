/* Jornal do trader: lê data/resumo.js (edições das 6 h e das 13h30, gravadas por scripts/build_resumo.py)
   e escreve o jornal por regras simples, sem IA: manchete, clima do mercado, texto corrido com os preços,
   gráficos de 5 min com o minuto da notícia, agenda das próximas 24 h e o quadro "desde a abertura" ao vivo. */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const R = window.TGN_RESUMO || { days: [] };
  const EDS = (R.days || []).map((d) => Object.assign({ ed: "manha" }, d));
  const DATES = [...new Set(EDS.map((d) => d.date))];
  const ED_NAME = { manha: "Manhã · 6 h", tarde: "Tarde · 13h30" };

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
  const nf = (v, d = 0) => (v == null || isNaN(v) ? "–" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const evName = (e) => e.pt || (TGN.cal ? TGN.cal.translate(e.en) : e.en) || e.en || "";
  const country = (c) => (TGN.cal && TGN.cal.COUNTRY[c]) || c;
  const dayLabel = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const biasWord = (b) => (b.bias > 0 ? "Alta" : b.bias < 0 ? "Baixa" : "Lateral") + (b.strength ? " " + b.strength : "");
  const pct = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + nf(Math.abs(v), 2) + "%";

  /* ---------------------------------------------------------------- quadro de preços */
  // [ticker, código, nome, casas decimais, gênero do nome ("m"/"f"), unidade no texto]
  const BOARD = {
    forex: ["Forex", [
      ["TVC:DXY", "DXY", "Índice do dólar", 3, "m", " pontos"], ["FX:EURUSD", "EURUSD", "Euro/Dólar", 4, "m"], ["FX:GBPUSD", "GBPUSD", "Libra/Dólar", 4, "f"],
      ["FX:USDJPY", "USDJPY", "Dólar/Iene", 2, "m"], ["FX:AUDUSD", "AUDUSD", "Dólar australiano", 4, "m"], ["FX:USDCAD", "USDCAD", "Dólar/Dólar canadense", 4, "m"],
      ["FX:USDCHF", "USDCHF", "Dólar/Franco suíço", 4, "m"], ["FX:NZDUSD", "NZDUSD", "Dólar neozelandês", 4, "m"], ["FX_IDC:USDBRL", "USDBRL", "Dólar/Real", 4, "m"],
      ["FX:EURGBP", "EURGBP", "Euro/Libra", 4, "m"], ["FX:EURJPY", "EURJPY", "Euro/Iene", 2, "m"], ["FX:GBPJPY", "GBPJPY", "Libra/Iene", 2, "f"],
      ["FX:AUDJPY", "AUDJPY", "Dólar australiano/Iene", 2, "m"], ["FX:EURCHF", "EURCHF", "Euro/Franco suíço", 4, "m"], ["FX:USDMXN", "USDMXN", "Dólar/Peso mexicano", 3, "m"],
    ]],
    commodities: ["Commodities", [
      ["OANDA:XAUUSD", "XAUUSD", "Ouro", 2, "m"], ["TVC:SILVER", "XAGUSD", "Prata", 2, "f"], ["FX:USOIL", "WTI", "Petróleo WTI", 2, "m"],
      ["FX:UKOIL", "BRENT", "Petróleo Brent", 2, "m"], ["OANDA:NATGASUSD", "NATGAS", "Gás natural", 3, "m"], ["OANDA:XCUUSD", "COBRE", "Cobre", 3, "m"],
    ]],
    indices: ["Índices", [
      ["CME_MINI:ES1!", "US500", "S&P 500 (futuro)", 2, "m", " pontos"], ["CME_MINI:NQ1!", "US100", "Nasdaq 100 (futuro)", 2, "m", " pontos"], ["OANDA:US30USD", "US30", "Dow Jones", 1, "m", " pontos"],
      ["OANDA:DE30EUR", "GER40", "DAX (Alemanha)", 1, "m", " pontos"], ["TVC:UKX", "UK100", "FTSE 100 (Reino Unido)", 1, "m", " pontos"], ["TVC:NI225", "JP225", "Nikkei (Japão)", 1, "m", " pontos"],
      ["TVC:HSI", "HK50", "Hang Seng (Hong Kong)", 1, "m", " pontos"], ["BMFBOVESPA:IBOV", "IBOV", "Ibovespa", 0, "m", " pontos"], ["TVC:VIX", "VIX", "VIX (índice do medo)", 2, "m"],
    ]],
    cripto: ["Cripto", [
      ["BITSTAMP:BTCUSD", "BTCUSD", "Bitcoin", 0, "m"], ["BITSTAMP:ETHUSD", "ETHUSD", "Ethereum", 2, "m"], ["BINANCE:SOLUSDT", "SOLUSD", "Solana", 2, "f"],
    ]],
  };
  const ALL = Object.values(BOARD).flatMap((g) => g[1]);
  const INFO = Object.fromEntries(ALL.map((x) => [x[0], x]));
  const LIVE = {};               // ticker -> [close, change, open, high, low]
  let liveAt = 0, liveErr = 0;
  let tab = TGN.store.get("tgnJnTab", "forex");

  async function scan(tickers, cols) {
    const r = await fetch("https://scanner.tradingview.com/global/scan", { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ symbols: { tickers }, columns: cols }) });
    if (!r.ok) throw new Error("scan " + r.status);
    const j = await r.json(), out = {};
    (j.data || []).forEach((x) => { out[x.s] = x.d; });
    return out;
  }

  function boardRows() {
    const [, L] = BOARD[tab];
    $("#jn-rows").innerHTML = L.map(([tk, code, name, dg]) => {
      const q = LIVE[tk];
      if (!q || q[0] == null) return `<div class="jn-row na"><div class="n"><b>${code}</b><small>${esc(name)}</small></div><div class="p"><b>–</b></div></div>`;
      const [c, ch, o, h, l] = q, span = h > l ? h - l : 0;
      const pos = span ? (c - l) / span * 100 : 50, op = span && o != null ? (o - l) / span * 100 : null;
      const cls = ch > 0 ? "up" : ch < 0 ? "dn" : "";
      return `<div class="jn-row"><div class="n"><b>${code}</b><small>${esc(name)}</small></div>
        <div class="jn-rng" title="Mínima ${nf(l, dg)} · máxima ${nf(h, dg)}${o != null ? ` · abertura ${nf(o, dg)}` : ""}"><i class="bar"></i>${op != null ? `<i class="op" style="left:${op.toFixed(1)}%"></i>` : ""}<i class="now ${cls}" style="left:${pos.toFixed(1)}%"></i></div>
        <div class="p"><b>${nf(c, dg)}</b><small class="${cls}">${ch == null ? "–" : pct(ch)}</small></div></div>`;
    }).join("");
  }
  function boardTabs() {
    $("#jn-tabs").innerHTML = Object.entries(BOARD).map(([k, [n]]) => `<button type="button" data-t="${k}" aria-pressed="${tab === k}">${n}</button>`).join("");
  }
  function liveStatus() {
    const el = $("#jn-live"), age = liveAt ? (Date.now() - liveAt) / 1000 : null, ok = age != null && age < 90 && liveErr < 3;
    el.className = "jn-live " + (ok ? "ok" : "bad");
    el.innerHTML = `<i></i>${ok ? "ao vivo" : liveAt ? "atrasado" : "conectando…"}`;
  }
  async function liveTick() {
    if (document.hidden) return;
    try {
      const D = await scan(ALL.map((x) => x[0]), ["close", "change", "open", "high", "low"]);
      Object.assign(LIVE, D); liveAt = Date.now(); liveErr = 0;
    } catch (e) { liveErr++; }
    boardRows(); liveStatus(); updateCharts();
    if (cur && !cur.prices && cur === EDS[0]) render(cur); // edição sem foto de preços: o texto usa os preços ao vivo
  }

  /* ---------------------------------------------------------------- leitura dos preços para o texto */
  // a foto da edição; sem ela, só a edição mais recente usa os preços ao vivo
  function priceSet(d) { return d && d.prices ? d.prices : (d === EDS[0] && Object.keys(LIVE).length ? LIVE : null); }
  const g = (P, tk) => (P && P[tk] && P[tk][0] != null ? { c: +P[tk][0], ch: P[tk][1] == null ? null : +P[tk][1], o: P[tk][2], h: P[tk][3], l: P[tk][4] } : null);
  // "o S&P 500 recua 0,29% a 7.393,8 pontos"
  function moveTxt(P, tk) {
    const q = g(P, tk); if (!q || q.ch == null) return null;
    const [, , name, dg, gen, unit] = INFO[tk];
    const verb = Math.abs(q.ch) < 0.05 ? "fica estável" : q.ch > 0 ? "sobe" : "recua";
    let nm = name.replace(/ \(.*\)$/, "");
    if (/^(Ouro|Prata|Petróleo|Gás|Cobre|Índice)/.test(nm)) nm = nm.charAt(0).toLowerCase() + nm.slice(1);
    return `${gen === "f" ? "a" : "o"} ${nm} ${verb}${Math.abs(q.ch) < 0.05 ? "" : " " + nf(Math.abs(q.ch), 2) + "%"} a ${nf(q.c, dg)}${unit || ""}`;
  }
  const moves = (P, L) => L.map((tk) => moveTxt(P, tk)).filter(Boolean);
  function mood(P) {
    const ch = (tk) => { const q = g(P, tk); return q && q.ch != null ? q.ch : null; };
    const spx = ch("CME_MINI:ES1!"), vix = ch("TVC:VIX"), aj = ch("FX:AUDJPY"), gold = ch("OANDA:XAUUSD"), btc = ch("BITSTAMP:BTCUSD");
    const known = [spx, vix, aj].filter((x) => x != null);
    if (known.length < 2) return null;
    let s = 0;
    if (spx != null) s += spx > 0.2 ? 1 : spx < -0.2 ? -1 : 0;
    if (vix != null) s += vix < -2 ? 1 : vix > 2 ? -1 : 0;
    if (aj != null) s += aj > 0.2 ? 1 : aj < -0.2 ? -1 : 0;
    const quiet = [spx, aj].filter((x) => x != null).every((x) => Math.abs(x) < 0.15) && (vix == null || Math.abs(vix) < 2);
    if (quiet) return { k: "calm", t: "Calmo", s: "Movimentos pequenos em bolsas e moedas: mercado à espera de um gatilho." };
    if (s >= 2) return { k: "on", t: "Apetite por risco", s: `Bolsas para cima${vix != null && vix < 0 ? ", VIX em queda" : ""} e moedas de risco firmes contra o iene${gold != null && gold < 0 ? "; o ouro perde espaço" : ""}.` };
    if (s <= -2) return { k: "off", t: "Aversão a risco", s: `Bolsas para baixo${vix != null && vix > 0 ? ", VIX subindo" : ""} e procura por proteção no iene${gold != null && gold > 0 ? " e no ouro" : ""}.` };
    return { k: "mix", t: "Misto", s: `Os mercados andam sem direção única${btc != null && Math.abs(btc) > 2 ? `, com o bitcoin ${btc > 0 ? "em alta" : "em queda"} de ${nf(Math.abs(btc), 1)}%` : ""}.` };
  }
  const evShort = (e) => evName(e).replace(/\s*\([^)]*\)/g, "").trim();
  function title(d, P, m) {
    const hi = (d.next24 || []).filter((e) => !e.allday);
    const names = [...new Set(hi.map((e) => { const n = evShort(e); return /brasil|eua|euro|reino|jap|canad|austr|china|su[ií][çc]a|zel/i.test(n) ? n : `${n} ${e.cur === "USD" ? "nos EUA" : e.cur === "BRL" ? "no Brasil" : "(" + country(e.cur) + ")"}`; }))].slice(0, 2);
    const head = !m ? (d.ed === "tarde" ? "Fechamento de Londres" : "Abertura do dia") : m.k === "on" ? "Apetite por risco" : m.k === "off" ? "Aversão a risco" : m.k === "calm" ? "Mercados calmos" : "Mercados mistos";
    if (names.length) return `${head} com foco em ${list(names)}`;
    // sem agenda forte: destaca o maior movimento do quadro
    const big = ALL.map((x) => ({ tk: x[0], q: g(P, x[0]) })).filter((x) => x.q && x.q.ch != null && x.tk !== "TVC:VIX").sort((a, b) => Math.abs(b.q.ch) - Math.abs(a.q.ch))[0];
    if (big && Math.abs(big.q.ch) >= 0.8) { const n = INFO[big.tk][2].replace(/ \(.*\)$/, ""); return `${head}; ${n.toLowerCase().startsWith("petr") || n === "Ouro" ? n.toLowerCase() : n} ${big.q.ch > 0 ? "sobe" : "cai"} ${nf(Math.abs(big.q.ch), 1)}%`; }
    return `${head}: agenda leve e gráfico no comando`;
  }

  /* ---------------------------------------------------------------- texto corrido */
  // cada parágrafo pode levar um gráfico depois dele: [texto, [pares]]
  function paragraphs(d, P) {
    const out = [];
    const since = new Date(d.since);
    const sinceTxt = `${since.toLocaleDateString("pt-BR", { timeZone: TGN.tz, weekday: "long" })} às ${TGN.hhmm(d.since)}`;
    const cnt = {};
    (d.news || []).forEach((n) => (n.curs || []).forEach((c) => (cnt[c] = (cnt[c] || 0) + 1)));
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
    const lead = (d.news || []).find((n) => n.top) || (d.news || [])[0];
    let p1 = d.ed === "tarde"
      ? `Boa tarde. Desde a edição da manhã chegaram ${nf(d.news_total)} notícias ao site, ${nf(d.breaking_total)} delas urgentes.`
      : `Bom dia. Desde ${sinceTxt} chegaram ${nf(d.news_total)} notícias ao site, ${nf(d.breaking_total)} delas urgentes.`;
    if (top.length && top[0][1] >= 2) p1 += ` O tema que mais apareceu nas manchetes foi ${CUR[top[0][0]] ? CUR[top[0][0]][0] : top[0][0]}.`;
    if (lead) p1 += ` Destaque: “${lead.title}” (${lead.source}).`;
    out.push([p1, []]);

    if (P) {
      const chartsFor = (f) => (d.charts || []).filter(f).map((c) => c.pair);
      const idx = moves(P, ["CME_MINI:ES1!", "CME_MINI:NQ1!", "OANDA:US30USD"]);
      if (idx.length) out.push([`Nos índices dos EUA, ${list(idx)}.`, []]);
      const com = moves(P, ["FX:UKOIL", "FX:USOIL", "OANDA:XAUUSD", "TVC:SILVER"]), dxy = moveTxt(P, "TVC:DXY");
      if (com.length) out.push([`Em commodities, ${list(com)}${dxy ? `, enquanto ${dxy}` : ""}.`, chartsFor((c) => c.pair === "XAUUSD")]);
      const fx = moves(P, ["FX:EURUSD", "FX:GBPUSD", "FX:USDJPY", "FX_IDC:USDBRL"]), ibov = g(P, "BMFBOVESPA:IBOV");
      if (fx.length) out.push([`No câmbio, ${list(fx)}${ibov && ibov.ch != null ? `. O Ibovespa ${ibov.ch >= 0 ? "subiu" : "caiu"} ${nf(Math.abs(ibov.ch), 2)}% no último pregão, a ${nf(ibov.c, 0)} pontos` : ""}.`, chartsFor((c) => c.pair !== "XAUUSD")]);
      const world = moves(P, ["TVC:NI225", "TVC:HSI", "OANDA:DE30EUR", "TVC:UKX"]);
      if (world.length) out.push([`Na Ásia e na Europa, ${list(world)}.`, []]);
    }
    // gráficos que não ficaram presos a nenhum parágrafo vão no primeiro
    const placed = new Set(out.flatMap((x) => x[1]));
    (d.charts || []).forEach((c) => { if (!placed.has(c.pair)) out[0][1].push(c.pair); });

    if (d.ed === "tarde") {
      const am = EDS.find((x) => x.date === d.date && x.ed === "manha");
      if (am && am.prices && P) {
        const mv = ALL.map(([tk]) => { const a = g(am.prices, tk), b = g(P, tk); return a && b && a.c ? { tk, v: (b.c / a.c - 1) * 100 } : null; })
          .filter((x) => x && x.tk !== "TVC:VIX").sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 4);
        if (mv.length) out.push([`Desde a edição da manhã, os maiores movimentos foram: ${list(mv.map((x) => `${INFO[x.tk][2].replace(/ \(.*\)$/, "")} ${pct(x.v)}`))}.`, []]);
      }
    }

    const st = Object.entries(d.strength || {}).sort((a, b) => b[1] - a[1]);
    if (st.length >= 3 && st[0][1] - st[st.length - 1][1] >= 0.4) {
      const strong = st.filter(([, v]) => v >= 0.4).slice(0, 2).map(([c]) => CUR[c][0]);
      const weak = st.filter(([, v]) => v <= -0.4).slice(-2).reverse().map(([c]) => CUR[c][0]);
      let t = "Na força das moedas pelos gráficos, ";
      if (strong.length) t += `${list(strong)} ${strong.length > 1 ? "lideram" : "lidera"}`;
      if (strong.length && weak.length) t += " e ";
      if (weak.length) t += `${list(weak)} ${weak.length > 1 ? "ficam" : "fica"} na lanterna`;
      if (!strong.length && !weak.length) t += `${CUR[st[0][0]][0]} está um pouco à frente, sem ninguém disparar`;
      out.push([t + ".", []]);
    }

    const hi = d.next24 || (d.events || []).filter((e) => e.imp === 3);
    const hol = (d.events || []).filter((e) => e.imp === 0);
    if (hi.length) {
      const items = hi.slice(0, 5).map((e) => `${evName(e)} (${country(e.cur)}) ${e.allday ? "no dia todo" : "às " + TGN.hhmm(e.t)}`);
      out.push([`Para as próximas 24 horas, ${hi.length === 1 ? "o evento de alto impacto é" : "os eventos de alto impacto são"} ${list(items)}${hi.length > 5 ? ", entre outros" : ""}. Evite abrir posição nas moedas envolvidas pouco antes da divulgação.`, []]);
    } else {
      out.push([`Sem eventos de alto impacto nas próximas 24 horas: dia em que o gráfico tende a falar mais alto que a notícia.`, []]);
    }
    if (hol.length) out.push([`Feriado em ${list([...new Set(hol.map((e) => country(e.cur)))])}: liquidez menor nessas moedas.`, []]);
    const caution = (d.pairs || []).filter((b) => (b.notes || []).some((n) => n.k === "esticado"));
    if (caution.length) out.push([`Cuidado com ${list(caution.map((b) => shortPair(b.pair)))}: o RSI diário está no extremo e um repique contra a tendência é comum.`, []]);
    return out;
  }

  const TOPICS = [
    [/\bgdp\b|\bpib\b/i, "PIB"], [/inflation|infla[çc]|\bcpi\b|\bpce\b|\bipca/i, "Inflação"], [/payroll|jobs|emprego|unemploy|desemprego|\badp\b|jolts/i, "Emprego"],
    [/\bfed\b|fomc|powell/i, "Fed"], [/\becb\b|\bbce\b|lagarde/i, "BCE"], [/\bboe\b|bank of england|bailey/i, "Banco da Inglaterra"], [/\bboj\b|bank of japan|ueda/i, "Banco do Japão"],
    [/copom|selic|gal[ií]polo/i, "Copom"], [/tariff|tarifa/i, "Tarifas"], [/war\b|guerra|missile|m[íi]ssil|attack|ataque|ceasefire|cessar-fogo/i, "Geopolítica"],
    [/\boil\b|petr[óo]leo|crude|opec|opep|brent|\bwti\b/i, "Petróleo"], [/\bgold\b|\bouro\b/i, "Ouro"], [/bitcoin|\bbtc\b|cripto|crypto/i, "Cripto"],
    [/s&p|nasdaq|dow jones|wall street|stocks|a[çc][õo]es/i, "Bolsas dos EUA"], [/china|chin[eê]s|beijing|pequim|\bpboc\b/i, "China"], [/\byen\b|\biene\b/i, "Iene"],
  ];
  function tags(d) {
    const c = {};
    (d.news || []).forEach((n) => TOPICS.forEach(([rx, t]) => { if (rx.test(n.title)) c[t] = (c[t] || 0) + 1; }));
    (d.next24 || []).forEach((e) => TOPICS.forEach(([rx, t]) => { if (rx.test(e.en || "") || rx.test(e.pt || "")) c[t] = (c[t] || 0) + 1; }));
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t]) => t);
  }
  const TIPS = [
    "Antes de cada entrada, defina onde sai no prejuízo. Stop decidido depois da entrada costuma ficar longe demais.",
    "Arrisque uma fração pequena da conta por operação. Uma sequência de perdas é normal e não pode tirar você do jogo.",
    "Não persiga preço que já andou. O melhor ponto costuma vir num recuo até a média.",
    "Opere a favor do tempo gráfico maior. O curto prazo serve para achar o ponto, não a direção.",
    "Depois de duas perdas seguidas, pare e revise. Operar para recuperar é o caminho mais curto para perder mais.",
    "Anote cada operação: motivo, entrada, saída e o que sentiu. O diário mostra os erros que a memória esconde.",
    "Spread alarga na virada do dia e em notícia forte. Evite ordens a mercado nesses minutos.",
  ];
  function tip(d) {
    const hi = d.next24 || [];
    if (hi.some((e) => /gdp|pib|payroll|employment|emprego|\badp\b|cpi|infla/i.test((e.en || "") + " " + (e.pt || "")))) return "Reduza a alavancagem em dias de PIB, inflação ou emprego de alto impacto: o preço pode saltar o stop.";
    if (hi.some((e) => /rate|juros|selic|fomc|statement/i.test((e.en || "") + " " + (e.pt || "")))) return "Dia de decisão de juros: o primeiro movimento depois do anúncio costuma ser falso. Espere o preço assentar.";
    if ((d.events || []).some((e) => e.imp === 0)) return "Feriado em algum mercado: liquidez menor deixa o preço dar saltos. Opere menor.";
    const n = Math.floor(new Date(d.date + "T12:00:00Z").getTime() / 864e5);
    return TIPS[n % TIPS.length];
  }

  /* ---------------------------------------------------------------- gráfico com a notícia marcada */
  const CH = {};   // pair -> {c, el}
  function chartHTML(c) {
    const cs = c.c || [], tn = Math.floor(new Date(c.t).getTime() / 1000);
    if (cs.length < 4) return "";
    const info = INFO[c.tv] || [c.tv, c.pair, c.pair, 4], dg = info[3];
    const W = 640, H = 230, L = 8, Rm = 62, T = 22, B = 24, iw = W - L - Rm, ih = H - T - B;
    const lo = Math.min(...cs.map((x) => x[3])), hi = Math.max(...cs.map((x) => x[2])), pad = (hi - lo) * 0.08 || hi * 0.0005;
    const y0 = lo - pad, y1 = hi + pad, Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * ih;
    const n = cs.length, step = iw / n, bw = Math.max(2, step * 0.62), X = (i) => L + step * (i + 0.5);
    const ni = cs.findIndex((x) => x[0] + 300 > tn), k = ni < 0 ? n - 1 : ni, base = cs[k][1];
    const ticks = []; for (let i = 0; i < n; i++) { const d = new Date(cs[i][0] * 1000); if (d.getUTCMinutes() === 0) ticks.push(i); }
    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => y0 + (y1 - y0) * f);
    const label = (c.title || "").length > 54 ? c.title.slice(0, 52) + "…" : c.title;
    return `<figure class="jn-chart" data-pair="${esc(c.pair)}">
      <figcaption><span class="jn-sym">${esc(info[1])}</span> <span class="jn-pin">Notícia às ${TGN.hhmm(c.t)}</span> <a href="${TGN.safeUrl(c.link)}" target="_blank" rel="noopener">${esc(label)}</a></figcaption>
      <p class="jn-since" data-since="${esc(c.pair)}">Desde a notícia: <b>…</b></p>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Velas de 5 minutos de ${esc(info[1])} com a notícia marcada">
        <rect x="${(X(k) - step / 2).toFixed(1)}" y="${T}" width="${(L + iw - X(k) + step / 2).toFixed(1)}" height="${ih}" class="since"/>
        ${grid.map((v) => `<line x1="${L}" x2="${L + iw}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="grid"/><text x="${W - Rm + 6}" y="${(Y(v) + 3.5).toFixed(1)}" class="tick">${nf(v, dg)}</text>`).join("")}
        ${ticks.map((i) => `<text x="${X(i).toFixed(1)}" y="${H - 6}" class="tick" text-anchor="middle">${TGN.hhmm(new Date(cs[i][0] * 1000).toISOString())}</text>`).join("")}
        <line x1="${L}" x2="${L + iw}" y1="${Y(base).toFixed(1)}" y2="${Y(base).toFixed(1)}" class="base"/>
        ${cs.map((x, i) => { const up = x[4] >= x[1], cl = up ? "up" : "dn"; const yt = Y(Math.max(x[1], x[4])), yb = Y(Math.min(x[1], x[4]));
          return `<line x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${Y(x[2]).toFixed(1)}" y2="${Y(x[3]).toFixed(1)}" class="wick ${cl}"/><rect x="${(X(i) - bw / 2).toFixed(1)}" y="${yt.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, yb - yt).toFixed(1)}" class="body ${cl}"/>`; }).join("")}
        <path d="M${X(k).toFixed(1)} ${(T - 2).toFixed(1)} l-6 -9 h12 z" class="arrow"/>
        <rect x="${W - Rm + 2}" y="${(Y(base) - 8).toFixed(1)}" width="${Rm - 4}" height="16" rx="3" class="tag"/><text x="${W - Rm + 6}" y="${(Y(base) + 4).toFixed(1)}" class="tagt">${nf(base, dg)}</text>
        <g class="livepx" data-live="${esc(c.pair)}"></g>
      </svg>
      <figcaption class="small muted">Velas de 5 minutos até a edição. A seta marca a notícia e a faixa mostra tudo o que aconteceu depois dela. <a href="https://br.tradingview.com/chart/?symbol=${encodeURIComponent(c.tv)}" target="_blank" rel="noopener">Ver ao vivo no TradingView</a></figcaption>
    </figure>`;
  }
  function updateCharts() {
    document.querySelectorAll(".jn-since").forEach((el) => {
      const c = (cur && cur.charts || []).find((x) => x.pair === el.dataset.since); if (!c) return;
      const tn = Math.floor(new Date(c.t).getTime() / 1000), cs = c.c, k = Math.max(0, cs.findIndex((x) => x[0] + 300 > tn)), base = cs[k][1];
      const q = g(LIVE, c.tv), dg = (INFO[c.tv] || [, , , 4])[3];
      const now = q ? q.c : cs[cs.length - 1][4], live = !!q && cur === EDS[0];
      const v = (now / base - 1) * 100;
      el.innerHTML = `Desde a notícia: <b class="${v > 0 ? "up" : v < 0 ? "dn" : ""}">${pct(v)}</b> (${nf(base, dg)} → ${nf(now, dg)}${live ? ' · <span class="jn-dot"></span>ao vivo' : " · na edição"})`;
    });
  }

  /* ---------------------------------------------------------------- blocos da edição */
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
    $("#rs-news-sub").textContent = `As ${(d.news || []).length} mais relevantes desde ${TGN.hhmm(d.since)}${d.ed === "tarde" ? " (edição da manhã)" : " do último dia útil"}, de ${nf(d.news_total)} recebidas.`;
    $("#rs-news").innerHTML = (d.news || []).map((n) => {
      const link = TGN.safeUrl(n.link);
      const tr = n.lang === "en" ? ` · <a href="https://translate.google.com/translate?sl=en&tl=pt&u=${encodeURIComponent(n.link)}" target="_blank" rel="noopener">Traduzir</a>` : "";
      const tg = (n.curs || []).filter((c) => CUR[c]).map((c) => `<span class="rs-tag">${c === "OIL" ? "Petróleo" : c}</span>`).join("");
      return `<li>${n.breaking ? '<span class="rs-brk">Urgente</span>' : ""}<a href="${link}" target="_blank" rel="noopener">${esc(n.title)}</a>
        <div class="small muted">${TGN.hhmm(n.date)} · ${esc(n.source)}${tr} ${tg}</div></li>`;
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
  function next24(d) {
    const hi = d.next24;
    if (!hi) { $("#jn-next").innerHTML = ""; return; }
    const c = TGN.cal;
    $("#jn-next").innerHTML = `<h3>Próximas 24 horas · alto impacto</h3>` + (hi.length ? `<ul>${hi.map((e) => `<li><time>${e.allday ? "dia todo" : TGN.hhmm(e.t)}</time>${c ? c.flag(e.cur) : ""}<span>${esc(evName(e))}${e.f ? ` <small class="muted">· proj. ${esc(e.f)}</small>` : ""}</span></li>`).join("")}</ul>` : '<p class="small muted">Nenhum evento de alto impacto.</p>') + `<a class="small" href="calendario.html">Ver a agenda completa</a>`;
  }

  /* ---------------------------------------------------------------- montar */
  let cur = null, text = "";
  function render(d) {
    cur = d;
    const P = priceSet(d);
    const m = P ? mood(P) : null;
    const gen = new Date(d.generated);
    const today = d.date === new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    $("#jn-date").innerHTML = `<span class="jn-dot"></span>${esc(cap(dayLabel(d.date)))} · edição da ${d.ed === "tarde" ? "tarde" : "manhã"}${today ? " de hoje" : ""}, fechada às ${TGN.hhmm(d.generated)} (${esc(TGN.tzName())})`;
    const ttl = title(d, P, m);
    $("#jn-title").textContent = ttl;
    $("#jn-mood").innerHTML = m ? `<b class="jn-m ${m.k}">${esc(m.t)}</b><span>${esc(m.s)}</span>` : "";
    const ps = paragraphs(d, P);
    const byPair = Object.fromEntries((d.charts || []).map((c) => [c.pair, c]));
    $("#rs-text").innerHTML = ps.map(([t, cs]) => `<p>${esc(t)}</p>${cs.map((p) => (byPair[p] ? chartHTML(byPair[p]) : "")).join("")}`).join("");
    const tg = tags(d);
    $("#jn-tags").innerHTML = tg.map((t) => `<span class="jn-tag">${esc(t)}</span>`).join("");
    $("#jn-basis").textContent = `Montado com as manchetes desde ${TGN.hhmm(d.since)}, a agenda econômica e ${d.prices ? "os preços na hora da edição" : d === EDS[0] ? "os preços ao vivo (a foto da edição não ficou disponível)" : "os indicadores do Painel"}.`;
    next24(d);
    $("#jn-tip").innerHTML = `<span>💡</span><span><b>Lembrete do dia:</b> ${esc(tip(d))}</span>`;
    text = `Jornal do trader, ${dayLabel(d.date)}, edição da ${d.ed === "tarde" ? "tarde" : "manhã"} (TraderGlobalNews)\n\n${ttl}${m ? `\n${m.t}: ${m.s}` : ""}\n\n${ps.map((x) => x[0]).join("\n\n")}\n\n${location.origin}${location.pathname}`;
    $("#rs-wa").href = "https://wa.me/?text=" + encodeURIComponent(text);
    pairs(d); news(d); events(d);
    updateCharts();
  }

  function edButtons(date) {
    const eds = EDS.filter((d) => d.date === date);
    $("#rs-ed").innerHTML = ["manha", "tarde"].map((ed) => { const d = eds.find((x) => x.ed === ed); return `<button type="button" data-ed="${ed}" ${d ? "" : "disabled title=\"Ainda não saiu\""} aria-pressed="${!!(cur && cur.date === date && cur.ed === ed)}">${ED_NAME[ed]}</button>`; }).join("");
  }
  function pick(date, ed) {
    const eds = EDS.filter((d) => d.date === date);
    const d = eds.find((x) => x.ed === ed) || eds[0];
    if (!d) return;
    render(d); edButtons(date);
  }

  const sel = $("#rs-day");
  sel.innerHTML = DATES.map((d, i) => `<option value="${d}">${esc(cap(dayLabel(d)))}${i === 0 ? " (mais recente)" : ""}</option>`).join("") || "<option>Nenhum ainda</option>";
  sel.addEventListener("change", () => pick(sel.value, cur && cur.ed));
  $("#rs-ed").addEventListener("click", (e) => { const b = e.target.closest("button[data-ed]"); if (b && !b.disabled) pick(sel.value, b.dataset.ed); });
  $("#jn-tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; tab = b.dataset.t; TGN.store.set("tgnJnTab", tab); boardTabs(); boardRows(); });
  $("#rs-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); TGN.toast("Texto copiado"); } catch (e) { TGN.toast("Não foi possível copiar"); }
  });

  if (!BOARD[tab]) tab = "forex";
  boardTabs(); boardRows();
  if (EDS.length) pick(DATES[0], EDS[0].ed);
  else {
    $("#jn-title").textContent = "A primeira edição sai na próxima manhã de dia útil, às 6 h de Brasília";
    $("#rs-text").innerHTML = '<p class="empty">Enquanto isso, o quadro ao lado mostra os mercados ao vivo.</p>';
  }
  liveTick();
  setInterval(liveTick, 30000);
  setInterval(liveStatus, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) liveTick(); });
})();
