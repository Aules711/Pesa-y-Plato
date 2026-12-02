// Plan de entrenamiento importado desde Excel: lee las semanas, objetivos, marcas y zonas,
// valora cada entreno hecho contra lo planificado y comenta si los objetivos son realistas.
import { sportOf } from "./sportapp.js";

let C = null;
export function xlInit(ctx) {
  C = ctx;
  document.addEventListener("change", (e) => { if (e.target?.id === "xlFile" && e.target.files?.[0]) xlImport(e.target.files[0]); });
}

/* ---------- lectura del Excel (sin inventar nada: solo lo que pone) ---------- */
const DAYS = [/^lun|^mon|^astelehen/i, /^mar(?!z)|^tue|^astearte/i, /^mi[eé]|^wed|^asteazken/i, /^jue|^thu|^ostegun/i, /^vie|^fri|^ostiral/i, /^s[aá]b|^sat|^larunbat/i, /^dom|^sun|^igande/i];
const MES = { ene: 0, jan: 0, feb: 1, mar: 2, abr: 3, apr: 3, may: 4, jun: 5, jul: 6, ago: 7, aug: 7, sep: 8, set: 8, oct: 9, nov: 10, dic: 11, dec: 11 };
const T = (v) => (v == null ? "" : v instanceof Date ? "" : String(v)).trim();
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const secOf = (s) => { const p = String(s).split(":").map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] || 0); };
const kmOfName = (s) => {
  if (/\b(mm|media\s*marat|half|semimarat|21[.,]1)/i.test(s)) return 21.0975;
  if (/\bmarat[oó]n\b|\bmarathon\b/i.test(s) && !/media/i.test(s)) return 42.195;
  const m = /(\d+(?:[.,]\d+)?)\s*k(?:m)?\b/i.exec(s); return m ? +m[1].replace(",", ".") : 0;
};
function dateIn(s, yearHint) {
  const m = /(\d{1,2})\s*(?:de\s*)?([a-zé]{3})[a-zé]*\.?\s*(\d{4})?/i.exec(s);
  if (!m || MES[m[2].toLowerCase().slice(0, 3)] == null) return "";
  return isoOf(new Date(+(m[3] || yearHint || new Date().getFullYear()), MES[m[2].toLowerCase().slice(0, 3)], +m[1]));
}
function cellDate(v) {
  if (v instanceof Date) return isoOf(new Date(v.getTime() + 12 * 3600e3));
  if (typeof v === "number" && v > 30000 && v < 80000) return isoOf(new Date(Date.UTC(1899, 11, 30) + v * 864e5 + 12 * 3600e3));
  const m = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(T(v)); if (m) return isoOf(new Date(+(m[3].length === 2 ? "20" + m[3] : m[3]), +m[2] - 1, +m[1]));
  return "";
}
const paceRange = (s) => { const m = /(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})\s*\/\s*km/i.exec(s); return m ? [secOf(m[1]), secOf(m[2])] : null; };

export function classify(txt) {
  const s = txt.toLowerCase();
  const km = (/\[(\d+(?:[.,]\d+)?)\s*km\]/i.exec(txt) || /(\d+(?:[.,]\d+)?)\s*km\b/i.exec(txt))?.[1];
  const run = /\d\s*km\b|\d+\s*x\s*\d+\s*m\b|fartlek|rodaje|tirada|series|\bz[1-5]\b|trote|progresivos|cuestas|rectas/i.test(txt);
  const gym = /torso|pierna|fuerza|full\s*body|gimnasio|\bgym\b|hipertrofia|pesas/i.test(txt);
  let t = "other";
  if (/carrera|objetivo\s*\d|race|competici/i.test(txt) && run) t = "race";
  else if (run && !(gym && !/\d\s*km/i.test(txt))) t = "run";
  else if (gym) t = "gym";
  else if (/descanso|rest\b|atseden/i.test(s)) t = "rest";
  else if (/caminata|paseo|walk|movilidad|presoterapia/i.test(s)) t = "rec";
  const z = /\bZ([1-5])(?:\s*[-–]\s*Z?([1-5]))?/i.exec(txt), rep = /a\s*(\d:\d{2})\s*\/\s*km/i.exec(txt), iv = /(\d+)\s*x\s*(\d+)\s*m\b/i.exec(txt);
  return { t, km: km ? +km.replace(",", ".") : 0, z: z ? [+z[1], +(z[2] || z[1])] : null, rep: rep ? secOf(rep[1]) : 0, iv: iv ? `${iv[1]}×${iv[2]} m` : "" };
}

