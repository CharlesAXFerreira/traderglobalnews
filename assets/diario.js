/* Diário de trades: lê as operações fechadas que o robô 1.04 manda de cada conta
   (função diario() do Supabase), calcula as estatísticas e guarda anotações privadas
   (diario_notas / anotar, que só funcionam com o código de conexão da conta). */
(function () {
  "use strict";
  const CONFIG = { url: "https://twioekostttbmgxiwcdd.supabase.co", anon: "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY" };
  const $ = (id) => document.getElementById(id);
  const esc = TGN.esc;
  const FATOR = { USD: 1, USC: 0.01, USX: 0.01 };
  const PATROCINADAS = { "30x": "30X é conta patrocinada: valores brutos, antes da divisão de 50% do lucro com a corretora" };
  const MOTIVOS = ["Manual", "Manual (celular)", "Manual (web)", "Robô", "Stop", "Alvo", "Stop out"];
  const TAGS_SUGERIDAS = ["Seguiu o plano", "Fora do plano", "Notícia", "Intervenção manual", "Saída antecipada", "Spread alto", "Slippage", "Mercado lateral", "Tendência forte"];
  const POR_PAGINA = 50;
  const CHAVES = "tgnDiarioCodigos";

  /* ---------- formatação ---------- */
  const USs = (v, d = 2) => (v == null || isNaN(v) ? "–" : `${v > 0 ? "+" : v < 0 ? "−" : ""}US$ ${TGN.nf(Math.abs(v), d)}`);
  const US = (v, d = 2) => (v == null || isNaN(v) ? "–" : `${v < 0 ? "−" : ""}US$ ${TGN.nf(Math.abs(v), d)}`);
  const P = (v, d = 0) => (v == null || isNaN(v) || !isFinite(v) ? "–" : TGN.nf(v, d) + "%");
  const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
  const tz = TGN.tz || "America/Sao_Paulo";
  const fDia = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const fData = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  const fHora = new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const fMes = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" });
  const diaDe = (ms) => fDia.format(ms);                       // "2026-12-02" no fuso escolhido no site
  const nomeTz = tz === "America/Sao_Paulo" ? "Brasília" : tz.split("/").pop().replace(/_/g, " ");
  function duracao(ms) {
    const m = Math.round(ms / 60000);
    if (m < 60) return m + " min";
    if (m < 1440) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
    return `${TGN.nf(m / 1440, 1)} dias`;
  }
  const preco = (v) => (v == null ? "–" : String(+(+v).toPrecision(8)).replace(".", ","));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  /* ---------- estado ---------- */
  let CONTAS = [], OPS = [], MODO = "ao vivo";
  const NOTAS = {};            // "conta:ticket" -> {nota, tags, estrelas}
  const CODIGOS = {};          // conta -> código (só desta sessão ou do localStorage)
  const F = { dia: "", pagina: 0, aberto: "", mesCal: "" };

  function normalizar(contas) {
    const ops = [];
    contas.forEach((c) => {
      const f = FATOR[String(c.moeda || "").toUpperCase()] ?? 1;
      (c.ops || []).forEach((o) => {
        ops.push({
          conta: c.id, apelido: c.apelido, moeda: c.moeda || "USD", ticket: o[0], sym: o[1], dir: o[2], vol: +o[3],
          ent: o[4] * 1000, sai: o[5] * 1000, pin: o[6], pout: o[7], sl: o[8], tp: o[9],
          bruto: +o[10], res: +o[10] * f, pontos: o[11], noticia: o[12] || "", comentario: o[13] || "", motivo: o[14],
          key: c.id + ":" + o[0],
        });
      });
    });
    ops.sort((a, b) => a.sai - b.sai);
    return ops;
  }

  /* ---------- filtros ---------- */
  function filtradas(semDia) {
    const conta = $("dj-conta").value, per = +$("dj-per").value, ativo = $("dj-ativo").value, dir = $("dj-dir").value, res = $("dj-res").value, tag = $("dj-tag").value;
    const desde = per ? Date.now() - per * 864e5 : 0;
    return OPS.filter((o) => (!conta || o.conta === conta) && o.sai >= desde && (!ativo || o.sym === ativo) && (dir === "" || o.dir === +dir)
      && (!res || (res === "g" ? o.res > 0 : o.res <= 0))
      && (!tag || (tag === "__sem" ? !NOTAS[o.key] : NOTAS[o.key] && NOTAS[o.key].tags.includes(tag)))
      && (semDia || !F.dia || diaDe(o.sai) === F.dia));
  }

  /* ---------- estatísticas ---------- */
  function estat(ops) {
    const s = { n: ops.length, liq: 0, gan: 0, somaG: 0, somaP: 0, maiorG: null, maiorP: null, seqG: 0, seqP: 0, dd: 0, ddPct: null, dur: 0, vol: 0 };
    let g = 0, p = 0, acum = 0, pico = 0;
    ops.forEach((o) => {
      s.liq += o.res; s.dur += o.sai - o.ent; s.vol += o.vol;
      if (o.res > 0) { s.gan++; s.somaG += o.res; g++; p = 0; s.maiorG = Math.max(s.maiorG ?? -Infinity, o.res); }
      else { s.somaP += o.res; p++; g = 0; s.maiorP = Math.min(s.maiorP ?? Infinity, o.res); }
      s.seqG = Math.max(s.seqG, g); s.seqP = Math.max(s.seqP, p);
      acum += o.res; pico = Math.max(pico, acum); s.dd = Math.max(s.dd, pico - acum);
    });
    const perd = s.n - s.gan;
    s.acerto = s.n ? (s.gan / s.n) * 100 : null;
    s.fator = s.somaP ? s.somaG / -s.somaP : s.somaG > 0 ? Infinity : null;
    s.mediaG = s.gan ? s.somaG / s.gan : null;
    s.mediaP = perd ? s.somaP / perd : null;
    s.payoff = s.mediaG != null && s.mediaP ? s.mediaG / -s.mediaP : null;
    s.expect = s.n ? s.liq / s.n : null;
    s.durMedia = s.n ? s.dur / s.n : 0;
    return s;
  }
  function agrupar(ops, chave) {
    const m = new Map();
    ops.forEach((o) => { const ks = [].concat(chave(o)); ks.forEach((k) => { if (k == null) return; const x = m.get(k) || { k, ops: [] }; x.ops.push(o); m.set(k, x); }); });
    return [...m.values()].map((x) => Object.assign(x, estat(x.ops))).sort((a, b) => b.n - a.n);
  }

  /* ---------- desenhos ---------- */
  function curva(ops) {
    if (ops.length < 2) return `<p class="small muted">Poucas operações para desenhar a curva.</p>`;
    const W = 720, H = 200, pad = 8, pts = [0];
    ops.forEach((o) => pts.push(pts[pts.length - 1] + o.res));
    const min = Math.min(0, ...pts), max = Math.max(0, ...pts), rng = max - min || 1;
    const x = (i) => pad + (i / (pts.length - 1)) * (W - 2 * pad), y = (v) => pad + (1 - (v - min) / rng) * (H - 2 * pad);
    const linha = pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const fim = pts[pts.length - 1], cor = fim >= 0 ? "var(--up)" : "var(--down)";
    return `<svg class="of-graf dj-curva" viewBox="0 0 ${W} ${H}" role="img" aria-label="Resultado acumulado, de ${USs(0)} a ${USs(fim)}">
      <line class="of-zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>
      <polygon points="${x(0).toFixed(1)},${y(0).toFixed(1)} ${linha} ${x(pts.length - 1).toFixed(1)},${y(0).toFixed(1)}" fill="${cor}" opacity=".12"/>
      <polyline points="${linha}" fill="none" stroke="${cor}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <text class="of-ax" x="${W - 4}" y="${Math.max(12, y(max) + 12).toFixed(1)}" text-anchor="end">${esc(US(max, 0))}</text>
      ${min < 0 ? `<text class="of-ax" x="${W - 4}" y="${(y(min) - 4).toFixed(1)}" text-anchor="end">${esc(US(min, 0))}</text>` : ""}
    </svg>`;
  }

  function calendario(ops) {
    const porDia = new Map();
    ops.forEach((o) => { const d = diaDe(o.sai), x = porDia.get(d) || [0, 0, 0]; x[0] += o.res; x[1]++; if (o.res > 0) x[2]++; porDia.set(d, x); });
    const ultimo = ops.length ? diaDe(ops[ops.length - 1].sai) : diaDe(Date.now());
    if (!F.mesCal) F.mesCal = (F.dia || ultimo).slice(0, 7);
    const [a, m] = F.mesCal.split("-").map(Number);
    const ini = new Date(Date.UTC(a, m - 1, 1)), dias = new Date(Date.UTC(a, m, 0)).getUTCDate(), off = (ini.getUTCDay() + 6) % 7;
    let max = 1e-9, totMes = 0, nMes = 0;
    for (let d = 1; d <= dias; d++) { const x = porDia.get(`${F.mesCal}-${String(d).padStart(2, "0")}`); if (x) { max = Math.max(max, Math.abs(x[0])); totMes += x[0]; nMes += x[1]; } }
    let cel = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => `<div class="dj-cal-h">${d}</div>`).join("") + "<div></div>".repeat(off);
    for (let d = 1; d <= dias; d++) {
      const k = `${F.mesCal}-${String(d).padStart(2, "0")}`, x = porDia.get(k);
      const pct = x ? Math.round(18 + (Math.abs(x[0]) / max) * 62) : 0;
      const bg = x ? `style="background:color-mix(in srgb, ${x[0] >= 0 ? "var(--up)" : "var(--down)"} ${pct}%, var(--surface))"` : "";
      cel += x
        ? `<button type="button" class="dj-cal-d${F.dia === k ? " sel" : ""}${pct > 55 ? " forte" : ""}" data-dia="${k}" ${bg} title="${esc(`${d}/${m}: ${USs(x[0])} em ${x[1]} operações, ${x[2]} com lucro`)}"><span>${d}</span><strong>${esc(USs(x[0], 0))}</strong><em>${x[1]} op.</em></button>`
        : `<div class="dj-cal-d vazio"><span>${d}</span></div>`;
    }
    const nome = fMes.format(ini);
    return `<div class="dj-cal-top"><button type="button" class="chip" data-mes="-1" aria-label="Mês anterior">‹</button>
      <strong class="dj-cal-nome">${esc(nome.charAt(0).toUpperCase() + nome.slice(1))}</strong>
      <button type="button" class="chip" data-mes="1" aria-label="Próximo mês">›</button>
      <span class="small ${cls(totMes)}">${nMes ? `${esc(USs(totMes))} em ${nMes} operações` : "sem operações"}</span></div>
      <div class="dj-cal">${cel}</div>`;
  }

  function tabelaGrupos(titulo, grupos, nome = (k) => k) {
    if (!grupos.length) return "";
    return `<div class="of-tabela-wrap"><table class="data of-tabela rl-tab"><thead><tr><th>${esc(titulo)}</th><th class="r">Resultado</th><th class="r">Operações</th><th class="r">Acerto</th><th class="r">Fator de lucro</th><th class="r">Média por operação</th></tr></thead><tbody>
      ${grupos.map((g) => `<tr><td>${esc(nome(g.k))}</td><td class="r ${cls(g.liq)}"><strong>${USs(g.liq)}</strong></td><td class="r">${TGN.nf(g.n, 0)}</td><td class="r">${P(g.acerto)}</td><td class="r">${g.fator === Infinity ? "sem perdas" : g.fator == null ? "–" : TGN.nf(g.fator, 2)}</td><td class="r ${cls(g.expect)}">${USs(g.expect)}</td></tr>`).join("")}
    </tbody></table></div>`;
  }

  function lista(ops) {
    const desc = ops.slice().reverse(), paginas = Math.max(1, Math.ceil(desc.length / POR_PAGINA));
    F.pagina = Math.min(F.pagina, paginas - 1);
    const pag = desc.slice(F.pagina * POR_PAGINA, (F.pagina + 1) * POR_PAGINA);
    const variasContas = new Set(ops.map((o) => o.conta)).size > 1 || !$("dj-conta").value;
    const linhas = pag.map((o) => {
      const n = NOTAS[o.key];
      const marca = n ? `<span class="dj-tem-nota" title="Tem anotação">✎</span>` : "";
      let html = `<tr class="dj-linha${F.aberto === o.key ? " aberto" : ""}" data-key="${esc(o.key)}" tabindex="0" aria-expanded="${F.aberto === o.key}">
        <td>${esc(fData.format(o.sai))}</td>${variasContas ? `<td>${esc(o.apelido)}</td>` : ""}
        <td><strong>${esc(o.sym)}</strong>${marca}</td><td class="${o.dir ? "down" : "up"}">${o.dir ? "Venda" : "Compra"}</td>
        <td class="r">${TGN.nf(o.vol, 2)}</td><td class="r dj-esconde">${esc(duracao(o.sai - o.ent))}</td>
        <td class="r dj-esconde">${o.pontos == null ? "–" : TGN.nf(o.pontos, 0)}</td><td class="dj-esconde">${o.motivo != null && MOTIVOS[o.motivo] ? esc(MOTIVOS[o.motivo]) : "–"}</td>
        <td class="r ${cls(o.res)}"><strong>${USs(o.res)}</strong></td></tr>`;
      if (F.aberto === o.key) html += `<tr class="dj-det-row"><td colspan="${variasContas ? 9 : 8}">${detalhe(o)}</td></tr>`;
      return html;
    }).join("");
    return `<div class="of-tabela-wrap"><table class="data of-tabela dj-lista"><thead><tr><th>Fechamento</th>${variasContas ? "<th>Conta</th>" : ""}<th>Ativo</th><th>Direção</th><th class="r">Lotes</th><th class="r dj-esconde">Tempo</th><th class="r dj-esconde">Pontos</th><th class="dj-esconde">Fechou por</th><th class="r">Resultado</th></tr></thead>
      <tbody>${linhas || `<tr><td colspan="9" class="muted">Nenhuma operação com esses filtros.</td></tr>`}</tbody></table></div>
      ${paginas > 1 ? `<div class="dj-pag"><button type="button" class="chip" data-pag="-1" ${F.pagina ? "" : "disabled"}>‹ Mais novas</button><span class="small muted">Página ${F.pagina + 1} de ${paginas} · ${TGN.nf(desc.length, 0)} operações</span><button type="button" class="chip" data-pag="1" ${F.pagina < paginas - 1 ? "" : "disabled"}>Mais antigas ›</button></div>` : ""}`;
  }

  function detalhe(o) {
    const n = NOTAS[o.key] || { nota: "", tags: [], estrelas: 0 };
    const pode = MODO === "exemplo" || CODIGOS[o.conta];
    const usd = String(o.moeda).toUpperCase() !== "USD" ? ` (${TGN.nf(o.bruto, 2)} ${esc(o.moeda)})` : "";
    const risco = o.sl && o.pin ? Math.abs(o.pin - o.sl) : null, rr = risco ? ((o.pout - o.pin) * (o.dir ? -1 : 1)) / risco : null;
    const tags = [...new Set(TAGS_SUGERIDAS.concat(n.tags))];
    return `<div class="dj-det">
      <dl class="dj-kv">
        <dt>Conta</dt><dd>${esc(o.apelido)} · posição ${esc(o.ticket)}</dd>
        <dt>Entrada</dt><dd>${esc(fData.format(o.ent))} a ${esc(preco(o.pin))}</dd>
        <dt>Saída</dt><dd>${esc(fData.format(o.sai))} a ${esc(preco(o.pout))}</dd>
        <dt>Stop e alvo</dt><dd>${o.sl ? esc(preco(o.sl)) : "sem stop"} · ${o.tp ? esc(preco(o.tp)) : "sem alvo"}</dd>
        <dt>Resultado</dt><dd class="${cls(o.res)}"><strong>${USs(o.res)}</strong>${usd}${rr != null ? ` · ${TGN.nf(rr, 2)} R` : ""}</dd>
        ${o.noticia ? `<dt>Notícia perto</dt><dd>${esc(o.noticia)}</dd>` : ""}
        ${o.comentario ? `<dt>Comentário do MT5</dt><dd>${esc(o.comentario)}</dd>` : ""}
      </dl>
      <form class="dj-nota" data-key="${esc(o.key)}">
        <strong>Sua anotação</strong>
        ${pode ? `
          <textarea name="nota" rows="3" maxlength="2000" placeholder="O que aconteceu nesta operação? O que repetir ou evitar?">${esc(n.nota)}</textarea>
          <div class="dj-tags" role="group" aria-label="Etiquetas">${tags.map((t) => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="${n.tags.includes(t)}">${esc(t)}</button>`).join("")}
            <input name="nova" class="dj-input dj-nova" maxlength="30" placeholder="+ etiqueta"></div>
          <div class="dj-estrelas" role="radiogroup" aria-label="Nota de disciplina">Disciplina: ${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-estrela="${i}" aria-pressed="${i <= (n.estrelas || 0)}" aria-label="${i} de 5">★</button>`).join("")}</div>
          <div class="dj-acoes"><button type="submit" class="dj-btn">Salvar anotação</button><span class="small muted dj-salvo"></span></div>`
        : `<p class="small muted">As anotações desta conta são privadas. <button type="button" class="dj-link" data-destravar="${esc(o.conta)}">Destravar com o código da conta</button></p>`}
      </form></div>`;
  }

  /* ---------- página ---------- */
  function desenhar() {
    const corpo = $("dj-corpo");
    const semOps = CONTAS.filter((c) => !(c.ops || []).length).map((c) => c.apelido);
    const ativos = [...new Set(OPS.map((o) => o.sym))].sort();
    const selA = $("dj-ativo"), atualA = selA.value;
    selA.innerHTML = `<option value="">Todos</option>` + ativos.map((a) => `<option${a === atualA ? " selected" : ""}>${esc(a)}</option>`).join("");
    const todasTags = [...new Set(Object.values(NOTAS).flatMap((n) => n.tags))].sort();
    $("dj-tag-wrap").hidden = !Object.keys(NOTAS).length;
    const selT = $("dj-tag"), atualT = selT.value;
    selT.innerHTML = `<option value="">Todas</option><option value="__sem">Sem anotação</option>` + todasTags.map((t) => `<option${t === atualT ? " selected" : ""}>${esc(t)}</option>`).join("");
    if (atualT && ![...selT.options].some((o) => o.value === atualT)) selT.value = "";
    $("dj-dia").innerHTML = F.dia ? `<button type="button" class="chip" aria-pressed="true" id="dj-dia-x" title="Tirar o filtro do dia">Dia ${esc(F.dia.split("-").reverse().join("/"))} ✕</button>` : "";

    const conta = $("dj-conta").value;
    const pat = CONTAS.filter((c) => (!conta || c.id === conta) && PATROCINADAS[String(c.apelido || "").trim().toLowerCase()]).map((c) => PATROCINADAS[String(c.apelido).trim().toLowerCase()]);
    $("dj-nota").innerHTML = (MODO === "exemplo" ? "Operações de exemplo. " : "")
      + (semOps.length && MODO !== "exemplo" ? `Sem operações ainda: ${esc(semOps.join(", "))} (instale o robô 1.04). ` : "")
      + `Valores em US$ (USC ÷ 100), já com comissão e swap. Horários de ${esc(nomeTz)}.` + (pat.length ? ` ${esc(pat.join(". "))}.` : "");

    if (!OPS.length) {
      corpo.innerHTML = `<section class="tool of-connect"><h2 class="hl">Ainda sem operações no diário</h2><p>O diário vem do robô <strong>1.04</strong>. Rode a atualização <code>supabase/escritorio-v4.sql</code> no Supabase e troque o robô no MT5 pelo novo <a href="mt5/TGN_Escritorio.mq5" download>TGN_Escritorio.mq5</a> (mesmo código de conexão). Na primeira vez ele manda os últimos 12 meses de operações.</p></section>`;
      return;
    }
    const doPeriodo = filtradas(true), ops = F.dia ? filtradas(false) : doPeriodo, s = estat(ops);
    const fator = s.fator === Infinity ? "sem perdas" : s.fator == null ? "–" : TGN.nf(s.fator, 2);
    const comNota = ops.filter((o) => NOTAS[o.key]);
    const grupoTag = Object.keys(NOTAS).length ? agrupar(comNota, (o) => NOTAS[o.key].tags) : [];

    corpo.innerHTML = (MODO === "exemplo" ? `<p class="rl-aviso">Estas operações são de <strong>exemplo</strong>. As reais aparecem quando o banco tiver a atualização <code>escritorio-v4.sql</code> e cada MT5 estiver com o robô <strong>1.04</strong>. Anotações feitas aqui não são salvas.</p>` : "") + `
      <div class="dash of-resumo4">
        <section class="tool"><div class="of-num ${cls(s.liq)}">${USs(s.liq, 0)}</div><div class="of-lbl">resultado líquido · ${TGN.nf(s.n, 0)} operações</div></section>
        <section class="tool"><div class="of-num">${P(s.acerto)}</div><div class="of-lbl">acerto · ${s.gan} com lucro, ${s.n - s.gan} sem</div></section>
        <section class="tool"><div class="of-num">${fator}</div><div class="of-lbl">fator de lucro (ganhos ÷ perdas)</div></section>
        <section class="tool"><div class="of-num ${cls(s.expect)}">${USs(s.expect)}</div><div class="of-lbl">expectativa por operação</div></section>
      </div>
      <div class="of-tabela-wrap rl-kv"><dl>
        <dt>Ganho médio</dt><dd class="up">${USs(s.mediaG)}</dd>
        <dt>Perda média</dt><dd class="down">${USs(s.mediaP)}</dd>
        <dt>Ganho médio ÷ perda média</dt><dd>${s.payoff == null ? "–" : TGN.nf(s.payoff, 2)}</dd>
        <dt>Maior ganho</dt><dd class="up">${USs(s.maiorG)}</dd>
        <dt>Maior perda</dt><dd class="down">${USs(s.maiorP)}</dd>
        <dt>Maior rebaixamento</dt><dd class="down">${s.dd ? USs(-s.dd) : "–"}</dd>
        <dt>Seguidas com lucro</dt><dd>${s.seqG}</dd>
        <dt>Seguidas sem lucro</dt><dd>${s.seqP}</dd>
        <dt>Tempo médio</dt><dd>${s.n ? esc(duracao(s.durMedia)) : "–"}</dd>
        <dt>Lotes por operação</dt><dd>${s.n ? TGN.nf(s.vol / s.n, 2) : "–"}</dd>
      </dl></div>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Resultado acumulado</h2><span class="small muted">Soma operação a operação, na ordem em que fecharam. O rebaixamento é a maior queda desde um topo.</span></div>
        ${curva(ops)}</section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Calendário</h2><span class="small muted">Resultado de cada dia pelo horário de fechamento. Clique num dia para ver só as operações dele.</span></div>
        <div id="dj-cal">${calendario(doPeriodo)}</div></section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Operações</h2>
        <span class="dj-cab-acoes">${MODO !== "exemplo" ? `<button type="button" class="chip" id="dj-destravar">${Object.keys(CODIGOS).length ? `Anotações: ${Object.keys(CODIGOS).length} de ${CONTAS.length} contas` : "Destravar anotações"}</button>` : ""}<button type="button" class="chip" id="dj-csv">Baixar planilha (CSV)</button></span></div>
        ${lista(ops)}</section>

      <section class="of-results"><div class="of-results-head"><h2 class="hl">Por ativo e por saída</h2></div>
        ${tabelaGrupos("Ativo", agrupar(ops, (o) => o.sym))}
        <div style="margin-top:12px">${tabelaGrupos("Fechou por", agrupar(ops, (o) => (o.motivo != null && MOTIVOS[o.motivo] ? MOTIVOS[o.motivo] : "Não informado")))}</div>
        <div style="margin-top:12px">${tabelaGrupos("Direção", agrupar(ops, (o) => (o.dir ? "Vendas" : "Compras")))}</div>
        <div style="margin-top:12px">${tabelaGrupos("Notícia forte", agrupar(ops, (o) => (o.noticia ? "Perto de notícia forte" : "Sem notícia por perto")))}</div>
        ${!conta && CONTAS.length > 1 ? `<div style="margin-top:12px">${tabelaGrupos("Conta", agrupar(ops, (o) => o.apelido))}</div>` : ""}</section>

      ${grupoTag.length ? `<section class="of-results"><div class="of-results-head"><h2 class="hl">Por etiqueta das anotações</h2><span class="small muted">${comNota.length} das ${ops.length} operações têm anotação.</span></div>${tabelaGrupos("Etiqueta", grupoTag)}</section>` : ""}`;
  }

  /* ---------- eventos ---------- */
  const redesenhar = () => { F.pagina = 0; F.aberto = ""; desenhar(); };
  ["dj-per", "dj-ativo", "dj-dir", "dj-res", "dj-tag"].forEach((id) => $(id).addEventListener("change", redesenhar));
  $("dj-conta").addEventListener("change", () => {
    const u = new URL(location.href); if ($("dj-conta").value) u.searchParams.set("conta", $("dj-conta").value); else u.searchParams.delete("conta");
    history.replaceState(null, "", u); redesenhar();
  });
  $("dj-dia").addEventListener("click", (e) => { if (e.target.closest("#dj-dia-x")) { F.dia = ""; redesenhar(); } });

  document.addEventListener("click", (e) => {
    const t = e.target;
    const dia = t.closest("[data-dia]");
    if (dia) { F.dia = F.dia === dia.dataset.dia ? "" : dia.dataset.dia; redesenhar(); return; }
    const mes = t.closest("[data-mes]");
    if (mes) { const [a, m] = F.mesCal.split("-").map(Number), d = new Date(Date.UTC(a, m - 1 + +mes.dataset.mes, 1)); F.mesCal = d.toISOString().slice(0, 7); $("dj-cal").innerHTML = calendario(filtradas(true)); return; }
    const pag = t.closest("[data-pag]");
    if (pag) { F.pagina += +pag.dataset.pag; F.aberto = ""; desenhar(); return; }
    const tag = t.closest("[data-tag]");
    if (tag) { tag.setAttribute("aria-pressed", tag.getAttribute("aria-pressed") !== "true"); return; }
    const est = t.closest("[data-estrela]");
    if (est) { const v = +est.dataset.estrela, box = est.parentElement, atual = box.querySelectorAll('[aria-pressed="true"]').length; box.querySelectorAll("[data-estrela]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.estrela <= (atual === v ? 0 : v))); return; }
    if (t.closest("[data-destravar]") || t.closest("#dj-destravar")) { abrirChave(); return; }
    if (t.closest("#dj-csv")) { baixarCsv(); return; }
    const linha = t.closest(".dj-linha");
    if (linha) { F.aberto = F.aberto === linha.dataset.key ? "" : linha.dataset.key; desenhar(); }
  });
  document.addEventListener("keydown", (e) => {
    const linha = e.target.closest && e.target.closest(".dj-linha");
    if (linha && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); linha.click(); }
    if (e.target.classList && e.target.classList.contains("dj-nova") && e.key === "Enter") {
      e.preventDefault();
      const v = e.target.value.trim(); if (!v) return;
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.dataset.tag = v; b.setAttribute("aria-pressed", "true"); b.textContent = v;
      e.target.before(b); e.target.value = "";
    }
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target.closest(".dj-nota"); if (!f) return;
    e.preventDefault();
    const key = f.dataset.key, o = OPS.find((x) => x.key === key); if (!o) return;
    const nova = f.querySelector(".dj-nova").value.trim();
    const tags = [...f.querySelectorAll('[data-tag][aria-pressed="true"]')].map((b) => b.dataset.tag).concat(nova ? [nova] : []);
    const n = { nota: f.nota.value.trim(), tags: [...new Set(tags)].slice(0, 12), estrelas: f.querySelectorAll('[data-estrela][aria-pressed="true"]').length };
    const msg = f.querySelector(".dj-salvo");
    msg.textContent = "Salvando…";
    try {
      if (MODO !== "exemplo") {
        const r = await rpc("anotar", { p_token: CODIGOS[o.conta], p_ticket: o.ticket, p_nota: n.nota, p_tags: n.tags, p_estrelas: n.estrelas });
        if (!r.ok) throw new Error(await r.text());
      }
      if (!n.nota && !n.tags.length && !n.estrelas) delete NOTAS[key]; else NOTAS[key] = n;
      desenhar();
      const m = document.querySelector(`.dj-nota[data-key="${CSS.escape(key)}"] .dj-salvo`);
      if (m) m.textContent = MODO === "exemplo" ? "Salvo só nesta tela (exemplo)." : "Salvo.";
    } catch (err) {
      msg.textContent = "Não consegui salvar. Confira o código da conta e tente de novo.";
      console.warn(err);
    }
  });

  /* ---------- anotações privadas ---------- */
  const dlg = $("dj-chave");
  function abrirChave() {
    $("dj-chave-in").value = ""; $("dj-chave-erro").hidden = true;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    $("dj-chave-in").focus();
  }
  $("dj-chave-cancelar").addEventListener("click", () => dlg.close());
  $("dj-chave-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const cod = $("dj-chave-in").value.trim(), erro = $("dj-chave-erro");
    if (!/^[0-9a-f]{64}$/i.test(cod)) { erro.textContent = "O código tem 64 letras e números."; erro.hidden = false; return; }
    const ok = await carregarNotas(cod);
    if (!ok) { erro.textContent = "Código não reconhecido. Confira se é o mesmo do robô."; erro.hidden = false; return; }
    if ($("dj-chave-lembrar").checked) { const g = store.get(CHAVES, {}); g[ok] = cod; store.set(CHAVES, g); }
    dlg.close();
    desenhar();
  });
  async function carregarNotas(cod) {
    try {
      const r = await rpc("diario_notas", { p_token: cod });
      if (!r.ok) return null;
      const d = await r.json();
      CODIGOS[d.id] = cod;
      Object.keys(NOTAS).forEach((k) => { if (k.startsWith(d.id + ":")) delete NOTAS[k]; });
      (d.notas || []).forEach((x) => { NOTAS[d.id + ":" + x[0]] = { nota: x[1] || "", tags: x[2] || [], estrelas: x[3] || 0 }; });
      return d.id;
    } catch (e) { return null; }
  }

  /* ---------- planilha ---------- */
  function baixarCsv() {
    const cab = ["conta", "posicao", "ativo", "direcao", "lotes", "entrada", "saida", "preco_entrada", "preco_saida", "stop", "alvo", "pontos", "fechou_por", "resultado_moeda_conta", "moeda", "resultado_usd", "noticia", "anotacao", "etiquetas", "disciplina"];
    const q = (v) => { const s = v == null ? "" : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const iso = (ms) => new Date(ms).toISOString().replace("T", " ").slice(0, 16) + " UTC";
    const num = (v) => (v == null ? "" : String(v).replace(".", ","));
    const linhas = (F.dia ? filtradas(false) : filtradas(true)).map((o) => {
      const n = NOTAS[o.key] || {};
      return [o.apelido, o.ticket, o.sym, o.dir ? "venda" : "compra", num(o.vol), iso(o.ent), iso(o.sai), num(o.pin), num(o.pout), num(o.sl), num(o.tp), num(o.pontos),
        o.motivo != null ? MOTIVOS[o.motivo] || "" : "", num(o.bruto), o.moeda, num(+o.res.toFixed(2)), o.noticia, n.nota || "", (n.tags || []).join(", "), n.estrelas || ""].map(q).join(";");
    });
    const blob = new Blob(["﻿" + [cab.join(";")].concat(linhas).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `diario-de-trades-${diaDe(Date.now())}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- exemplo (antes do robô 1.04) ---------- */
  function exemplo() {
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const perfis = [
      { apelido: "Avange", sym: ["EURUSD", "GBPUSD", "XAUUSD"], n: 160, esc: 6 },
      { apelido: "Projeto Oculto", sym: ["XAUUSD", "USDJPY"], n: 110, esc: 9 },
      { apelido: "Goldsniper", sym: ["XAUUSD"], n: 220, esc: 5 },
      { apelido: "30X", sym: ["EURUSD", "XAUUSD", "US30"], n: 90, esc: 22 },
    ];
    const agora = Math.floor(Date.now() / 1000), noticias = ["Nonfarm Payrolls (USD)", "CPI m/m (USD)", "ECB Interest Rate Decision (EUR)", "Fed Interest Rate Decision (USD)"];
    return perfis.map((p, i) => {
      const ops = [];
      for (let k = 0; k < p.n; k++) {
        let sai = agora - Math.floor(r() * 300 * 86400);
        const d = new Date(sai * 1000).getUTCDay(); if (d === 0 || d === 6) sai -= 2 * 86400;
        const dur = Math.floor(300 + r() ** 3 * 30000), ent = sai - dur, sym = p.sym[Math.floor(r() * p.sym.length)], dir = r() < 0.5 ? 0 : 1;
        const ganha = r() < 0.58, mot = ganha ? (r() < 0.6 ? 5 : 3) : (r() < 0.75 ? 4 : 3);
        const res = +((ganha ? 1 : -1.25) * p.esc * (0.3 + r() * 1.6)).toFixed(2);
        const pt = sym === "XAUUSD" ? 0.01 : sym === "USDJPY" ? 0.001 : sym === "US30" ? 1 : 0.00001, base = sym === "XAUUSD" ? 4150 : sym === "USDJPY" ? 155.2 : sym === "US30" ? 47000 : sym === "GBPUSD" ? 1.32 : 1.16;
        const pontos = Math.round((res / p.esc) * 220 * (sym === "US30" ? 0.2 : 1)), pin = +(base * (0.98 + r() * 0.04)).toFixed(5), pout = +(pin + pontos * pt * (dir ? -1 : 1)).toFixed(5);
        ops.push([100000 + i * 10000 + k, sym, dir, +(0.01 * Math.ceil(r() * 10)).toFixed(2), ent, sai, pin, pout, +(pin - 300 * pt * (dir ? -1 : 1)).toFixed(5), r() < 0.7 ? +(pin + 400 * pt * (dir ? -1 : 1)).toFixed(5) : null, res, pontos, r() < 0.12 ? noticias[Math.floor(r() * 4)] : null, null, mot]);
      }
      return { id: "ex" + i, apelido: p.apelido, moeda: "USD", ops };
    });
  }

  /* ---------- dados ---------- */
  const rpc = (fn, corpo) => fetch(CONFIG.url + "/rest/v1/rpc/" + fn, { method: "POST", body: JSON.stringify(corpo || {}), headers: { apikey: CONFIG.anon, "Content-Type": "application/json" } });

  function preencher() {
    const sel = $("dj-conta"), atual = new URLSearchParams(location.search).get("conta") || sel.value || "";
    sel.innerHTML = `<option value="">Todas as contas</option>` + CONTAS.map((c) => `<option value="${esc(c.id)}">${esc(c.apelido)}</option>`).join("");
    if ([...sel.options].some((o) => o.value === atual)) sel.value = atual;
    $("dj-modo").hidden = MODO !== "exemplo";
    desenhar();
  }

  let primeira = true;
  async function carregar() {
    try {
      const r = await rpc("diario", { p_dias: 400 });
      if (!r.ok) throw new Error(r.status);
      const contas = await r.json();
      if (!Array.isArray(contas) || !contas.length) throw new Error("vazio");
      if (contas.some((c) => (c.ops || []).length)) { CONTAS = contas; MODO = "ao vivo"; }
      else { CONTAS = exemplo(); MODO = "exemplo"; }
    } catch (e) {
      console.warn("Diário: usando exemplo", e);
      CONTAS = exemplo(); MODO = "exemplo";
    }
    OPS = normalizar(CONTAS);
    if (primeira && MODO !== "exemplo") {
      primeira = false;
      const salvos = store.get(CHAVES, {});
      await Promise.all(Object.entries(salvos).filter(([id]) => CONTAS.some((c) => c.id === id)).map(([, cod]) => carregarNotas(cod)));
    }
    if (MODO === "exemplo" && !Object.keys(NOTAS).length) {
      const o = OPS[OPS.length - 3]; if (o) NOTAS[o.key] = { nota: "Entrou bem no rompimento, mas o alvo estava longe demais para o horário.", tags: ["Seguiu o plano", "Saída antecipada"], estrelas: 4 };
    }
    // não redesenha por cima de uma anotação sendo escrita
    const ativo = document.activeElement;
    if (ativo && ativo.closest && ativo.closest(".dj-nota, dialog")) return;
    preencher();
  }
  carregar();
  setInterval(carregar, 5 * 60 * 1000);
})();
