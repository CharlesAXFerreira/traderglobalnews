/* Monitor de impacto: eventos do calendário com análise automática e o quanto cada um mexeu nos pares.
   Dados: data/calendar.js (agenda e resultados), data/impact.js (medições em pips feitas pelo robô
   com candles de 5 min) e o breaking news do site (manchetes classificadas por palavras-chave). */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const { COUNTRY, IMP, flag, bars, translate, infoFor, INVERSE, num, verdict } = TGN.cal;
  const tz = TGN.tz;
  const dayKey = (d) => d.toLocaleDateString("en-CA", { timeZone: tz });
  const hhmm = (d) => d.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const dateBr = (d) => d.toLocaleDateString("pt-BR", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" });
  const longDay = (d) => d.toLocaleDateString("pt-BR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });
  const pips = (v, sign = true) => (v == null ? "–" : (sign && v > 0 ? "+" : "") + TGN.nf(v, Math.abs(v) >= 100 ? 0 : 1));
  const PAIR_NAME = (p) => (p === "XAUUSD" ? "Ouro" : p.slice(0, 3) + "/" + p.slice(3));
  const EXTRA = { ALL: ["XAUUSD", "EURUSD", "USDJPY"], CNY: ["AUDUSD", "NZDUSD", "XAUUSD"], BRL: ["USDBRL"], USD: ["XAUUSD"] };
  const SPEECH = /speaks|testifies|statement|conference|minutes|meeting|summit|election|discursa|ata|reunião/i;

  function countdown(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    const p = (n) => String(n).padStart(2, "0");
    if (d > 0) return `${d}d ${p(h)}h ${p(m)}m`;
    if (h > 0) return `${h}h ${p(m)}m ${p(x)}s`;
    return `${m}m ${p(x)}s`;
  }

  // ------------------------------------------------------------ estado
  const st = {
    day: 0,                                  // 0 hoje, -1 ontem, 1 amanhã, ou data "AAAA-MM-DD"
    lvl: TGN.store.get("tgnImpLvl", 3),      // 3 só alto, 2 alto e médio
    cur: new Set(TGN.store.get("tgnImpCur", [])),
    metric: TGN.store.get("tgnImpMetric", "m15"),
    sel: null, pair: null,
  };
  let EVENTS = [], BYID = {}, PAIRS = [], IMPACT_UPD = null, CAL = null;

  const related = (cur) => {
    const out = PAIRS.filter((p) => p.slice(0, 3) === cur || p.slice(3) === cur);
    (EXTRA[cur] || []).forEach((p) => { if (PAIRS.includes(p) && !out.includes(p)) out.push(p); });
    return out;
  };
  // +1: alta do par = moeda do evento mais forte; -1: alta do par = moeda mais fraca
  const side = (cur, p) => (p.slice(0, 3) === cur ? 1 : p.slice(3) === cur ? -1 : 0);

  // ------------------------------------------------------------ dados
  function merge() {
    const cal = window.TGN_CAL || { events: [] };
    const imp = window.TGN_IMPACT || { events: [], pairs: [] };
    CAL = cal; IMPACT_UPD = imp.updated;
    PAIRS = imp.pairs && imp.pairs.length ? imp.pairs : ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "USDCAD", "USDCHF", "NZDUSD", "EURJPY", "GBPJPY", "EURGBP", "USDBRL", "XAUUSD"];
    const map = {};
    (imp.events || []).forEach((e) => (map[e.id] = { ...e }));
    (cal.events || []).forEach((e) => (map[e.id] = { ...(map[e.id] || {}), ...e }));
    EVENTS = Object.values(map).filter((e) => e.t && e.imp >= 2 && !e.allday).map((e) => {
      const pt = e.pt || translate(e.en);
      return { ...e, date: new Date(e.t), title: pt || e.en, sub: pt && e.en ? e.en : "" };
    }).sort((a, b) => a.date - b.date || b.imp - a.imp);
    BYID = {}; EVENTS.forEach((e) => (BYID[e.id] = e));
  }

  function chosenDay() {
    if (typeof st.day === "string") return st.day;
    return dayKey(new Date(Date.now() + st.day * 864e5));
  }
  const visible = (e) => e.imp >= st.lvl && (!st.cur.size || st.cur.has(e.cur));

  // ------------------------------------------------------------ análise automática
  function surprise(e) {
    const va = num(e.a), vf = num(e.f || e.p);
    if (va == null || vf == null) return null;
    const diff = va - vf;
    const rel = Math.abs(vf) > 1e-9 ? Math.abs(diff / vf) : Math.abs(diff);
    const size = Math.abs(diff) < 1e-9 ? "nenhuma" : rel >= 0.25 ? "grande" : rel >= 0.08 ? "moderada" : "pequena";
    return { diff, size, v: verdict(e, e.a, e.f || e.p), base: e.f ? "projeção" : "leitura anterior", baseV: e.f || e.p };
  }
  function pairWord(cur, strong) {
    const rel = related(cur).slice(0, 4);
    if (!rel.length) return "";
    return rel.map((p) => {
      const s = side(cur, p); const up = strong ? s > 0 : s < 0;
      return `${PAIR_NAME(p)} tende a ${up ? "subir" : "cair"}`;
    }).join(", ");
  }
  function pastSame(e) {
    return EVENTS.filter((x) => x.k === e.k && x.id !== e.id && x.mv && x.date < e.date);
  }
  function avgMove(list, pair, key = "m15") {
    const v = list.map((x) => x.mv && x.mv[pair] && x.mv[pair][key]).filter((x) => x != null).map(Math.abs);
    return v.length ? { avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null;
  }

  function analysis(e) {
    const now = Date.now();
    const info = infoFor(e);
    const cur = e.cur, curName = cur === "ALL" ? "mercado global" : cur;
    const out = [];
    const isSpeech = SPEECH.test((e.en || "") + " " + (e.pt || ""));
    const main = related(cur)[0];
    const hist = pastSame(e);
    const hm = main ? avgMove(hist, main) : null;
    if (e.date > now) {
      if (isSpeech) out.push(`<p><b>Evento sem número.</b> ${info.r}</p>`);
      else if (e.f || e.p) {
        const vf = num(e.f), vp = num(e.p);
        let exp = "";
        if (vf != null && vp != null) exp = vf > vp ? `O mercado espera <b>alta</b> em relação ao anterior (${esc(e.p)} → ${esc(e.f)}).` : vf < vp ? `O mercado espera <b>queda</b> em relação ao anterior (${esc(e.p)} → ${esc(e.f)}).` : `O mercado espera <b>estabilidade</b> (${esc(e.f)}).`;
        const inv = INVERSE.test(e.en || e.pt || "");
        out.push(`<p>${exp} Neste indicador, número ${inv ? "<b>menor</b>" : "<b>maior</b>"} é a leitura boa para a economia.</p>`);
        if (cur !== "ALL" && cur !== "CNY") {
          out.push(`<ul class="imp-scen"><li class="better"><span>Se vier ${inv ? "abaixo" : "acima"} da projeção</span>tende a fortalecer o ${curName}${pairWord(cur, true) ? ": " + pairWord(cur, true) : ""}.</li>` +
            `<li class="worse"><span>Se vier ${inv ? "acima" : "abaixo"} da projeção</span>tende a enfraquecer o ${curName}${pairWord(cur, false) ? ": " + pairWord(cur, false) : ""}.</li></ul>`);
        }
      } else out.push(`<p>${info.r}</p>`);
      if (hm) out.push(`<p>Nas últimas ${hm.n} divulgações medidas, o ${PAIR_NAME(main)} andou em média <b>${pips(hm.avg, false)} pips</b> nos 15 minutos seguintes.</p>`);
      if (e.imp === 3) out.push(`<p class="small muted">Perto do horário o spread costuma abrir e o preço pode dar saltos. Muitos traders evitam abrir posição nos minutos antes da divulgação.</p>`);
      return out.join("");
    }
    // já divulgado
    const sp = surprise(e);
    if (sp && !isSpeech) {
      const dir = sp.diff > 0 ? "acima" : sp.diff < 0 ? "abaixo" : "igual";
      const lead = sp.size === "nenhuma" ? `Saiu <b>${esc(e.a)}</b>, igual à ${sp.base}. Sem surpresa.` :
        `Saiu <b>${esc(e.a)}</b>, ${dir} da ${sp.base} de ${esc(sp.baseV)}: surpresa <b>${sp.size}</b>.`;
      const read = sp.v === "better" ? `Leitura <b class="better">melhor que o esperado</b>, que tende a fortalecer o ${curName}.` :
        sp.v === "worse" ? `Leitura <b class="worse">pior que o esperado</b>, que tende a enfraquecer o ${curName}.` : "";
      out.push(`<p>${lead} ${read}</p>`);
    } else if (isSpeech) out.push(`<p><b>Evento sem número.</b> O efeito depende do tom: ${info.r.charAt(0).toLowerCase() + info.r.slice(1)}</p>`);
    else if (!e.a) out.push(`<p>O resultado ainda não chegou às nossas fontes. ${info.r}</p>`);
    if (e.s15 != null && cur !== "ALL" && cur !== "CNY") {
      const s15 = e.s15, s60 = e.s60;
      const small = Math.abs(s15) < 3;
      let txt = small ? `Na prática a reação foi <b>pequena</b>: o ${cur} variou em média ${pips(s15)} pips nos pares ligados a ele em 15 minutos` :
        `Na prática o ${cur} <b class="${s15 > 0 ? "better" : "worse"}">${s15 > 0 ? "ganhou força" : "perdeu força"}</b>: ${pips(s15)} pips em média nos pares ligados a ele em 15 minutos`;
      if (s60 != null) txt += ` e ${pips(s60)} pips em 1 hora`;
      txt += ".";
      if (sp && sp.v && sp.v !== "inline" && !small) {
        const agree = (sp.v === "better") === (s15 > 0);
        txt += agree ? " O mercado <b>confirmou</b> a leitura do dado." : " O mercado <b>andou contra</b> a leitura do dado: sinal de que o número já estava no preço ou de que outro fator pesou mais (revisões, outros dados no mesmo horário, tom do banco central).";
      }
      out.push(`<p>${txt}</p>`);
    }
    const big = biggest(e);
    if (big) out.push(`<p>Maior movimento em 1 hora: <b>${PAIR_NAME(big.p)}</b>, ${pips(big.v)} pips do preço da divulgação até o ponto mais distante.</p>`);
    if (hm && e.mv && e.mv[main] && e.mv[main].m15 != null) {
      const now15 = Math.abs(e.mv[main].m15);
      const ratio = now15 / (hm.avg || 1);
      out.push(`<p class="small muted">Comparado com as ${hm.n} divulgações anteriores medidas (média de ${pips(hm.avg, false)} pips no ${PAIR_NAME(main)}), esta reação foi ${ratio > 1.5 ? "<b>maior que o normal</b>" : ratio < 0.6 ? "menor que o normal" : "dentro do normal"}.</p>`);
    }
    if (!e.mv && e.date < now) out.push(`<p class="small muted">A medição em pips aparece aqui até umas 2 horas depois da divulgação, quando o robô baixa os candles novos.</p>`);
    return out.join("");
  }
  function biggest(e) {
    if (!e.mv) return null;
    let best = null;
    const rel = related(e.cur);
    for (const [p, v] of Object.entries(e.mv)) {
      if (rel.length ? !rel.includes(p) : p === "USDBRL") continue;
      for (const x of [v.hi, v.lo]) if (x != null && (!best || Math.abs(x) > Math.abs(best.v))) best = { p, v: x };
    }
    return best;
  }

  // ------------------------------------------------------------ desenho
  function drawDayBar() {
    const k = chosenDay();
    const opts = [[-1, "Ontem"], [0, "Hoje"], [1, "Amanhã"]];
    $("#imp-days").innerHTML = opts.map(([d, t]) => `<button type="button" data-day="${d}" aria-pressed="${st.day === d}">${t}</button>`).join("");
    $("#imp-date").value = k;
    $("#imp-lvl").innerHTML = [[3, "Só alto"], [2, "Alto e médio"]].map(([n, t]) => `<button type="button" data-lvl="${n}" aria-pressed="${st.lvl === n}">${t}</button>`).join("");
    const curs = [...new Set(EVENTS.map((e) => e.cur))].sort();
    $("#imp-cur").innerHTML = `<button class="cal-cur" data-c="" aria-pressed="${!st.cur.size}">Todas</button>` +
      curs.map((c) => `<button class="cal-cur" data-c="${c}" aria-pressed="${st.cur.has(c)}">${flag(c)}${c === "ALL" ? "Global" : c}</button>`).join("");
  }

  function drawNext() {
    const now = Date.now();
    const n = EVENTS.find((e) => e.imp === 3 && e.date > now && (!st.cur.size || st.cur.has(e.cur)));
    const el = $("#imp-next");
    if (!n) { el.innerHTML = `<span class="lbl">Próximo de alto impacto</span><span class="muted small">Nenhum evento de alto impacto nos próximos dias com os filtros atuais.</span>`; return; }
    el.innerHTML = `<span class="lbl">Próximo de alto impacto</span>${flag(n.cur)}<b class="small">${n.cur}</b>${bars(n.imp)}` +
      `<button type="button" class="tt" data-id="${esc(n.id)}">${esc(n.title)}</button>` +
      `<span class="small muted">${esc(longDay(n.date))}, ${hhmm(n.date)}</span><b class="cd" data-t="${n.date.getTime()}">${countdown(n.date - now)}</b>`;
  }

  function row(e, now) {
    const v = verdict(e, e.a, e.f || e.p);
    const act = e.a ? `<span class="m ${v}">${esc(e.a)}</span>` : e.date > now ? `<span class="cd m" data-t="${e.date.getTime()}">${countdown(e.date - now)}</span>` : `<span class="m muted">…</span>`;
    const s = e.s15 != null && e.cur !== "ALL" ? `<span class="imp-s ${e.s15 > 0 ? "up" : e.s15 < 0 ? "dn" : ""}" title="Força do ${e.cur} em 15 min">${pips(e.s15)}</span>` : `<span class="imp-s"></span>`;
    return `<button type="button" class="imp-row${e.id === st.sel ? " sel" : ""}${e.date <= now ? " past" : ""}" data-id="${esc(e.id)}">
      <span class="t">${hhmm(e.date)}</span><span class="cal-c">${flag(e.cur)}${e.cur}</span>${bars(e.imp)}
      <span class="n"><b>${esc(e.title)}</b><small>Proj. ${esc(e.f || "–")} · Ant. ${esc(e.p || "–")}</small></span>${act}${s}</button>`;
  }

  function drawDay() {
    const k = chosenDay(), now = Date.now();
    const list = EVENTS.filter((e) => dayKey(e.date) === k && visible(e));
    const d = new Date(k + "T12:00:00");
    $("#imp-day-title").textContent = `Eventos de ${st.lvl === 3 ? "alto impacto" : "alto e médio impacto"}: ${d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}`;
    if (!list.length) {
      $("#imp-day").innerHTML = `<p class="empty">Nenhum evento ${st.lvl === 3 ? "de alto impacto " : ""}neste dia com os filtros atuais.${st.lvl === 3 ? " Experimente incluir os de impacto médio." : ""}</p>`;
      return list;
    }
    $("#imp-day").innerHTML = list.map((e) => row(e, now)).join("");
    return list;
  }

  function pickDefault(list) {
    if (st.sel && list.some((e) => e.id === st.sel)) return;
    const now = Date.now();
    const done = list.filter((e) => e.date <= now);
    const withMv = done.filter((e) => e.mv);
    st.sel = (withMv[withMv.length - 1] || done[done.length - 1] || list[0] || {}).id || null;
    st.pair = null;
  }

  function drawSel() {
    const e = BYID[st.sel];
    const box = $("#imp-detail");
    if (!e) { box.hidden = true; return; }
    box.hidden = false;
    const v = verdict(e, e.a, e.f || e.p);
    const when = `${longDay(e.date)} · ${hhmm(e.date)} · ${COUNTRY[e.cur] || e.cur}`;
    $("#imp-sel").innerHTML = `<div class="top">${flag(e.cur)}<b>${e.cur}</b> ${bars(e.imp)} <span class="muted small">Impacto ${IMP[e.imp].toLowerCase()}</span></div>
      <h2 class="hl">${esc(e.title)}</h2>${e.sub ? `<div class="small muted">${esc(e.sub)}</div>` : ""}
      <div class="small muted">${esc(when)}${e.ref ? " · referência " + esc(e.ref) : ""}</div>
      <div class="cal-boxes"><div><span>Atual</span><b class="${v}">${esc(e.a || (e.date > Date.now() ? "–" : "…"))}</b></div><div><span>Projeção</span><b>${esc(e.f || "–")}</b></div><div><span>Anterior</span><b>${esc(e.p || "–")}</b></div></div>
      ${e.date > Date.now() ? `<p class="small">Sai em <b class="cd" data-t="${e.date.getTime()}">${countdown(e.date - Date.now())}</b></p>` : ""}
      ${e.date > Date.now() ? "" : `<div class="imp-tiles">${tile("Força do " + (e.cur === "ALL" ? "ativo" : e.cur) + " em 15 min", e.cur === "ALL" || e.cur === "CNY" ? null : e.s15)}${tile("Em 1 hora", e.cur === "ALL" || e.cur === "CNY" ? null : e.s60)}${tile("Maior movimento", biggest(e) && biggest(e).v, biggest(e) && PAIR_NAME(biggest(e).p))}</div>`}`;
    $("#imp-an").innerHTML = analysis(e);
    drawBars(e); drawCandles(e); drawSim(e); drawHist(e);
  }
  function tile(label, v, sub) {
    return `<div class="imp-tile"><span>${esc(label)}</span><b class="${v == null ? "muted" : v > 0 ? "better" : v < 0 ? "worse" : ""}">${v == null ? "–" : pips(v) + " pips"}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
  }

  // Impacto em pips: barras divergentes por par (alta à direita, queda à esquerda)
  function drawBars(e) {
    const el = $("#imp-bars");
    $("#imp-metric").innerHTML = [["m5", "5 min"], ["m15", "15 min"], ["m60", "1 hora"], ["amp", "Máx. e mín."]].map(([k, t]) => `<button type="button" data-metric="${k}" aria-pressed="${st.metric === k}">${t}</button>`).join("");
    if (!e.mv) {
      el.innerHTML = `<p class="empty">${e.date > Date.now() ? "O evento ainda não aconteceu. Depois da divulgação o robô mede quanto cada par andou." : "Sem medição para este evento (mercado fechado ou fora da janela de candles baixados)."}</p>`;
      return;
    }
    const rel = new Set(related(e.cur));
    const pairs = PAIRS.filter((p) => e.mv[p]);
    const vals = pairs.map((p) => {
      const m = e.mv[p];
      return st.metric === "amp" ? { p, hi: m.hi, lo: m.lo } : { p, v: m[st.metric] };
    });
    const mx = Math.max(1, ...vals.flatMap((x) => (st.metric === "amp" ? [Math.abs(x.hi || 0), Math.abs(x.lo || 0)] : [Math.abs(x.v || 0)])));
    const w = (v) => Math.max(0.6, (Math.abs(v) / mx) * 50);
    const bar = (v, p) => v == null ? "" : `<i class="${v >= 0 ? "up" : "dn"}" style="${v >= 0 ? "left:50%" : "right:50%"};width:${w(v)}%" title="${PAIR_NAME(p)}: ${pips(v)} pips"></i>`;
    el.innerHTML = `<div class="imp-bars">` + vals.map((x) => {
      const lab = st.metric === "amp" ? `<em class="dn">${pips(x.lo)}</em><em class="up">${pips(x.hi)}</em>` : `<em>${pips(x.v)}</em>`;
      const b = st.metric === "amp" ? bar(x.hi, x.p) + bar(x.lo, x.p) : bar(x.v, x.p);
      return `<div class="imp-bar${rel.has(x.p) ? " rel" : ""}"><span class="p">${PAIR_NAME(x.p)}</span><span class="track">${b}</span><span class="v">${lab}</span></div>`;
    }).join("") + `</div><p class="small muted">Pips do preço na hora da divulgação até ${st.metric === "amp" ? "a máxima e a mínima em 1 hora" : st.metric === "m5" ? "5 minutos depois" : st.metric === "m15" ? "15 minutos depois" : "1 hora depois"}. Em negrito, os pares ligados à moeda do evento. Ouro em dólares (cada pip = 0,10).</p>`;
  }

  // Candles da janela do evento (30 min antes até 90 min depois, em pips relativos ao preço da divulgação)
  function drawCandles(e) {
    const el = $("#imp-candles"), pick = $("#imp-pairs");
    const cs = e.cs || {};
    const avail = Object.keys(cs);
    if (!avail.length) {
      pick.innerHTML = "";
      el.innerHTML = `<p class="empty">${e.imp < 3 ? "Os candles da janela são guardados só nos eventos de alto impacto." : e.date > Date.now() ? "Os candles aparecem depois da divulgação." : "Sem candles guardados para este evento."}</p>`;
      return;
    }
    if (!st.pair || !avail.includes(st.pair)) st.pair = avail[0];
    pick.innerHTML = avail.map((p) => `<button type="button" data-pair="${p}" aria-pressed="${p === st.pair}">${PAIR_NAME(p)}</button>`).join("");
    const rows = cs[st.pair];
    const W = 640, H = 260, L = 44, R = 8, T = 12, B = 26;
    const all = rows.filter(Boolean).flatMap((c) => [c[1], c[2]]).concat(0);
    let max = Math.max(...all), min = Math.min(...all);
    const pad = (max - min) * 0.06 || 1; max += pad; min -= pad;
    const y = (v) => T + ((max - v) / (max - min)) * (H - T - B);
    const n = rows.length, bw = (W - L - R) / n;
    const t0 = e.date.getTime() - (e.date.getTime() % 300000);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="imp-svg" role="img" aria-label="Candles de 5 minutos do ${PAIR_NAME(st.pair)} em volta da divulgação">`;
    const ticks = niceTicks(min, max, 5);
    ticks.forEach((v) => { s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${pips(v)}</text>`; });
    const xEv = L + 6 * bw;
    s += `<rect x="${xEv}" y="${T}" width="${W - R - xEv}" height="${H - T - B}" class="after"/>`;
    s += `<line x1="${xEv}" x2="${xEv}" y1="${T}" y2="${H - B}" class="ev"/><text x="${xEv + 4}" y="${T + 10}" class="evl">divulgação</text>`;
    let up = 0, dn = 0;
    rows.forEach((c, i) => {
      const t = new Date(t0 - 1800000 + i * 300000);
      if (i % 6 === 0) s += `<text x="${L + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${hhmm(t)}</text>`;
      if (!c) return;
      const [o, h, l, cl] = c;
      const cx = L + i * bw + bw / 2, cw = Math.max(2, bw * 0.62);
      const k = cl >= o ? "up" : "dn";
      if (i >= 6) { if (cl >= o) up += cl - o; else dn += o - cl; }
      s += `<g class="${k}"><title>${hhmm(t)} · abertura ${pips(o)} · máxima ${pips(h)} · mínima ${pips(l)} · fechamento ${pips(cl)} pips</title>` +
        `<line x1="${cx}" x2="${cx}" y1="${y(h)}" y2="${y(l)}"/><rect x="${cx - cw / 2}" y="${y(Math.max(o, cl))}" width="${cw}" height="${Math.max(1.5, Math.abs(y(o) - y(cl)))}" rx="1"/>` +
        `<rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/></g>`;
    });
    s += `</svg>`;
    const tot = up + dn, pu = tot ? Math.round((up / tot) * 100) : 50;
    el.innerHTML = s + `<div class="imp-fight"><div class="lbls"><span class="better">Compradores ${pu}%</span><span class="small muted">depois da divulgação</span><span class="worse">Vendedores ${100 - pu}%</span></div>` +
      `<div class="press-bar"><i style="width:${pu}%;background:var(--up)"></i><i style="width:${100 - pu}%;background:var(--down)"></i></div></div>` +
      `<p class="small muted">Candles de 5 minutos, de 30 min antes a 90 min depois. Eixo em pips a partir do preço da divulgação (linha zero). A disputa soma o tamanho dos candles de alta e de baixa depois do evento.</p>`;
  }
  function niceTicks(min, max, n) {
    const span = max - min, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * mag).find((x) => span / x <= n) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(+v.toFixed(6));
    return out;
  }

  function drawSim(e) {
    const t = e.date.getTime();
    const list = EVENTS.filter((x) => x.id !== e.id && Math.abs(x.date - t) <= 30 * 60e3);
    const all = (CAL && CAL.events || []).filter((x) => x.id !== e.id && x.imp === 1 && Math.abs(new Date(x.t) - t) <= 30 * 60e3)
      .map((x) => ({ ...x, date: new Date(x.t), title: x.pt || translate(x.en) || x.en }));
    const rows = list.concat(all).sort((a, b) => a.date - b.date || b.imp - a.imp);
    $("#imp-sim").innerHTML = rows.length
      ? `<p class="small muted" style="margin:0 0 8px">Saem até 30 minutos antes ou depois. Quando vários dados saem juntos, o movimento é a soma de todos.</p><div class="imp-list">${rows.map((x) => row(x, Date.now())).join("")}</div>`
      : `<p class="empty">Nenhum outro evento até 30 minutos antes ou depois. O movimento medido tende a ser deste dado.</p>`;
  }

  function drawHist(e) {
    const el = $("#imp-hist");
    const byDate = {};
    ((CAL && CAL.hist) || {})[e.k]?.forEach((h) => (byDate[h.d] = { d: h.d, a: h.a, f: h.f }));
    EVENTS.filter((x) => x.k === e.k).forEach((x) => {
      const d = x.date.toISOString().slice(0, 10);
      const near = Object.keys(byDate).find((k) => Math.abs(new Date(k) - new Date(d)) < 20 * 864e5);
      const key = near || d;
      byDate[key] = { ...(byDate[key] || {}), d: key, a: x.a || (byDate[key] || {}).a, f: x.f || (byDate[key] || {}).f, p: x.p, ev: x };
    });
    const rows = Object.values(byDate).filter((r) => r.a || r.ev).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 13);
    const main = related(e.cur)[0];
    if (rows.length < 2) {
      el.innerHTML = `<p class="empty">O histórico deste indicador ainda está começando. O site guarda cada divulgação e a reação do mercado, e a tabela cresce a cada mês.</p>`;
      return;
    }
    el.innerHTML = `<div class="table-scroll"><table class="data compact"><thead><tr><th>Data</th><th class="r">Atual</th><th class="r">Projeção</th><th class="r">Anterior</th><th>Leitura</th>${main ? `<th class="r">${PAIR_NAME(main)} 15 min</th>` : ""}<th class="r">Força ${e.cur} 1 h</th></tr></thead><tbody>` +
      rows.map((r) => {
        const v = verdict(e, r.a, r.f);
        const d = r.ev ? dateBr(r.ev.date) : new Date(r.d + "T12:00:00Z").toLocaleDateString("pt-BR", { timeZone: "UTC" });
        const mv = r.ev && r.ev.mv && main && r.ev.mv[main] ? r.ev.mv[main].m15 : null;
        const cur = r.ev && r.ev.id === e.id ? ' class="cur"' : "";
        return `<tr${cur}><td>${d}</td><td class="r m ${v}">${esc(r.a || "–")}</td><td class="r m">${esc(r.f || "–")}</td><td class="r m">${esc(r.p || "–")}</td>` +
          `<td class="${v}">${v === "better" ? "▲ melhor" : v === "worse" ? "▼ pior" : v === "inline" ? "= em linha" : ""}</td>` +
          (main ? `<td class="r m">${pips(mv)}</td>` : "") + `<td class="r m">${pips(r.ev ? r.ev.s60 : null)}</td></tr>`;
      }).join("") + `</tbody></table></div><p class="small muted">Divulgações anteriores guardadas pelo site. A reação em pips existe a partir do início do Monitor de impacto e vai se acumulando.</p>`;
  }

  // ------------------------------------------------------------ manchetes classificadas
  const NEWS_RULES = [
    [/\b(fed|fomc|powell|federal reserve|treasury|treasuries|us cpi|nonfarm|payrolls?|jobless claims|white house|trump|bessent|waller|bowman|williams)\b/i, ["USD"]],
    [/\b(ecb|lagarde|eurozone|euro area|german[y]?|france|french|bund|schnabel|lane)\b/i, ["EUR"]],
    [/\b(boe|bank of england|bailey|britain|british|uk|gilts?|reeves)\b/i, ["GBP"]],
    [/\b(boj|bank of japan|ueda|japan(ese)?|jgbs?|yen|takaichi|katayama)\b/i, ["JPY"]],
    [/\b(boc|bank of canada|macklem|canada|canadian)\b/i, ["CAD"]],
    [/\b(rba|bullock|australia(n)?)\b/i, ["AUD"]],
    [/\b(rbnz|new zealand)\b/i, ["NZD"]],
    [/\b(snb|swiss|switzerland)\b/i, ["CHF"]],
    [/\b(china|chinese|pboc|beijing|yuan|xi jinping)\b/i, ["CNY", "AUD"]],
    [/\b(oil|crude|opec\+?|brent|wti|barrels?|saudi|iran|venezuela)\b/i, ["Petróleo", "CAD"]],
    [/\b(gold|bullion|xau)\b/i, ["Ouro"]],
    [/\b(brasil|brazil|copom|lula|ibovespa|haddad|gal[ií]polo|selic)\b/i, ["BRL"]],
  ];
  const RISK = /\b(war|missiles?|attacks?|airstrikes?|invasion|invade|nuclear|military|troops|drones?|explosions?|guerra|ataque)\b/i;
  const CALM = /\b(ceasefire|truce|peace (deal|talks|agreement)|cessar-fogo|acordo de paz)\b/i;
  const HIGH = /\b(rate decision|cuts? rates?|raises? rates?|rate (cut|hike)s?|emergency|default|invasion|nuclear|tariffs?|intervention|resigns?|surprise|unexpected(ly)?|halts?|sanctions?)\b/i;
  const HAWK = /\b(hawkish|hike|raise rates|higher for longer|tighten(ing)?|inflation (risks?|too high)|no rush to cut)\b/i;
  const DOVE = /\b(dovish|cut rates|rate cuts?|easing|lower rates|weak(er|ness)|slowdown|recession)\b/i;
  const CB = { USD: /fed|fomc|powell|waller|bowman|williams/i, EUR: /ecb|lagarde|schnabel|lane/i, GBP: /boe|bank of england|bailey/i, JPY: /boj|bank of japan|ueda/i, CAD: /boc|bank of canada|macklem/i, AUD: /rba|bullock/i, NZD: /rbnz/i, CHF: /snb/i, BRL: /copom|gal[ií]polo/i };

  function classify(it) {
    const t = it.title || "";
    const assets = [];
    NEWS_RULES.forEach(([re, a]) => { if (re.test(t)) a.forEach((x) => { if (!assets.includes(x)) assets.push(x); }); });
    const risk = RISK.test(t) && !CALM.test(t), calm = CALM.test(t) && /\b(war|israel|ukraine|russia|gaza|iran|lebanon|guerra)\b/i.test(t);
    if (!assets.length && !risk && !calm) return null;
    let lvl = HIGH.test(t) || risk ? 3 : 2;
    const notes = [];
    for (const [cur, re] of Object.entries(CB)) {
      if (!re.test(t)) continue;
      if (HAWK.test(t)) { notes.push(`tom duro: tende a favorecer o ${cur}`); lvl = 3; }
      else if (DOVE.test(t)) { notes.push(`tom brando: tende a pesar no ${cur}`); lvl = 3; }
    }
    if (risk) { notes.push("aversão a risco: costuma favorecer ouro, iene e franco suíço e pesar em AUD, NZD e bolsas"); ["Ouro", "JPY", "CHF"].forEach((x) => assets.includes(x) || assets.push(x)); }
    if (calm) notes.push("alívio de tensão: costuma tirar prêmio do ouro e do petróleo e ajudar moedas de risco");
    if (/\btariffs?\b/i.test(t)) notes.push("tarifas: risco para o comércio, pressão em moedas de países exportadores");
    if (/\b(oil|crude|opec)\b/i.test(t) && /\b(cut|output cut|supply (cut|disruption)|attack)\b/i.test(t)) notes.push("oferta menor de petróleo: preço tende a subir, o que ajuda o CAD");
    return { it, assets, lvl, notes };
  }
  function drawNews() {
    const items = (TGN.breaking.items || []).slice(0, 80).map(classify).filter(Boolean).slice(0, 14);
    const el = $("#imp-news");
    if (!items.length) { el.innerHTML = '<p class="empty">Sem manchetes de mercado nas últimas horas.</p>'; return; }
    el.innerHTML = `<ul class="imp-news">${items.map((c) => `<li>
      <div class="hd">${bars(c.lvl)}<time>${TGN.hhmm(c.it.date)}</time>${c.assets.map((a) => `<span class="pill">${esc(a)}</span>`).join("")}</div>
      <a href="${TGN.safeUrl(c.it.link)}" target="_blank" rel="noopener">${esc(c.it.title)}</a>
      ${c.notes.length ? `<p>${esc(c.notes.join(". "))}.</p>` : ""}<span class="small muted">${esc(c.it.source)} · ${TGN.ago(c.it.date)}</span></li>`).join("")}</ul>
      <p class="small muted">Classificação automática por palavras-chave na manchete (moedas e ativos citados, nível de impacto e efeito típico). É um guia rápido, não uma recomendação.</p>`;
  }

  // ------------------------------------------------------------ ciclo
  function render() {
    drawDayBar(); drawNext();
    const list = drawDay();
    pickDefault(list);
    document.querySelectorAll(".imp-row").forEach((b) => b.classList.toggle("sel", b.dataset.id === st.sel));
    drawSel();
    $("#imp-upd").textContent = `Horários no fuso escolhido no topo (${TGN.tzName()}). ${IMPACT_UPD ? "Medições atualizadas às " + hhmm(new Date(IMPACT_UPD)) + " de " + dateBr(new Date(IMPACT_UPD)) + "." : "As medições em pips começam a aparecer depois do primeiro ciclo do robô."}`;
  }
  function tick() {
    const now = Date.now();
    document.querySelectorAll(".cd[data-t]").forEach((el) => { el.textContent = countdown(+el.dataset.t - now); });
  }
  function loadScript(src) {
    return new Promise((res) => {
      const s = document.createElement("script");
      s.src = src; s.onload = () => { s.remove(); res(true); }; s.onerror = () => { s.remove(); res(false); };
      document.head.appendChild(s);
    });
  }
  async function load() {
    const slot = Math.floor(Date.now() / 300000);
    await Promise.all([loadScript("data/calendar.js?t=" + slot), loadScript("data/impact.js?t=" + slot)]);
    merge(); render();
  }

  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button"); if (!b) return;
    if (b.dataset.day != null) { st.day = +b.dataset.day; st.sel = null; render(); }
    else if (b.dataset.lvl) { st.lvl = +b.dataset.lvl; TGN.store.set("tgnImpLvl", st.lvl); st.sel = null; render(); }
    else if (b.classList.contains("cal-cur") && b.closest("#imp-cur")) {
      const c = b.dataset.c;
      if (!c) st.cur.clear(); else st.cur.has(c) ? st.cur.delete(c) : st.cur.add(c);
      TGN.store.set("tgnImpCur", [...st.cur]); st.sel = null; render();
    } else if (b.dataset.metric) { st.metric = b.dataset.metric; TGN.store.set("tgnImpMetric", st.metric); drawBars(BYID[st.sel]); }
    else if (b.dataset.pair) { st.pair = b.dataset.pair; drawCandles(BYID[st.sel]); }
    else if (b.dataset.id && BYID[b.dataset.id]) {
      const e = BYID[b.dataset.id];
      const k = dayKey(e.date);
      if (k !== chosenDay()) st.day = k === dayKey(new Date()) ? 0 : k;
      if (e.imp < st.lvl) st.lvl = e.imp;
      st.sel = e.id; st.pair = null; render();
      $("#imp-detail").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });
  $("#imp-date").addEventListener("change", (ev) => {
    const v = ev.target.value; if (!v) return;
    const off = [-1, 0, 1].find((d) => dayKey(new Date(Date.now() + d * 864e5)) === v);
    st.day = off != null ? off : v; st.sel = null; render();
  });

  TGN.breaking.listeners.push(drawNews); drawNews();
  load();
  setInterval(tick, 1000);
  setInterval(() => { if (!document.hidden) load(); }, 300000);
})();