export function parseRows(sheets) {      // sheets: [{name, rows:[[...]]}]
  const P = { title: "", goals: [], pbs: {}, zones: [], weeks: [], maxInc: 0, injuries: "", notes: {}, log: {} };
  let yearHint = 0;
  for (const { rows } of sheets) {
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r] || [], cells = row.map(T);
      if (!P.title && cells[0] && r < 3 && cells.filter(Boolean).length === 1 && cells[0].length > 12) P.title = cells[0];
      // objetivos
      for (const c of cells) if (/^\s*objetivos?\s*:/i.test(c)) {
        for (const seg of c.replace(/^.*?objetivos?\s*:/i, "").split("|").map((x) => x.trim()).filter(Boolean)) {
          const tm = /(?:sub|<|en)\s*(\d{1,2}:\d{2}(?::\d{2})?)/i.exec(seg); let km = kmOfName(seg), time = 0;
          if (tm) { const p = tm[1].split(":").map(Number);
            if (!km && p.length === 2 && p[0] >= 2 && p[0] <= 6 && /berl[ií]n|valencia|sevilla|chicago|boston|londres|london|nueva york|new york|tokio|tokyo|par[ií]s|barcelona|madrid|donostia|bilbao/i.test(seg)) km = 42.195;   // gran maratón conocida
            time = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : km >= 15 ? p[0] * 3600 + p[1] * 60 : p[0] * 60 + p[1]; }
          P.goals.push({ id: "g" + P.goals.length, raw: seg, km: time && km ? km : 0, time, date: dateIn(seg, yearHint), year: +(/\b(20\d\d)\b/.exec(seg)?.[1] || 0), name: seg.replace(/\(.*?\)/g, "").trim() });
        }
      }
      // marcas, lesiones, reglas
      cells.forEach((c, i) => {
        if (/^marcas/i.test(c) && cells[i + 1]) for (const m of cells[i + 1].matchAll(/(\d+(?:[.,]\d+)?\s*k|mm|media|marat[oó]n)\s*:\s*(\d{1,2}:\d{2}(?::\d{2})?)/gi)) { const km = kmOfName(m[1]); if (km) P.pbs[km] = secOf(m[2]); }
        if (/^lesiones/i.test(c) && cells[i + 1]) P.injuries += (P.injuries ? "; " : "") + cells[i + 1];
        const inc = /aumento\s*m[aá]x\.?\s*[≤<=]*\s*(\d+)\s*%/i.exec(c); if (inc) P.maxInc = +inc[1];
      });
      // zonas de ritmo
      const zc = cells.findIndex((c) => /^Z[1-5]\b/.test(c));
      if (zc >= 0) { const pr = cells.slice(zc + 1).map(paceRange).filter(Boolean); if (pr.length) P.zones.push({ z: +cells[zc][1], name: cells[zc], now: pr[0], goal: pr[1] || null }); }
      // cabecera del plan semanal
      const dayCols = cells.map((c) => DAYS.findIndex((rx) => rx.test(c)));
      if (dayCols.filter((d) => d >= 0).length >= 5 && !P.weeks.length) {
        const col = (rx) => cells.findIndex((c) => rx.test(c));
        const cD = col(/fecha|inicio|semana del|date/i), cW = col(/^sem|^week|^aste/i), cF = col(/fase|bloque|phase/i), cK = col(/km\s*plan|plan.*km|^km$/i);
        for (let q = r + 1; q < rows.length; q++) {
          const rr = rows[q] || [], cc = rr.map(T); if (!cc.some(Boolean)) { if (P.weeks.length) break; continue; }
          const start = cD >= 0 ? cellDate(rr[cD]) : "";
          if (!start) { if (P.weeks.length) break; continue; }
          yearHint = +start.slice(0, 4);
          const days = [0, 1, 2, 3, 4, 5, 6].map((d) => { const i = dayCols.indexOf(d); return i >= 0 ? cc[i] : ""; });
          P.weeks.push({ n: cW >= 0 ? cc[cW] : "S" + (P.weeks.length + 1), start, phase: cF >= 0 ? cc[cF] : "", km: cK >= 0 && +rr[cK] ? +rr[cK] : null, days });
        }
      }
    }
  }
  // objetivos sin fecha: busca la carrera en el plan
  for (const g of P.goals) if (g.km && !g.date) for (const w of P.weeks) w.days.forEach((txt, i) => { const x = classify(txt); if (!g.date && x.t === "race" && Math.abs(kmOfName(txt.replace(/\[.*?\]/g, "")) - g.km) < 0.5) g.date = addD(w.start, i); });
  for (const g of P.goals) if (g.date && /\b20\d\d\b/.test(g.raw) && !/\d{1,2}\s*[a-z]{3}/i.test(g.raw)) g.date = "";   // solo un año (p. ej. «Berlín 2030»): sin fecha exacta
  return P;
}
const addD = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoOf(d); };

