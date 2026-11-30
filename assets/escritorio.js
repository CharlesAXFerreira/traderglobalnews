/* Escritório virtual: cada conta MT5 vira uma mesa com um trader em 3D (three.js 0.128). */
(function () {
  "use strict";

  /* ---------- configuração ----------
     Depois de criar o projeto grátis no Supabase e rodar supabase/escritorio.sql,
     preencha os dois campos abaixo (Project URL e a chave "anon public", que é pública por natureza).
     Enquanto estiverem vazios, a página mostra contas de EXEMPLO. */
  const CONFIG = { url: "https://twioekostttbmgxiwcdd.supabase.co", anon: "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY" };
  // o dono do escritório (sala no andar de cima), feito a partir da foto do Charles:
  // cabelo escuro curto com fios grisalhos, óculos de meio-aro, barba curta, rosto redondo.
  const DONO = { nome: "Charles", cargo: "Dono", aparencia: { pele: "#e2b48e", cabelo: "#2e2622", estilo: "lateral", terno: "#1d2a44", camisa: "#7a1f2b", oculos: true, corOculos: "#2f4a4a", barba: true, grisalho: true, rosto: 1.08 } };
  const OFFLINE_MIN = 10;      // sem notícias da conta há mais que isso = cadeira vazia
  const ATUALIZA_SEG = 60;

  const esc = TGN.esc;
  const $ = (id) => document.getElementById(id);

  /* ---------- dados de exemplo ---------- */
  function rnd(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function exemplo() {
    const base = [
      ["Lobo do EURUSD", "Carlos", "real", "USD", 5000, 0.0019, 2, "EURUSD, GBPUSD", { pele: "#c68642", cabelo: "#2b1d14", camisa: "#2f6fb0" }],
      ["Mesa Ouro", "Fernanda", "real", "USD", 12000, 0.0011, 1, "XAUUSD", { pele: "#f1c27d", cabelo: "#7a4a22", camisa: "#b8892b" }],
      ["Scalper Tóquio", "Kenji", "demo", "USD", 10000, -0.0006, 0, "", { pele: "#e0ac69", cabelo: "#111111", camisa: "#c2412f" }],
      ["Swing Brasil", "Ana", "real", "BRL", 25000, 0.0008, 3, "USDJPY, EURJPY, AUDUSD", { pele: "#8d5524", cabelo: "#1d1209", camisa: "#17845a" }],
      ["Robô Tendência", "Paulo", "demo", "USD", 3000, 0.0024, 0, "", { pele: "#ffdbac", cabelo: "#d6b370", camisa: "#5b4fa8" }],
    ];
    const agora = Date.now();
    return base.map((b, i) => {
      const r = rnd(1000 + i * 77);
      const [apelido, trader, tipo, moeda, dep, drift, pos, simb, ap] = b;
      const curva = []; let saldo = dep, pico = dep, dd = 0;
      for (let d = 44; d >= 0; d--) {
        const dt = new Date(agora - d * 864e5); const wd = dt.getDay();
        if (wd === 0 || wd === 6) continue;
        saldo *= 1 + drift + (r() - 0.5) * 0.022;
        pico = Math.max(pico, saldo); dd = Math.max(dd, (pico - saldo) / pico * 100);
        curva.push([dt.toISOString().slice(0, 10), +saldo.toFixed(2)]);
      }
      const ult = curva[curva.length - 1][1];
      const mesIni = curva.find((c) => c[0].slice(0, 7) === curva[curva.length - 1][0].slice(0, 7));
      const ant = mesIni ? curva[Math.max(0, curva.indexOf(mesIni) - 1)][1] : dep;
      const trades = 40 + Math.round(r() * 160);
      const aberto = pos ? +((r() - 0.4) * dep * 0.01).toFixed(2) : 0;
      return {
        id: "ex" + i, apelido, trader, aparencia: ap, corretora: "Corretora exemplo", tipo, moeda, alavancagem: 500,
        saldo: ult, patrimonio: +(ult + aberto).toFixed(2), lucro_aberto: aberto, posicoes: pos,
        lucro_hoje: +(ult - curva[curva.length - 2][1]).toFixed(2),
        lucro_semana: +(ult - curva[Math.max(0, curva.length - 6)][1]).toFixed(2),
        lucro_mes: +(ult - ant).toFixed(2), lucro_total: +(ult - dep).toFixed(2), depositos: dep,
        drawdown_max_pct: +dd.toFixed(1), trades, trades_ganhos: Math.round(trades * (0.42 + r() * 0.25)),
        simbolos: simb, curva,
        atualizado_em: new Date(agora - (i === 2 ? 3 * 36e5 : (1 + i) * 40e3)).toISOString(),
      };
    });
  }

  let DADOS = { modo: "exemplo", contas: exemplo() };

  /* contas com patrocínio da corretora (ex.: 30X na Tauro): a alocação é o depósito × 30.
     Lucro: meio a meio com a corretora. Perda: sai primeiro e inteira do depósito do trader;
     depois que ele acaba, a corretora cobre até o piso. Piso fixo = alocação − 7% da alocação
     (não sobe com o lucro). O site mostra só a parte do trader; os valores brutos ficam em c.bruto. */
  const PATROCINIO = { "30x": { mult: 30, parte: 0.5, limite: 0.07 } };
  const patrocinioDe = (c) => PATROCINIO[String(c.apelido || "").trim().toLowerCase()] || null;
  function proprio(c) {
    const pt = patrocinioDe(c);
    if (!pt || c.bruto) return c;
    const aloc = +c.depositos || 0, dep = aloc / pt.mult, piso = aloc * (1 - pt.limite);
    // parte do trader para um valor bruto da conta
    const est = (v) => { if (v == null) return v; const r = +v - aloc; return +(r >= 0 ? dep + r * pt.parte : Math.max(0, dep + r)).toFixed(2); };
    const dif = (fim, ini) => (fim == null || ini == null ? null : +(est(fim) - est(ini)).toFixed(2));
    const o = Object.assign({}, c, { bruto: c, patroc: Object.assign({ aloc, piso }, pt) });
    o.depositos = c.depositos == null ? null : +dep.toFixed(2);
    o.saldo = est(c.saldo); o.patrimonio = est(c.patrimonio);
    if (c.saldo != null) {
      o.lucro_total = dif(c.saldo, aloc);
      ["lucro_hoje", "lucro_semana", "lucro_mes"].forEach((k) => (o[k] = c[k] == null ? null : dif(c.saldo, c.saldo - c[k])));
      o.lucro_aberto = dif(c.patrimonio ?? c.saldo, c.saldo);
      o.margem_piso = +((c.patrimonio ?? c.saldo) - piso).toFixed(2);
    }
    o.saques = c.saques == null ? null : +(c.saques * pt.parte).toFixed(2);
    if (Array.isArray(c.curva)) {
      o.curva = c.curva.map(([d, v]) => [d, est(+v)]);
      let pico = -Infinity, dd = 0;
      o.curva.forEach(([, v]) => { pico = Math.max(pico, v); if (pico > 0) dd = Math.max(dd, (pico - v) / pico * 100); });
      if (o.curva.length > 1) o.drawdown_max_pct = +dd.toFixed(2);
    }
    if (Array.isArray(c.meses)) o.meses = c.meses.map((m) => { const dm = +m[4] / pt.mult; return [m[0], est(+m[1]), est(+m[2]), +(est(+m[2]) - est(+m[2] - +m[3])).toFixed(2), dm, +(+m[5] * pt.parte).toFixed(2), m[6], m[7]]; });
    return o;
  }

  /* ---------- cálculos ---------- */
  function estado(c) {
    if (!c.atualizado_em || Date.now() - new Date(c.atualizado_em) > OFFLINE_MIN * 60e3) return "offline";
    return c.posicoes > 0 ? "operando" : "online";
  }
  const ESTADO_TXT = { operando: "Operando agora", online: "Conectado, sem posição", offline: "Desconectado" };
  const pct = (a, b) => (a != null && b > 0 && isFinite(a / b) ? (a / b) * 100 : null);
  function deriv(c) {
    const inicioMes = (c.saldo ?? 0) - (c.lucro_mes ?? 0);
    return {
      mesPct: pct(c.lucro_mes, inicioMes),
      totalPct: pct(c.lucro_total, c.depositos),
      hojePct: pct(c.lucro_hoje, (c.saldo ?? 0) - (c.lucro_hoje ?? 0)),
      acerto: c.trades ? (c.trades_ganhos / c.trades) * 100 : null,
    };
  }
  const sinal = (v, d = 2) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + TGN.nf(Math.abs(v), d));
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const dinheiro = (v, m) => (v == null ? "–" : `${TGN.nf(v)} ${esc(m || "")}`);
  const dinheiroS = (v, m) => (v == null ? "–" : `${sinal(v)} ${esc(m || "")}`);

  /* conversão para dólar: USC = centavo de dólar (100 USC = US$ 1) */
  const FATOR_USD = { USD: 1, USC: 0.01, USX: 0.01 };
  const moedaUSD = (c) => FATOR_USD[String(c.moeda || "").toUpperCase()] ?? null;
  const fator = moedaUSD;
  const usd = (c, v) => (v == null || fator(c) == null ? null : v * fator(c));
  const US = (v, d = 2) => (v == null ? "–" : `US$ ${TGN.nf(v, d)}`);
  const USs = (v, d = 2) => (v == null ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}US$ ${TGN.nf(Math.abs(v), d)}`);
  const ehCentavo = (c) => moedaUSD(c) === 0.01;
  const convertida = (c) => fator(c) != null && fator(c) !== 1;
  const nominal = (c, v, s) => (s ? dinheiroS(v, c.moeda) : dinheiro(v, c.moeda));
  // valor na moeda da conta e, se for USC, o equivalente em dólar
  // nas contas em centavos, mostra primeiro em dólar e embaixo o valor em USC
  const duplo = (c, v, s) => (v == null ? "–" : convertida(c)
    ? `${s ? USs(usd(c, v)) : US(usd(c, v))}<span class="of-usc">${nominal(c, v, s)}</span>`
    : (s ? dinheiroS(v, c.moeda) : dinheiro(v, c.moeda)));

  /* meses: [["2026-11", inicio, fim, lucro, depositos, saques, trades, ganhos]] do robô 1.02;
     sem isso, estimamos pela curva de saldo diária (marcado como aproximado). */
  const MESES_NOME = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const nomeMes = (k, curto) => { const [a, m] = k.split("-"); const n = MESES_NOME[+m - 1]; return curto ? `${n.slice(0, 3)}/${a.slice(2)}` : `${n[0].toUpperCase() + n.slice(1)} de ${a}`; };
  const mesAtual = () => new Date().toISOString().slice(0, 7);
  function mesesDe(c) {
    if (Array.isArray(c.meses) && c.meses.length) {
      return c.meses.map((m) => ({ mes: m[0], ini: +m[1], fim: +m[2], luc: +m[3], dep: +m[4], saq: +m[5], tr: +m[6], gan: +m[7], aprox: false, base: c.patroc ? c.depositos : null }));
    }
    const out = [], cv = c.curva || [];
    let antes = null;
    cv.forEach(([d, v]) => {
      const k = d.slice(0, 7); let m = out[out.length - 1];
      if (!m || m.mes !== k) { m = { mes: k, ini: antes ?? +v, fim: +v, luc: 0, dep: 0, saq: 0, tr: null, gan: null, aprox: true }; out.push(m); }
      m.fim = +v; m.luc = m.fim - m.ini; antes = +v;
    });
    const k = mesAtual(); let m = out.find((x) => x.mes === k);
    if (c.lucro_mes != null) { if (!m) { m = { mes: k, ini: (c.saldo ?? 0) - c.lucro_mes, fim: c.saldo, dep: 0, saq: 0, tr: null, gan: null, aprox: true }; out.push(m); } m.luc = c.lucro_mes; }
    if (c.patroc) out.forEach((m) => (m.base = c.depositos));
    return out;
  }
  // se o capital próprio da conta patrocinada zerou no início do mês, a % é sobre o depósito
  const pctMes = (m) => pct(m.luc, m.ini + (m.dep || 0) > 0 ? m.ini + (m.dep || 0) : m.base);

  /* ---------- filtros ---------- */
  const FILTRO = { mes: mesAtual(), robo: "" };
  function opcoesFiltro() {
    const ks = new Set([mesAtual()]);
    DADOS.contas.forEach((c) => mesesDe(c).forEach((m) => ks.add(m.mes)));
    const lista = [...ks].sort().reverse();
    if (!lista.includes(FILTRO.mes) && FILTRO.mes !== "tudo") FILTRO.mes = lista[0];
    $("of-mes").innerHTML = lista.map((k) => `<option value="${k}"${k === FILTRO.mes ? " selected" : ""}>${nomeMes(k)}${k === mesAtual() ? " (atual)" : ""}</option>`).join("")
      + `<option value="tudo"${FILTRO.mes === "tudo" ? " selected" : ""}>Desde o início</option>`;
    $("of-robo").innerHTML = `<option value="">Todos os robôs</option>` + DADOS.contas.map((c) => `<option value="${esc(c.id)}"${c.id === FILTRO.robo ? " selected" : ""}>${esc(c.apelido)}</option>`).join("");
  }
  const contasFiltradas = () => DADOS.contas.filter((c) => !FILTRO.robo || c.id === FILTRO.robo);
  // resultado de uma conta no período escolhido (na moeda da conta)
  function periodo(c) {
    if (FILTRO.mes === "tudo") return { luc: c.lucro_total, pct: deriv(c).totalPct, dep: c.depositos, saq: c.saques, base: c.depositos, tr: c.trades, gan: c.trades_ganhos, aprox: false };
    const m = mesesDe(c).find((x) => x.mes === FILTRO.mes);
    if (!m) return { luc: null, pct: null, dep: null, saq: null, base: null, tr: null, gan: null, aprox: false };
    return { luc: m.luc, pct: pctMes(m), dep: m.dep, saq: m.saq, base: m.ini + (m.dep || 0) > 0 ? m.ini + (m.dep || 0) : (m.base || 0), tr: m.tr, gan: m.gan, aprox: m.aprox };
  }
  const nomePeriodo = () => (FILTRO.mes === "tudo" ? "desde o início" : FILTRO.mes === mesAtual() ? "no mês atual" : "em " + nomeMes(FILTRO.mes).toLowerCase());
  // somas em dólar
  function totais(lista) {
    const t = { saldo: 0, patrimonio: 0, luc: 0, base: 0, hoje: 0, dep: 0, saq: 0, saqTotal: 0, aberto: 0, posicoes: 0, fora: 0 };
    (lista || DADOS.contas).forEach((c) => {
      if (fator(c) == null) { t.fora++; return; }
      const p = periodo(c);
      t.saldo += usd(c, c.saldo) || 0; t.patrimonio += usd(c, c.patrimonio) || 0; t.hoje += usd(c, c.lucro_hoje) || 0;
      t.luc += usd(c, p.luc) || 0; t.base += usd(c, p.base) || 0; t.dep += usd(c, p.dep) || 0; t.saq += usd(c, p.saq) || 0;
      t.saqTotal += usd(c, c.saques) || 0; t.aberto += usd(c, c.lucro_aberto) || 0; t.posicoes += c.posicoes || 0;
    });
    t.pct = pct(t.luc, t.base);
    return t;
  }

  /* ---------- resumo, tabelas, cartões ---------- */
  let selecionada = null;

  function resumo() {
    const t = totais(contasFiltradas()), est = DADOS.contas.map(estado);
    $("of-resumo").innerHTML = `
      <section class="tool"><div class="of-num">${US(t.patrimonio, 0)}</div><div class="of-lbl">patrimônio ${FILTRO.robo ? "do robô" : "somado"} · saldo ${US(t.saldo, 0)}</div></section>
      <section class="tool"><div class="of-num ${cls(t.luc)}">${USs(t.luc)}</div><div class="of-lbl">resultado ${nomePeriodo()}${t.pct != null ? ` · <b class="${cls(t.pct)}">${sinal(t.pct, 2)}%</b>` : ""}</div></section>
      <section class="tool"><div class="of-num">${US(t.saq)}</div><div class="of-lbl">saques ${nomePeriodo()} · total ${US(t.saqTotal)}</div></section>
      <section class="tool"><div class="of-num">${est.filter((e) => e === "operando").length} <span class="of-lbl">operando</span> · ${est.filter((e) => e !== "offline").length} <span class="of-lbl">de ${DADOS.contas.length} conectadas</span></div><div class="of-lbl">em aberto ${USs(t.aberto)} em ${t.posicoes} posições</div></section>`;
    const b = $("of-modo");
    b.hidden = false;
    b.textContent = DADOS.modo === "exemplo" ? "exemplo" : "ao vivo";
    b.classList.toggle("live", DADOS.modo !== "exemplo");
  }

  function tabelaTotais() {
    const cs = contasFiltradas(), t = totais(cs);
    $("of-tot-per").textContent = `Resultado ${nomePeriodo()}. Valores em US$.`;
    const linha = (c) => {
      const p = periodo(c), e = estado(c);
      return `<tr${c.id === selecionada ? ' class="sel"' : ""}><td><span class="of-dot ${e}"></span> <a href="#conta-${esc(c.id)}">${esc(c.apelido)}</a><div class="small muted">${esc(c.moeda || "")}${ehCentavo(c) ? " (centavos)" : ""}${c.patroc ? ` · patrocínio ${c.patroc.mult}x · margem até o piso ${TGN.nf(c.margem_piso, 0)}` : ""}</div></td>
        <td class="r">${US(usd(c, c.saldo))}</td><td class="r">${US(usd(c, c.patrimonio))}</td>
        <td class="r ${cls(p.luc)}">${USs(usd(c, p.luc))}${p.aprox ? "*" : ""}</td><td class="r ${cls(p.pct)}">${p.pct == null ? "–" : sinal(p.pct, 2) + "%"}</td>
        <td class="r ${cls(c.lucro_hoje)}">${USs(usd(c, c.lucro_hoje))}</td><td class="r">${US(usd(c, p.dep))}</td><td class="r">${US(usd(c, p.saq))}</td>
        <td class="r ${cls(c.lucro_aberto)}">${c.posicoes ? `${USs(usd(c, c.lucro_aberto))} <span class="muted small">(${c.posicoes})</span>` : "–"}</td></tr>`;
    };
    $("of-totais").innerHTML = `<thead><tr><th>Mesa</th><th class="r">Saldo</th><th class="r">Patrimônio</th><th class="r">Resultado</th><th class="r">%</th><th class="r">Hoje</th><th class="r">Depósitos</th><th class="r">Saques</th><th class="r">Em aberto</th></tr></thead>
      <tbody>${cs.map(linha).join("")}</tbody>
      <tfoot><tr><th>Total</th><th class="r">${US(t.saldo)}</th><th class="r">${US(t.patrimonio)}</th><th class="r ${cls(t.luc)}">${USs(t.luc)}</th><th class="r ${cls(t.pct)}">${t.pct == null ? "–" : sinal(t.pct, 2) + "%"}</th>
      <th class="r ${cls(t.hoje)}">${USs(t.hoje)}</th><th class="r">${US(t.dep)}</th><th class="r">${US(t.saq)}</th><th class="r ${cls(t.aberto)}">${USs(t.aberto)}</th></tr></tfoot>`;
  }

  const CORES = ["#17845a", "#b8892b", "#2f6fb0", "#c2412f", "#7a4fa8", "#2a9a9a"];
  function tabelaMeses() {
    const cs = contasFiltradas();
    const ks = [...new Set(cs.flatMap((c) => mesesDe(c).map((m) => m.mes)))].sort().reverse().slice(0, 12);
    const aprox = cs.some((c) => !(Array.isArray(c.meses) && c.meses.length));
    $("of-meses-nota").textContent = aprox ? "* Estimado pela curva de saldo diária (inclui depósitos e saques). Atualize o robô para a versão 1.02 para ver o resultado exato de cada mês, com depósitos, saques e trades." : "";
    if (!ks.length) { $("of-meses").innerHTML = ""; $("of-graf-meses").innerHTML = `<p class="muted">Sem histórico ainda.</p>`; return; }
    const cel = (c, k) => { const m = mesesDe(c).find((x) => x.mes === k); if (!m) return `<td class="r muted">–</td>`; const p = pctMes(m);
      return `<td class="r"><span class="${cls(m.luc)}">${USs(usd(c, m.luc))}${m.aprox ? "*" : ""}</span><div class="small ${cls(p)}">${p == null ? "" : sinal(p, 2) + "%"}${m.saq ? ` · saque ${US(usd(c, m.saq), 0)}` : ""}</div></td>`; };
    const totMes = (k) => { let l = 0, b = 0, s = 0; cs.forEach((c) => { const m = mesesDe(c).find((x) => x.mes === k); if (m && fator(c) != null) { l += usd(c, m.luc); b += usd(c, m.ini + (m.dep || 0)); s += usd(c, m.saq || 0); } }); return { l, p: pct(l, b), s }; };
    $("of-meses").innerHTML = `<thead><tr><th>Mês</th>${cs.map((c) => `<th class="r">${esc(c.apelido)}</th>`).join("")}${cs.length > 1 ? `<th class="r">Total</th>` : ""}</tr></thead>
      <tbody>${ks.map((k) => { const t = totMes(k); return `<tr${k === FILTRO.mes ? ' class="sel"' : ""}><td>${nomeMes(k)}</td>${cs.map((c) => cel(c, k)).join("")}${cs.length > 1 ? `<td class="r"><b class="${cls(t.l)}">${USs(t.l)}</b><div class="small ${cls(t.p)}">${t.p == null ? "" : sinal(t.p, 2) + "%"}${t.s ? ` · saques ${US(t.s, 0)}` : ""}</div></td>` : ""}</tr>`; }).join("")}</tbody>`;
    // gráfico de barras agrupadas (até 6 meses)
    const ult = ks.slice(0, 6).reverse(), W = 720, H = 220, pad = 34;
    const vals = ult.flatMap((k) => cs.map((c) => { const m = mesesDe(c).find((x) => x.mes === k); return m ? usd(c, m.luc) || 0 : 0; }));
    const mx = Math.max(1, ...vals.map(Math.abs)), mn = Math.min(0, ...vals), top = Math.max(0, ...vals), esc0 = (H - pad * 2) / ((top - mn) || 1);
    const y0 = pad + top * esc0, gw = (W - 20) / ult.length, bw = Math.min(26, (gw - 16) / Math.max(1, cs.length));
    let barras = "";
    ult.forEach((k, i) => {
      cs.forEach((c, j) => { const m = mesesDe(c).find((x) => x.mes === k); const v = m ? usd(c, m.luc) || 0 : 0; const h = Math.abs(v) * esc0;
        const x = 10 + i * gw + (gw - bw * cs.length) / 2 + j * bw; barras += `<rect x="${x.toFixed(1)}" y="${(v >= 0 ? y0 - h : y0).toFixed(1)}" width="${(bw - 3).toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" fill="${CORES[DADOS.contas.indexOf(c) % CORES.length]}" rx="2"><title>${esc(c.apelido)} · ${nomeMes(k)}: ${USs(v)}</title></rect>`; });
      barras += `<text x="${(10 + i * gw + gw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="of-ax">${nomeMes(k, true)}</text>`;
    });
    const leg = cs.map((c) => `<span><i style="background:${CORES[DADOS.contas.indexOf(c) % CORES.length]}"></i>${esc(c.apelido)}</span>`).join("");
    $("of-graf-meses").innerHTML = `<div class="of-leg">${leg}</div><svg class="of-graf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Resultado por mês de cada robô em dólar"><line x1="0" x2="${W}" y1="${y0}" y2="${y0}" class="of-zero"/>${barras}</svg>`;
  }

  function spark(curva) {
    if (!curva || curva.length < 2) return "";
    const ys = curva.map((p) => +p[1]);
    const min = Math.min(...ys), max = Math.max(...ys), w = 260, h = 54, pad = 3;
    const pts = ys.map((y, i) => `${(i / (ys.length - 1)) * w},${h - pad - ((y - min) / (max - min || 1)) * (h - pad * 2)}`).join(" ");
    const cor = ys[ys.length - 1] >= ys[0] ? "var(--up)" : "var(--down)";
    return `<svg class="of-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Saldo nos últimos ${ys.length} dias">
      <polyline points="0,${h} ${pts} ${w},${h}" fill="${cor}" fill-opacity=".1" stroke="none"/>
      <polyline points="${pts}" fill="none" stroke="${cor}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function cartoes() {
    const ordem = $("of-ordem").value;
    let cs = contasFiltradas();
    const k = { mes: (c) => periodo(c).pct, total: (c) => deriv(c).totalPct, hoje: (c) => deriv(c).hojePct }[ordem];
    cs = cs.slice().sort(k ? (a, b) => (k(b) ?? -1e9) - (k(a) ?? -1e9) : (a, b) => a.apelido.localeCompare(b.apelido, "pt-BR"));
    if (!cs.length) { $("of-cards").innerHTML = `<p class="muted">Nenhuma conta com esse filtro.</p>`; return; }
    $("of-cards").innerHTML = cs.map((c) => {
      const d = deriv(c), e = estado(c), p = periodo(c), ms = mesesDe(c).filter((m) => !m.aprox || mesesDe(c).length > 1);
      const comPct = ms.map((m) => ({ m, p: pctMes(m) })).filter((x) => x.p != null);
      const melhor = comPct.slice().sort((a, b) => b.p - a.p)[0], pior = comPct.slice().sort((a, b) => a.p - b.p)[0];
      const media = comPct.length ? comPct.reduce((s, x) => s + x.p, 0) / comPct.length : null;
      const liquido = c.saldo != null && c.depositos != null ? c.saldo + (c.saques || 0) - c.depositos : null;
      return `<article class="of-card${selecionada === c.id ? " sel" : ""}" id="conta-${esc(c.id)}">
        <header><span class="of-dot ${e}" title="${ESTADO_TXT[e]}"></span><h3>${esc(c.apelido)}</h3><span class="of-tag ${c.tipo === "real" ? "real" : ""}">${esc(c.tipo || "?")}</span></header>
        <p class="meta">${esc(c.corretora || "")}${c.alavancagem ? ` · 1:${c.alavancagem}` : ""}${c.patroc ? ` · patrocínio ${c.patroc.mult}x: lucro meio a meio, perda sai do seu depósito` : ""} · ${ESTADO_TXT[e]} · ${c.atualizado_em ? TGN.ago(c.atualizado_em) : "nunca enviou"}</p>
        <div class="of-big ${cls(p.pct)}">${p.pct == null ? "–" : sinal(p.pct, 2) + "%"}<small>${nomePeriodo()}</small></div>
        <div class="of-big2 ${cls(p.luc)}">${duplo(c, p.luc, true)}${p.aprox ? "*" : ""}</div>
        ${spark(c.curva)}
        <dl>
          <dt>Hoje</dt><dd class="${cls(c.lucro_hoje)}">${duplo(c, c.lucro_hoje, true)}</dd>
          <dt>Semana</dt><dd class="${cls(c.lucro_semana)}">${duplo(c, c.lucro_semana, true)}</dd>
          <dt>Saldo</dt><dd>${duplo(c, c.saldo)}${c.patroc ? `<span class="of-usc">conta: ${dinheiro(c.bruto.saldo, c.moeda)}</span>` : ""}</dd>
          <dt>Patrimônio</dt><dd>${duplo(c, c.patrimonio)}</dd>
          ${c.patroc ? `<dt>Margem até o piso</dt><dd class="${c.margem_piso > 0 ? "" : "down"}">${dinheiro(c.margem_piso, c.moeda)}<span class="of-usc">piso fixo ${dinheiro(c.patroc.piso, c.moeda)} (não sobe com o lucro)</span></dd>` : ""}
          <dt>Em aberto</dt><dd class="${cls(c.lucro_aberto)}">${c.posicoes ? `${duplo(c, c.lucro_aberto, true)} <span class="muted small">em ${c.posicoes} posições</span>` : "sem posição"}</dd>
          ${c.simbolos ? `<dt>Pares</dt><dd>${esc(c.simbolos)}</dd>` : ""}
          <dt>Depósitos</dt><dd>${duplo(c, c.depositos)}${c.patroc ? `<span class="of-usc">conta: ${dinheiro(c.bruto.depositos, c.moeda)}</span>` : ""}</dd>
          <dt>Saques</dt><dd>${c.saques == null ? `<span class="muted small">robô 1.02</span>` : duplo(c, c.saques)}</dd>
          <dt>Lucro desde o início</dt><dd class="${cls(c.lucro_total)}">${duplo(c, c.lucro_total, true)} <span class="small">${d.totalPct == null ? "" : `(${sinal(d.totalPct, 2)}%)`}</span></dd>
          ${liquido != null && c.saques != null ? `<dt>Saldo + saques − depósitos</dt><dd class="${cls(liquido)}">${duplo(c, liquido, true)}</dd>` : ""}
          ${melhor ? `<dt>Melhor mês</dt><dd class="up">${nomeMes(melhor.m.mes, true)} ${sinal(melhor.p, 2)}%</dd>` : ""}
          ${pior && comPct.length > 1 ? `<dt>Pior mês</dt><dd class="${cls(pior.p)}">${nomeMes(pior.m.mes, true)} ${sinal(pior.p, 2)}%</dd>` : ""}
          ${media != null && comPct.length > 1 ? `<dt>Média por mês</dt><dd class="${cls(media)}">${sinal(media, 2)}%</dd>` : ""}
          <dt>Trades ${p.tr != null && FILTRO.mes !== "tudo" ? "no período" : "no total"}</dt><dd>${p.tr != null && FILTRO.mes !== "tudo" ? `${p.tr} · acerto ${p.tr ? TGN.nf((p.gan / p.tr) * 100, 0) + "%" : "–"}` : `${c.trades ?? "–"} · acerto ${d.acerto == null ? "–" : TGN.nf(d.acerto, 0) + "%"}`}</dd>
          <dt>Queda máxima</dt><dd>${c.drawdown_max_pct == null ? "–" : TGN.nf(c.drawdown_max_pct, 2) + "%"}</dd>
        </dl>
        <button class="go" type="button" data-ver="${esc(c.id)}">Ver a mesa no escritório ↑</button><a class="rl-link" href="escritorio-relatorio.html?conta=${encodeURIComponent(c.id)}">Relatório completo →</a>
      </article>`;
    }).join("");
  }

  function selecionar(id, origem) {
    selecionada = id;
    document.querySelectorAll(".of-card").forEach((el) => el.classList.toggle("sel", el.id === "conta-" + id));
    const c = DADOS.contas.find((x) => x.id === id);
    const box = $("of-pick");
    if (!c) { box.hidden = true; cena && cena.destacar(null); return; }
    const p = periodo(c), e = estado(c);
    box.hidden = false;
    box.innerHTML = `<button class="x" type="button" aria-label="Fechar">×</button>
      <h3 class="hl">${esc(c.apelido)}</h3>
      <div class="muted small">${ESTADO_TXT[e]}${c.simbolos ? " · " + esc(c.simbolos) : ""}</div>
      <div style="margin-top:6px">${nomePeriodo()[0].toUpperCase() + nomePeriodo().slice(1)} <b class="${cls(p.pct)}">${p.pct == null ? "–" : sinal(p.pct, 2) + "%"}</b> (${USs(usd(c, p.luc))}) · Hoje <b class="${cls(c.lucro_hoje)}">${USs(usd(c, c.lucro_hoje))}</b></div>
      <a href="#conta-${esc(c.id)}">Ver todos os números ↓</a>`;
    box.querySelector(".x").onclick = () => selecionar(null);
    if (cena) cena.destacar(id, origem === "cartao");
  }

  $("of-ordem").addEventListener("change", cartoes);
  $("of-mes").addEventListener("change", (e) => { FILTRO.mes = e.target.value; desenharTudo(); });
  $("of-robo").addEventListener("change", (e) => { FILTRO.robo = e.target.value; desenharTudo(); if (FILTRO.robo) selecionar(FILTRO.robo, "cartao"); });
  $("of-cards").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ver]");
    if (!b) return;
    selecionar(b.dataset.ver, "cartao");
    document.querySelector(".of-stage").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  /* ---------- cena 3D (assets/escritorio3d.js) ---------- */
  let cena = null;
  function montarCena() {
    if (!window.TGNEscritorio3D) {
      $("office").innerHTML = `<div class="of-fail"><div><strong>O escritório em 3D não carregou.</strong><br>Os resultados das contas continuam logo abaixo.</div></div>`;
      return null;
    }
    return window.TGNEscritorio3D($("office"), {
      dados: () => DADOS, estado, deriv, sinal, selecionar, ESTADO_TXT, DONO,
      usd, fator, periodo, totais, mesesDe, pctMes, nomeMes, nomePeriodo, filtro: () => FILTRO, CORES,
    });
  }

  /* ---------- dados ao vivo (Supabase) ---------- */
  async function carregar() {
    if (!CONFIG.url || !CONFIG.anon) return;
    try {
      const r = await fetch(CONFIG.url.replace(/\/$/, "") + "/rest/v1/rpc/escritorio", {
        method: "POST", body: "{}",
        // chave nova (sb_publishable_...) vai só no apikey; a antiga (eyJ...) também no Authorization
        headers: Object.assign({ apikey: CONFIG.anon, "Content-Type": "application/json" }, CONFIG.anon.startsWith("eyJ") ? { Authorization: "Bearer " + CONFIG.anon } : {}),
      });
      if (!r.ok) throw new Error(r.status);
      const contas = await r.json();
      if (!Array.isArray(contas)) throw new Error("formato");
      DADOS = { modo: "ao vivo", contas: contas.map(proprio) };
      const p = $("of-pedir"); if (p) p.textContent = "";
      desenharTudo();
    } catch (e) {
      console.warn("Escritório: não foi possível ler as contas", e);
    }
  }

  function desenharTudo() { opcoesFiltro(); resumo(); tabelaTotais(); tabelaMeses(); cartoes(); if (cena) cena.atualizar(); if (selecionada) selecionar(selecionada); }

  opcoesFiltro(); resumo(); tabelaTotais(); tabelaMeses(); cartoes();
  cena = montarCena();
  carregar();
  setInterval(() => { if (CONFIG.url) carregar(); else desenharTudo(); }, ATUALIZA_SEG * 1000);
})();
