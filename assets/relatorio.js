/* Relatórios das mesas: lê o relatório que o robô 1.03 manda de cada conta
   (horários, sessões, aberturas, notícias, ativos, duração) e monta a análise. */
(function () {
  "use strict";
  const CONFIG = { url: "https://twioekostttbmgxiwcdd.supabase.co", anon: "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY" };
  const $ = (id) => document.getElementById(id);
  const esc = TGN.esc;
  const FATOR = { USD: 1, USC: 0.01, USX: 0.01 };
  const PATROCINADAS = { "30x": "conta patrocinada: valores brutos da conta, antes da divisão de 50% do lucro com a corretora" };

  const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
  const SESSOES = ["Ásia (Tóquio)", "Londres", "Londres + Nova York", "Nova York", "Fora das sessões"];
  const ABERTURAS = ["Abertura de Tóquio", "Abertura de Londres", "Abertura de Nova York", "Fora das aberturas"];
  const NOTICIAS = ["Até 30 min de notícia forte", "Sem notícia forte por perto"];
  const DIRECAO = ["Compras", "Vendas"];
  const DURACAO = ["Menos de 5 min", "5 a 30 min", "30 min a 2 h", "2 a 8 h", "8 a 24 h", "Mais de 1 dia"];

  /* ---------- formatação ---------- */
  const US = (v, d = 2) => (v == null || isNaN(v) ? "–" : `${v < 0 ? "−" : ""}US$ ${TGN.nf(Math.abs(v), d)}`);
  const USs = (v, d = 2) => (v == null || isNaN(v) ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}US$ ${TGN.nf(Math.abs(v), d)}`);
  const P = (v, d = 0) => (v == null || isNaN(v) ? "–" : TGN.nf(v, d) + "%");
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const acerto = (s) => (s && s[1] ? (s[2] / s[1]) * 100 : null);
  const media = (s) => (s && s[1] ? s[0] / s[1] : null);
  const hh = (h) => String(h).padStart(2, "0") + "h";

  /* ---------- horários das sessões hoje, em Brasília (mesma regra do robô) ---------- */
  function domingo(ano, mes, n) { // n>0: n-ésimo domingo; -1: último (data UTC)
    if (n > 0) { const d = new Date(Date.UTC(ano, mes - 1, 1)); return Date.UTC(ano, mes - 1, 1 + ((7 - d.getUTCDay()) % 7) + (n - 1) * 7); }
    const f = new Date(Date.UTC(ano, mes, 0)); return Date.UTC(ano, mes - 1, f.getUTCDate() - f.getUTCDay());
  }
  const veraoEUA = (t) => { const a = new Date(t).getUTCFullYear(); return t >= domingo(a, 3, 2) + 7 * 36e5 && t < domingo(a, 11, 1) + 6 * 36e5; };
  const veraoEU = (t) => { const a = new Date(t).getUTCFullYear(); return t >= domingo(a, 3, -1) + 36e5 && t < domingo(a, 10, -1) + 36e5; };
  function horariosHoje() {
    const t = Date.now(), lon = veraoEU(t) ? 1 : 0, ny = veraoEUA(t) ? -4 : -5;
    const brt = (utcH) => hh(((utcH - 3) % 24 + 24) % 24);
    const lonAbre = 8 - lon, lonFecha = 17 - lon, nyAbre = 8 - ny, nyFecha = 17 - ny;
    return {
      sessoes: [`${brt(0)} às ${brt(lonAbre)}`, `${brt(lonAbre)} às ${brt(nyAbre)}`, `${brt(nyAbre)} às ${brt(lonFecha)}`, `${brt(lonFecha)} às ${brt(nyFecha)}`, `${brt(nyFecha)} às ${brt(24)}`],
      aberturas: [`${brt(0)} às ${brt(1)}`, `${brt(lonAbre)} às ${brt(lonAbre + 1)}`, `${brt(9 - ny)}30 às ${brt(10 - ny)}30`, "resto do dia"],
    };
  }

  /* ---------- dados ---------- */
  let CONTAS = [], MODO = "ao vivo";

  // converte um bloco do robô para dólar (USC ÷ 100)
  function emDolar(b, f) {
    const s = (a) => a.map((x) => [x[0] * f, x[1], x[2]]);
    return {
      res: [b.res[0] * f, b.res[1], b.res[2], b.res[3] * f, b.res[4] * f, b.res[5] * f, b.res[6] * f, b.res[7]],
      horas: s(b.horas), dias: s(b.dias), sessoes: s(b.sessoes), aberturas: s(b.aberturas), noticias: s(b.noticias), direcao: s(b.direcao), duracao: s(b.duracao),
      simbolos: (b.simbolos || []).map((x) => [x[0], x[1] * f, x[2], x[3]]),
      eventos: (b.eventos || []).map((x) => [x[0], x[1], x[2] * f, x[3], x[4]]),
    };
  }
  // soma de várias contas
  function somar(blocos) {
    const z = (n) => Array.from({ length: n }, () => [0, 0, 0]);
    const o = { res: [0, 0, 0, 0, 0, 0, 0, 0], horas: z(24), dias: z(7), sessoes: z(5), aberturas: z(4), noticias: z(2), direcao: z(2), duracao: z(6), simbolos: [], eventos: [] };
    let dur = 0;
    blocos.forEach((b) => {
      o.res[0] += b.res[0]; o.res[1] += b.res[1]; o.res[2] += b.res[2]; o.res[3] += b.res[3]; o.res[4] += b.res[4];
      o.res[5] = Math.max(o.res[5], b.res[5]); o.res[6] = Math.min(o.res[6], b.res[6]); dur += b.res[7] * b.res[1];
      ["horas", "dias", "sessoes", "aberturas", "noticias", "direcao", "duracao"].forEach((k) => b[k].forEach((x, i) => { o[k][i][0] += x[0]; o[k][i][1] += x[1]; o[k][i][2] += x[2]; }));
      b.simbolos.forEach((x) => { const y = o.simbolos.find((s) => s[0] === x[0]); if (y) { y[1] += x[1]; y[2] += x[2]; y[3] += x[3]; } else o.simbolos.push(x.slice()); });
      b.eventos.forEach((x) => { const y = o.eventos.find((s) => s[0] === x[0] && s[1] === x[1]); if (y) { y[2] += x[2]; y[3] += x[3]; y[4] += x[4]; } else o.eventos.push(x.slice()); });
    });
    o.res[7] = o.res[1] ? dur / o.res[1] : 0;
    o.simbolos.sort((a, b) => b[2] - a[2]); o.eventos.sort((a, b) => Math.abs(b[2]) - Math.abs(a[2]));
    return o;
  }

  /* ---------- desenho ---------- */
  // barras divergentes (verde lucro, vermelho prejuízo) com rótulos embaixo
  function barras(itens, rot, alt = 190) {
    const n = itens.length, W = 720, H = alt, top = 14, base = H - 26, larg = W / n;
    const max = Math.max(1e-9, ...itens.map((x) => Math.abs(x[0])));
    const temNeg = itens.some((x) => x[0] < 0), temPos = itens.some((x) => x[0] > 0);
    const zero = temNeg && temPos ? top + (base - top) * (max / (2 * max)) : temNeg ? top : base;
    const k = temNeg && temPos ? (base - top) / 2 / max : (base - top) / max;
    let g = `<line class="of-zero" x1="0" x2="${W}" y1="${zero}" y2="${zero}"/>`;
    itens.forEach((x, i) => {
      const h = Math.abs(x[0]) * k, y = x[0] >= 0 ? zero - h : zero, bx = i * larg + larg * 0.15, bw = larg * 0.7;
      g += `<rect x="${bx.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(x[1] ? 1 : 0, h).toFixed(1)}" rx="2" fill="${x[0] >= 0 ? "var(--up)" : "var(--down)"}"><title>${esc(rot[i])}: ${USs(x[0])} em ${x[1]} operações (acerto ${P(acerto(x))})</title></rect>`;
      if (n <= 12 || i % 2 === 0) g += `<text class="of-ax" x="${(i * larg + larg / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(n === 24 ? String(i).padStart(2, "0") : rot[i].slice(0, 3))}</text>`;
    });
    return `<svg class="of-graf rl-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Resultado por ${n === 24 ? "hora" : "dia"}">${g}</svg>`;
  }
  function tabela(titulo, nomes, itens, extra) {
    const tot = itens.reduce((a, x) => a + x[1], 0);
    return `<div class="of-tabela-wrap"><table class="data of-tabela rl-tab"><thead><tr><th>${esc(titulo)}</th>${extra ? `<th>Horário (Brasília, hoje)</th>` : ""}<th class="r">Resultado</th><th class="r">Operações</th><th class="r">% das operações</th><th class="r">Acerto</th><th class="r">Média por operação</th></tr></thead><tbody>
      ${itens.map((x, i) => `<tr><td>${esc(nomes[i])}</td>${extra ? `<td class="muted">${esc(extra[i] || "")}</td>` : ""}<td class="r ${cls(x[0])}"><strong>${USs(x[0])}</strong></td><td class="r">${TGN.nf(x[1], 0)}</td><td class="r">${P(tot ? (x[1] / tot) * 100 : null)}</td><td class="r">${P(acerto(x))}</td><td class="r ${cls(x[0])}">${USs(media(x))}</td></tr>`).join("")}
    </tbody></table></div>`;
  }
  const melhorPior = (itens, nomes, min = 1) => {
    const ok = itens.map((x, i) => [x, nomes[i]]).filter(([x]) => x[1] >= min);
    if (!ok.length) return [null, null];
    ok.sort((a, b) => b[0][0] - a[0][0]);
    return [ok[0], ok[ok.length - 1]];
  };

  function destaques(b) {
    const L = [];
    const horasN = b.horas.map((_, i) => `${hh(i)} às ${hh((i + 1) % 24)}`);
    const minT = Math.max(3, Math.round(b.res[1] * 0.01));
    const [hm, hp] = melhorPior(b.horas, horasN, minT);
    if (hm) L.push(`O melhor horário foi <strong>${hm[1]}</strong>, com ${USs(hm[0][0])} em ${hm[0][1]} operações. O pior foi <strong>${hp[1]}</strong>, com ${USs(hp[0][0])}.`);
    const [sm, sp] = melhorPior(b.sessoes, SESSOES);
    if (sm) L.push(`Por sessão, <strong>${sm[1]}</strong> rendeu mais (${USs(sm[0][0])}) e <strong>${sp[1]}</strong> rendeu menos (${USs(sp[0][0])}).`);
    const ab = b.aberturas.slice(0, 3), soma = ab.reduce((a, x) => [a[0] + x[0], a[1] + x[1]], [0, 0]);
    if (soma[1]) { const [am] = melhorPior(ab, ABERTURAS); L.push(`Na primeira hora de abertura dos mercados foram ${soma[1]} operações, somando ${USs(soma[0])}${am ? `; a melhor foi a <strong>${am[1].replace("Abertura de ", "abertura de ")}</strong> (${USs(am[0][0])})` : ""}.`); }
    else L.push("Nenhuma operação começou na primeira hora de abertura de Tóquio, Londres ou Nova York.");
    const [nc, ns] = b.noticias;
    if (nc[1]) L.push(`Perto de notícias fortes foram ${nc[1]} operações (${P((nc[1] / Math.max(1, b.res[1])) * 100)} do total), com ${USs(nc[0])} e acerto de ${P(acerto(nc))}. Sem notícia por perto, o acerto foi ${P(acerto(ns))} e a média ${USs(media(ns))} por operação, contra ${USs(media(nc))} nas notícias.`);
    if (b.eventos.length) { const e = b.eventos.slice().sort((a, c) => c[2] - a[2]); L.push(`A notícia que mais ajudou foi <strong>${esc(e[0][0])}</strong> (${esc(e[0][1])}), com ${USs(e[0][2])}${e[e.length - 1][2] < 0 ? `; a que mais atrapalhou foi <strong>${esc(e[e.length - 1][0])}</strong> (${esc(e[e.length - 1][1])}), com ${USs(e[e.length - 1][2])}` : ""}.`); }
    const [dm, dp] = melhorPior(b.dias, DIAS);
    if (dm && dm[1] !== dp[1]) L.push(`O melhor dia da semana foi <strong>${dm[1].toLowerCase()}</strong> (${USs(dm[0][0])}) e o pior foi <strong>${dp[1].toLowerCase()}</strong> (${USs(dp[0][0])}).`);
    const [c, v] = b.direcao;
    if (c[1] && v[1]) L.push(`Compras deram ${USs(c[0])} (acerto ${P(acerto(c))}) e vendas deram ${USs(v[0])} (acerto ${P(acerto(v))}).`);
    if (b.simbolos.length > 1) { const s = b.simbolos.slice().sort((a, x) => x[1] - a[1]); L.push(`O ativo que mais rendeu foi <strong>${esc(s[0][0])}</strong> (${USs(s[0][1])}).`); }
    return L;
  }

  function desenhar() {
    const id = $("rl-conta").value, per = $("rl-per").value;
    const lista = CONTAS.filter((c) => c.relatorio && c.relatorio[per] && (id === "" || c.id === id));
    const corpo = $("rl-corpo");
    const semRel = CONTAS.filter((c) => !c.relatorio).map((c) => c.apelido);
    $("rl-nota").innerHTML = (MODO === "exemplo" ? "Contas de exemplo. " : "")
      + (semRel.length && MODO !== "exemplo" ? `Sem relatório ainda: ${esc(semRel.join(", "))} (instale o robô 1.03). ` : "")
      + "Valores em US$; USC ÷ 100.";
    if (!lista.length) {
      corpo.innerHTML = `<section class="tool of-connect"><h2 class="hl">Ainda sem relatório desta conta</h2><p>O relatório detalhado vem do robô <strong>1.03</strong>. Rode a atualização <code>supabase/escritorio-v3.sql</code> no Supabase e troque o robô no MT5 pelo novo <a href="mt5/TGN_Escritorio.mq5" download>TGN_Escritorio.mq5</a> (mesmo código de conexão). Em até 15 minutos o relatório aparece aqui.</p></section>`;
      return;
    }
    const b = somar(lista.map((c) => emDolar(c.relatorio[per], FATOR[String(c.moeda || "").toUpperCase()] ?? 1)));
    const r = b.res, fatorLucro = r[4] ? r[3] / Math.abs(r[4]) : null;
    const pat = lista.filter((c) => PATROCINADAS[String(c.apelido || "").trim().toLowerCase()]).map((c) => `${c.apelido}: ${PATROCINADAS[String(c.apelido).trim().toLowerCase()]}`);
    const cal = lista.some((c) => c.relatorio.calendario === false);
    const hj = horariosHoje();
    const nomePer = per === "d30" ? "nos últimos 30 dias" : "nos últimos 12 meses";
    const nomeConta = id === "" ? "Todas as contas" : (CONTAS.find((c) => c.id === id) || {}).apelido;

    corpo.innerHTML = (MODO === "exemplo" ? `<p class="rl-aviso">Estes números são de <strong>exemplo</strong>. Os relatórios reais aparecem quando o banco tiver a atualização <code>escritorio-v3.sql</code> e cada MT5 estiver com o robô <strong>1.03</strong>.</p>` : "") + `
      <div class="dash of-resumo4">
        <section class="tool"><div class="of-num ${cls(r[0])}">${USs(r[0], 0)}</div><div class="of-lbl">resultado ${nomePer}</div></section>
        <section class="tool"><div class="of-num">${TGN.nf(r[1], 0)}</div><div class="of-lbl">operações · acerto ${P(r[1] ? (r[2] / r[1]) * 100 : null)}</div></section>
        <section class="tool"><div class="of-num">${fatorLucro == null ? "–" : TGN.nf(fatorLucro, 2)}</div><div class="of-lbl">fator de lucro (ganhos ÷ perdas)</div></section>
        <section class="tool"><div class="of-num">${r[7] >= 120 ? TGN.nf(r[7] / 60, 1) + " h" : TGN.nf(r[7], 0) + " min"}</div><div class="of-lbl">tempo médio por operação</div></section>
      </div>
      <div class="of-tabela-wrap rl-kv"><dl>
        <dt>Ganho médio</dt><dd class="up">${USs(r[2] ? r[3] / r[2] : null)}</dd>
        <dt>Perda média</dt><dd class="down">${USs(r[1] - r[2] ? r[4] / (r[1] - r[2]) : null)}</dd>
        <dt>Maior ganho</dt><dd class="up">${USs(r[5])}</dd>
        <dt>Maior perda</dt><dd class="down">${USs(r[6])}</dd>
        <dt>Total ganho</dt><dd class="up">${USs(r[3])}</dd>
        <dt>Total perdido</dt><dd class="down">${USs(r[4])}</dd>
      </dl></div>
      ${pat.length ? `<p class="small muted">${esc(pat.join("; "))}.</p>` : ""}

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Destaques</h2><span class="small muted">${esc(nomeConta)} · ${nomePer}</span></div>
        <ul class="rl-dest">${destaques(b).map((t) => `<li>${t}</li>`).join("")}</ul></section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Resultado por hora do dia</h2><span class="small muted">Hora de Brasília em que a operação foi aberta. Passe o mouse para ver os detalhes.</span></div>
        ${barras(b.horas, b.horas.map((_, i) => `${hh(i)} às ${hh((i + 1) % 24)}`))}
        <details class="rl-mais"><summary>Ver a tabela hora a hora</summary>${tabela("Hora", b.horas.map((_, i) => `${hh(i)} às ${hh((i + 1) % 24)}`), b.horas)}</details></section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Sessões do mercado</h2><span class="small muted">Os horários mudam com o horário de verão de Europa e EUA.</span></div>
        ${tabela("Sessão", SESSOES, b.sessoes, hj.sessoes)}</section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Abertura dos mercados</h2><span class="small muted">Operações abertas na primeira hora de cada mercado.</span></div>
        ${tabela("Momento", ABERTURAS, b.aberturas, hj.aberturas)}</section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Notícias</h2><span class="small muted">Notícias de alto impacto do calendário do MT5, na moeda do ativo, até 30 min antes ou depois da entrada ou da saída.</span></div>
        ${cal ? `<p class="small muted">O calendário econômico não respondeu em alguma conta; nela, todas as operações aparecem como "sem notícia".</p>` : ""}
        ${tabela("Situação", NOTICIAS, b.noticias)}
        ${b.eventos.length ? `<div class="of-tabela-wrap" style="margin-top:12px"><table class="data of-tabela rl-tab"><thead><tr><th>Notícia</th><th>Moeda</th><th class="r">Resultado</th><th class="r">Operações</th><th class="r">Acerto</th><th class="r">Média por operação</th></tr></thead><tbody>
          ${b.eventos.slice(0, 15).map((e) => `<tr><td>${esc(e[0])}</td><td>${esc(e[1])}</td><td class="r ${cls(e[2])}"><strong>${USs(e[2])}</strong></td><td class="r">${e[3]}</td><td class="r">${P(e[3] ? (e[4] / e[3]) * 100 : null)}</td><td class="r ${cls(e[2])}">${USs(e[3] ? e[2] / e[3] : null)}</td></tr>`).join("")}
        </tbody></table></div>` : ""}</section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Dia da semana</h2></div>
        ${barras(b.dias, DIAS, 120)}${tabela("Dia", DIAS, b.dias)}</section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Ativos, direção e tempo</h2></div>
        <div class="of-tabela-wrap"><table class="data of-tabela rl-tab"><thead><tr><th>Ativo</th><th class="r">Resultado</th><th class="r">Operações</th><th class="r">Acerto</th><th class="r">Média por operação</th></tr></thead><tbody>
          ${b.simbolos.map((s) => `<tr><td>${esc(s[0])}</td><td class="r ${cls(s[1])}"><strong>${USs(s[1])}</strong></td><td class="r">${TGN.nf(s[2], 0)}</td><td class="r">${P(s[2] ? (s[3] / s[2]) * 100 : null)}</td><td class="r ${cls(s[1])}">${USs(s[2] ? s[1] / s[2] : null)}</td></tr>`).join("")}
        </tbody></table></div>
        <div style="margin-top:12px">${tabela("Direção", DIRECAO, b.direcao)}</div>
        <div style="margin-top:12px">${tabela("Tempo da operação", DURACAO, b.duracao)}</div></section>`;
  }

  /* ---------- exemplo (antes do robô 1.03) ---------- */
  function exemplo() {
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const bloco = (n, escala) => {
      const z = (k, f) => Array.from({ length: k }, (_, i) => { const t = Math.round(n * f(i) * (0.6 + r() * 0.8)); const g = Math.round(t * (0.5 + r() * 0.35)); return [+((g - (t - g) * 1.3) * escala * (0.5 + r())).toFixed(2), t, g]; });
      const horas = z(24, (i) => (i >= 4 && i <= 13 ? 0.07 : i >= 21 || i <= 1 ? 0.03 : 0.015));
      const tot = horas.reduce((a, x) => [a[0] + x[0], a[1] + x[1], a[2] + x[2]], [0, 0, 0]);
      const rep = (k) => { const p = Array.from({ length: k }, () => r()), sp = p.reduce((a, x) => a + x, 0); return p.map((x) => { const t = Math.round((tot[1] * x) / sp), g = Math.round(t * (0.55 + r() * 0.3)); return [+(((tot[0] * x) / sp) * (0.4 + r() * 1.2)).toFixed(2), t, g]; }); };
      return { res: [tot[0], tot[1], tot[2], Math.abs(tot[0]) * 2 + 50 * escala, -Math.abs(tot[0]) - 40 * escala, 30 * escala, -45 * escala, 95], horas, dias: rep(7).map((x, i) => (i > 4 ? [0, 0, 0] : x)), sessoes: rep(5), aberturas: rep(4), noticias: rep(2), direcao: rep(2), duracao: rep(6),
        simbolos: [["XAUUSD", tot[0] * 0.7, Math.round(tot[1] * 0.6), Math.round(tot[2] * 0.6)], ["EURUSD", tot[0] * 0.3, Math.round(tot[1] * 0.4), Math.round(tot[2] * 0.4)]],
        eventos: [["Nonfarm Payrolls", "USD", 4.2 * escala, 9, 6], ["CPI m/m", "USD", -3.1 * escala, 7, 3], ["Fed Interest Rate Decision", "USD", 2.4 * escala, 4, 3], ["ECB Interest Rate Decision", "EUR", -1.2 * escala, 3, 1]] };
    };
    return ["Avange", "Projeto Oculto", "Goldsniper", "30X"].map((a, i) => ({ id: "ex" + i, apelido: a, moeda: "USD", relatorio: { calendario: true, d30: bloco(10 + i * 4, 1 + i), d365: bloco(120 + i * 40, 1 + i) } }));
  }

  function preencher() {
    const sel = $("rl-conta"), atual = new URLSearchParams(location.search).get("conta") || sel.value || "";
    sel.innerHTML = `<option value="">Todas as contas</option>` + CONTAS.map((c) => `<option value="${esc(c.id)}">${esc(c.apelido)}</option>`).join("");
    if ([...sel.options].some((o) => o.value === atual)) sel.value = atual;
    $("rl-modo").hidden = MODO !== "exemplo";
    desenhar();
  }
  $("rl-conta").addEventListener("change", () => { const u = new URL(location.href); if ($("rl-conta").value) u.searchParams.set("conta", $("rl-conta").value); else u.searchParams.delete("conta"); history.replaceState(null, "", u); desenhar(); });
  $("rl-per").addEventListener("change", desenhar);

  async function carregar() {
    try {
      const r = await fetch(CONFIG.url + "/rest/v1/rpc/escritorio_relatorio", { method: "POST", body: "{}", headers: { apikey: CONFIG.anon, "Content-Type": "application/json" } });
      if (!r.ok) throw new Error(r.status);
      const contas = await r.json();
      if (!Array.isArray(contas) || !contas.length) throw new Error("vazio");
      if (contas.some((c) => c.relatorio)) { CONTAS = contas; MODO = "ao vivo"; }
      else { CONTAS = exemplo(); MODO = "exemplo"; }
    } catch (e) {
      console.warn("Relatórios: usando exemplo", e);
      CONTAS = exemplo(); MODO = "exemplo";
    }
    preencher();
  }
  carregar();
  setInterval(carregar, 5 * 60 * 1000);
})();
