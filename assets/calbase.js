/* Base do calendário compartilhada pelo Calendário e pelo Monitor de impacto:
   bandeiras, barras de importância, tradução dos títulos, explicações e comparação atual x projeção. */
(function () {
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

  TGN.cal = { CURS, FLAG, COUNTRY, IMP, flag, bars, translate, infoFor, INVERSE, num, verdict };
})();
