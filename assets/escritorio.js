/* Escritório virtual: cada conta MT5 vira uma mesa com um trader em 3D (three.js 0.128). */
(function () {
  "use strict";

  /* ---------- configuração ----------
     Depois de criar o projeto grátis no Supabase e rodar supabase/escritorio.sql,
     preencha os dois campos abaixo (Project URL e a chave "anon public", que é pública por natureza).
     Enquanto estiverem vazios, a página mostra contas de EXEMPLO. */
  const CONFIG = { url: "https://twioekostttbmgxiwcdd.supabase.co", anon: "sb_publishable_4ebWWemI1oDd5Qu_R5wXqQ_sC-4fEhY" };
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

  /* ---------- cálculos ---------- */
  function estado(c) {
    if (!c.atualizado_em || Date.now() - new Date(c.atualizado_em) > OFFLINE_MIN * 60e3) return "offline";
    return c.posicoes > 0 ? "operando" : "online";
  }
  const ESTADO_TXT = { operando: "Operando agora", online: "Conectado, sem posição", offline: "Desconectado" };
  const pct = (a, b) => (b && isFinite(a / b) ? (a / b) * 100 : null);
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

  /* ---------- resumo, cartões e filtros ---------- */
  let selecionada = null;

  function resumo() {
    const cs = DADOS.contas;
    const est = cs.map(estado);
    const melhor = cs.slice().filter((c) => deriv(c).mesPct != null).sort((a, b) => deriv(b).mesPct - deriv(a).mesPct)[0];
    $("of-resumo").innerHTML = `
      <section class="tool"><div class="of-num">${cs.length}</div><div class="of-lbl">contas no escritório</div></section>
      <section class="tool"><div class="of-num">${est.filter((e) => e === "operando").length} <span class="of-lbl">operando</span> · ${est.filter((e) => e !== "offline").length} <span class="of-lbl">conectadas</span></div><div class="of-lbl">agora</div></section>
      <section class="tool"><div class="of-num ${melhor ? cls(deriv(melhor).mesPct) : ""}">${melhor ? sinal(deriv(melhor).mesPct, 1) + "%" : "–"}</div><div class="of-lbl">melhor do mês${melhor ? ": " + esc(melhor.apelido) : ""}</div></section>`;
    const b = $("of-modo");
    b.hidden = false;
    b.textContent = DADOS.modo === "exemplo" ? "exemplo" : "ao vivo";
    b.classList.toggle("live", DADOS.modo !== "exemplo");
  }

  function spark(curva) {
    if (!curva || curva.length < 2) return "";
    const ys = curva.map((p) => +p[1]);
    const min = Math.min(...ys), max = Math.max(...ys), w = 260, h = 54, pad = 3;
    const pts = ys.map((y, i) => `${(i / (ys.length - 1)) * w},${h - pad - ((y - min) / (max - min || 1)) * (h - pad * 2)}`).join(" ");
    const cor = ys[ys.length - 1] >= ys[0] ? "var(--up)" : "var(--down)";
    return `<svg class="of-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="Saldo nos últimos ${ys.length} dias de pregão">
      <polyline points="0,${h} ${pts} ${w},${h}" fill="${cor}" fill-opacity=".1" stroke="none"/>
      <polyline points="${pts}" fill="none" stroke="${cor}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }

  function cartoes() {
    const ordem = $("of-ordem").value, tipo = $("of-tipo").value;
    let cs = DADOS.contas.filter((c) => !tipo || c.tipo === tipo);
    const k = { mes: (c) => deriv(c).mesPct, total: (c) => deriv(c).totalPct, hoje: (c) => deriv(c).hojePct }[ordem];
    cs = cs.slice().sort(k ? (a, b) => (k(b) ?? -1e9) - (k(a) ?? -1e9) : (a, b) => a.apelido.localeCompare(b.apelido, "pt-BR"));
    if (!cs.length) { $("of-cards").innerHTML = `<p class="muted">Nenhuma conta com esse filtro.</p>`; return; }
    $("of-cards").innerHTML = cs.map((c) => {
      const d = deriv(c), e = estado(c);
      return `<article class="of-card${selecionada === c.id ? " sel" : ""}" id="conta-${esc(c.id)}">
        <header><span class="of-dot ${e}" title="${ESTADO_TXT[e]}"></span><h3>${esc(c.apelido)}</h3><span class="of-tag ${c.tipo === "real" ? "real" : ""}">${esc(c.tipo || "?")}</span></header>
        <p class="meta">${esc(c.trader || "")}${c.trader ? " · " : ""}${ESTADO_TXT[e]} · ${c.atualizado_em ? TGN.ago(c.atualizado_em) : "nunca enviou"}</p>
        <div class="of-big ${cls(d.mesPct)}">${d.mesPct == null ? "–" : sinal(d.mesPct, 1) + "%"}<small>no mês</small></div>
        ${spark(c.curva)}
        <dl>
          <dt>Hoje</dt><dd class="${cls(c.lucro_hoje)}">${dinheiroS(c.lucro_hoje, c.moeda)}</dd>
          <dt>Semana</dt><dd class="${cls(c.lucro_semana)}">${dinheiroS(c.lucro_semana, c.moeda)}</dd>
          <dt>Desde o início</dt><dd class="${cls(d.totalPct)}">${d.totalPct == null ? "–" : sinal(d.totalPct, 1) + "%"}</dd>
          <dt>Saldo</dt><dd>${dinheiro(c.saldo, c.moeda)}</dd>
          <dt>Patrimônio</dt><dd>${dinheiro(c.patrimonio, c.moeda)}</dd>
          <dt>Em aberto</dt><dd class="${cls(c.lucro_aberto)}">${c.posicoes ? `${dinheiroS(c.lucro_aberto, c.moeda)} <span class="muted small">(${c.posicoes})</span>` : "sem posição"}</dd>
          ${c.simbolos ? `<dt>Pares</dt><dd>${esc(c.simbolos)}</dd>` : ""}
          <dt>Acerto</dt><dd>${d.acerto == null ? "–" : TGN.nf(d.acerto, 0) + "% de " + c.trades}</dd>
          <dt>Queda máxima</dt><dd>${c.drawdown_max_pct == null ? "–" : TGN.nf(c.drawdown_max_pct, 1) + "%"}</dd>
        </dl>
        <button class="go" type="button" data-ver="${esc(c.id)}">Ver a mesa no escritório ↑</button>
      </article>`;
    }).join("");
  }

  function selecionar(id, origem) {
    selecionada = id;
    document.querySelectorAll(".of-card").forEach((el) => el.classList.toggle("sel", el.id === "conta-" + id));
    const c = DADOS.contas.find((x) => x.id === id);
    const box = $("of-pick");
    if (!c) { box.hidden = true; cena && cena.destacar(null); return; }
    const d = deriv(c), e = estado(c);
    box.hidden = false;
    box.innerHTML = `<button class="x" type="button" aria-label="Fechar">×</button>
      <h3 class="hl">${esc(c.apelido)}</h3>
      <div class="muted small">${ESTADO_TXT[e]}${c.simbolos ? " · " + esc(c.simbolos) : ""}</div>
      <div style="margin-top:6px">Mês <b class="${cls(d.mesPct)}">${d.mesPct == null ? "–" : sinal(d.mesPct, 1) + "%"}</b> · Hoje <b class="${cls(c.lucro_hoje)}">${dinheiroS(c.lucro_hoje, c.moeda)}</b></div>
      <a href="#conta-${esc(c.id)}">Ver todos os números ↓</a>`;
    box.querySelector(".x").onclick = () => selecionar(null);
    if (cena) cena.destacar(id, origem === "cartao");
  }

  $("of-ordem").addEventListener("change", cartoes);
  $("of-tipo").addEventListener("change", cartoes);
  $("of-cards").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ver]");
    if (!b) return;
    selecionar(b.dataset.ver, "cartao");
    document.querySelector(".of-stage").scrollIntoView({ behavior: "smooth", block: "center" });
  });

  /* ---------- cena 3D ---------- */
  let cena = null;

  function montarCena() {
    const box = $("office");
    if (typeof THREE === "undefined" || !THREE.OrbitControls) {
      box.innerHTML = `<div class="of-fail"><div><strong>O escritório em 3D não carregou.</strong><br>Verifique a internet ou tente outro navegador. Os resultados das contas continuam logo abaixo.</div></div>`;
      return null;
    }
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) {
      box.innerHTML = `<div class="of-fail"><div><strong>Este aparelho não conseguiu abrir o 3D.</strong><br>Os resultados das contas continuam logo abaixo.</div></div>`;
      return null;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#dfe6ec");
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = 1.38;
    controls.minDistance = 2.5;
    controls.enablePan = true;
    controls.screenSpacePanning = false;

    scene.add(new THREE.HemisphereLight("#ffffff", "#b9b0a4", 0.8));
    const sol = new THREE.DirectionalLight("#ffd9a8", 0.6);
    sol.castShadow = true;
    sol.shadow.mapSize.set(1024, 1024);
    sol.shadow.bias = -0.0005;
    scene.add(sol, sol.target);

    const mat = (c, extra) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0.05 }, extra));
    const M = {
      chao: mat("#b07a4a", { roughness: 0.7 }), parede: mat("#eef1f5", { roughness: 0.95 }),
      vidro: mat("#a9d6f5", { transparent: true, opacity: 0.25, roughness: 0.1 }), metal: mat("#8a94a3", { metalness: 0.5, roughness: 0.4 }),
      planta: mat("#4caf6a"), vaso: mat("#e6e1d8"), tampo: mat("#f3efe8", { roughness: 0.6 }), escuro: mat("#2a2f36", { roughness: 0.5 }),
      cadeira: mat("#33404d"), calca: mat("#2c3440"), sapato: mat("#1e1e1e"), anel: mat("#b8892b", { emissive: "#b8892b", emissiveIntensity: 0.5 }),
    };
    function caixa(w, h, d, m, x, y, z, pai) {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; (pai || scene).add(o); return o;
    }
    function cilindro(rt, rb, h, m, x, y, z, pai, seg) {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 12), m);
      o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; (pai || scene).add(o); return o;
    }

    /* placas (sprites com canvas) */
    function placa(w, h) {
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
      return { cv, ctx: cv.getContext("2d"), tex };
    }
    function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    const FONTE = '"Archivo", system-ui, sans-serif';

    function desenharPlaca(p, c) {
      const { ctx, cv } = p; ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = "rgba(255,255,255,.94)"; rr(ctx, 4, 4, cv.width - 8, cv.height - 8, 22); ctx.fill();
      ctx.strokeStyle = "#c9d2cc"; ctx.lineWidth = 3; ctx.stroke();
      if (!c) {
        ctx.fillStyle = "#4a5a54"; ctx.font = `700 46px ${FONTE}`; ctx.textAlign = "center";
        ctx.fillText("Mesa vaga", cv.width / 2, 92); ctx.font = `500 32px ${FONTE}`; ctx.fillText("conecte a sua conta", cv.width / 2, 142);
      } else {
        const e = estado(c);
        ctx.fillStyle = e === "operando" ? "#17845a" : e === "online" ? "#b8892b" : "#9aa5a0";
        ctx.beginPath(); ctx.arc(40, 56, 13, 0, 7); ctx.fill();
        ctx.fillStyle = "#13201c"; ctx.font = `750 44px ${FONTE}`; ctx.textAlign = "left";
        let nome = c.apelido; while (ctx.measureText(nome).width > cv.width - 90 && nome.length > 3) nome = nome.slice(0, -2) + "…";
        ctx.fillText(nome, 64, 72);
        const d = deriv(c);
        ctx.font = `700 34px ${FONTE}`;
        ctx.fillStyle = c.lucro_hoje > 0 ? "#17845a" : c.lucro_hoje < 0 ? "#c2412f" : "#4a5a54";
        ctx.fillText(`Hoje ${sinal(c.lucro_hoje)} ${c.moeda || ""}`, 28, 126);
        ctx.fillStyle = d.mesPct > 0 ? "#17845a" : d.mesPct < 0 ? "#c2412f" : "#4a5a54";
        ctx.fillText(d.mesPct == null ? "Mês –" : `Mês ${sinal(d.mesPct, 1)}%`, 28, 176);
      }
      p.tex.needsUpdate = true;
    }

    /* boneco */
    function pessoa(ap) {
      const g = new THREE.Group();
      const pele = mat(ap.pele || "#e0ac69"), cabelo = mat(ap.cabelo || "#2b1d14"), camisa = mat(ap.camisa || "#2f6fb0");
      caixa(0.42, 0.56, 0.24, camisa, 0, 0.8, 0, g);                       // tronco
      cilindro(0.05, 0.05, 0.08, pele, 0, 1.12, 0, g);                      // pescoço
      const cab = new THREE.Group(); cab.position.set(0, 1.27, 0); g.add(cab);
      const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), pele); cabeca.castShadow = true; cab.add(cabeca);
      const cab2 = new THREE.Mesh(new THREE.SphereGeometry(0.148, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), cabelo);
      cab2.rotation.x = -0.35; cab2.position.set(0, 0.015, -0.02); cab.add(cab2);
      const olho = mat("#1b1b1b");
      [-0.05, 0.05].forEach((x) => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), olho); o.position.set(x, 0.01, 0.128); cab.add(o); });
      const bracos = [-1, 1].map((s) => {
        const ombro = new THREE.Group(); ombro.position.set(s * 0.27, 1.02, 0); g.add(ombro);
        caixa(0.11, 0.3, 0.11, camisa, 0, -0.15, 0, ombro);
        const cot = new THREE.Group(); cot.position.set(0, -0.3, 0); ombro.add(cot);
        caixa(0.1, 0.26, 0.1, pele, 0, -0.13, 0, cot);
        return { ombro, cot };
      });
      [-1, 1].forEach((s) => {
        const coxa = new THREE.Group(); coxa.position.set(s * 0.11, 0.52, 0); coxa.rotation.x = -Math.PI / 2; g.add(coxa);
        caixa(0.15, 0.44, 0.15, M.calca, 0, -0.22, 0, coxa);
        const can = new THREE.Group(); can.position.set(0, -0.44, 0); can.rotation.x = Math.PI / 2; coxa.add(can);
        caixa(0.13, 0.44, 0.13, M.calca, 0, -0.22, 0, can);
        caixa(0.13, 0.07, 0.24, M.sapato, 0, -0.45, 0.05, can);
      });
      g.userData = { cab, bracos, fase: Math.random() * 10 };
      return g;
    }

    /* mesa */
    function mesa(conta) {
      const g = new THREE.Group();
      caixa(1.5, 0.05, 0.75, M.tampo, 0, 0.75, 0.58, g);
      [[-0.7, 0.26], [0.7, 0.26], [-0.7, 0.9], [0.7, 0.9]].forEach(([x, z]) => caixa(0.05, 0.73, 0.05, M.metal, x, 0.365, z, g));
      // notebook virado para o trader + monitor lateral
      caixa(0.36, 0.02, 0.25, M.escuro, 0, 0.785, 0.52, g);
      const tampa = new THREE.Group(); tampa.position.set(0, 0.795, 0.645); tampa.rotation.x = 0.28; g.add(tampa);
      caixa(0.36, 0.24, 0.015, M.escuro, 0, 0.12, 0, tampa);
      const telaMat = new THREE.MeshStandardMaterial({ color: "#0b1410", emissive: "#17845a", emissiveIntensity: 0.9 });
      const tela = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), telaMat); tela.position.set(0, 0.12, -0.009); tela.rotation.y = Math.PI; tampa.add(tela);
      caixa(0.04, 0.32, 0.04, M.metal, -0.55, 0.93, 0.78, g);
      const mon = new THREE.Group(); mon.position.set(-0.52, 1.16, 0.74); mon.rotation.y = Math.PI - 0.6; g.add(mon);
      caixa(0.6, 0.36, 0.03, M.escuro, 0, 0, 0, mon);
      const graf = placa(256, 154);
      const monTela = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.32), new THREE.MeshBasicMaterial({ map: graf.tex }));
      monTela.position.z = 0.017; mon.add(monTela);
      // cadeira
      const cad = new THREE.Group(); g.add(cad);
      caixa(0.48, 0.07, 0.46, M.cadeira, 0, 0.46, -0.02, cad);
      caixa(0.46, 0.55, 0.06, M.cadeira, 0, 0.8, -0.27, cad);
      cilindro(0.03, 0.03, 0.36, M.metal, 0, 0.26, -0.02, cad);
      cilindro(0.26, 0.26, 0.03, M.metal, 0, 0.05, -0.02, cad, 5);
      // plaquinha flutuante
      const p = placa(512, 210);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: p.tex, depthWrite: false }));
      spr.scale.set(1.6, 0.66, 1); spr.position.set(0, 2.1, 0.4); g.add(spr);
      // anel de seleção
      const anel = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.18, 40), M.anel);
      anel.rotation.x = -Math.PI / 2; anel.position.set(0, 0.012, 0.3); anel.visible = false; g.add(anel);
      // área de clique
      const alvo = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
      alvo.position.set(0, 1.1, 0.35); g.add(alvo);

      let boneco = null;
      if (conta) { boneco = pessoa(conta.aparencia || {}); boneco.position.set(0, 0, -0.02); g.add(boneco); }
      g.userData = { conta, tela: telaMat, graf, placa: p, cad, boneco, anel, alvo };
      return g;
    }

    function desenharGrafico(u) {
      const { ctx, cv } = u.graf, c = u.conta;
      ctx.fillStyle = "#0b1410"; ctx.fillRect(0, 0, cv.width, cv.height);
      if (!c || estado(c) === "offline") { u.graf.tex.needsUpdate = true; return; }
      const ys = (c.curva || []).map((p) => +p[1]);
      ctx.strokeStyle = "#1d2b25"; ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, i * cv.height / 4); ctx.lineTo(cv.width, i * cv.height / 4); ctx.stroke(); }
      if (ys.length > 1) {
        const min = Math.min(...ys), max = Math.max(...ys);
        ctx.strokeStyle = ys[ys.length - 1] >= ys[0] ? "#3cc58a" : "#ef6b57"; ctx.lineWidth = 4; ctx.beginPath();
        ys.forEach((y, i) => { const X = 8 + (i / (ys.length - 1)) * (cv.width - 16), Y = cv.height - 14 - ((y - min) / (max - min || 1)) * (cv.height - 36); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
        ctx.stroke();
      }
      ctx.fillStyle = "#e4ece7"; ctx.font = `700 18px ${FONTE}`; ctx.fillText(c.simbolos ? c.simbolos.split(",")[0] : "saldo", 10, 22);
      u.graf.tex.needsUpdate = true;
    }

    function aplicarEstado(g) {
      const u = g.userData, c = u.conta;
      desenharPlaca(u.placa, c);
      desenharGrafico(u);
      const e = c ? estado(c) : "vaga";
      if (u.boneco) u.boneco.visible = e !== "offline";
      u.cad.rotation.y = e === "offline" || e === "vaga" ? 0.5 : 0;
      u.cad.position.z = e === "offline" || e === "vaga" ? -0.15 : 0;
      const cor = !c || e === "offline" ? null : c.lucro_aberto < 0 || (!c.posicoes && c.lucro_hoje < 0) ? "#c2412f" : "#17845a";
      u.tela.emissive.set(cor || "#000000"); u.tela.emissiveIntensity = cor ? 0.9 : 0;
    }

    /* sala */
    let camBase = null;
    function enquadrar() {           // celular em pé: afasta a câmera para caber a sala
      if (!camBase) return;
      const a = camera.aspect || 1.6, k = a < 1.3 ? Math.pow(1.3 / a, 0.75) : 1;
      camera.position.copy(controls.target).add(camBase.clone().sub(controls.target).multiplyScalar(k));
      controls.update();
    }
    let sala = new THREE.Group(), mesas = [], telao = null, limites = { x: 6, z: 6 };
    function montarSala() {
      scene.remove(sala);
      sala.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); });
      sala = new THREE.Group(); scene.add(sala);
      const contas = DADOS.contas;
      const n = contas.length + 1;                                  // sempre pelo menos 1 vaga
      const cols = n <= 4 ? 2 : n <= 9 ? 3 : 4;
      const rows = Math.ceil(n / cols), slots = rows * cols;
      const dx = 3.4, dz = 3.3;
      const W = cols * dx + 3, D = rows * dz + 4.5;
      limites = { x: W / 2, z: D / 2 };
      const chao = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.chao); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; sala.add(chao);
      // parede do fundo com telão
      caixa(W, 3.2, 0.15, M.parede, 0, 1.6, -D / 2, sala);
      // parede da esquerda com janelas
      caixa(0.15, 0.9, D, M.parede, -W / 2, 0.45, 0, sala);
      caixa(0.15, 0.5, D, M.parede, -W / 2, 2.95, 0, sala);
      const nj = Math.max(2, Math.round(D / 2.2));
      for (let i = 0; i <= nj; i++) caixa(0.17, 1.8, 0.1, M.metal, -W / 2, 1.8, -D / 2 + (i * D) / nj, sala);
      const vid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.8, D), M.vidro); vid.position.set(-W / 2, 1.8, 0); sala.add(vid);
      // telão
      const tp = placa(1024, 420);
      const tm = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.72), new THREE.MeshBasicMaterial({ map: tp.tex }));
      tm.position.set(0.4, 2.05, -D / 2 + 0.11); sala.add(tm);
      caixa(4.36, 1.86, 0.06, M.escuro, 0.4, 2.05, -D / 2 + 0.06, sala);
      telao = tp;
      // plantas
      [[-W / 2 + 0.6, -D / 2 + 0.6], [W / 2 - 0.6, -D / 2 + 0.6]].forEach(([x, z]) => {
        cilindro(0.22, 0.17, 0.4, M.vaso, x, 0.2, z, sala);
        const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), M.planta); f.position.set(x, 0.85, z); f.castShadow = true; sala.add(f);
        const f2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), M.planta); f2.position.set(x + 0.1, 1.25, z - 0.05); f2.castShadow = true; sala.add(f2);
      });
      // mesas
      mesas = [];
      for (let i = 0; i < slots; i++) {
        const conta = contas[i] || null;
        const m = mesa(conta);
        const col = i % cols, row = Math.floor(i / cols);
        m.position.set((col - (cols - 1) / 2) * dx, 0, -D / 2 + 2.6 + row * dz);
        sala.add(m); aplicarEstado(m); mesas.push(m);
      }
      desenharTelao();
      // luz e câmera
      sol.position.set(-W / 2 - 6, 9, 3); sol.target.position.set(0, 0, 0);
      const s = Math.max(W, D) * 0.7; Object.assign(sol.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 40 });
      sol.shadow.camera.updateProjectionMatrix();
      controls.maxDistance = Math.max(W, D) * 1.9;
      controls.target.set(0, 0.9, 0.4);
      camBase = new THREE.Vector3(W * 0.3, Math.max(4.2, D * 0.48), D * 0.72);
      enquadrar();
    }

    function desenharTelao() {
      if (!telao) return;
      const { ctx, cv } = telao;
      ctx.fillStyle = "#0c1614"; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = "#d9a944"; ctx.font = `750 40px ${FONTE}`; ctx.textAlign = "left";
      ctx.fillText("RANKING DO MÊS" + (DADOS.modo === "exemplo" ? " · EXEMPLO" : ""), 36, 62);
      const top = DADOS.contas.filter((c) => deriv(c).mesPct != null).sort((a, b) => deriv(b).mesPct - deriv(a).mesPct).slice(0, 5);
      top.forEach((c, i) => {
        const y = 128 + i * 60, v = deriv(c).mesPct;
        ctx.fillStyle = "#93a59d"; ctx.font = `700 34px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(`${i + 1}.`, 36, y);
        ctx.fillStyle = "#e4ece7"; ctx.fillText(c.apelido, 92, y);
        ctx.textAlign = "right"; ctx.fillStyle = v >= 0 ? "#3cc58a" : "#ef6b57"; ctx.fillText(`${sinal(v, 1)}%`, cv.width - 36, y);
      });
      if (!top.length) { ctx.fillStyle = "#93a59d"; ctx.font = `600 32px ${FONTE}`; ctx.fillText("Aguardando as primeiras contas", 36, 140); }
      telao.tex.needsUpdate = true;
    }

    /* tamanho, clique, animação */
    function ajustar() {
      const w = box.clientWidth, h = box.clientHeight;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    window.addEventListener("resize", ajustar);

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let down = null;
    renderer.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener("pointerup", (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(mesas.map((m) => m.userData.alvo))[0];
      if (!hit) return;
      const m = mesas.find((x) => x.userData.alvo === hit.object);
      if (m.userData.conta) selecionar(m.userData.conta.id, "cena");
      else document.getElementById("conectar").scrollIntoView({ behavior: "smooth" });
    });

    let foco = null;
    function destacar(id, mover) {
      mesas.forEach((m) => { m.userData.anel.visible = !!(id && m.userData.conta && m.userData.conta.id === id); });
      const m = mesas.find((x) => x.userData.conta && x.userData.conta.id === id);
      if (m && mover) foco = new THREE.Vector3(m.position.x, 0.9, m.position.z + 0.4);
    }

    let visivel = true;
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visivel = es[0].isIntersecting; }).observe(box);
    const clock = new THREE.Clock();
    let t = 0;
    function loop() {
      requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.1);
      if (!visivel || document.hidden) return;
      t += dt;
      if (foco) { controls.target.lerp(foco, Math.min(1, dt * 4)); if (controls.target.distanceTo(foco) < 0.02) foco = null; }
      controls.target.x = Math.max(-limites.x, Math.min(limites.x, controls.target.x));
      controls.target.z = Math.max(-limites.z, Math.min(limites.z, controls.target.z));
      controls.target.y = Math.max(0.3, Math.min(2.5, controls.target.y));
      mesas.forEach((m) => {
        const u = m.userData, b = u.boneco;
        if (!b || !b.visible) return;
        const f = b.userData.fase + t, e = estado(u.conta), [esq, dir] = b.userData.bracos;
        if (e === "operando") {          // digitando
          esq.ombro.rotation.x = -0.75 + Math.sin(f * 11) * 0.06; dir.ombro.rotation.x = -0.75 + Math.sin(f * 13 + 1) * 0.06;
          esq.cot.rotation.x = -0.75; dir.cot.rotation.x = -0.75;
          b.userData.cab.rotation.y = Math.sin(f * 0.7) * 0.35 - 0.15; b.userData.cab.rotation.x = 0.12;
        } else {                         // relaxado, olhando em volta
          esq.ombro.rotation.x = -0.35; dir.ombro.rotation.x = -0.35; esq.cot.rotation.x = -0.9; dir.cot.rotation.x = -0.9;
          b.userData.cab.rotation.y = Math.sin(f * 0.35) * 0.6; b.userData.cab.rotation.x = 0;
        }
      });
      controls.update();
      renderer.render(scene, camera);
    }

    ajustar(); montarSala(); loop();
    let qtd = DADOS.contas.length;
    return {
      destacar,
      atualizar() {
        if (DADOS.contas.length !== qtd || mesas.some((m, i) => (DADOS.contas[i] || null)?.id !== m.userData.conta?.id)) {
          qtd = DADOS.contas.length; montarSala();
        } else {
          mesas.forEach((m, i) => { m.userData.conta = DADOS.contas[i] || null; aplicarEstado(m); });
          desenharTelao();
        }
        if (selecionada) destacar(selecionada);
      },
    };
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
      DADOS = { modo: "ao vivo", contas };
      const p = $("of-pedir"); if (p) p.textContent = "";
      desenharTudo();
    } catch (e) {
      console.warn("Escritório: não foi possível ler as contas", e);
    }
  }

  function desenharTudo() { resumo(); cartoes(); if (cena) cena.atualizar(); if (selecionada) selecionar(selecionada); }

  resumo(); cartoes();
  cena = montarCena();
  carregar();
  setInterval(() => { if (CONFIG.url) carregar(); else desenharTudo(); }, ATUALIZA_SEG * 1000);
})();
