/* Calculadoras. Taxas: API grátis Frankfurter (dados do BCE, sem chave, atualiza 1x por dia útil). */
const CCY = ["USD", "EUR", "GBP", "JPY", "CHF", "AUD", "CAD", "NZD", "BRL"];
const PAIRS = ["EURUSD", "GBPUSD", "USDJPY", "USDCHF", "AUDUSD", "USDCAD", "NZDUSD", "USDBRL",
  "EURGBP", "EURJPY", "GBPJPY", "EURCHF", "AUDJPY", "EURAUD", "EURCAD", "GBPCHF", "CADJPY", "CHFJPY", "AUDNZD"];
let RATES = null; // valor de 1 USD em cada moeda

const $ = (id) => document.getElementById(id);
const nf = (v, d = 2) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (id) => parseFloat(String($(id).value).replace(",", "."));

document.querySelectorAll("select.acc").forEach((s, i) => {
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
      <div style="margin-top:8px">Tamanho do lote: <b>${nf(lots, 2)}</b></div>`;
  });
}
function pipVal() {
  run("pv-out", () => {
    const pair = $("pv-pair").value, lots = num("pv-lots"), acc = $("pv-acc").value;
    return `Cada pip vale <b>${nf(pipPerLot(pair, acc) * lots)} ${acc}</b><div class="note">Tamanho do pip: ${pipSize(pair)}</div>`;
  });
}
function margin() {
  run("mg-out", () => {
    const pair = $("mg-pair").value, lots = num("mg-lots"), lev = num("mg-lev"), acc = $("mg-acc").value;
    const m = lots * 100000 * conv(pair.slice(0, 3), acc) / lev;
    return `Margem necessária: <b>${nf(m)} ${acc}</b>`;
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
    <div style="margin-top:8px">Relação: <b>1 : ${nf(ratio, 2)}</b></div>`;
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
    return `${nf(a)} ${f} = <b>${nf(a * conv(f, t), 4)} ${t}</b><div class="note">1 ${f} = ${nf(conv(f, t), 4)} ${t}</div>`;
  });
}
loadRates().catch(() => {});
