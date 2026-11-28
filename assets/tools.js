/* Calculadoras. Taxas: API grátis Frankfurter (dados do BCE, sem chave, atualiza 1x por dia útil). */
const CCY = ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD", "NZD", "BRL"];
const PAIRS = ["EURUSD", "EURBRL", "GBPUSD", "USDJPY", "USDCHF", "AUDUSD", "USDCAD", "NZDUSD", "USDBRL",
  "EURGBP", "EURJPY", "GBPJPY", "EURCHF", "AUDJPY", "EURAUD", "EURCAD", "GBPCHF", "CADJPY", "CHFJPY", "AUDNZD"];
let RATES = null; // valor de 1 USD em cada moeda

const $ = (id) => document.getElementById(id);
const nf = (v, d = 2) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (id) => parseFloat(String($(id).value).replace(",", "."));

document.querySelectorAll("select.acc").forEach((s) => {
  s.innerHTML = CCY.map((c) => `<option>${c}</option>`).join("");
  if (s.id === "cv-to") s.value = "BRL";
});
document.querySelectorAll("select.pair").forEach((s) => {
  s.innerHTML = PAIRS.map((p) => `<option value="${p}">${p.slice(0, 3)}/${p.slice(3)}</option>`).join("");
});

async function loadRates() {
  if (RATES) return RATES;
  const urls = [
    "https://api.frankfurter.dev/v1/latest?base=USD",
    "https://api.frankfurter.app/latest?from=USD",
  ];
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (!r.ok) continue;
      const j = await r.json();
      RATES = Object.assign({ USD: 1 }, j.rates);
      $("ratesInfo").textContent = `Taxas de ${new Date(j.date + "T12:00:00").toLocaleDateString("pt-BR")}.`;
      return RATES;
    } catch (e) { /* tenta a próxima */ }
  }
  throw new Error("Não foi possível carregar as taxas agora. Tente de novo em instantes.");
}
// quanto vale 1 unidade de "a" em "b"
const conv = (a, b) => RATES[b] / RATES[a];
const pipSize = (pair) => (pair.endsWith("JPY") ? 0.01 : 0.0001);
// valor de 1 pip para 1 lote (100.000) na moeda da conta
const pipPerLot = (pair, acc) => 100000 * pipSize(pair) * conv(pair.slice(3), acc);

async function run(outId, fn) {
  try { await loadRates(); $(outId).innerHTML = fn(); }
  catch (e) { $(outId).textContent = e.message; }
}

