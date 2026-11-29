/* Escritório virtual: sala de operações em 3D (three.js 0.128).
   Uso: const cena = TGNEscritorio3D(elemento, api)
   api = { dados(), estado(c), deriv(c), sinal(v, d), selecionar(id, origem), ESTADO_TXT }
   Tudo o que aparece nas telas vem de api.dados(): nada de número inventado. */
window.TGNEscritorio3D = function (box, api) {
  "use strict";
  const falha = (msg) => { box.innerHTML = `<div class="of-fail"><div><strong>${msg}</strong><br>Os resultados das contas continuam logo abaixo.</div></div>`; return null; };
  if (typeof THREE === "undefined" || !THREE.OrbitControls) return falha("O escritório em 3D não carregou. Verifique a internet ou tente outro navegador.");
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch (e) { return falha("Este aparelho não conseguiu abrir o 3D."); }

  const celular = matchMedia("(max-width: 700px)").matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, celular ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.physicallyCorrectLights = false;
  box.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#101418");
  scene.fog = new THREE.Fog("#101418", 26, 60);
  if (THREE.RoomEnvironment) {
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new THREE.RoomEnvironment(), 0.04).texture;
  }
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 200);
  const controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = 1.42;
  controls.minDistance = 0.8;
  controls.screenSpacePanning = false;

  /* ---------- materiais ---------- */
  const lin = (c) => new THREE.Color(c).convertSRGBToLinear();
  function mat(c, o) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.6, metalness: 0 }, o || {}));
    m.color = lin(c);
    if (o && o.emissive) m.emissive = lin(o.emissive);
    return m;
  }
  const FONTE = '"Archivo", "Helvetica Neue", Arial, sans-serif';
  function tela(w, h) {
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;
    return { cv, ctx: cv.getContext("2d"), tex };
  }
  function texRep(cv, rx, ry) {
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
  }
  function rnd(seed) { let s = seed % 2147483647 || 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
  function hash(s) { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return Math.abs(h); }

  // assoalho em espinha de peixe
  function texAssoalho() {
    const cv = document.createElement("canvas"); cv.width = cv.height = 1024; const g = cv.getContext("2d"); const r = rnd(42);
    g.fillStyle = "#3a2516"; g.fillRect(0, 0, 1024, 1024);
    const L = 256, E = 64;
    for (let y = -L; y < 1024 + L; y += E) for (let x = -L; x < 1024 + L; x += L) {
      [0, 1].forEach((k) => {
        g.save(); g.translate(x + k * (L / 2), y + k * (E)); g.rotate(k ? -Math.PI / 4 : Math.PI / 4);
        const tom = 30 + r() * 14; g.fillStyle = `hsl(${22 + r() * 6},${42 + r() * 10}%,${tom * 0.62}%)`;
        g.fillRect(0, 0, L * 0.7, E * 0.7);
        g.globalAlpha = 0.12; g.strokeStyle = "#1b0f07";
        for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, r() * E * 0.7); g.bezierCurveTo(60, r() * 45, 120, r() * 45, L * 0.7, r() * E * 0.7); g.stroke(); }
        g.globalAlpha = 1; g.strokeStyle = "rgba(15,8,3,.7)"; g.lineWidth = 2; g.strokeRect(0, 0, L * 0.7, E * 0.7);
        g.restore();
      });
    }
    return cv;
  }
  // mármore claro com veios
  function texMarmore() {
    const cv = document.createElement("canvas"); cv.width = cv.height = 1024; const g = cv.getContext("2d"); const r = rnd(9);
    const grd = g.createLinearGradient(0, 0, 1024, 1024); grd.addColorStop(0, "#f2efe9"); grd.addColorStop(1, "#e4dfd6"); g.fillStyle = grd; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = `rgba(${120 + r() * 40},${110 + r() * 30},${95 + r() * 20},${0.12 + r() * 0.35})`; g.lineWidth = 0.6 + r() * 2.4;
      g.beginPath(); let x = r() * 1024, y = -20; g.moveTo(x, y);
      while (y < 1044) { const nx = x + (r() - 0.45) * 140, ny = y + 40 + r() * 90; g.quadraticCurveTo(x + (r() - 0.5) * 90, y + 30, nx, ny); x = nx; y = ny; }
      g.stroke();
    }
    g.strokeStyle = "rgba(185,150,80,.35)"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, 300); g.bezierCurveTo(300, 380, 600, 200, 1024, 340); g.stroke();
    return cv;
  }
  // cidade ao entardecer vista da janela
  function texCidade() {
    const cv = document.createElement("canvas"); cv.width = 2048; cv.height = 768; const g = cv.getContext("2d"); const r = rnd(77);
    const ceu = g.createLinearGradient(0, 0, 0, 768);
    ceu.addColorStop(0, "#1b2442"); ceu.addColorStop(0.45, "#5b4a74"); ceu.addColorStop(0.7, "#e08a5a"); ceu.addColorStop(0.85, "#f6c27a"); ceu.addColorStop(1, "#f3d29a");
    g.fillStyle = ceu; g.fillRect(0, 0, 2048, 768);
    [[0.55, "#3c3550"], [0.75, "#26223a"], [1, "#14131f"]].forEach(([camada, cor], k) => {
      let x = 0;
      while (x < 2048) {
        const w = 40 + r() * 110, h = (120 + r() * 380) * camada;
        g.fillStyle = cor; g.fillRect(x, 768 - h, w, h);
        if (k === 2 && r() < 0.25) { g.fillRect(x + w * 0.45, 768 - h - 40, 3, 40); }
        if (k > 0) for (let wy = 768 - h + 10; wy < 760; wy += 14) for (let wx = x + 6; wx < x + w - 8; wx += 11) {
          if (r() < (k === 2 ? 0.32 : 0.18)) { g.fillStyle = r() < 0.8 ? "rgba(255,214,150,.85)" : "rgba(190,220,255,.8)"; g.fillRect(wx, wy, 5, 7); g.fillStyle = cor; }
        }
        x += w + r() * 8;
      }
    });
    return cv;
  }
  // quadro abstrato
  function texQuadro() {
    const cv = document.createElement("canvas"); cv.width = 600; cv.height = 800; const g = cv.getContext("2d"); const r = rnd(5);
    g.fillStyle = "#efe9df"; g.fillRect(0, 0, 600, 800);
    const cores = ["#0f4d3f", "#1c2a3a", "#b8892b", "#c2412f", "#d9cbb3"];
    for (let i = 0; i < 9; i++) { g.fillStyle = cores[i % cores.length]; g.globalAlpha = 0.85; g.beginPath(); g.arc(80 + r() * 440, 80 + r() * 640, 40 + r() * 170, r() * 6, r() * 6 + 2 + r() * 3); g.lineTo(300, 400); g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = "#b8892b"; g.lineWidth = 6; g.beginPath(); g.moveTo(60, 620); g.bezierCurveTo(200, 500, 380, 700, 540, 180); g.stroke();
    return cv;
  }
  // tapete
  function texTapete() {
    const cv = document.createElement("canvas"); cv.width = cv.height = 512; const g = cv.getContext("2d"); const r = rnd(3);
    g.fillStyle = "#23262b"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.05})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    g.strokeStyle = "rgba(140,116,66,.55)"; g.lineWidth = 2; g.strokeRect(10, 10, 492, 492); g.lineWidth = 1; g.strokeRect(16, 16, 480, 480);
    return cv;
  }

  const M = {
    assoalho: mat("#ffffff", { map: texRep(texAssoalho(), 3, 3), roughness: 0.38 }),
    nogueira: mat("#6b4428", { roughness: 0.42 }), nogueiraEsc: mat("#3e2615", { roughness: 0.5 }),
    preto: mat("#141518", { roughness: 0.35, metalness: 0.6 }), grafite: mat("#24272c", { roughness: 0.5, metalness: 0.3 }),
    aluminio: mat("#b9bdc4", { roughness: 0.28, metalness: 0.9 }), latao: mat("#c9a35a", { roughness: 0.25, metalness: 1 }),
    couro: mat("#1c1d20", { roughness: 0.55 }), couroCaramelo: mat("#8a5530", { roughness: 0.5 }),
    tecido: mat("#3a3f47", { roughness: 0.95 }), parede: mat("#e9e6e0", { roughness: 0.9 }), paredeEsc: mat("#1b1f24", { roughness: 0.7 }),
    vidro: new THREE.MeshPhysicalMaterial({ color: lin("#c8e2f0"), transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0, reflectivity: 0.6 }),
    vidroMesa: new THREE.MeshPhysicalMaterial({ color: lin("#d9eef0"), transparent: true, opacity: 0.35, roughness: 0.05 }),
    branco: mat("#f4f4f2", { roughness: 0.4 }), ceramica: mat("#e9e4da", { roughness: 0.3 }),
    folha: mat("#2f6b3a", { roughness: 0.7, side: THREE.DoubleSide }), folha2: mat("#3f8a4b", { roughness: 0.7, side: THREE.DoubleSide }),
    terra: mat("#2b1d12"), led: new THREE.MeshBasicMaterial({ color: lin("#ffd69a") }), ledFrio: new THREE.MeshBasicMaterial({ color: lin("#dff1ff") }),
    tela: new THREE.MeshBasicMaterial({ color: "#05080a" }), anel: new THREE.MeshBasicMaterial({ color: lin("#d9a944"), transparent: true, opacity: 0.85 }),
  };

  const temRB = !!THREE.RoundedBoxGeometry;
  function geoCaixa(w, h, d, r) { return temRB && r ? new THREE.RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d); }
  function add(pai, geo, m, x, y, z, sombra) {
    const o = new THREE.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0);
    if (sombra !== false) { o.castShadow = true; o.receiveShadow = true; }
    pai.add(o); return o;
  }
  const caixa = (pai, w, h, d, m, x, y, z, r) => add(pai, geoCaixa(w, h, d, r), m, x, y, z);
  const cil = (pai, rt, rb, h, m, x, y, z, seg) => add(pai, new THREE.CylinderGeometry(rt, rb, h, seg || 20), m, x, y, z);
  const esf = (pai, r, m, x, y, z, sx, sy, sz) => { const o = add(pai, new THREE.SphereGeometry(r, 24, 18), m, x, y, z); o.scale.set(sx || 1, sy || 1, sz || 1); return o; };

  /* ---------- pessoa ---------- */
  const TERNOS = ["#1d2a44", "#2a2d33", "#3a3f47", "#14161a", "#4a3b2c", "#2f3b31"];
  const GRAVATAS = ["#7a1f2b", "#1f3d7a", "#b8892b", "#2b5d4a", "#5a2a6a", "#9a4a1a"];
  const PELES = ["#f1c9a5", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"];
  const CABELOS = ["#1b1410", "#3b2416", "#6b4423", "#a8824a", "#8a8a8a"];
  function visual(c) {
    const ap = (c && c.aparencia) || {}, r = rnd(hash((c && (c.id + c.apelido)) || "x"));
    const estilos = ["curto", "lateral", "curto", "topete", "longo", "coque", "careca"];
    const estilo = ap.estilo || estilos[Math.floor(r() * estilos.length)];
    const fem = estilo === "longo" || estilo === "coque";
    return {
      pele: ap.pele || PELES[Math.floor(r() * PELES.length)], cabelo: ap.cabelo || CABELOS[Math.floor(r() * CABELOS.length)], estilo, fem,
      terno: ap.terno || TERNOS[Math.floor(r() * TERNOS.length)], gravata: ap.camisa || GRAVATAS[Math.floor(r() * GRAVATAS.length)],
      camisa: fem ? "#f3efe8" : (r() < 0.75 ? "#f6f7f9" : "#cfe0f2"), oculos: ap.oculos != null ? ap.oculos : r() < 0.35,
      barba: !fem && (ap.barba != null ? ap.barba : r() < 0.3), corOculos: ap.corOculos, grisalho: !!ap.grisalho, rosto: ap.rosto || 1,
    };
  }

  function pessoa(v) {
    const g = new THREE.Group();
    const pele = mat(v.pele, { roughness: 0.72 }), cab = mat(v.cabelo, { roughness: 0.75 }), terno = mat(v.terno, { roughness: 0.82 });
    const camisa = mat(v.camisa, { roughness: 0.7 }), gravata = mat(v.gravata, { roughness: 0.45 }), calca = mat(v.terno, { roughness: 0.85 });
    const sapato = mat("#120c08", { roughness: 0.3, metalness: 0.1 });

    // quadril e pernas (sentado)
    caixa(g, 0.36, 0.17, 0.32, calca, 0, 0.57, -0.02, 0.07);
    [-1, 1].forEach((s) => {
      const coxa = new THREE.Group(); coxa.position.set(s * 0.1, 0.57, 0.02); coxa.rotation.x = -Math.PI / 2 + 0.06; g.add(coxa);
      cil(coxa, 0.078, 0.062, 0.45, calca, 0, -0.225, 0);
      const joelho = new THREE.Group(); joelho.position.y = -0.45; joelho.rotation.x = Math.PI / 2 - 0.06 + 0.12; coxa.add(joelho);
      esf(joelho, 0.062, calca, 0, 0, 0);
      cil(joelho, 0.058, 0.046, 0.46, calca, 0, -0.23, 0);
      caixa(joelho, 0.1, 0.075, 0.27, sapato, 0, -0.49, 0.06, 0.035);
    });

    // tronco (gira no quadril)
    const tronco = new THREE.Group(); tronco.position.set(0, 0.62, -0.03); g.add(tronco);
    const perfil = [[0, 0], [0.165, 0], [0.175, 0.08], [0.172, 0.2], [0.19, 0.33], [0.205, 0.42], [0.2, 0.47], [0.17, 0.515], [0.11, 0.545], [0.05, 0.56], [0, 0.565]].map(([x, y]) => new THREE.Vector2(x, y));
    const corpo = add(tronco, new THREE.LatheGeometry(perfil, 32), terno, 0, 0, 0); corpo.scale.z = 0.64;
    // camisa, gravata e lapelas
    const peito = new THREE.Group(); peito.position.set(0, 0.43, 0.126); peito.rotation.x = -0.18; tronco.add(peito);
    add(peito, new THREE.PlaneGeometry(0.1, 0.2), camisa, 0, 0.01, 0.002, false);
    if (!v.fem) { caixa(peito, 0.04, 0.19, 0.01, gravata, 0, -0.005, 0.007, 0.004); caixa(peito, 0.032, 0.028, 0.016, gravata, 0, 0.095, 0.009, 0.008); }
    [-1, 1].forEach((s) => { const l = caixa(peito, 0.03, 0.2, 0.01, terno, s * 0.062, 0.03, 0.006, 0.004); l.rotation.z = s * 0.3; });
    [0, -0.1].forEach((y) => esf(peito, 0.007, M.preto, 0, y - 0.12, 0.004));
    // ombros, pescoço, colarinho
    cil(tronco, 0.056, 0.058, 0.04, camisa, 0, 0.535, 0.005);
    cil(tronco, 0.048, 0.052, 0.1, pele, 0, 0.58, 0);

    // cabeça
    const cabeca = new THREE.Group(); cabeca.position.set(0, 0.71, 0.01); tronco.add(cabeca);
    esf(cabeca, 0.104, pele, 0, 0.01, 0, 0.9 * v.rosto, 1.08, 1.0);
    esf(cabeca, 0.085, pele, 0, -0.04, 0.004, 0.9 * v.rosto, 0.82, 0.9);
    esf(cabeca, 0.014, pele, 0, -0.012, 0.098, 0.8, 1.4, 1.1);                       // nariz
    [-1, 1].forEach((s) => esf(cabeca, 0.026, pele, s * 0.095, -0.002, -0.005, 0.38, 1, 0.7)); // orelhas
    const olhos = new THREE.Group(); cabeca.add(olhos);
    const branco = mat("#f7f5f2", { roughness: 0.2 }), iris = mat("#2a1c12", { roughness: 0.15 });
    [-1, 1].forEach((s) => { esf(olhos, 0.015, branco, s * 0.036, 0.018, 0.084); esf(olhos, 0.0085, iris, s * 0.036, 0.018, 0.097); });
    [-1, 1].forEach((s) => { const b = caixa(cabeca, 0.034, 0.007, 0.01, cab, s * 0.037, 0.043, 0.093); b.rotation.z = -s * 0.12; });
    caixa(cabeca, 0.034, 0.007, 0.008, mat("#9a5148", { roughness: 0.5 }), 0, -0.052, 0.088, 0.003); // boca
    // cabelo
    const topo = (thetaLen, rx) => { const o = add(cabeca, new THREE.SphereGeometry(0.111, 28, 16, 0, Math.PI * 2, 0, Math.PI * thetaLen), cab, 0, 0.015, -0.006); o.scale.set(0.93, 1.1, 1.04); o.rotation.x = rx; return o; };
    if (v.estilo !== "careca") topo(0.5, -0.3); else topo(0.22, -1.2).scale.multiplyScalar(0.99);
    if (v.estilo === "lateral") { const f = esf(cabeca, 0.05, cab, 0.03, 0.095, 0.03, 1.3, 0.32, 1.0); f.rotation.z = -0.25; }
    if (v.estilo === "topete") esf(cabeca, 0.055, cab, 0, 0.105, 0.03, 1.2, 0.38, 1.0);
    if (v.estilo === "longo") { caixa(cabeca, 0.2, 0.26, 0.07, cab, 0, -0.1, -0.07, 0.03); [-1, 1].forEach((s) => caixa(cabeca, 0.035, 0.2, 0.07, cab, s * 0.095, -0.07, 0.0, 0.015)); }
    if (v.estilo === "coque") esf(cabeca, 0.048, cab, 0, 0.08, -0.1);
    if (v.barba) {
      const b = add(cabeca, new THREE.SphereGeometry(0.092, 24, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.42), cab, 0, -0.04, 0.012); b.scale.set(0.95 * v.rosto, 0.95, 0.98);
      caixa(cabeca, 0.05, 0.012, 0.012, cab, 0, -0.037, 0.094, 0.005);                                           // bigode
      [-1, 1].forEach((s) => { const c = esf(cabeca, 0.03, cab, s * 0.072, -0.03, 0.05, 0.5, 1.3, 0.8); c.rotation.z = s * 0.2; }); // costeletas
    }
    if (v.grisalho) { const gm = mat("#9a948c", { roughness: 0.8 }); const r2 = rnd(hash(v.pele + v.cabelo));
      for (let i = 0; i < 26; i++) { const a = r2() * Math.PI * 2, h = r2() * 0.5; esf(cabeca, 0.008, gm, Math.sin(a) * 0.1 * (1 - h * 0.4), 0.06 + h * 0.06, Math.cos(a) * 0.1 * (1 - h * 0.4) - 0.01, 1.6, 0.5, 1.6); }
      if (v.barba) for (let i = 0; i < 14; i++) { const a = (r2() - 0.5) * 2.2; esf(cabeca, 0.006, gm, Math.sin(a) * 0.085, -0.075 - r2() * 0.02, Math.cos(a) * 0.08 + 0.01, 1.4, 1, 1); } }
    if (v.oculos) {
      const aro = mat(v.corOculos || "#121212", { roughness: 0.3, metalness: 0.5 });
      [-1, 1].forEach((s) => { const o = add(cabeca, new THREE.TorusGeometry(0.021, 0.0028, 8, 24), aro, s * 0.037, 0.018, 0.103, false); o.scale.y = 0.8; });
      caixa(cabeca, 0.026, 0.004, 0.004, aro, 0, 0.022, 0.106);
      [-1, 1].forEach((s) => caixa(cabeca, 0.004, 0.004, 0.1, aro, s * 0.058, 0.02, 0.055));
    }

    // braços
    const bracos = [-1, 1].map((s) => {
      const ombro = new THREE.Group(); ombro.position.set(s * 0.195, 0.45, 0); tronco.add(ombro);
      esf(ombro, 0.062, terno, 0, -0.005, 0, 1, 1, 0.95);
      cil(ombro, 0.058, 0.05, 0.3, terno, 0, -0.15, 0);
      const cotovelo = new THREE.Group(); cotovelo.position.y = -0.3; ombro.add(cotovelo);
      esf(cotovelo, 0.05, terno, 0, 0, 0);
      cil(cotovelo, 0.047, 0.04, 0.25, terno, 0, -0.125, 0);
      cil(cotovelo, 0.037, 0.037, 0.025, camisa, 0, -0.255, 0);
      const mao = new THREE.Group(); mao.position.y = -0.27; cotovelo.add(mao);
      esf(mao, 0.04, pele, 0, -0.035, 0.004, 0.85, 1.25, 0.48);
      const pol = cil(mao, 0.011, 0.01, 0.05, pele, -s * 0.03, -0.025, 0.012); pol.rotation.z = s * 0.6;
      return { ombro, cotovelo, mao, s };
    });
    g.userData = { tronco, cabeca, olhos, bracos, fase: Math.random() * 20, piscar: 2 + Math.random() * 3, olhar: 0, olharAlvo: 0, troca: 0 };
    return g;
  }

  // IK simples de dois ossos no plano do braço (ombro em coordenadas do grupo da pessoa)
  const BR_A = 0.3, BR_B = 0.31;
  const tmpV = new THREE.Vector3();
  function alcancar(p, braco, alvo) {
    braco.ombro.getWorldPosition(tmpV); p.worldToLocal(tmpV);
    const dx = alvo.x - tmpV.x, dy = alvo.y - tmpV.y, dz = alvo.z - tmpV.z;
    const lean = p.userData.tronco.rotation.x;
    const d = Math.min(Math.hypot(dy, dz, dx * 0.6), BR_A + BR_B - 0.005);
    const phi = Math.atan2(dz, -dy);
    const a = Math.acos(Math.min(1, Math.max(-1, (BR_A * BR_A + d * d - BR_B * BR_B) / (2 * BR_A * d))));
    const dobra = Math.PI - Math.acos(Math.min(1, Math.max(-1, (BR_A * BR_A + BR_B * BR_B - d * d) / (2 * BR_A * BR_B))));
    braco.ombro.rotation.x = -(phi - a) - lean;
    braco.ombro.rotation.z = Math.atan2(dx, Math.hypot(dy, dz)) * 0.9;
    braco.cotovelo.rotation.x = -dobra;
    braco.mao.rotation.x = 0.25;
  }

  /* ---------- cadeira e mesa ---------- */
  function cadeira() {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, p = caixa(g, 0.05, 0.035, 0.32, M.aluminio, Math.sin(a) * 0.15, 0.07, Math.cos(a) * 0.15, 0.012);
      p.rotation.y = a; esf(g, 0.028, M.preto, Math.sin(a) * 0.3, 0.03, Math.cos(a) * 0.3);
    }
    cil(g, 0.035, 0.035, 0.34, M.aluminio, 0, 0.26, 0);
    caixa(g, 0.54, 0.1, 0.52, M.couro, 0, 0.47, -0.02, 0.045);
    const enc = caixa(g, 0.5, 0.66, 0.09, M.couro, 0, 0.88, -0.29, 0.045); enc.rotation.x = -0.1;
    caixa(g, 0.3, 0.15, 0.08, M.couro, 0, 1.3, -0.34, 0.04).rotation.x = -0.15;
    [-1, 1].forEach((s) => { caixa(g, 0.03, 0.2, 0.03, M.aluminio, s * 0.29, 0.6, -0.05); caixa(g, 0.07, 0.035, 0.3, M.couro, s * 0.29, 0.71, -0.02, 0.016); });
    return g;
  }

  function mesa(conta, dono) {
    const g = new THREE.Group();
    caixa(g, 1.9, 0.05, 0.9, M.nogueira, 0, 0.745, 0.62, 0.02);
    [-1, 1].forEach((s) => caixa(g, 0.05, 0.72, 0.86, M.nogueira, s * 0.92, 0.36, 0.62, 0.015));
    caixa(g, 1.8, 0.42, 0.025, M.grafite, 0, 0.42, 1.03, 0.01);
    caixa(g, 1.84, 0.012, 0.012, M.latao, 0, 0.72, 1.06);
    // monitores (3, em arco), viradas para o trader
    const telas = [];
    const bracoMon = cil(g, 0.022, 0.022, 0.36, M.aluminio, 0, 0.94, 0.9); bracoMon.castShadow = true;
    caixa(g, 0.24, 0.015, 0.16, M.aluminio, 0, 0.775, 0.9, 0.006);
    [[-0.63, 0.78, 0.42], [0, 0.88, 0], [0.63, 0.78, -0.42]].forEach(([x, z, ry], i) => {
      const m = new THREE.Group(); m.position.set(x, 1.02, z); m.rotation.y = Math.PI + ry; g.add(m);
      caixa(m, 0.64, 0.38, 0.028, M.preto, 0, 0, 0, 0.008);
      caixa(m, 0.2, 0.14, 0.03, M.grafite, 0, 0, -0.025, 0.01);
      const t = tela(640, 380);
      const s = add(m, new THREE.PlaneGeometry(0.615, 0.355), new THREE.MeshBasicMaterial({ map: t.tex, toneMapped: false }), 0, 0, 0.0145, false);
      s.castShadow = false; telas.push(t);
    });
    caixa(g, 1.1, 0.012, 0.035, M.aluminio, 0, 1.0, 0.92);
    // teclado, mouse, caneca, celular, planta
    caixa(g, 0.44, 0.018, 0.14, M.grafite, 0, 0.777, 0.4, 0.006);
    caixa(g, 0.42, 0.004, 0.12, mat("#3b3f46", { roughness: 0.6 }), 0, 0.788, 0.4);
    caixa(g, 0.065, 0.03, 0.105, M.grafite, 0.34, 0.785, 0.42, 0.028);
    caixa(g, 0.26, 0.004, 0.22, M.couro, 0.34, 0.771, 0.42, 0.002);
    cil(g, 0.042, 0.038, 0.1, M.ceramica, -0.6, 0.82, 0.42); add(g, new THREE.TorusGeometry(0.025, 0.007, 8, 16), M.ceramica, -0.645, 0.82, 0.42).rotation.y = Math.PI / 2;
    caixa(g, 0.08, 0.008, 0.16, M.preto, -0.42, 0.775, 0.5, 0.004);
    cil(g, 0.05, 0.04, 0.09, M.ceramica, 0.78, 0.815, 0.85); esf(g, 0.07, M.folha2, 0.78, 0.9, 0.85, 1, 0.7, 1);
    // placa de latão com o apelido, virada para fora
    const placaT = tela(512, 96);
    const placa = new THREE.Group(); placa.position.set(-0.45, 0.8, 1.02); placa.rotation.x = -0.35; g.add(placa);
    caixa(placa, 0.42, 0.08, 0.018, M.nogueiraEsc, 0, 0, -0.012, 0.006);
    add(placa, new THREE.PlaneGeometry(0.4, 0.075), mat("#ffffff", { map: placaT.tex, roughness: 0.25, metalness: 0.7 }), 0, 0, 0.0, false);
    const cad = cadeira(); g.add(cad);
    // rótulo flutuante
    const rot = tela(512, 150);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: rot.tex, depthWrite: false, toneMapped: false, transparent: true }));
    spr.scale.set(1.0, 0.29, 1); spr.position.set(0, 1.78, 0.3); spr.renderOrder = 5; g.add(spr);
    const anel = add(g, new THREE.RingGeometry(1.15, 1.22, 64), M.anel, 0, 0.012, 0.4, false); anel.rotation.x = -Math.PI / 2; anel.visible = false;
    const alvo = add(g, new THREE.BoxGeometry(2, 2, 1.8), new THREE.MeshBasicMaterial({ visible: false }), 0, 1, 0.45, false);
    let boneco = null;
    if (dono) { boneco = pessoa(visual({ id: "dono", apelido: api.DONO.nome, aparencia: api.DONO.aparencia })); g.add(boneco); }
    else if (conta) { boneco = pessoa(visual(conta)); g.add(boneco); }
    g.userData = { conta, telas, placaT, rot, spr, cad, boneco, anel, alvo, dono: !!dono };
    return g;
  }

  /* ---------- desenho das telas (só dados reais) ---------- */
  const COR = { up: "#3cc58a", down: "#ef6b57", txt: "#e4ece7", sub: "#8fa29a", bg: "#0b1210", grade: "#1a2622", ouro: "#d9a944" };
  const fmt = (v, d = 2) => (v == null || isNaN(v) ? "–" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d }));
  const corV = (v) => (v > 0 ? COR.up : v < 0 ? COR.down : COR.sub);
  function fundo(ctx, cv, titulo) {
    ctx.fillStyle = COR.bg; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#101b17"; ctx.fillRect(0, 0, cv.width, 40);
    ctx.fillStyle = COR.sub; ctx.font = `600 20px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(titulo, 16, 27);
  }
  function protecao(t, txt) {
    const { ctx, cv } = t; ctx.fillStyle = "#06090b"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#16312a"; ctx.font = `800 64px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText("TGN", cv.width / 2, cv.height / 2 + 10);
    ctx.fillStyle = "#3c5a51"; ctx.font = `600 22px ${FONTE}`; ctx.fillText(txt, cv.width / 2, cv.height / 2 + 50);
    t.tex.needsUpdate = true;
  }
  function telaCurva(t, c) {
    const { ctx, cv } = t; fundo(ctx, cv, "Curva de saldo");
    const ys = (c.curva || []).map((p) => +p[1]);
    if (ys.length < 2) { ctx.fillStyle = COR.sub; ctx.font = `500 22px ${FONTE}`; ctx.fillText("Aguardando histórico", 16, 90); t.tex.needsUpdate = true; return; }
    const min = Math.min(...ys), max = Math.max(...ys), x0 = 16, x1 = cv.width - 90, y0 = 60, y1 = cv.height - 36;
    ctx.strokeStyle = COR.grade; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = y0 + (i / 4) * (y1 - y0); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); }
    const P = ys.map((y, i) => [x0 + (i / (ys.length - 1)) * (x1 - x0), y1 - ((y - min) / (max - min || 1)) * (y1 - y0)]);
    const cor = ys[ys.length - 1] >= ys[0] ? COR.up : COR.down;
    const grd = ctx.createLinearGradient(0, y0, 0, y1); grd.addColorStop(0, cor + "55"); grd.addColorStop(1, cor + "00");
    ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.fillStyle = grd; ctx.fill();
    ctx.beginPath(); P.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = COR.sub; ctx.font = `500 17px ${FONTE}`; ctx.textAlign = "left";
    ctx.fillText(fmt(max, 0), x1 + 8, y0 + 6); ctx.fillText(fmt(min, 0), x1 + 8, y1 + 4);
    ctx.fillText(`${(c.curva[0] || [])[0] || ""}  →  ${(c.curva[c.curva.length - 1] || [])[0] || ""}`, x0, cv.height - 10);
    t.tex.needsUpdate = true;
  }
  function telaConta(t, c) {
    const { ctx, cv } = t, d = api.deriv(c), e = api.estado(c);
    fundo(ctx, cv, `${(c.tipo || "").toUpperCase()} · ${c.corretora || ""}`.slice(0, 46));
    ctx.fillStyle = COR.txt; ctx.font = `750 40px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(c.apelido, 18, 86);
    ctx.fillStyle = e === "operando" ? COR.up : COR.ouro; ctx.font = `600 18px ${FONTE}`; ctx.fillText(api.ESTADO_TXT[e].toUpperCase(), 18, 112);
    const linha = (rot, val, y, cor) => { ctx.fillStyle = COR.sub; ctx.font = `500 21px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(rot, 18, y); ctx.fillStyle = cor || COR.txt; ctx.font = `700 25px ${FONTE}`; ctx.textAlign = "right"; ctx.fillText(val, cv.width - 18, y); };
    linha("Saldo", `${fmt(c.saldo)} ${c.moeda || ""}`, 152);
    linha("Patrimônio", `${fmt(c.patrimonio)} ${c.moeda || ""}`, 186);
    linha("Hoje", `${api.sinal(c.lucro_hoje)} ${c.moeda || ""}`, 220, corV(c.lucro_hoje));
    linha("Mês", d.mesPct == null ? "–" : `${api.sinal(d.mesPct, 1)}%`, 254, corV(d.mesPct));
    linha("Em aberto", c.posicoes ? `${api.sinal(c.lucro_aberto)} (${c.posicoes})` : "sem posição", 288, corV(c.lucro_aberto));
    if (c.simbolos) { ctx.fillStyle = COR.ouro; ctx.font = `600 19px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(c.simbolos.slice(0, 44), 18, 330); }
    ctx.fillStyle = COR.sub; ctx.font = `500 16px ${FONTE}`; ctx.textAlign = "right";
    ctx.fillText(c.atualizado_em ? "atualizado " + new Date(c.atualizado_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "", cv.width - 18, 364);
    t.tex.needsUpdate = true;
  }
  function telaPeriodos(t, c) {
    const { ctx, cv } = t, d = api.deriv(c); fundo(ctx, cv, "Resultado por período");
    const itens = [["Hoje", c.lucro_hoje], ["Semana", c.lucro_semana], ["Mês", c.lucro_mes], ["Total", c.lucro_total]];
    const max = Math.max(1, ...itens.map((i) => Math.abs(i[1] || 0))), mid = 300, esc = 250;
    itens.forEach(([n, v], i) => {
      const y = 70 + i * 52; ctx.fillStyle = COR.sub; ctx.font = `500 20px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(n, 16, y + 20);
      ctx.fillStyle = COR.grade; ctx.fillRect(100, y + 2, cv.width - 116, 28);
      const w = ((v || 0) / max) * (esc - 20);
      ctx.fillStyle = corV(v); ctx.fillRect(v >= 0 ? mid : mid + w, y + 6, Math.abs(w), 20);
      ctx.fillStyle = COR.txt; ctx.font = `700 19px ${FONTE}`; ctx.textAlign = v >= 0 ? "right" : "left"; ctx.fillText(api.sinal(v), v >= 0 ? mid - 8 : mid + 8, y + 23);
    });
    ctx.fillStyle = COR.sub; ctx.font = `500 19px ${FONTE}`; ctx.textAlign = "left";
    ctx.fillText(`Acerto ${d.acerto == null ? "–" : fmt(d.acerto, 0) + "%"} de ${c.trades ?? "–"} trades`, 16, 300);
    ctx.fillText(`Queda máxima ${c.drawdown_max_pct == null ? "–" : fmt(c.drawdown_max_pct, 1) + "%"}`, 16, 330);
    ctx.fillText(`Desde o início ${d.totalPct == null ? "–" : api.sinal(d.totalPct, 1) + "%"}`, 16, 360);
    t.tex.needsUpdate = true;
  }
  function desenharPlaca(u, c) {
    const { ctx, cv } = u.placaT;
    const grd = ctx.createLinearGradient(0, 0, 0, cv.height); grd.addColorStop(0, "#e9cf8f"); grd.addColorStop(0.5, "#c9a35a"); grd.addColorStop(1, "#a9853e");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#2a1d0a"; ctx.font = `700 46px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText(c ? c.apelido : "Mesa vaga", cv.width / 2, 64);
    u.placaT.tex.needsUpdate = true;
  }
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function desenharRotuloDono(u) {
    const { ctx, cv } = u.rot, t = api.totais(api.dados().contas); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "rgba(26,21,9,.88)"; rr(ctx, 6, 6, cv.width - 12, cv.height - 12, 26); ctx.fill();
    ctx.strokeStyle = "rgba(217,169,68,.95)"; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = COR.ouro; ctx.font = `750 42px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(`${api.DONO.nome} · ${api.DONO.cargo}`, 30, 72);
    ctx.fillStyle = corV(t.luc); ctx.font = `700 32px ${FONTE}`; ctx.fillText(`${fmtUSs(t.luc)} · ${fmtP(t.pct)}`, 30, 120);
    u.rot.tex.needsUpdate = true;
  }
  function desenharRotulo(u, c) {
    const { ctx, cv } = u.rot; ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "rgba(12,18,16,.82)"; rr(ctx, 6, 6, cv.width - 12, cv.height - 12, 26); ctx.fill();
    ctx.strokeStyle = "rgba(217,169,68,.7)"; ctx.lineWidth = 3; ctx.stroke();
    if (!c) { ctx.fillStyle = "#e4ece7"; ctx.font = `700 44px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText("Mesa vaga", cv.width / 2, 90); u.rot.tex.needsUpdate = true; return; }
    const e = api.estado(c), d = api.deriv(c);
    ctx.fillStyle = e === "operando" ? COR.up : e === "online" ? COR.ouro : "#7b8783"; ctx.beginPath(); ctx.arc(42, 58, 12, 0, 7); ctx.fill();
    ctx.fillStyle = "#f2f5f3"; ctx.font = `750 42px ${FONTE}`; ctx.textAlign = "left";
    let n = c.apelido; while (ctx.measureText(n).width > cv.width - 90 && n.length > 3) n = n.slice(0, -2) + "…"; ctx.fillText(n, 66, 72);
    const pp = api.periodo(c).pct, f = api.filtro().mes;
    ctx.fillStyle = corV(pp); ctx.font = `700 34px ${FONTE}`; ctx.fillText(pp == null ? "" : `${api.sinal(pp, 2)}% ${f === "tudo" ? "no total" : api.nomeMes(f, true)}`, 30, 120);
    u.rot.tex.needsUpdate = true;
  }

  // telas da mesa do dono: somas de todas as contas em US$
  function curvaTotal() {
    const cs = api.dados().contas.filter((c) => api.fator(c) != null && (c.curva || []).length);
    const datas = [...new Set(cs.flatMap((c) => c.curva.map((q) => q[0])))].sort();
    const ult = cs.map(() => null);
    return datas.map((d) => { let soma = 0; cs.forEach((c, i) => { const q = c.curva.find((x) => x[0] === d); if (q) ult[i] = api.usd(c, +q[1]); soma += ult[i] || 0; }); return [d, soma]; });
  }
  function telasDono(u) {
    const t = api.totais(api.dados().contas);
    telaCurva(u.telas[0], { curva: curvaTotal() });
    let { ctx, cv } = u.telas[1]; fundo(ctx, cv, "Todas as contas · em US$");
    ctx.fillStyle = COR.txt; ctx.font = `750 34px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(api.DONO.nome, 18, 82);
    const linha = (rot, val, y, cor) => { ctx.fillStyle = COR.sub; ctx.font = `500 21px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(rot, 18, y); ctx.fillStyle = cor || COR.txt; ctx.font = `700 25px ${FONTE}`; ctx.textAlign = "right"; ctx.fillText(val, cv.width - 18, y); };
    linha("Patrimônio", fmtUS(t.patrimonio, 2), 124);
    linha("Saldo", fmtUS(t.saldo, 2), 158);
    linha("Resultado " + api.nomePeriodo(), fmtUSs(t.luc, 2), 192, corV(t.luc));
    linha("Resultado em %", fmtP(t.pct), 226, corV(t.pct));
    linha("Hoje", fmtUSs(t.hoje, 2), 260, corV(t.hoje));
    linha("Saques " + api.nomePeriodo(), fmtUS(t.saq, 2), 294);
    linha("Em aberto", `${fmtUSs(t.aberto, 2)} (${t.posicoes})`, 328, corV(t.aberto));
    u.telas[1].tex.needsUpdate = true;
    ({ ctx, cv } = u.telas[2]); fundo(ctx, cv, "Robôs · " + api.nomePeriodo());
    const cs = api.dados().contas, ps = cs.map((c) => api.periodo(c).pct), mx = Math.max(0.01, ...ps.map((v) => Math.abs(v || 0)));
    cs.slice(0, 6).forEach((c, i) => {
      const y = 78 + i * 48, v = ps[i]; ctx.fillStyle = COR.txt; ctx.font = `600 20px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(c.apelido.slice(0, 16), 16, y + 18);
      ctx.fillStyle = COR.grade; ctx.fillRect(200, y, 300, 26);
      ctx.fillStyle = corV(v); ctx.fillRect(200, y + 4, Math.abs(v || 0) / mx * 300, 18);
      ctx.fillStyle = COR.txt; ctx.font = `700 20px ${FONTE}`; ctx.textAlign = "right"; ctx.fillText(fmtP(v), cv.width - 14, y + 19);
    });
    u.telas[2].tex.needsUpdate = true;
  }
  let TD = null;
  function desenharTelaoDono() {
    const { ctx, cv } = TD, cs = api.dados().contas, t = api.totais(cs);
    ctx.fillStyle = "#070b0a"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = COR.ouro; ctx.font = `750 44px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(`SALA DO ${api.DONO.nome.toUpperCase()}`, 40, 64);
    ctx.fillStyle = COR.sub; ctx.font = `500 26px ${FONTE}`; ctx.textAlign = "right"; ctx.fillText("resultado " + api.nomePeriodo(), cv.width - 40, 64);
    const bloco = (x, rot, val, cor, sub) => { ctx.textAlign = "left"; ctx.fillStyle = COR.sub; ctx.font = `600 24px ${FONTE}`; ctx.fillText(rot, x, 120); ctx.fillStyle = cor || COR.txt; ctx.font = `800 46px ${FONTE}`; ctx.fillText(val, x, 172); if (sub) { ctx.fillStyle = COR.sub; ctx.font = `500 22px ${FONTE}`; ctx.fillText(sub, x, 206); } };
    bloco(40, "Patrimônio", fmtUS(t.patrimonio), COR.txt, "saldo " + fmtUS(t.saldo));
    bloco(360, "Resultado", fmtUSs(t.luc), corV(t.luc), fmtP(t.pct));
    bloco(680, "Hoje", fmtUSs(t.hoje), corV(t.hoje), "em aberto " + fmtUSs(t.aberto));
    bloco(970, "Saques", fmtUS(t.saq), COR.txt, "total " + fmtUS(t.saqTotal));
    ctx.strokeStyle = "#22302b"; ctx.beginPath(); ctx.moveTo(40, 236); ctx.lineTo(cv.width - 40, 236); ctx.stroke();
    barrasMeses(ctx, cv, cs, 40, 280, cv.width - 40, cv.height - 56);
    TD.tex.needsUpdate = true;
  }

  function aplicarEstado(m) {
    if (m.userData.dono) { const u = m.userData; desenharPlaca(u, { apelido: api.DONO.nome }); desenharRotuloDono(u); telasDono(u); return; }
    const u = m.userData, c = u.conta, e = c ? api.estado(c) : "vaga";
    desenharPlaca(u, c); desenharRotulo(u, c);
    if (!c) u.telas.forEach((t) => protecao(t, "Mesa vaga · conecte sua conta"));
    else if (e === "offline") u.telas.forEach((t) => protecao(t, "Desconectado"));
    else { telaCurva(u.telas[0], c); telaConta(u.telas[1], c); telaPeriodos(u.telas[2], c); }
    if (u.boneco) u.boneco.visible = e !== "offline";
    u.cad.rotation.y = e === "offline" || e === "vaga" ? 0.6 : 0;
    u.cad.position.set(e === "offline" || e === "vaga" ? 0.15 : 0, 0, e === "offline" || e === "vaga" ? -0.25 : 0);
  }

  /* ---------- telão ---------- */
  const casas = (v, d) => (d != null ? d : Math.abs(v) < 1000 ? 2 : 0);
  const fmtUS = (v, d) => (v == null ? "–" : "US$ " + fmt(v, casas(v, d)));
  const fmtUSs = (v, d) => (v == null ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + "US$ " + fmt(Math.abs(v), casas(v, d)));
  const fmtP = (v) => (v == null ? "–" : api.sinal(v, 2) + "%");
  const CORES3 = ["#3cc58a", "#d9a944", "#6aa8ff", "#ef6b57", "#c77dff", "#4dd6d6"];
  function barrasMeses(ctx, cv, contas, x0, y0, x1, y1) {
    const ks = [...new Set(contas.flatMap((c) => api.mesesDe(c).map((m) => m.mes)))].sort().slice(-6);
    if (!ks.length) { ctx.fillStyle = COR.sub; ctx.font = `500 30px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText("Sem histórico ainda", x0, y0 + 40); return; }
    const val = (c, k) => { const m = api.mesesDe(c).find((x) => x.mes === k); return m ? api.usd(c, m.luc) || 0 : 0; };
    const vs = ks.flatMap((k) => contas.map((c) => val(c, k))), top = Math.max(0, ...vs), mn = Math.min(0, ...vs), e = (y1 - y0) / ((top - mn) || 1), z = y0 + top * e;
    const gw = (x1 - x0) / ks.length, bw = Math.min(46, (gw - 20) / Math.max(1, contas.length));
    ctx.strokeStyle = "#22302b"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, z); ctx.lineTo(x1, z); ctx.stroke();
    ks.forEach((k, i) => {
      const sel = k === api.filtro().mes;
      if (sel) { ctx.fillStyle = "rgba(217,169,68,.12)"; ctx.fillRect(x0 + i * gw + 4, y0 - 10, gw - 8, y1 - y0 + 50); }
      contas.forEach((c, j) => { const v = val(c, k), h = Math.abs(v) * e, x = x0 + i * gw + (gw - bw * contas.length) / 2 + j * bw;
        ctx.fillStyle = CORES3[api.dados().contas.indexOf(c) % CORES3.length]; ctx.fillRect(x, v >= 0 ? z - h : z, bw - 6, Math.max(2, h)); });
      ctx.fillStyle = sel ? COR.ouro : COR.sub; ctx.font = `600 24px ${FONTE}`; ctx.textAlign = "center"; ctx.fillText(api.nomeMes(k, true), x0 + i * gw + gw / 2, y1 + 34);
    });
  }
  function desenharTelao(T) {
    const contas = api.dados().contas, exemplo = api.dados().modo === "exemplo", t = api.totais(contas);
    // centro: todas as mesas e o total do período
    let { ctx, cv } = T.centro;
    ctx.fillStyle = "#070b0a"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = COR.ouro; ctx.font = `750 46px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(("MESAS · " + api.nomePeriodo()).toUpperCase() + (exemplo ? " · EXEMPLO" : ""), 40, 70);
    const C = [["Resultado", 610], ["%", 745], ["Hoje", 905], ["Saques", 1065], ["Patrimônio", 1250]];
    ctx.fillStyle = COR.sub; ctx.font = `600 24px ${FONTE}`; ctx.textAlign = "right"; C.forEach(([n, x]) => ctx.fillText(n, x, 118));
    ctx.textAlign = "left"; ctx.fillText("em US$", 40, 118);
    const linha = (y, nome, cor, vals, forte) => {
      ctx.fillStyle = forte ? "#1a1509" : "#0f1a17"; ctx.fillRect(24, y - 44, cv.width - 48, 62);
      if (cor) { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(52, y - 13, 10, 0, 7); ctx.fill(); }
      ctx.fillStyle = forte ? COR.ouro : COR.txt; ctx.font = `${forte ? 800 : 700} 36px ${FONTE}`; ctx.textAlign = "left";
      let n = nome; while (ctx.measureText(n).width > 330 && n.length > 3) n = n.slice(0, -2) + "…"; ctx.fillText(n, cor ? 74 : 40, y);
      vals.forEach(([txt, c], i) => { ctx.fillStyle = c || COR.txt; ctx.font = `${forte ? 800 : 700} ${i === 4 ? 26 : 29}px ${FONTE}`; ctx.textAlign = "right"; ctx.fillText(txt, C[i][1], y); });
    };
    const max = Math.min(contas.length, 6), alt = Math.min(76, 440 / Math.max(1, max));
    contas.slice(0, max).forEach((c, i) => {
      const p = api.periodo(c), e = api.estado(c), l = api.usd(c, p.luc);
      linha(170 + i * alt, c.apelido, e === "operando" ? COR.up : e === "online" ? COR.ouro : "#55605c",
        [[fmtUSs(l), corV(l)], [fmtP(p.pct), corV(p.pct)], [fmtUSs(api.usd(c, c.lucro_hoje)), corV(c.lucro_hoje)], [fmtUS(api.usd(c, p.saq)), COR.txt], [fmtUS(api.usd(c, c.patrimonio)), COR.sub]]);
    });
    if (!contas.length) { ctx.fillStyle = COR.sub; ctx.font = `600 40px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText("Aguardando as primeiras contas", 40, 220); }
    else linha(170 + max * alt + 18, "TOTAL", null, [[fmtUSs(t.luc), corV(t.luc)], [fmtP(t.pct), corV(t.pct)], [fmtUSs(t.hoje), corV(t.hoje)], [fmtUS(t.saq), COR.txt], [fmtUS(t.patrimonio), COR.ouro]], true);
    T.centro.tex.needsUpdate = true;
    // esquerda: andamento mês a mês de cada robô
    ({ ctx, cv } = T.esq);
    ctx.fillStyle = "#070b0a"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = COR.ouro; ctx.font = `700 38px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText("ANDAMENTO MÊS A MÊS (US$)", 36, 62);
    contas.forEach((c, k) => { ctx.fillStyle = CORES3[k % CORES3.length]; ctx.font = `600 22px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(`● ${c.apelido}`, 36 + (k % 3) * 280, 100 + Math.floor(k / 3) * 28); });
    barrasMeses(ctx, cv, contas, 36, 160 + Math.floor((contas.length - 1) / 3) * 28, cv.width - 36, cv.height - 60);
    T.esq.tex.needsUpdate = true;
    desenharRelogios(T);
    if (TD) desenharTelaoDono();
  }
  function desenharRelogios(T) {
    const { ctx, cv } = T.dir; ctx.fillStyle = "#070b0a"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = COR.ouro; ctx.font = `700 40px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText("MERCADOS AGORA", 36, 64);
    const agora = new Date();
    const praças = [["São Paulo", "America/Sao_Paulo", 10, 17], ["Londres", "Europe/London", 8, 16.5], ["Nova York", "America/New_York", 8, 17], ["Tóquio", "Asia/Tokyo", 9, 15]];
    praças.forEach(([n, tz, a, f], i) => {
      const y = 140 + i * 92;
      const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(agora);
      const h = +p.find((x) => x.type === "hour").value % 24, mi = +p.find((x) => x.type === "minute").value, wd = p.find((x) => x.type === "weekday").value;
      const aberto = !["Sat", "Sun"].includes(wd) && h + mi / 60 >= a && h + mi / 60 < f;
      ctx.fillStyle = COR.txt; ctx.font = `600 34px ${FONTE}`; ctx.textAlign = "left"; ctx.fillText(n, 36, y);
      ctx.font = `700 48px ${FONTE}`; ctx.textAlign = "right"; ctx.fillText(`${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`, cv.width - 200, y + 4);
      ctx.fillStyle = aberto ? COR.up : "#55605c"; ctx.font = `700 24px ${FONTE}`; ctx.fillText(aberto ? "ABERTA" : "FECHADA", cv.width - 36, y);
    });
    T.dir.tex.needsUpdate = true;
  }

  /* ---------- sala ---------- */
  let sala = null, mesas = [], T = null, limites = { x: 8, z: 8 }, camBase = null, alvoBase = null;
  const H = 3.4;

  function sofa(pai, x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; pai.add(g);
    caixa(g, 2.2, 0.22, 0.9, M.couroCaramelo, 0, 0.2, 0, 0.06);
    [-0.53, 0.53].forEach((sx) => caixa(g, 1.04, 0.16, 0.78, M.couroCaramelo, sx, 0.38, 0.04, 0.07));
    caixa(g, 2.2, 0.5, 0.2, M.couroCaramelo, 0, 0.55, -0.36, 0.08);
    [-1, 1].forEach((s) => caixa(g, 0.18, 0.42, 0.9, M.couroCaramelo, s * 1.1, 0.42, 0, 0.07));
    [-0.9, 0.9].forEach((sx) => [-0.35, 0.35].forEach((sz) => cil(g, 0.02, 0.015, 0.1, M.latao, sx, 0.05, sz)));
    caixa(g, 0.42, 0.36, 0.12, mat("#c9b99a", { roughness: 0.9 }), -0.75, 0.6, -0.22, 0.05).rotation.z = 0.1;
    return g;
  }
  function plantaGrande(pai, x, z, esc) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(esc || 1); pai.add(g);
    cil(g, 0.24, 0.18, 0.5, M.ceramica, 0, 0.25, 0); cil(g, 0.22, 0.22, 0.02, M.terra, 0, 0.49, 0);
    cil(g, 0.018, 0.025, 1.1, M.nogueiraEsc, 0, 1.0, 0);
    const r = rnd(hash(x + "," + z));
    for (let i = 0; i < 26; i++) {
      const f = add(g, new THREE.CircleGeometry(0.11, 10), r() < 0.5 ? M.folha : M.folha2, (r() - 0.5) * 0.5, 0.9 + r() * 0.85, (r() - 0.5) * 0.5);
      f.scale.y = 1.5; f.rotation.set(r() * 3, r() * 6, r() * 3);
    }
  }
  function estante(pai, x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; pai.add(g);
    caixa(g, 1.6, 2.4, 0.04, M.nogueiraEsc, 0, 1.2, -0.17);
    [-0.78, 0.78].forEach((sx) => caixa(g, 0.04, 2.4, 0.36, M.nogueiraEsc, sx, 1.2, 0));
    const r = rnd(11), cores = ["#1c2a3a", "#6b2a2a", "#2d4a3a", "#c9b99a", "#3a2f22", "#14161a"];
    [0.02, 0.6, 1.2, 1.8, 2.38].forEach((y, k) => {
      caixa(g, 1.52, 0.03, 0.34, M.nogueiraEsc, 0, y, 0);
      if (k === 4) return;
      let bx = -0.7;
      while (bx < 0.62) {
        if (r() < 0.12) { esf(g, 0.07, M.latao, bx + 0.08, y + 0.09, 0); bx += 0.22; continue; }
        const w = 0.03 + r() * 0.03, h = 0.3 + r() * 0.16; caixa(g, w, h, 0.22, mat(cores[Math.floor(r() * cores.length)], { roughness: 0.8 }), bx, y + h / 2 + 0.015, 0.02); bx += w + 0.004;
      }
    });
  }
  function pendente(pai, x, z, comp, y0) {
    const b = y0 || 0;
    caixa(pai, comp, 0.05, 0.12, M.preto, x, b + H - 0.75, z, 0.015);
    add(pai, new THREE.BoxGeometry(comp - 0.06, 0.006, 0.08), M.led, x, b + H - 0.778, z, false);
    if (!y0) [-1, 1].forEach((s) => add(pai, new THREE.CylinderGeometry(0.003, 0.003, 0.72, 4), M.preto, x + s * (comp / 2 - 0.1), H - 0.37, z, false));
  }

  function montarSala() {
    if (sala) { scene.remove(sala); sala.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    sala = new THREE.Group(); scene.add(sala);
    const contas = api.dados().contas;
    const n = contas.length + 1, cols = n <= 2 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols);
    const dx = 3.0, dz = 3.4, areaW = cols * dx, lounge = 3.6;
    const W = areaW + 2.2 + lounge, D = rows * dz + 3.6;
    const xMesas = -W / 2 + 1.4 + areaW / 2;            // centro do bloco de mesas
    const zFundo = -D / 2;
    limites = { x: W / 2, z: D / 2 };

    // piso, tapete e rodapé
    const piso = add(sala, new THREE.PlaneGeometry(W, D), M.assoalho, 0, 0, 0); piso.rotation.x = -Math.PI / 2; piso.castShadow = false;
    M.assoalho.map.repeat.set(W / 1.8, D / 1.8);
    const tap = add(sala, new THREE.PlaneGeometry(areaW + 0.6, rows * dz + 0.4), mat("#ffffff", { map: texRep(texTapete(), 1, 1), roughness: 0.95 }), xMesas, 0.004, zFundo + 1.9 + (rows * dz) / 2); tap.rotation.x = -Math.PI / 2; tap.castShadow = false;

    // parede do fundo: ripado de nogueira + telão
    caixa(sala, W, H, 0.1, M.paredeEsc, 0, H / 2, zFundo - 0.05);
    const nR = Math.floor(W / 0.11), rip = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, H - 0.1, 0.05), M.nogueira, nR);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < nR; i++) { mtx.makeTranslation(-W / 2 + 0.06 + i * 0.11, H / 2, zFundo + 0.03); rip.setMatrixAt(i, mtx); }
    rip.receiveShadow = true; sala.add(rip);
    add(sala, new THREE.BoxGeometry(W, 0.02, 0.02), M.led, 0, 0.06, zFundo + 0.08, false);
    add(sala, new THREE.BoxGeometry(W, 0.02, 0.02), M.led, 0, H - 0.04, zFundo + 0.08, false);
    const tw = Math.min(areaW + 1.6, 9.6), tx = xMesas; telaoX = tx;
    caixa(sala, tw + 0.2, 2.0, 0.08, M.preto, tx, 2.15, zFundo + 0.12);
    T = { esq: tela(900, 680), centro: tela(1280, 680), dir: tela(900, 680) };
    const wC = tw * 0.42, wL = (tw - wC - 0.08) / 2;
    [[T.esq, tx - wC / 2 - 0.04 - wL / 2, wL], [T.centro, tx, wC], [T.dir, tx + wC / 2 + 0.04 + wL / 2, wL]].forEach(([t, x, w]) => {
      add(sala, new THREE.PlaneGeometry(w, 1.86), new THREE.MeshBasicMaterial({ map: t.tex, toneMapped: false }), x, 2.15, zFundo + 0.165, false);
    });
    desenharTelao(T);

    // parede de vidro com a cidade (esquerda)
    const xV = -W / 2;
    caixa(sala, 0.12, 0.14, D, M.preto, xV, 0.07, 0);
    caixa(sala, 0.12, 0.14, D, M.preto, xV, H - 0.07, 0);
    for (let z = -D / 2; z <= D / 2 + 0.01; z += D / Math.max(3, Math.round(D / 1.6))) caixa(sala, 0.1, H, 0.07, M.preto, xV, H / 2, z);
    const vid = add(sala, new THREE.PlaneGeometry(D, H), M.vidro, xV + 0.01, H / 2, 0, false); vid.rotation.y = Math.PI / 2;
    const cid = add(sala, new THREE.PlaneGeometry(D * 3.2, D * 1.2), new THREE.MeshBasicMaterial({ map: (() => { const t = new THREE.CanvasTexture(texCidade()); t.encoding = THREE.sRGBEncoding; return t; })(), fog: false, toneMapped: false }), xV - 9, D * 0.32, 0, false);
    cid.rotation.y = Math.PI / 2;

    // parede de mármore e lounge (direita)
    const xD = W / 2;
    const marm = add(sala, new THREE.BoxGeometry(0.1, H * 2 + 0.2, D), mat("#ffffff", { map: texRep(texMarmore(), Math.max(1, D / 4), 2), roughness: 0.22 }), xD + 0.05, H + 0.1, 0);
    marm.castShadow = false;
    add(sala, new THREE.BoxGeometry(0.02, 0.02, D), M.led, xD - 0.02, H - 0.05, 0, false);
    const xL = xD - lounge / 2;
    const tapL = add(sala, new THREE.CircleGeometry(1.6, 48), mat("#7d7466", { roughness: 1 }), xL, 0.005, zFundo + 2.4); tapL.rotation.x = -Math.PI / 2; tapL.castShadow = false;
    sofa(sala, xD - 0.62, zFundo + 2.4, -Math.PI / 2);
    const mc = new THREE.Group(); mc.position.set(xL - 0.2, 0, zFundo + 2.4); sala.add(mc);
    caixa(mc, 1.1, 0.025, 0.6, M.vidroMesa, 0, 0.42, 0, 0.01);
    [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]].forEach(([a, b]) => cil(mc, 0.012, 0.012, 0.41, M.latao, a, 0.205, b, 8));
    caixa(mc, 0.24, 0.04, 0.18, mat("#1c2a3a"), -0.2, 0.455, 0.05, 0.004); cil(mc, 0.06, 0.04, 0.12, M.latao, 0.25, 0.495, -0.05);
    // quadro
    const quadro = new THREE.Group(); quadro.position.set(xD - 0.03, 1.75, zFundo + 2.4); quadro.rotation.y = -Math.PI / 2; sala.add(quadro);
    caixa(quadro, 1.3, 1.7, 0.05, M.latao, 0, 0, -0.01, 0.01);
    add(quadro, new THREE.PlaneGeometry(1.2, 1.6), mat("#ffffff", { map: (() => { const t = new THREE.CanvasTexture(texQuadro()); t.encoding = THREE.sRGBEncoding; return t; })(), roughness: 0.8 }), 0, 0, 0.02, false);
    plantaGrande(sala, xD - 0.45, zFundo + 0.55, 1.15);
    plantaGrande(sala, xV + 0.5, zFundo + 0.5, 1.0);
    plantaGrande(sala, xV + 0.5, D / 2 - 0.6, 0.9);
    // luminária de arco
    const arco = new THREE.Group(); arco.position.set(xL + 0.9, 0, zFundo + 1.1); sala.add(arco);
    cil(arco, 0.16, 0.18, 0.05, M.preto, 0, 0.025, 0); cil(arco, 0.012, 0.012, 1.9, M.latao, 0, 0.95, 0);
    const cup = add(arco, new THREE.SphereGeometry(0.17, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.latao, -0.35, 1.9, 0.3); cup.material = M.latao;
    add(arco, new THREE.CircleGeometry(0.15, 20), M.led, -0.35, 1.9, 0.3, false).rotation.x = Math.PI / 2;
    const arc2 = cil(arco, 0.01, 0.01, 0.6, M.latao, -0.18, 1.92, 0.15); arc2.rotation.z = 1.2; arc2.rotation.y = 0.7;

    // mesas
    mesas = [];
    for (let i = 0; i < cols * rows; i++) {
      const conta = contas[i] || null;
      if (!conta && i > contas.length) break;
      const m = mesa(conta), col = i % cols, row = Math.floor(i / cols);
      m.position.set(xMesas + (col - (cols - 1) / 2) * dx, 0, zFundo + 2.2 + row * dz);
      sala.add(m); aplicarEstado(m); mesas.push(m);
    }
    mesas.forEach((m) => pendente(sala, m.position.x, m.position.z + 0.55, 1.5));
    andarDeCima(xD, lounge, zFundo, D);

    // luzes
    luzes.forEach((l) => scene.remove(l)); luzes = [];
    const sol = new THREE.DirectionalLight(lin("#ffcf9a"), 1.25);
    sol.position.set(xV - 6, 5.5, 2.5); sol.target.position.set(xMesas, 0, 0);
    sol.castShadow = true; sol.shadow.mapSize.set(celular ? 1024 : 2048, celular ? 1024 : 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
    const s = Math.max(W, D) * 0.62; Object.assign(sol.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 40 }); sol.shadow.camera.updateProjectionMatrix();
    const hemi = new THREE.HemisphereLight(lin("#fff3e6"), lin("#3a2a1e"), 0.45);
    luzes.push(sol, sol.target, hemi);
    for (let r = 0; r < rows; r++) { const p = new THREE.PointLight(lin("#ffd9a8"), 0.6, 7, 2); p.position.set(xMesas, H - 0.9, zFundo + 2.2 + r * dz + 0.5); luzes.push(p); }
    const pl = new THREE.PointLight(lin("#ffcf8a"), 0.45, 6, 2); pl.position.set(xL, 2.2, zFundo + 1.6); luzes.push(pl);
    const pd = new THREE.PointLight(lin("#ffd9a8"), 0.7, 7, 2); pd.position.set(xL, H + 2.6, zFundo + 2.2); luzes.push(pd);
    luzes.forEach((l) => scene.add(l));

    alvoBase = new THREE.Vector3(W * 0.06, 1.9, zFundo + 1.2 + (rows * dz) / 2);
    camBase = new THREE.Vector3(W * 0.36, 5.0 + rows * 0.3, zFundo + rows * dz + 6.4);
    camDono = [new THREE.Vector3(xL - 2.2, H + 2.0, zFundo + 5.6), new THREE.Vector3(xL + 0.1, H + 1.55, zFundo + 1.2)];
    controls.maxDistance = Math.max(W, D) * 1.6;
    irPara(camBase, alvoBase, true);
  }
  let luzes = [], camDono = null, mesaDono = null, telaoX = 0;

  function andarDeCima(xD, larg, zFundo, D) {
    const xI = xD - larg, xL = xD - larg / 2, Dm = Math.max(3.8, Math.min(5.6, D - 4.6)), Y = H + 0.2, zF = zFundo + Dm;
    // laje, piso e forro iluminado de baixo
    caixa(sala, larg, 0.2, Dm, M.grafite, xL, H + 0.1, zFundo + Dm / 2);
    const piso2 = add(sala, new THREE.PlaneGeometry(larg, Dm), M.assoalho, xL, Y + 0.002, zFundo + Dm / 2); piso2.rotation.x = -Math.PI / 2; piso2.castShadow = false;
    add(sala, new THREE.BoxGeometry(larg - 0.4, 0.01, 0.04), M.led, xL, H - 0.005, zFundo + Dm * 0.33, false);
    add(sala, new THREE.BoxGeometry(larg - 0.4, 0.01, 0.04), M.led, xL, H - 0.005, zFundo + Dm * 0.66, false);
    cil(sala, 0.07, 0.07, H, M.preto, xI + 0.1, H / 2, zF - 0.1);
    // parede do fundo de cima (ripas)
    caixa(sala, larg, 3.2, 0.1, M.paredeEsc, xL, Y + 1.6, zFundo - 0.05);
    for (let x = xI + 0.08; x < xD - 0.05; x += 0.11) caixa(sala, 0.06, 3.1, 0.05, M.nogueira, x, Y + 1.6, zFundo + 0.03);
    // guarda-corpo de vidro (lado do pregão e frente, com vão para a escada)
    const vidroGC = (w, x, z, ry) => { const g = add(sala, new THREE.PlaneGeometry(w, 1.0), M.vidro, x, Y + 0.5, z, false); g.rotation.y = ry; const c = caixa(sala, w, 0.04, 0.05, M.latao, x, Y + 1.02, z); c.rotation.y = ry; };
    vidroGC(Dm, xI + 0.02, zFundo + Dm / 2, Math.PI / 2);
    vidroGC(larg - 1.15, xI + (larg - 1.15) / 2, zF - 0.02, 0);
    // escada encostada no mármore, descendo para a frente
    const passos = Math.ceil(Y / 0.2), alt = Y / passos, run = Math.min(0.27, (D / 2 - zF - 0.15) / passos);
    for (let i = 0; i < passos; i++) caixa(sala, 1.0, 0.05, run + 0.02, M.nogueira, xD - 0.6, Y - (i + 1) * alt + 0.025, zF + (i + 0.5) * run);
    caixa(sala, 0.04, 0.04, Math.hypot(passos * run, Y), M.latao, xD - 1.12, Y / 2 + 0.95, zF + (passos * run) / 2).rotation.x = Math.atan2(Y, passos * run);
    // telão do dono
    TD = tela(1280, 700);
    caixa(sala, 3.3, 1.9, 0.06, M.preto, xL, Y + 2.0, zFundo + 0.1);
    add(sala, new THREE.PlaneGeometry(3.2, 1.75), new THREE.MeshBasicMaterial({ map: TD.tex, toneMapped: false }), xL, Y + 2.0, zFundo + 0.135, false);
    // tapete, mesa do dono, poltronas, planta e estante
    const tap = add(sala, new THREE.PlaneGeometry(larg - 0.6, Dm - 0.8), mat("#ffffff", { map: texRep(texTapete(), 1, 1), roughness: 0.95 }), xL, Y + 0.006, zFundo + Dm / 2 + 0.1); tap.rotation.x = -Math.PI / 2; tap.castShadow = false;
    mesaDono = mesa({ id: "dono", apelido: api.DONO.nome }, true);
    mesaDono.position.set(xL, Y, zFundo + 1.15); sala.add(mesaDono); aplicarEstado(mesaDono);
    [-0.55, 0.55].forEach((dx) => {
      const p = new THREE.Group(); p.position.set(xL + dx, Y, zFundo + 2.95); p.rotation.y = Math.PI + dx * 0.4; sala.add(p);
      caixa(p, 0.7, 0.2, 0.7, M.couroCaramelo, 0, 0.3, 0, 0.06); caixa(p, 0.7, 0.45, 0.16, M.couroCaramelo, 0, 0.6, -0.27, 0.06);
      [-1, 1].forEach((s) => caixa(p, 0.12, 0.3, 0.7, M.couroCaramelo, s * 0.35, 0.45, 0, 0.05));
      [-0.28, 0.28].forEach((a) => [-0.28, 0.28].forEach((b) => cil(p, 0.015, 0.012, 0.2, M.latao, a, 0.1, b, 8)));
    });
    plantaGrande(sala, xD - 0.4, zFundo + 0.45, 0.9);
    if (Dm > 4.4) estante(sala, xD - 0.22, zFundo + 3.6, -Math.PI / 2);
    pendente(sala, xL, zFundo + 1.7, 1.4, Y + 0.4);
  }

  /* ---------- câmera ---------- */
  let voo = null;
  function enquadrado(pos, alvo) {
    const a = camera.aspect || 1.6, k = a < 1.2 ? Math.pow(1.2 / a, 0.85) : 1;
    return alvo.clone().add(pos.clone().sub(alvo).multiplyScalar(k));
  }
  function irPara(pos, alvo, ja, semAjuste) {
    const p = semAjuste ? pos.clone() : enquadrado(pos, alvo);
    if (ja) { camera.position.copy(p); controls.target.copy(alvo); controls.update(); return; }
    voo = { p0: camera.position.clone(), a0: controls.target.clone(), p1: p, a1: alvo.clone(), t: 0 };
  }
  function rotulos(oculto) { mesas.forEach((m) => { m.userData.spr.visible = m !== oculto; }); }
  function verMesa(m) {
    const base = m.position; rotulos(m);
    irPara(new THREE.Vector3(base.x + 0.85, 1.78, base.z - 1.15), new THREE.Vector3(base.x - 0.05, 1.0, base.z + 0.85), false, true);
    botoes(true);
  }
  function visaoGeral() { irPara(camBase, alvoBase, false); botoes(false); rotulos(null); }

  // botões sobre a cena
  const barra = document.createElement("div"); barra.className = "of-cam";
  barra.innerHTML = `<button type="button" data-cam="geral">Visão geral</button><button type="button" data-cam="telao">Telão</button><button type="button" data-cam="dono">Sala do dono</button><button type="button" data-cam="telas" hidden>Ver as telas</button>`;
  box.parentElement.appendChild(barra);
  let mesaSel = null;
  function botoes(naMesa) { barra.querySelector('[data-cam="telas"]').hidden = !mesaSel || naMesa; }
  barra.addEventListener("click", (e) => {
    const b = e.target.closest("[data-cam]"); if (!b) return;
    if (b.dataset.cam === "geral") visaoGeral();
    if (b.dataset.cam === "telao") { const z = -limites.z; irPara(new THREE.Vector3(telaoX, 2.1, z + 6.5), new THREE.Vector3(telaoX, 2.1, z), false, true); botoes(false); rotulos(null); }
    if (b.dataset.cam === "telas" && mesaSel) verMesa(mesaSel);
    if (b.dataset.cam === "dono" && camDono) { irPara(camDono[0], camDono[1], false, true); botoes(false); rotulos(null); }
  });

  /* ---------- tamanho, clique, animação ---------- */
  function ajustar() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", ajustar);
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; voo = null; });
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    const alvos = mesas.map((m) => m.userData.alvo); if (mesaDono) alvos.push(mesaDono.userData.alvo);
    const hit = ray.intersectObjects(alvos)[0];
    if (!hit) return;
    if (mesaDono && hit.object === mesaDono.userData.alvo) { irPara(camDono[0], camDono[1], false, true); return; }
    const m = mesas.find((x) => x.userData.alvo === hit.object);
    if (m.userData.conta) api.selecionar(m.userData.conta.id, "cena");
    else document.getElementById("conectar").scrollIntoView({ behavior: "smooth" });
  });

  function destacar(id, mover) {
    mesaSel = mesas.find((x) => x.userData.conta && x.userData.conta.id === id) || null;
    mesas.forEach((m) => { m.userData.anel.visible = m === mesaSel; });
    botoes(false);
    if (mesaSel && mover) verMesa(mesaSel);
  }

  let visivel = true;
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visivel = es[0].isIntersecting; }).observe(box);
  const clock = new THREE.Clock(), alvoMao = new THREE.Vector3();
  let t = 0, relogio = 0;
  const suave = (x) => x * x * (3 - 2 * x);

  function animarPessoa(m, dt) {
    const u = m.userData, b = u.boneco; if (!b || !b.visible) return;
    const D = b.userData, e = u.dono ? (api.dados().contas.some((c) => api.estado(c) === "operando") ? "operando" : "online") : api.estado(u.conta), f = D.fase + t;
    const [esq, dir] = D.bracos;
    D.troca -= dt;
    if (D.troca <= 0) { D.olharAlvo = e === "operando" ? [-0.42, 0, 0.42, 0, 0.1][Math.floor(Math.random() * 5)] : (Math.random() - 0.5) * 0.9; D.troca = 1.5 + Math.random() * (e === "operando" ? 3 : 5); }
    D.olhar += (D.olharAlvo - D.olhar) * Math.min(1, dt * 3);
    D.cabeca.rotation.y = D.olhar;
    D.cabeca.rotation.x = e === "operando" ? 0.1 + Math.sin(f * 0.6) * 0.02 : -0.02;
    D.tronco.rotation.x = e === "operando" ? 0.08 + Math.sin(f * 1.6) * 0.008 : -0.1;
    D.tronco.rotation.y = D.olhar * 0.15;
    D.tronco.scale.y = 1 + Math.sin(f * 1.7) * 0.004;
    D.piscar -= dt; D.olhos.scale.y = D.piscar < 0.12 ? 0.15 : 1; if (D.piscar < 0) D.piscar = 2.5 + Math.random() * 3.5;
    if (e === "operando") {
      const k = D.olhar > 0.3 ? 1 : 0;   // olhando para a direita: mão no mouse
      alvoMao.set(-0.11 + Math.sin(f * 9) * 0.02, 0.82 + Math.max(0, Math.sin(f * 17)) * 0.018, 0.4); alcancar(b, esq, alvoMao);
      if (k) alvoMao.set(0.33 + Math.sin(f * 2) * 0.02, 0.82, 0.42 + Math.cos(f * 1.6) * 0.015);
      else alvoMao.set(0.11 + Math.sin(f * 8 + 1) * 0.02, 0.82 + Math.max(0, Math.sin(f * 15 + 2)) * 0.018, 0.4);
      alcancar(b, dir, alvoMao);
    } else {
      alvoMao.set(-0.2, 0.8, 0.28); alcancar(b, esq, alvoMao);
      alvoMao.set(0.33, 0.81, 0.42 + Math.sin(f * 0.7) * 0.01); alcancar(b, dir, alvoMao);
    }
  }

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!visivel || document.hidden) return;
    t += dt; relogio += dt;
    if (relogio > 20 && T) { relogio = 0; desenharRelogios(T); }
    if (voo) {
      voo.t = Math.min(1, voo.t + dt / 1.2); const k = suave(voo.t);
      camera.position.lerpVectors(voo.p0, voo.p1, k); controls.target.lerpVectors(voo.a0, voo.a1, k);
      if (voo.t >= 1) voo = null;
    }
    controls.target.x = Math.max(-limites.x, Math.min(limites.x, controls.target.x));
    controls.target.z = Math.max(-limites.z, Math.min(limites.z, controls.target.z));
    controls.target.y = Math.max(0.3, Math.min(H + 3, controls.target.y));
    mesas.forEach((m) => animarPessoa(m, dt));
    if (mesaDono) animarPessoa(mesaDono, dt);
    controls.update();
    renderer.render(scene, camera);
  }

  ajustar(); montarSala(); loop();
  if ("ResizeObserver" in window) new ResizeObserver(ajustar).observe(box);
  let chave = api.dados().contas.map((c) => c.id).join();
  box.__cena = { camera, controls, scene, mesas: () => mesas.map((m) => [m.position.x, m.position.z]), irPara: (p, a) => irPara(new THREE.Vector3(...p), new THREE.Vector3(...a), true, true) };
  return {
    destacar,
    atualizar() {
      const nova = api.dados().contas.map((c) => c.id).join();
      if (nova !== chave) { chave = nova; montarSala(); }
      else { mesas.forEach((m, i) => { m.userData.conta = api.dados().contas[i] || null; aplicarEstado(m); }); if (mesaDono) aplicarEstado(mesaDono); desenharTelao(T); }
      if (mesaSel) destacar(mesaSel.userData.conta && mesaSel.userData.conta.id);
    },
  };
};
