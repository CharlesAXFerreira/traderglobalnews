/* Calendário econômico: lê data/calendar.js (gerado pelo robô a cada 15 min). */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = TGN.esc;
  const { CURS, FLAG, COUNTRY, IMP, flag, bars, translate, infoFor, num, verdict } = TGN.cal;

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