function posSize() {
  run("ps-out", () => {
    const bal = num("ps-bal"), risk = num("ps-risk"), stop = num("ps-stop"), pair = $("ps-pair").value, acc = $("ps-acc").value;
    const money = bal * risk / 100;
    const lots = money / (stop * pipPerLot(pair, acc));
    return `<table>
      <tr><td>Valor em risco</td><td>${nf(money)} ${acc}</td></tr>
      <tr><td>Valor do pip (1 lote)</td><td>${nf(pipPerLot(pair, acc))} ${acc}</td></tr>
      <tr><td>Unidades</td><td>${nf(lots * 100000, 0)}</td></tr></table>
      <div style="margin-top:8px">Tamanho do lote: <span class="big">${nf(lots, 2)}</span></div>`;
  });
}
function pipVal() {
  run("pv-out", () => {
    const pair = $("pv-pair").value, lots = num("pv-lots"), acc = $("pv-acc").value;
    return `Cada pip vale <span class="big">${nf(pipPerLot(pair, acc) * lots)} ${acc}</span><div class="small muted">Tamanho do pip: ${pipSize(pair)}</div>`;
  });
}
function margin() {
  run("mg-out", () => {
    const pair = $("mg-pair").value, lots = num("mg-lots"), lev = num("mg-lev"), acc = $("mg-acc").value;
    const m = lots * 100000 * conv(pair.slice(0, 3), acc) / lev;
    return `Margem necessária: <span class="big">${nf(m)} ${acc}</span>`;
  });
}
function rr() {
  const e = num("rr-in"), sl = num("rr-sl"), tp = num("rr-tp"), dir = +$("rr-dir").value;
  const ps = e > 20 ? 0.01 : 0.0001; // chute: preços acima de 20 são pares com JPY
  const risk = (e - sl) * dir / ps, reward = (tp - e) * dir / ps;
  if (risk <= 0 || reward <= 0) { $("rr-out").textContent = "Confira os preços: o stop deve ficar contra a operação e o alvo a favor."; return; }
  const ratio = reward / risk;
  $("rr-out").innerHTML = `<table><tr><td>Risco</td><td>${nf(risk, 1)} pips</td></tr><tr><td>Retorno</td><td>${nf(reward, 1)} pips</td></tr>
    <tr><td>Taxa de acerto mínima para empatar</td><td>${nf(100 / (1 + ratio), 1)}%</td></tr></table>
    <div style="margin-top:8px">Relação: <span class="big">1 : ${nf(ratio, 2)}</span></div>`;
}
function pivots() {
  const h = num("pp-h"), l = num("pp-l"), c = num("pp-c"), d = h > 20 ? 3 : 5;
  const p = (h + l + c) / 3;
  const rows = [["R3", h + 2 * (p - l)], ["R2", p + (h - l)], ["R1", 2 * p - l], ["Pivô", p], ["S1", 2 * p - h], ["S2", p - (h - l)], ["S3", l - 2 * (h - p)]];
  $("pp-out").innerHTML = `<table>${rows.map(([n, v]) => `<tr><td>${n}</td><td>${nf(v, d)}</td></tr>`).join("")}</table>`;
}
function fibo() {
  const h = num("fb-h"), l = num("fb-l"), up = $("fb-t").value === "up", d = h > 20 ? 3 : 5;
  const lv = [0, 23.6, 38.2, 50, 61.8, 78.6, 100];
  $("fb-out").innerHTML = `<table>${lv.map((x) => `<tr><td>${nf(x, 1)}%</td><td>${nf(up ? h - (h - l) * x / 100 : l + (h - l) * x / 100, d)}</td></tr>`).join("")}</table>`;
}
function convert() {
  run("cv-out", () => {
    const a = num("cv-amt"), f = $("cv-from").value, t = $("cv-to").value;
    return `${nf(a)} ${f} = <span class="big">${nf(a * conv(f, t), 4)} ${t}</span><div class="small muted">1 ${f} = ${nf(conv(f, t), 4)} ${t}</div>`;
  });
}
loadRates().catch(() => {});

function profit() {
  run("pl-res", () => {
    const pair = $("pl-pair").value, dir = +$("pl-dir").value, lots = num("pl-lots"), a = num("pl-in"), b = num("pl-out"), acc = $("pl-acc").value;
    const pips = (b - a) * dir / pipSize(pair);
    const money = pips * pipPerLot(pair, acc) * lots;
    return `<table><tr><td>Pips</td><td>${nf(pips, 1)}</td></tr><tr><td>Valor do pip</td><td>${nf(pipPerLot(pair, acc) * lots)} ${acc}</td></tr></table>
      <div style="margin-top:8px">Resultado: <span class="big ${money >= 0 ? "up" : "down"}">${money >= 0 ? "+" : ""}${nf(money)} ${acc}</span></div>`;
  });
}
function compound() {
  const ini = num("jc-ini"), dep = num("jc-dep") || 0, r = num("jc-rate") / 100, m = Math.min(Math.max(Math.round(num("jc-m")), 1), 600);
  let bal = ini, rows = [];
  for (let i = 1; i <= m; i++) {
    bal = bal * (1 + r) + dep;
    if (i % 12 === 0 || i === m) rows.push([i, bal]);
  }
  const put = ini + dep * m;
  $("jc-out").innerHTML = `<table>${rows.slice(-6).map(([i, v]) => `<tr><td>Mês ${i}</td><td>${nf(v)}</td></tr>`).join("")}
    <tr><td>Total depositado</td><td>${nf(put)}</td></tr></table>
    <div style="margin-top:8px">Saldo final: <span class="big">${nf(bal)}</span></div>
    <p class="small muted" style="margin:6px 0 0">Simulação. Ganhar a mesma porcentagem todo mês é raro no forex.</p>`;
}
function drawdown() {
  const l = num("dd-loss");
  if (!(l > 0 && l < 100)) { $("dd-out").textContent = "Use uma perda entre 1% e 99%."; return; }
  const need = (1 / (1 - l / 100) - 1) * 100;
  const rows = [10, 20, 30, 50, 70].map((x) => `<tr><td>Perda de ${x}%</td><td>precisa de +${nf((1 / (1 - x / 100) - 1) * 100, 1)}%</td></tr>`).join("");
  $("dd-out").innerHTML = `Para recuperar ${nf(l, 1)}% de perda você precisa ganhar <span class="big">${nf(need, 1)}%</span><table style="margin-top:8px">${rows}</table>`;
}
