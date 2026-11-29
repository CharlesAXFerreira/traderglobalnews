/* Calendário econômico: lê data/calendar.js (gerado pelo robô a cada 15 min). */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const CURS = ["AUD", "BRL", "CAD", "CHF", "CNY", "EUR", "GBP", "JPY", "NZD", "USD"];
  const FLAG = { USD: "us", EUR: "eu", GBP: "gb", JPY: "jp", CAD: "ca", AUD: "au", NZD: "nz", CHF: "ch", CNY: "cn", BRL: "br" };
  const COUNTRY = { USD: "Estados Unidos", EUR: "Zona do euro", GBP: "Reino Unido", JPY: "Japão", CAD: "Canadá", AUD: "Austrália", NZD: "Nova Zelândia", CHF: "Suíça", CNY: "China", BRL: "Brasil", ALL: "Global" };
  const IMP = ["Feriado", "Baixo", "Médio", "Alto"];
  const flag = (c) => FLAG[c]
    ? `<img class="cal-flag" src="https://flagcdn.com/${FLAG[c]}.svg" alt="" loading="lazy">`
    : '<svg class="cal-flag globe" viewBox="0 0 24 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="6.5"/><path d="M5.5 8h13M12 1.5c2.2 2 2.2 11 0 13M12 1.5c-2.2 2-2.2 11 0 13"/></svg>';
  const bars = (n) => `<span class="imp l${n}" title="Importância: ${IMP[n]}"><i></i><i></i><i></i></span>`;

  // ------------------------------------------------------------ tradução dos títulos
  const REGION = [["German ", "Alemanha"], ["French ", "França"], ["Italian ", "Itália"], ["Spanish ", "Espanha"], ["Caixin ", "Caixin"], ["RatingDog ", "RatingDog"]];
  const MOD = [["Prelim ", "prévia"], ["Flash ", "prévia"], ["Advance ", "prévia"], ["Final ", "final"], ["Revised ", "revisado"]];
  const SUF = [[" m/m", "mensal"], [" y/y", "anual"], [" q/q", "trimestral"], [" 3m/y", "3 meses, anual"], [" q/y", "trimestral, anual"]];
  const DICT = {
    "cpi": "Inflação ao consumidor (CPI)", "core cpi": "Núcleo da inflação ao consumidor (CPI)",
    "trimmed mean cpi": "Inflação média aparada (CPI)", "median cpi": "Inflação mediana (CPI)", "hicp": "Inflação harmonizada (HICP)",
    "ppi": "Inflação ao produtor (PPI)", "core ppi": "Núcleo da inflação ao produtor (PPI)",
    "pce price index": "Índice de preços PCE", "core pce price index": "Núcleo do índice de preços PCE",
    "import prices": "Preços de importação", "employment cost index": "Custo do emprego (ECI)",
    "non-farm employment change": "Payroll, vagas fora da agricultura (NFP)", "adp non-farm employment change": "Vagas no setor privado (ADP)",
    "unemployment rate": "Taxa de desemprego", "unemployment claims": "Pedidos de seguro-desemprego",
    "unemployment change": "Variação no número de desempregados", "claimant count change": "Pedidos de auxílio-desemprego",
    "employment change": "Variação no emprego", "average hourly earnings": "Ganho médio por hora", "average earnings index": "Índice de ganho médio",
    "jolts job openings": "Vagas em aberto (JOLTS)", "challenger job cuts": "Cortes de vagas (Challenger)", "participation rate": "Taxa de participação",
    "gdp": "PIB", "gdp price index": "Deflator do PIB",
    "retail sales": "Vendas no varejo", "core retail sales": "Vendas no varejo sem automóveis",
    "manufacturing pmi": "PMI industrial", "services pmi": "PMI de serviços", "composite pmi": "PMI composto",
    "non-manufacturing pmi": "PMI não industrial", "ism manufacturing pmi": "PMI industrial ISM", "ism services pmi": "PMI de serviços ISM",
    "ism manufacturing prices": "Preços pagos ISM industrial", "chicago pmi": "PMI de Chicago", "empire state manufacturing index": "Índice industrial Empire State",
    "philly fed manufacturing index": "Índice industrial do Fed da Filadélfia", "richmond manufacturing index": "Índice industrial do Fed de Richmond",
    "federal funds rate": "Decisão de juros do Fed", "fomc statement": "Comunicado do Fed (FOMC)", "fomc press conference": "Entrevista coletiva do Fed",
    "fomc meeting minutes": "Ata do Fed (FOMC)", "fomc economic projections": "Projeções econômicas do Fed",
    "main refinancing rate": "Decisão de juros do BCE", "monetary policy statement": "Comunicado de política monetária",
    "ecb press conference": "Entrevista coletiva do BCE", "ecb monetary policy meeting accounts": "Ata do BCE",
    "official bank rate": "Decisão de juros do Banco da Inglaterra", "mpc official bank rate votes": "Votos do comitê do BoE",
    "boj policy rate": "Decisão de juros do Banco do Japão", "boj press conference": "Entrevista coletiva do Banco do Japão", "boj outlook report": "Relatório de perspectivas do BoJ",
    "overnight rate": "Decisão de juros do Banco do Canadá", "boc rate statement": "Comunicado do Banco do Canadá",
    "cash rate": "Decisão de juros do RBA (Austrália)", "rba rate statement": "Comunicado do RBA", "rba monetary policy statement": "Relatório de política monetária do RBA",
    "official cash rate": "Decisão de juros do RBNZ (Nova Zelândia)", "rbnz rate statement": "Comunicado do RBNZ",
    "snb policy rate": "Decisão de juros do SNB (Suíça)", "loan prime rate": "Taxa básica de empréstimo (LPR)",
    "trade balance": "Balança comercial", "goods trade balance": "Balança comercial de bens", "current account": "Conta corrente",
    "industrial production": "Produção industrial", "manufacturing production": "Produção da indústria de transformação",
    "durable goods orders": "Encomendas de bens duráveis", "core durable goods orders": "Encomendas de bens duráveis sem transporte",
    "factory orders": "Encomendas à indústria", "capacity utilization rate": "Uso da capacidade instalada",
    "building permits": "Licenças de construção", "housing starts": "Novas construções de casas", "existing home sales": "Vendas de imóveis usados",
    "new home sales": "Vendas de imóveis novos", "pending home sales": "Vendas pendentes de imóveis", "hpi": "Preços de imóveis",
    "cb consumer confidence": "Confiança do consumidor (Conference Board)", "uom consumer sentiment": "Sentimento do consumidor (Michigan)",
    "uom inflation expectations": "Expectativa de inflação (Michigan)", "consumer confidence": "Confiança do consumidor",
    "ifo business climate": "Clima de negócios Ifo", "zew economic sentiment": "Sentimento econômico ZEW", "gfk consumer climate": "Clima do consumidor GfK",
    "sentix investor confidence": "Confiança do investidor Sentix", "tankan manufacturing index": "Índice Tankan da indústria",
    "crude oil inventories": "Estoques de petróleo", "natural gas storage": "Estoques de gás natural",
    "bank holiday": "Feriado bancário", "opec meetings": "Reunião da OPEP", "opec-jmmc meetings": "Reunião do comitê da OPEP",
    "eu economic summit": "Cúpula de líderes da UE", "g20 meetings": "Reunião do G20", "g7 meetings": "Reunião do G7",
    "federal budget balance": "Resultado do orçamento federal", "treasury currency report": "Relatório cambial do Tesouro",
    "10-y bond auction": "Leilão de títulos de 10 anos", "30-y bond auction": "Leilão de títulos de 30 anos",
    "m2 money supply": "Oferta monetária M2", "m3 money supply": "Oferta monetária M3", "private loans": "Empréstimos privados",
    "beige book": "Livro Bege do Fed", "household spending": "Gastos das famílias", "personal spending": "Gastos pessoais", "personal income": "Renda pessoal",
    "economy watchers sentiment": "Sentimento dos observadores da economia", "kof economic barometer": "Barômetro econômico KOF",
    "nab business confidence": "Confiança empresarial NAB", "westpac consumer sentiment": "Sentimento do consumidor Westpac",
    "anz business confidence": "Confiança empresarial ANZ", "ivey pmi": "PMI Ivey", "wage price index": "Índice de salários",
    "mortgage approvals": "Aprovações de hipotecas", "net lending to individuals": "Crédito às pessoas físicas", "construction pmi": "PMI da construção",
    "rcm/tipp economic optimism": "Otimismo econômico RCM/TIPP", "omdia total vehicle sales": "Vendas de veículos", "api weekly statistical bulletin": "Estoques de petróleo (API)",
    "building consents": "Licenças de construção", "overseas trade index": "Índice de comércio exterior", "monetary base": "Base monetária",
    "gov budget balance": "Resultado do orçamento do governo", "spending": "Gastos", "jobs": "Empregos", "construction spending": "Gastos com construção", "labor productivity": "Produtividade do trabalho",
    "commodity prices": "Preços de commodities", "anz commodity prices": "Preços de commodities ANZ", "building approvals": "Aprovações de construção",
    "capital spending": "Investimento das empresas", "m4 money supply": "Oferta monetária M4", "private sector credit": "Crédito ao setor privado",
    "company operating profits": "Lucro operacional das empresas", "mi inflation gauge": "Medidor de inflação MI", "brc shop price index": "Preços nas lojas (BRC)",
    "nationwide hpi": "Preços de imóveis (Nationwide)", 
    "monthly unemployment rate": "Taxa de desemprego mensal", "unemployment change": "Variação no número de desempregados", "bond auction": "Leilão de títulos",
    "national core cpi": "Núcleo da inflação nacional (CPI)", "tokyo core cpi": "Núcleo da inflação de Tóquio (CPI)", "core pce": "Núcleo do PCE",
    "ism services prices": "Preços pagos ISM serviços", "trade balance (adjusted)": "Balança comercial", "gdt price index": "Leilão de laticínios (GDT)", "tertiary industry activity": "Atividade do setor terciário",
  };
  const SPEAK = { "Fed Chair": "Presidente do Fed", "ECB President": "Presidente do BCE", "BOE Gov": "Presidente do Banco da Inglaterra", "BOJ Gov": "Presidente do Banco do Japão", "BOC Gov": "Presidente do Banco do Canadá", "RBA Gov": "Presidente do RBA", "RBNZ Gov": "Presidente do RBNZ", "SNB Chairman": "Presidente do SNB", "FOMC Member": "Membro do Fed", "MPC Member": "Membro do BoE", "BOE Deputy Gov": "Vice do Banco da Inglaterra", "ECB Vice President": "Vice-presidente do BCE", "ECB Chief Economist": "Economista-chefe do BCE", "RBA Assist Gov": "Diretor do RBA", "BOC Deputy Gov": "Vice do Banco do Canadá", "SNB Vice Chairman": "Vice do SNB", "ECB": "", "BOE": "", "Treasury Sec": "Secretário do Tesouro", "President": "Presidente" };

  function translate(en) {
    if (!en) return "";
    let t = en.trim(), region = "", mod = "", suf = "";
    let m = t.match(/^(.*?)\s+(Speaks|Testifies)$/);
    if (m) {
      const who = m[1];
      const role = Object.keys(SPEAK).find((k) => who.startsWith(k + " "));
      const name = role ? who.slice(role.length + 1) : who;
      return `${name} ${m[2] === "Testifies" ? "depõe" : "discursa"}${role && SPEAK[role] ? " (" + SPEAK[role] + ")" : ""}`;
    }
    for (const [k, v] of REGION) if (t.startsWith(k)) { region = v; t = t.slice(k.length); }
    for (const [k, v] of MOD) if (t.startsWith(k)) { mod = v; t = t.slice(k.length); }
    for (const [k, v] of REGION) if (t.startsWith(k)) { region = v; t = t.slice(k.length); }
    for (const [k, v] of SUF) if (t.endsWith(k)) { suf = v; t = t.slice(0, -k.length); }
    if (t.endsWith(" Flash Estimate")) { mod = "prévia"; t = t.slice(0, -15); }
    const base = DICT[t.toLowerCase()];
    if (!base) return "";
    const tags = [mod, suf].filter(Boolean).join(", ");
    return [base, tags && `(${tags})`, region && `– ${region}`].filter(Boolean).join(" ");
  }

  // ------------------------------------------------------------ explicações por tipo de indicador
  const INFO = [
    [/funds rate|refinancing|bank rate|policy rate|overnight rate|cash rate|copom|selic|loan prime/i, {
      o: "A decisão do banco central sobre a taxa básica de juros do país.",
      p: "Os juros definem quanto rende manter dinheiro naquela moeda. É o evento que mais move o câmbio.",
      r: "Juros mais altos ou tom mais duro que o esperado costumam valorizar a moeda; corte ou tom mais brando costuma desvalorizar. O comunicado e a entrevista depois da decisão pesam tanto quanto o número." }],
    [/statement|minutes|press conference|accounts|projections|outlook report|beige book|votes|ata/i, {
      o: "Texto, ata ou entrevista em que o banco central explica sua visão da economia e dos juros.",
      p: "O mercado procura sinais sobre a próxima decisão de juros.",
      r: "Palavras mais preocupadas com inflação (tom duro) tendem a fortalecer a moeda; preocupação com crescimento (tom brando) tende a enfraquecer. Costuma gerar picos de volatilidade." }],
    [/speaks|testifies|discursa|depõe/i, {
      o: "Discurso ou depoimento de uma autoridade de banco central ou de governo.",
      p: "Uma frase sobre juros ou inflação pode mudar a expectativa do mercado em minutos.",
      r: "Sinal de juros mais altos por mais tempo favorece a moeda; sinal de cortes pesa contra. Sem novidade, o efeito costuma ser pequeno." }],
    [/cpi|ppi|pce|hicp|inflation|price index|prices|ipca|inpc|igp/i, {
      o: "Mede a variação dos preços na economia: ao consumidor, ao produtor ou no núcleo, que tira itens voláteis.",
      p: "A inflação guia a decisão de juros do banco central.",
      r: "Inflação acima da projeção aumenta a chance de juros altos e costuma valorizar a moeda; abaixo da projeção costuma desvalorizar. O núcleo tende a pesar mais." }],
    [/unemploy|claims|claimant|desemprego/i, {
      o: "Mostra quantas pessoas estão sem trabalho ou pedindo seguro-desemprego.",
      p: "Mercado de trabalho fraco puxa consumo e inflação para baixo e abre espaço para corte de juros.",
      r: "Aqui o número menor é o bom: desemprego ou pedidos abaixo da projeção costumam fortalecer a moeda; acima costumam enfraquecer." }],
    [/employment|payroll|earnings|jolts|job|wage|participation/i, {
      o: "Mede a criação de vagas e os salários.",
      p: "Emprego forte sustenta o consumo e pressiona os salários e a inflação, o que influencia os juros.",
      r: "Mais vagas ou salários acima da projeção costumam valorizar a moeda; abaixo costumam desvalorizar. O payroll americano é um dos dados que mais movem o mercado no mês." }],
    [/gdp|pib/i, {
      o: "O Produto Interno Bruto, a soma de tudo o que a economia produziu no período.",
      p: "É a medida mais ampla do crescimento do país.",
      r: "Crescimento acima da projeção costuma fortalecer a moeda; abaixo costuma enfraquecer. A prévia mexe mais que a leitura final." }],
    [/pmi|ism|sentiment|confidence|climate|ifo|zew|tankan|barometer|empire|philly|richmond|watchers|sentix/i, {
      o: "Pesquisa com empresas ou consumidores sobre atividade, pedidos e expectativas. Nos PMIs, acima de 50 indica expansão e abaixo de 50, contração.",
      p: "Sai antes dos dados oficiais e antecipa a direção da economia.",
      r: "Leitura acima da projeção costuma favorecer a moeda; abaixo costuma pesar. Cruzar a linha de 50 chama atenção extra." }],
    [/retail|spending|varejo|serviços/i, {
      o: "Mede quanto as famílias estão comprando e gastando.",
      p: "O consumo é a maior parte da economia em muitos países.",
      r: "Vendas acima da projeção costumam valorizar a moeda; abaixo costumam desvalorizar." }],
    [/trade balance|current account|balança/i, {
      o: "A diferença entre o que o país vende e compra do exterior.",
      p: "Mostra a demanda externa pela moeda do país.",
      r: "Saldo melhor que o esperado tende a favorecer a moeda, mas o efeito costuma ser moderado." }],
    [/industrial|production|durable|factory|orders|capacity|pim/i, {
      o: "Mede a produção e as encomendas da indústria.",
      p: "A indústria reage rápido a mudanças no ciclo econômico.",
      r: "Números acima da projeção costumam favorecer a moeda; abaixo costumam pesar." }],
    [/home|housing|building|hpi|mortgage/i, {
      o: "Dados do mercado imobiliário: vendas, construções, licenças e preços.",
      p: "O setor é sensível aos juros e mostra o efeito deles na economia.",
      r: "Dados fortes costumam ajudar a moeda, com efeito geralmente menor que inflação e emprego." }],
    [/crude|oil|gas|opec|petr/i, {
      o: "Estoques e decisões que afetam a oferta de petróleo e gás.",
      p: "Mexem no preço da energia e, por tabela, nas moedas de países exportadores, como CAD e NOK.",
      r: "Estoques maiores que o esperado tendem a derrubar o petróleo; menores tendem a subir." }],
    [/holiday|feriado/i, {
      o: "Feriado em que bancos e bolsas daquele país ficam fechados.",
      p: "Com menos participantes, a liquidez cai.",
      r: "Movimentos podem ser lentos ou, ao contrário, ter saltos por falta de liquidez. Spreads podem abrir." }],
  ];
  const INFO_DEFAULT = {
    o: "Dado oficial divulgado pelo governo, banco central ou instituto de pesquisa do país.",
    p: "Ajuda o mercado a entender a direção da economia e dos juros daquele país.",
    r: "Regra geral: resultado melhor que a projeção tende a fortalecer a moeda; pior tende a enfraquecer. Quanto maior a importância (barras), maior costuma ser o movimento." };
  const infoFor = (e) => (INFO.find(([re]) => re.test(e.en || "") || re.test(e.pt || "")) || [, INFO_DEFAULT])[1];
  const INVERSE = /unemploy|claims|claimant|jobless|desemprego|job cuts/i;

  // ------------------------------------------------------------ números e comparação
  function num(s) {
    if (s == null || s === "") return null;
    const m = String(s).replace(",", ".").match(/-?\d+(\.\d+)?/);
    if (!m) return null;
    let v = parseFloat(m[0]);
    const u = String(s).trim().slice(-1).toUpperCase();
    if (u === "K") v *= 1e3; else if (u === "M") v *= 1e6; else if (u === "B") v *= 1e9; else if (u === "T") v *= 1e12;
    return v;
  }
  // "better" | "worse" | "inline" | "" (sem base de comparação)
  function verdict(e, a, f) {
    const va = num(a), vf = num(f);
    if (va == null || vf == null) return "";
    if (Math.abs(va - vf) < 1e-9) return "inline";
    const up = va > vf;
    return (INVERSE.test(e.en || e.pt || "") ? !up : up) ? "better" : "worse";
  }

  // ------------------------------------------------------------ datas no fuso do site
  const tz = TGN.tz;
  const dayKey = (d) => d.toLocaleDateString("en-CA", { timeZone: tz });
  const dayLabel = (d) => d.toLocaleDateString("pt-BR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
  const hhmm = (d) => d.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  function countdown(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    const p = (n) => String(n).padStart(2, "0");
    if (d > 0) return `${d}d ${p(h)}h ${p(m)}m`;
    if (h > 0) return `${h}h ${p(m)}m ${p(x)}s`;
    return `${m}m ${p(x)}s`;
  }

  // ------------------------------------------------------------ estado e filtros
  const st = {
    imp: new Set(TGN.store.get("tgnCalImp", [3, 2])),
    cur: new Set(TGN.store.get("tgnCalCur", [])),
  };
  let DATA = null, EVENTS = [];

  function filters() {
    const impBox = $("#f-imp");
    impBox.innerHTML = [3, 2, 1, 0].map((n) => `<label class="cal-check"><input type="checkbox" value="${n}"${st.imp.has(n) ? " checked" : ""}>${bars(n)} ${IMP[n]}</label>`).join("");
    impBox.addEventListener("change", (ev) => {
      const n = +ev.target.value;
      ev.target.checked ? st.imp.add(n) : st.imp.delete(n);
      TGN.store.set("tgnCalImp", [...st.imp]); render();
    });
    const curBox = $("#f-cur");
    const drawCur = () => {
      curBox.innerHTML = `<button class="cal-cur" data-c="" aria-pressed="${!st.cur.size}">Todos</button>` +
        CURS.map((c) => `<button class="cal-cur" data-c="${c}" aria-pressed="${st.cur.has(c)}">${flag(c)}${c}</button>`).join("");
    };
    drawCur();
    curBox.addEventListener("click", (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      const c = b.dataset.c;
      if (!c) st.cur.clear(); else st.cur.has(c) ? st.cur.delete(c) : st.cur.add(c);
      if (st.cur.size === CURS.length) st.cur.clear();
      TGN.store.set("tgnCalCur", [...st.cur]); drawCur(); render();
    });
  }
  const visible = (e) => st.imp.has(e.imp) && (!st.cur.size || st.cur.has(e.cur));

  // ------------------------------------------------------------ lista
  function cell(label, val, cls = "") {
    return `<div class="cal-v ${cls}"><span>${label}</span>${val ? esc(val) : "–"}</div>`;
  }
  function actualCell(e, now) {
    const t = e.date.getTime();
    if (e.a) return `<div class="cal-v act ${verdict(e, e.a, e.f || e.p)}"><span>Atual</span>${esc(e.a)}</div>`;
    if (t > now) return `<div class="cal-v act"><span>Em</span><b class="cd" data-t="${t}">${countdown(t - now)}</b></div>`;
    if (e.imp === 0) return `<div class="cal-v act muted"><span>Hoje</span>Feriado</div>`;
    if (now - t < 45 * 60e3 && !/speaks|statement|conference|meeting|summit|auction/i.test(e.en || "")) return `<div class="cal-v act inline"><span>Atual</span>Aguardando</div>`;
    return `<div class="cal-v act muted"><span>&nbsp;</span>Divulgado</div>`;
  }
  function render() {
    const now = Date.now();
    const list = EVENTS.filter(visible);
    const next = list.find((e) => e.date.getTime() > now);
    const today = dayKey(new Date());
    if (!list.length) { $("#cal-list").innerHTML = '<p class="cal-empty">Nenhum evento com esses filtros. Marque mais níveis de importância ou moedas.</p>'; nextBar(null); return; }
    let html = "", last = "";
    for (const e of list) {
      const k = dayKey(e.date);
      if (k !== last) {
        html += `<div class="cal-day" id="d-${k}">${k === today ? '<span class="today">Hoje</span>' : ""}${esc(dayLabel(e.date))}</div>`;
        last = k;
      }
      const past = e.date.getTime() <= now;
      const sub = e.ptT && e.en ? `<small>${esc(e.en)}</small>` : "";
      const mini = e.a ? `<span class="mini">Ant. ${esc(e.p || "–")} · Proj. ${esc(e.f || "–")}</span>` : (e.f || e.p ? `<span class="mini">Ant. ${esc(e.p || "–")} · Proj. ${esc(e.f || "–")}</span>` : "");
      html += `<button class="cal-ev${past ? " past" : ""}${e === next ? " next" : ""}" data-i="${e.i}">
        <span class="cal-time">${e.allday ? "Dia" : hhmm(e.date)}</span>
        <span class="cal-c">${flag(e.cur)}${e.cur}</span>
        ${bars(e.imp)}
        <span class="cal-title"><b>${esc(e.title)}</b>${sub}${mini}</span>
        ${cell("Anterior", e.p, "v-prev")}${cell("Projeção", e.f, "v-fc")}${actualCell(e, now)}
      </button>`;
    }
    $("#cal-list").innerHTML = html;
    nextBar($("#tab-nosso").hidden ? null : next);
  }

  function nextBar(e) {
    const bar = $("#cal-next");
    if (!e) { bar.hidden = true; document.body.classList.remove("has-cal-next"); return; }
    bar.hidden = false; document.body.classList.add("has-cal-next");
    bar.innerHTML = `<div class="wrap"><span class="lbl">Próxima notícia</span>${flag(e.cur)}<b class="small">${e.cur}</b>${bars(e.imp)}<span class="tt" data-i="${e.i}">${esc(e.title)}</span><span class="small muted when">${hhmm(e.date)}</span><span class="cd" data-t="${e.date.getTime()}">${countdown(e.date.getTime() - Date.now())}</span></div>`;
  }

  // relógio: atualiza contagens a cada segundo e redesenha quando um evento passa da hora
  let nextT = 0;
  function tick() {
    const now = Date.now();
    document.querySelectorAll(".cd[data-t]").forEach((el) => { el.textContent = countdown(+el.dataset.t - now); });
    if (nextT && now >= nextT) render();
    const n = EVENTS.find((e) => e.date.getTime() > now);
    nextT = n ? n.date.getTime() : 0;
  }

  // ------------------------------------------------------------ ficha do indicador
  function chart(h) {
    const W = 600, H = 190, top = 14, bot = 22, left = 34;
    const pts = h.map((x) => ({ ...x, va: num(x.a), vf: num(x.f) })).filter((x) => x.va != null);
    if (pts.length < 2) return "";
    const vals = pts.flatMap((x) => [x.va, x.vf]).filter((v) => v != null).concat(0);
    let max = Math.max(...vals), min = Math.min(...vals);
    if (max === min) { max += 1; min -= 1; }
    const y = (v) => top + (max - v) / (max - min) * (H - top - bot);
    const bw = (W - left) / pts.length;
    const fmt = (v) => Math.abs(v) >= 1e3 ? TGN.nf(v / (Math.abs(v) >= 1e6 ? 1e6 : 1e3), 1) + (Math.abs(v) >= 1e6 ? "M" : "K") : TGN.nf(v, 2);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Divulgações anteriores">`;
    s += `<line x1="${left}" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="var(--rule)"/>`;
    s += `<text x="0" y="${top + 4}">${fmt(max)}</text><text x="0" y="${H - bot}">${fmt(min)}</text>`;
    const step = Math.ceil(pts.length / 6);
    pts.forEach((x, i) => {
      const cx = left + i * bw + bw * .18, w = bw * .64;
      const v = x.vf != null ? (x.va === x.vf ? "inline" : "") : "none";
      const cls = v === "none" ? "var(--cedula)" : v === "inline" ? "var(--brass)" : (verdict(x.e, x.a, x.f) === "better" ? "var(--up)" : "var(--down)");
      const y1 = y(Math.max(0, x.va)), y2 = y(Math.min(0, x.va));
      s += `<rect x="${cx}" y="${y1}" width="${w}" height="${Math.max(1.5, y2 - y1)}" rx="1.5" fill="${cls}"><title>${esc(x.d)}: ${esc(x.a)}${x.f ? " (proj. " + esc(x.f) + ")" : ""}</title></rect>`;
      if (x.vf != null) s += `<line x1="${cx - 2}" x2="${cx + w + 2}" y1="${y(x.vf)}" y2="${y(x.vf)}" stroke="var(--ink)" stroke-width="2"/>`;
      if ((i % step === 0 && pts.length - 1 - i >= step / 2) || i === pts.length - 1) {
        const d = new Date(x.d + "T12:00:00Z");
        s += `<text x="${cx + w / 2}" y="${H - 6}" text-anchor="middle">${d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" }).replace(". de ", "/").replace(" de ", "/").replace(".", "")}</text>`;
      }
    });
    return s + "</svg>";
  }

  function openModal(e) {
    const dlg = $("#cal-modal");
    const info = infoFor(e);
    const h = ((DATA.hist || {})[e.k] || []).slice().sort((a, b) => a.d.localeCompare(b.d));
    const hx = h.map((x) => ({ ...x, e }));
    const counts = { better: 0, worse: 0, inline: 0 };
    hx.forEach((x) => { const v = verdict(e, x.a, x.f); if (v) counts[v]++; });
    const withF = counts.better + counts.worse + counts.inline;
    const when = `${e.date.toLocaleDateString("pt-BR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" })} · ${e.allday ? "dia todo" : hhmm(e.date)} · ${COUNTRY[e.cur] || e.cur}`;
    let hist;
    if (hx.length) {
      hist = (withF ? `<div class="cal-score"><span><b class="better">${counts.better}</b>melhores que o esperado</span><span><b class="worse">${counts.worse}</b>piores que o esperado</span><span><b class="inline">${counts.inline}</b>em linha</span><span>nas últimas ${hx.length} divulgações</span></div>` : "") +
        `<div class="cal-chart">${chart(hx)}</div>` +
        (hx.length >= 2 ? `<div class="cal-legend">${withF ? '<span><i style="background:var(--up)"></i>Melhor que a projeção</span><span><i style="background:var(--down)"></i>Pior que a projeção</span><span><i style="background:var(--brass)"></i>Em linha</span><span><i style="background:var(--ink);height:2px"></i>Projeção</span>' : '<span><i style="background:var(--cedula)"></i>Valor divulgado</span>'}</div>` : "") +
        `<table class="cal-hist"><thead><tr><th>Data</th><th>Atual</th><th>Projeção</th><th></th></tr></thead><tbody>` +
        hx.slice().reverse().slice(0, 10).map((x) => {
          const v = verdict(e, x.a, x.f);
          const d = new Date(x.d + "T12:00:00Z").toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
          return `<tr><td>${d}</td><td class="m ${v}">${esc(x.a)}</td><td class="m">${esc(x.f || "–")}</td><td class="${v}">${v === "better" ? "▲ melhor" : v === "worse" ? "▼ pior" : v === "inline" ? "= em linha" : ""}</td></tr>`;
        }).join("") + "</tbody></table>";
    } else {
      hist = '<p class="small muted">Ainda sem divulgações guardadas deste indicador. O site registra cada resultado a partir de agora e o histórico vai crescendo a cada mês.</p>';
    }
    const vA = verdict(e, e.a, e.f || e.p);
    dlg.innerHTML = `<div class="in">
      <div class="top">${flag(e.cur)}${e.cur} ${bars(e.imp)} <span class="muted">${IMP[e.imp]}</span><button class="icon-btn x" aria-label="Fechar" data-close>✕</button></div>
      <h2 class="hl">${esc(e.title)}</h2>
      ${e.ptT && e.en ? `<div class="small muted">${esc(e.en)}</div>` : ""}
      <div class="when">${esc(when)}${e.ref ? " · referência " + esc(e.ref) : ""}</div>
      <div class="cal-boxes">
        <div><span>Atual</span><b class="${vA}">${esc(e.a || (e.date > Date.now() ? "–" : "…"))}</b></div>
        <div><span>Projeção</span><b>${esc(e.f || "–")}</b></div>
        <div><span>Anterior</span><b>${esc(e.p || "–")}</b></div>
      </div>
      ${e.date > Date.now() ? `<p class="small">Sai em <b class="cd" data-t="${e.date.getTime()}">${countdown(e.date - Date.now())}</b></p>` : ""}
      <div class="cal-info"><h4>Entenda o indicador</h4>
        <strong>O que é</strong><p>${info.o}</p>
        <strong>Por que importa</strong><p>${info.p}</p>
        <strong>Como o mercado costuma reagir</strong><p>${info.r}</p></div>
      <h3 class="cal-sec">Divulgações anteriores</h3>${hist}
      <p class="cal-note">Explicação geral, não é recomendação de investimento. Agenda: Forex Factory e IBGE. Resultados: Banco Central (Brasil), Myfxbook e FinancialJuice. Para ver o resultado no segundo da divulgação, use a aba Ao vivo, do Investing.com.</p>
    </div>`;
    if (!dlg.open) dlg.showModal();
  }

  // ------------------------------------------------------------ dados
  function prepare(d) {
    DATA = d;
    EVENTS = (d.events || []).map((e, i) => {
      const pt = e.pt || translate(e.en);
      return { ...e, i, date: new Date(e.t), title: pt || e.en, ptT: !!(pt && e.en) };
    });
    const up = d.updated ? new Date(d.updated) : null;
    $("#cal-upd").textContent = up ? `Dados conferidos a cada 5 minutos, última mudança às ${hhmm(up)}. Horários no fuso escolhido no topo (${TGN.tzName()}).` : "";
  }
  function load(first) {
    const s = document.createElement("script");
    s.src = "data/calendar.js?t=" + Math.floor(Date.now() / 300000);
    s.onload = () => {
      s.remove();
      const d = window.TGN_CAL;
      if (!d || !(d.events || []).length) { if (first) fallback(); return; }
      if (!first && DATA && d.updated === DATA.updated) return;
      prepare(d); render();
      if (first) {
        const n = $(".cal-ev.next") || document.getElementById("d-" + dayKey(new Date()));
        if (n && !$("#tab-nosso").hidden) n.scrollIntoView({ block: "center" });
      }
    };
    s.onerror = () => { s.remove(); if (first) fallback(); };
    document.head.appendChild(s);
  }
  function fallback() {
    $("#cal-list").innerHTML = '<div class="tv" id="tv-cal" style="height:900px"></div>';
    $("#cal-upd").textContent = "Nossos dados estão sendo atualizados. Enquanto isso, mostramos o calendário do TradingView.";
    TGN.tv("tv-cal", "events", { width: "100%", height: "100%", importanceFilter: "-1,0,1", countryFilter: "us,eu,gb,jp,cn,br,ca,au,nz,ch" });
  }

  document.addEventListener("click", (ev) => {
    const row = ev.target.closest("[data-i]");
    if (row && EVENTS[+row.dataset.i]) openModal(EVENTS[+row.dataset.i]);
    if (ev.target.closest("[data-close]")) $("#cal-modal").close();
  });
  $("#cal-modal").addEventListener("click", (ev) => { if (ev.target.id === "cal-modal") ev.target.close(); });

  // Abas: nosso calendário ou o widget oficial ao vivo do Investing.com (carregado só quando aberto)
  const LIVE_URL = "https://sslecal2.investing.com?columns=exc_flags,exc_currency,exc_importance,exc_actual,exc_forecast,exc_previous" +
    "&features=datepicker,timezone,timeselector,filters&countries=25,32,6,37,72,22,17,10,35,43,26,12,4,5&calType=week&timeZone=12&lang=12";
  function showTab(name) {
    document.querySelectorAll(".cal-tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
    $("#tab-nosso").hidden = name !== "nosso";
    $("#tab-aovivo").hidden = name !== "aovivo";
    if (name === "aovivo" && !$("#cal-live iframe")) {
      $("#cal-live").innerHTML = `<iframe src="${LIVE_URL}" title="Calendário econômico ao vivo do Investing.com" loading="lazy" allowtransparency="true"></iframe>`;
    }
    TGN.store.set("tgnCalTab", name);
    if (name === "nosso") render(); else nextBar(null);
  }
  document.querySelectorAll(".cal-tabs [data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));

  filters();
  load(true);
  if (location.hash === "#aovivo" || TGN.store.get("tgnCalTab", "nosso") === "aovivo") showTab("aovivo");
  setInterval(tick, 1000);
  setInterval(() => { if (!document.hidden) load(false); }, 120000);
})();