async function xlImport(file) {
  const box = C.$("xlMsg"); if (box) box.textContent = "Leyendo el Excel…";
  try {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
    const sheets = wb.SheetNames.map((n) => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null }) }));
    const P = parseRows(sheets);
    if (!P.weeks.length) { if (box) box.textContent = "No encuentro el plan semanal: hace falta una fila con los días (Lunes… Domingo) y una columna con la fecha de inicio de cada semana."; return; }
    P.file = file.name; P.at = Date.now();
    const old = C.S.xlplan; if (old) { P.notes = old.notes || {}; P.log = old.log || {}; }
    await C.put("xlplan", P); C.render();
  } catch (e) { if (box) box.textContent = "No he podido leer el archivo. ¿Es un Excel (.xlsx)?"; }
}

/* ---------- valoración ---------- */
const pace = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const hmsT = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`; };
function planOn(P, day) {
  for (const w of P.weeks) { const i = Math.round((C.parseDay(day) - C.parseDay(w.start)) / 864e5); if (i >= 0 && i < 7) return { w, i, txt: w.days[i] || "", x: classify(w.days[i] || "") }; }
  return null;
}
const runsOn = (day) => C.allActs().filter((a) => a.day === day && (sportOf(a) === "run" || sportOf(a) === "trail"));
const gymOn = (day) => (C.S.workouts || []).filter((w) => C.iso(new Date(w.start)) === day).length + C.allActs().filter((a) => a.day === day && /weight|strength|functional|power|crossfit|lift/i.test(a.type || "")).length;
const zoneRange = (P, z) => { const a = P.zones.find((x) => x.z === z[0]), b = P.zones.find((x) => x.z === z[1]); return a && b ? [Math.min(a.now[0], b.now[0]), Math.max(a.now[1], b.now[1])] : null; };

export function xlEval(P, day) {
  const o = planOn(P, day); if (!o) return null;
  const { x } = o, t = C.today(), L = P.log?.[day] || {}, R = runsOn(day), notes = [];
  const km = R.reduce((a, r) => a + (+r.km || 0), 0), dur = R.reduce((a, r) => a + (+r.dur || 0), 0);
  let score = 10, status = "ok";
  if (x.t === "rest") {
    if (R.length || gymOn(day)) { score = 6; status = "warn"; notes.push(`Era descanso total y entrenaste${km ? ` (${km.toFixed(1).replace(".", ",")} km)` : ""}. El descanso es parte del plan anti-lesiones.`); }
    else if (day <= t) notes.push("Descanso cumplido. 👍");
    else status = "pending";
  } else if (x.t === "gym") {
    if (gymOn(day)) notes.push("Sesión de fuerza registrada. ✓");
    else if (day < t) { score = 0; status = "miss"; notes.push("No hay ninguna sesión de fuerza registrada este día."); }
    else status = "pending";
  } else if (x.t === "run" || x.t === "race") {
    if (!R.length) { if (day < t) { score = 0; status = "miss"; notes.push("No hay ninguna carrera registrada este día."); } else status = "pending"; }
    else {
      if (x.km) { const r = km / x.km;
        if (r < 0.85) { score -= 3; status = "warn"; notes.push(`Te quedaste corto: ${km.toFixed(1).replace(".", ",")} de ${x.km} km.`); }
        else if (r > 1.15) { score -= 2; status = "warn"; notes.push(`Hiciste de más: ${km.toFixed(1).replace(".", ",")} km de ${x.km}. Con tu historial, mejor no pasarte.`); }
        else notes.push(`Distancia bien: ${km.toFixed(1).replace(".", ",")} de ${x.km} km.`); }
      const pk = km > 0.3 ? dur / km : 0, zr = x.z ? zoneRange(P, x.z) : null;
      if (pk && zr && x.z[1] <= 2 && !x.rep) {
        if (pk < zr[0] - 8) { score -= 3; status = "warn"; notes.push(`Demasiado rápido para Z${x.z[0]}${x.z[1] !== x.z[0] ? "-" + x.z[1] : ""}: ${pace(pk)}/km y tocaba ${pace(zr[0])}–${pace(zr[1])}/km. Los rodajes suaves son para sumar sin romperte.`); }
        else notes.push(`Ritmo de zona bien: ${pace(pk)}/km (Z${x.z[0]}: ${pace(zr[0])}–${pace(zr[1])}).`);
      } else if (pk && x.rep) notes.push(`Series ${x.iv || ""} a ${pace(x.rep)}/km: mira los parciales de cada repetición (ritmo medio total ${pace(pk)}/km).`);
      else if (pk) notes.push(`Ritmo medio ${pace(pk)}/km.`);
      if (x.t === "race") { const g = P.goals.find((g) => g.km && Math.abs(g.km - km) < 0.6 * (g.km > 10 ? 2 : 1)); if (g && dur) notes.push(dur <= g.time ? `🎉 ¡Objetivo cumplido! ${hmsT(dur)} (objetivo ${hmsT(g.time)}).` : `Tiempo ${hmsT(dur)}: a ${hmsT(dur - g.time)} del objetivo (${hmsT(g.time)}).`); }
    }
  } else if (day > t) status = "pending";
  if (L.rpe && x.z && x.z[1] <= 2 && L.rpe >= 7) { score -= 1; notes.push(`RPE ${L.rpe} en un rodaje suave: estás más cansado de la cuenta.`); }
  if (L.pain >= 4) { score -= 2; status = "warn"; notes.push(`Dolor ${L.pain}/10: no fuerces. Si sigue 2-3 días, para y consulta a un fisio.`); }
  else if (L.pain >= 2) notes.push(`Dolor ${L.pain}/10: vigílalo, hielo y no subas carga esta semana.`);
  return { ...o, km, dur, score: Math.max(0, Math.min(10, score)), status, notes };
}
function weekStats(P, w, prev) {
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addD(w.start, i));
  const plan = w.km ?? w.days.reduce((a, d) => a + (classify(d).km || 0), 0);
  const real = days.reduce((a, d) => a + runsOn(d).reduce((s, r) => s + (+r.km || 0), 0), 0);
  const prevReal = prev ? [0, 1, 2, 3, 4, 5, 6].map((i) => addD(prev.start, i)).reduce((a, d) => a + runsOn(d).reduce((s, r) => s + (+r.km || 0), 0), 0) : 0;
  return { plan, real, pct: plan ? Math.round(real / plan * 100) : null, inc: prevReal > 0 ? Math.round((real - prevReal) / prevReal * 100) : null };
}

/* ---------- comentario de objetivos ---------- */
export function goalComment(P, g, today) {
  if (!g.km || !g.time) return { verdict: "", txt: "Objetivo sin distancia o tiempo concretos: lo dejo anotado, sin valorar." };
  const best = Object.entries(P.pbs).map(([k, s]) => [+k, s]).sort((a, b) => Math.abs(Math.log(a[0] / g.km)) - Math.abs(Math.log(b[0] / g.km)))[0];
  if (!best) return { verdict: "", txt: "Me faltan tus marcas actuales para valorar este objetivo." };
  const pred = best[1] * Math.pow(g.km / best[0], 1.06), gap = pred - g.time, pct = gap / pred * 100;
  const when = g.date || (g.year ? `${g.year}-06-30` : ""), weeks = when ? Math.max(0, (new Date(when + "T12:00:00") - new Date(today + "T12:00:00")) / (7 * 864e5)) : null;
  const per = weeks ? pct / weeks : null, lbl = (k) => k === 21.0975 ? "media maratón" : k === 42.195 ? "maratón" : `${String(k).replace(".", ",")} km`;
  let verdict, txt = Math.abs(best[0] - g.km) < 0.01 ? `Tu marca actual en ${lbl(g.km)} es ${hmsT(best[1])}` : `Con tu marca de ${lbl(best[0])} (${hmsT(best[1])}) ahora mismo estarías en ≈ ${hmsT(pred)} en ${lbl(g.km)}`;
  if (gap <= 0) { verdict = "ok"; txt += `: ya estás en ese nivel. ¡A por ello!`; }
  else {
    txt += `: te faltan ${hmsT(gap)} (${pct.toFixed(1).replace(".", ",")} %)`;
    if (weeks == null) { verdict = "info"; txt += "."; }
    else {
      txt += ` en ${weeks > 104 ? `unos ${Math.round(weeks / 52)} años` : Math.round(weeks) + " semanas"}${g.date ? "" : " (fecha aproximada)"} (${per.toFixed(2).replace(".", ",")} % por semana).`;
      verdict = per <= 0.2 ? "ok" : per <= 0.45 ? "amb" : "hard";
      txt += verdict === "ok" ? " Es realista si cumples el plan." : verdict === "amb" ? " Es ambicioso pero posible: no te saltes las sesiones de calidad." : ` Es muy ambicioso: lo normal es mejorar un 0,3-0,5 % por semana. Un objetivo más realista sería ≈ ${hmsT(pred * (1 - Math.min(0.004 * weeks, 0.12)))}.`;
    }
  }
  txt += ` Ritmo objetivo: ${pace(g.time / g.km)}/km.`;
  if (P.injuries && verdict !== "ok") txt += " Con tus lesiones (" + P.injuries.split(/[,;(]/)[0].trim().toLowerCase() + "…), mejor llegar sano que forzar: respeta la regla de subir como mucho un " + (P.maxInc || 10) + " % de km por semana.";
  return { verdict, txt, pred };
}

/* ---------- vistas ---------- */
const ICO = { run: "🏃", race: "🏁", gym: "🏋️", rest: "😴", rec: "🧘", other: "•" };
const ST = { ok: "✓", warn: "!", miss: "✗", pending: "" };
export function xlToday() {
  const P = C?.S?.xlplan; if (!P) return "";
  const e = xlEval(P, C.today()); if (!e || !e.txt) return "";
  return `<button class="card xl-today" data-act="sp-xl-day" data-d="${C.today()}"><span class="xl-k">📄 Tu plan (Excel) · hoy</span><b>${ICO[e.x.t]} ${C.esc(e.txt)}</b>
    ${e.status !== "pending" ? `<span class="xl-ev ${e.status}">${ST[e.status]} ${e.score}/10 · ${C.esc(e.notes[0] || "")}</span>` : `<span class="note">Cuando lo hagas, te lo valoro aquí.</span>`}</button>`;
}
export function xlSection() {
  const { esc } = C, P = C.S.xlplan;
  const up = `<label class="btn soft xl-up">📄 ${P ? "Cambiar Excel" : "Importar plan de Excel"}<input id="xlFile" type="file" accept=".xlsx,.xls,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label><p class="note" id="xlMsg" style="margin:0"></p>`;
  if (!P) return `<div class="card xl-intro"><b>📄 ¿Tienes tu plan en Excel?</b><p class="note" style="margin:0">Súbelo y la app lee tus semanas, objetivos, marcas y zonas, valora cada entreno que hagas y te dice si tus objetivos son realistas.</p>${up}</div>`;
  const t = C.today(), cur = P.weeks.findIndex((w) => t >= w.start && t <= addD(w.start, 6));
  const goals = P.goals.map((g) => { const c = goalComment(P, g, t);
    return `<div class="xl-goal"><div class="xl-gh"><b>🎯 ${esc(g.name)}</b>${g.date ? `<small>${C.dayLabel(g.date)}${g.date >= t ? ` · faltan ${Math.round((C.parseDay(g.date) - C.parseDay(t)) / 864e5)} días` : ""}</small>` : ""}</div>
      ${c.verdict ? `<span class="xl-v ${c.verdict}">${{ ok: "Realista", amb: "Ambicioso", hard: "Muy ambicioso", info: "Valoración" }[c.verdict]}</span>` : ""}
      <p class="note" style="margin:0">${esc(c.txt)}</p>
      <label class="f">Tu comentario<textarea id="xlN_${g.id}" rows="2" placeholder="Cómo lo ves, cambios que quieres…">${esc(P.notes?.[g.id] || "")}</textarea></label>
      <button class="link" data-act="sp-xl-note" data-g="${g.id}">Guardar comentario</button></div>`; }).join("");
  const weeks = P.weeks.map((w, wi) => { const s = weekStats(P, w, P.weeks[wi - 1]), past = addD(w.start, 6) < t;
    const rows = w.days.map((txt, i) => { const d = addD(w.start, i), e = txt ? xlEval(P, d) : null;
      return txt ? `<li><button class="xl-row ${e?.status || ""} ${d === t ? "hoy" : ""}" data-act="sp-xl-day" data-d="${d}"><span class="xl-dot" aria-hidden="true">${ST[e?.status] || ""}</span><span class="xl-t">${["L", "M", "X", "J", "V", "S", "D"][i]} · ${ICO[e?.x.t || "other"]} ${esc(txt)}</span>${e && e.status !== "pending" && e.x.t !== "rest" ? `<span class="xl-sc">${e.score}</span>` : ""}</button></li>` : ""; }).join("");
    return `<details class="card xl-w" ${wi === cur ? "open" : ""}><summary><span class="xl-wh"><b>${esc(w.n)}</b> · ${C.dayLabel(w.start)}${w.phase ? ` <i class="xl-ph">${esc(w.phase)}</i>` : ""}</span>
      <span class="xl-km">${s.real ? `${s.real.toFixed(1).replace(".", ",")} / ` : ""}${s.plan ? `${s.plan} km` : ""}${past || wi === cur ? (s.pct != null ? ` · ${s.pct} %` : "") : ""}${s.inc != null && P.maxInc && s.inc > P.maxInc ? ` · <b class="neg">+${s.inc} % ⚠️</b>` : ""}</span></summary><ul class="xl-list">${rows}</ul></details>`; }).join("");
  const z = P.zones.length ? `<details class="card"><summary><b>Zonas de ritmo del Excel</b></summary><div class="xl-z">${P.zones.map((x) => `<span><b>${esc(x.name)}</b> ${pace(x.now[0])}–${pace(x.now[1])}/km${x.goal ? ` → <i>${pace(x.goal[0])}–${pace(x.goal[1])}</i>` : ""}</span>`).join("")}</div></details>` : "";
  return `<div class="card xl-head"><b>📄 ${esc(P.title || P.file || "Tu plan")}</b><small class="note">${P.weeks.length} semanas · ${esc(P.file || "")}${Object.keys(P.pbs).length ? ` · marcas: ${Object.entries(P.pbs).map(([k, s]) => `${(+k === 21.0975 ? "MM" : +k === 42.195 ? "M" : k + "K")} ${hmsT(s)}`).join(", ")}` : ""}</small>
    ${goals ? `<h3 class="sp-h2" style="margin:6px 0 0">Objetivos</h3>${goals}` : ""}</div>${weeks}${z}<div class="card">${up}<button class="link" data-act="sp-xl-del" style="align-self:flex-start">Quitar plan de Excel</button></div>`;
}
function openDay(day) {
  const P = C.S.xlplan, e = xlEval(P, day); if (!e) return;
  const L = P.log?.[day] || {}, { esc } = C;
  C.openSheet(`${C.dayLabel(day)} · ${esc(e.w.n)}`, `<div class="stack">
    <div class="card-in"><b>${ICO[e.x.t]} ${esc(e.txt)}</b>${e.w.phase ? `<span class="note">${esc(e.w.phase)}</span>` : ""}</div>
    ${e.status === "pending" ? `<p class="note" style="margin:0">Aún no lo has hecho. Cuando lo registres (GPS, Garmin, WHOOP o Gym) te lo valoro.</p>`
      : `<div class="xl-ev big ${e.status}"><b>${e.x.t === "rest" && e.status === "ok" ? "✓" : e.score + "/10"}</b><span>${e.status === "ok" ? "Bien hecho" : e.status === "warn" ? "Con matices" : "No hecho"}</span></div>
      ${e.notes.map((n) => `<p class="note" style="margin:0">• ${esc(n)}</p>`).join("")}`}
    ${(() => { const a = runsOn(day)[0]; return a ? `<button class="link" data-act="ana-open" data-id="${esc(a.id)}">Ver análisis completo ›</button>` : ""; })()}
    ${day <= C.today() ? `<h4 class="in-sec">Cómo te has sentido</h4>
    <div class="grid2"><label class="f">RPE (1-10)<input id="xlRpe" inputmode="numeric" value="${L.rpe || ""}"></label><label class="f">Dolor tibias / rodilla (0-10)<input id="xlPain" inputmode="numeric" value="${L.pain ?? ""}"></label></div>
    <label class="f">Notas<textarea id="xlNote" rows="2">${esc(L.note || "")}</textarea></label>
    <button class="btn" data-act="sp-xl-log" data-d="${day}">Guardar</button>` : ""}</div>`);
}
export function xlAction(act, el) {
  const P = C.S.xlplan, d = el.dataset;
  if (act === "sp-xl-day") { openDay(d.d); return true; }
  if (act === "sp-xl-log") { const n = (id) => { const v = parseInt(C.$(id).value, 10); return Number.isFinite(v) ? Math.max(0, Math.min(10, v)) : null; };
    const log = { ...(P.log || {}), [d.d]: { rpe: n("xlRpe"), pain: n("xlPain"), note: C.$("xlNote").value.trim() } };
    C.put("xlplan", { ...P, log }); C.closeSheet(); C.render(); return true; }
  if (act === "sp-xl-note") { C.put("xlplan", { ...P, notes: { ...(P.notes || {}), [d.g]: C.$("xlN_" + d.g).value.trim() } }); el.textContent = "✓ Guardado"; return true; }
  if (act === "sp-xl-del") { if (el.dataset.sure) { C.del("xlplan"); C.S.xlplan = null; C.render(); } else { el.dataset.sure = 1; el.textContent = "¿Seguro? Toca otra vez para quitarlo"; } return true; }
  return false;
}
