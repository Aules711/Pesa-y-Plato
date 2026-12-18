import { createClient } from "@supabase/supabase-js";
import "./style.css";
import { microFor, microFromOFF, MICRO_KEYS } from "./micros.js";
import { makePlan, swapMeal, PLANNER_FOODS, planConflicts, avoidLabels } from "./planner.js";
import { fileText, parsePlan, parseStudy, EXTRA_FOODS } from "./planparse.js";
import { SPORT_LIST, SPORT, kcalFor, pace, speed, newTrack, elapsed, addPoint, markGap, packRoute, makeMap, drawRoute, hereMarker, fitRoute } from "./sport.js";
import { MORE_FOODS } from "./foods.js";
import { EXD, LVL, TEMPLATES } from "./gymlib.js";
import { COACH as SPC } from "./coach.js";
import { spInit, spView, spAction, spEnter, spSubtitle, todayFor, kmTxt, injAction, openAnalysis, openInjuries, isDone as spIsDone, setDone as spSetDone, SP_COLOR } from "./sportapp.js";
import { TIERS, STD, tierOf, kgFor, repsFor, isBW, exerciseRanks, muscleRanks, GYM_MUSCLES, bodyMap, badge, suggest, makeGymPlan, NEW_LIB } from "./gym.js";

let sb = null;

(() => {
/* ================= utilidades ================= */
const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2,"0");
const iso = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseDay = s => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d); };
const addDays = (s,n) => { const d = parseDay(s); d.setDate(d.getDate()+n); return iso(d); };
const today = () => iso(new Date());
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const r0 = n => Math.round(+n||0);
const r1 = n => Math.round((+n||0)*10)/10;
const fmt = n => r0(n).toLocaleString("es-ES");
const rid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const MES = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const DIA = ["dom","lun","mar","mié","jue","vie","sáb"];
function dayLabel(s){ const t = today(); if (s===t) return "Hoy"; if (s===addDays(t,-1)) return "Ayer"; if (s===addDays(t,1)) return "Mañana";
  const d = parseDay(s); return DIA[d.getDay()]+" "+d.getDate()+" "+MES[d.getMonth()]; }
const longDay = s => { const d = parseDay(s); return DIA[d.getDay()]+" "+d.getDate()+" "+MES[d.getMonth()]; };
const shortDay = s => { const d = parseDay(s); return d.getDate()+" "+MES[d.getMonth()]; };
function fmtDur(ms){ const m = Math.max(0,Math.round(ms/60000)); return m>=60 ? Math.floor(m/60)+" h "+pad(m%60)+" min" : m+" min"; }
function clock(ms){ const s = Math.max(0,Math.floor(ms/1000)); const h=Math.floor(s/3600), m=Math.floor(s%3600/60); return (h? h+":"+pad(m) : m)+":"+pad(s%60); }
const e1rm = (kg,reps) => reps>0 ? kg*(1+reps/30) : kg;
const weekStart = s => { const d = parseDay(s); return addDays(s, -((d.getDay()+6)%7)); };

/* ================= catálogos ================= */
const LIB = [["Press banca","Pecho"],["Press inclinado con mancuernas","Pecho"],["Aperturas con mancuernas","Pecho"],["Cruces en polea","Pecho"],["Flexiones","Pecho"],
["Dominadas","Espalda"],["Jalón al pecho","Espalda"],["Remo con barra","Espalda"],["Remo con mancuerna","Espalda"],["Remo en polea baja","Espalda"],["Peso muerto","Espalda"],
["Press militar","Hombros"],["Press con mancuernas sentado","Hombros"],["Elevaciones laterales","Hombros"],["Pájaros","Hombros"],["Face pull","Hombros"],
["Curl con barra","Bíceps"],["Curl martillo","Bíceps"],["Curl en polea","Bíceps"],
["Extensión de tríceps en polea","Tríceps"],["Press francés","Tríceps"],["Fondos","Tríceps"],
["Sentadilla","Piernas"],["Sentadilla búlgara","Piernas"],["Prensa","Piernas"],["Extensión de cuádriceps","Piernas"],["Curl femoral","Piernas"],["Peso muerto rumano","Piernas"],["Zancadas","Piernas"],["Elevación de gemelos","Piernas"],
["Hip thrust","Glúteos"],["Patada de glúteo en polea","Glúteos"],
["Crunch abdominal","Core"],["Plancha","Core"],["Elevación de piernas colgado","Core"],["Rueda abdominal","Core"], ...NEW_LIB];
const TR = [[/^incline/,"Press inclinado con mancuernas"],[/^bench press|^bench$/,"Press banca"],[/romanian deadlift|^rdl/,"Peso muerto rumano"],[/^deadlift/,"Peso muerto"],
  [/bulgarian/,"Sentadilla búlgara"],[/^(back )?squat|^front squat/,"Sentadilla"],[/^(overhead|military|standing) press|^ohp/,"Press militar"],[/^(seated )?(dumbbell )?shoulder press|^arnold/,"Press con mancuernas sentado"],
  [/^pull ?up|^chin ?up/,"Dominadas"],[/lat pulldown|pulldown/,"Jalón al pecho"],[/seated (cable )?row|cable row/,"Remo en polea baja"],[/(single arm|one arm|dumbbell) row|row.*dumbbell/,"Remo con mancuerna"],[/bent over row|barbell row|^row/,"Remo con barra"],
  [/lateral raise/,"Elevaciones laterales"],[/rear delt|reverse fly/,"Pájaros"],[/face pull/,"Face pull"],[/hammer curl/,"Curl martillo"],[/curl.*cable|cable curl/,"Curl en polea"],[/leg curl|hamstring curl/,"Curl femoral"],[/(bicep|biceps|barbell|ez bar)? ?curl/,"Curl con barra"],
  [/pushdown|triceps? extension.*cable|rope/,"Extensión de tríceps en polea"],[/skull ?crusher|french press/,"Press francés"],[/dip/,"Fondos"],[/leg press/,"Prensa"],[/leg extension/,"Extensión de cuádriceps"],
  [/hip thrust|glute bridge/,"Hip thrust"],[/kickback/,"Patada de glúteo en polea"],[/lunge/,"Zancadas"],[/calf/,"Elevación de gemelos"],[/(chest )?fly|flye/,"Aperturas con mancuernas"],[/crossover|cable fly/,"Cruces en polea"],
  [/push ?up/,"Flexiones"],[/hanging (knee|leg) raise|leg raise/,"Elevación de piernas colgado"],[/ab wheel|rollout/,"Rueda abdominal"],[/plank/,"Plancha"],[/crunch|sit ?up/,"Crunch abdominal"]];
function suggestES(name){ const b = norm(name).replace(/\(.*?\)/g,"").replace(/\s+/g," ").trim(); for (const [re,t] of TR) if (re.test(b)) return t; return ""; }
const isKnown = n => LIB.some(x=>x[0]===n) || (S.exlib||[]).some(x=>x.name===n);
function unreviewed(){ return allExerciseNames().used.filter(n=>!isKnown(n)); }
function sessionsOf(n){ return S.workouts.filter(w=>w.exercises.some(e=>e.name===n)).length; }
const MUSCLES = ["Pecho","Espalda","Hombros","Bíceps","Tríceps","Piernas","Glúteos","Core","Otros"];
function muscleOf(name){
  const own = (S.exlib||[]).find(x=>x.name===name); if (own) return own.muscle || "Otros";
  const hit = LIB.find(x=>x[0]===name); if (hit) return hit[1];
  const n = name.toLowerCase();
  const rules = [[/hip thrust|glute|glúteo|gluteo|kickback/,"Glúteos"],[/leg curl|femoral|hamstring|rumano|romanian|stiff/,"Piernas"],
    [/bench|chest|pec|fly|flye|aperturas|cruces|push ?up|flexion|press banca|inclin/,"Pecho"],
    [/tricep|tríceps|skull|francés|dip|fondos|pushdown/,"Tríceps"],[/curl|bicep|bíceps|martillo|hammer/,"Bíceps"],
    [/squat|sentadilla|leg press|prensa|lunge|zancada|calf|gemelo|leg ext|cuádriceps|step/,"Piernas"],
    [/shoulder|lateral|overhead|military|militar|arnold|face pull|rear delt|pájaro|hombro/,"Hombros"],
    [/row|remo|pull|dominada|lat |jalón|chin|deadlift|peso muerto|back/,"Espalda"],
    [/crunch|plank|plancha|ab |abs|abdominal|core|leg raise|elevación de piernas|wheel/,"Core"]];
  for (const [re,m] of rules) if (re.test(n)) return m;
  return "Otros";
}
const FOODS = [
["Pechuga de pollo (cocinada)",165,31,0,3.6,"filete",150],["Pechuga de pavo (cocinada)",135,30,0,1,"filete",150],["Filete de ternera",158,26,0,6,"filete",150],
["Carne picada mixta",250,17,0,20,"ración",125],["Salmón",208,20,0,13,"filete",150],["Merluza",86,17,0,1.8,"filete",150],["Atún en lata (al natural)",116,26,0,1,"lata",56],
["Gambas cocidas",99,24,0.2,0.3,"ración",100],["Huevo",143,12.6,0.7,9.5,"unidad",60],["Clara de huevo",52,11,0.7,0.2,"unidad",33],["Jamón serrano",241,30,0,13,"loncha",15],
["Fiambre de pavo",104,18,3,2,"loncha",15],["Tofu",76,8,1.9,4.8,"ración",100],["Arroz blanco (cocido)",130,2.7,28,0.3,"plato",200],["Arroz integral (cocido)",112,2.6,23,0.9,"plato",200],
["Pasta (cocida)",158,5.8,31,0.9,"plato",200],["Quinoa (cocida)",120,4.4,21,1.9,"plato",180],["Patata cocida",87,1.9,20,0.1,"unidad",170],["Boniato asado",90,2,21,0.2,"unidad",150],
["Pan blanco",265,9,49,3.2,"rebanada",30],["Pan integral",247,13,41,3.4,"rebanada",30],["Copos de avena",389,16.9,66,6.9,"ración",40],["Cereales de desayuno",380,7,84,2,"bol",40],
["Lentejas (cocidas)",116,9,20,0.4,"plato",250],["Garbanzos (cocidos)",164,8.9,27,2.6,"plato",250],["Leche semidesnatada",46,3.4,4.8,1.6,"vaso",250],["Leche entera",64,3.2,4.7,3.6,"vaso",250],
["Bebida de avena",45,1,6.5,1.5,"vaso",250],["Yogur natural",61,3.5,4.7,3.3,"unidad",125],["Yogur griego",115,6,4,9,"unidad",125],["Yogur proteico",60,10,4,0.2,"unidad",120],
["Queso fresco batido 0%",46,8,3.5,0.2,"ración",125],["Queso curado",400,26,0,33,"loncha",20],["Mozzarella",280,28,3,17,"ración",60],["Proteína whey",380,78,6,5,"cacito",30],
["Plátano",89,1.1,23,0.3,"unidad",120],["Manzana",52,0.3,14,0.2,"unidad",180],["Naranja",47,0.9,12,0.1,"unidad",160],["Fresas",32,0.7,7.7,0.3,"taza",150],["Kiwi",61,1.1,15,0.5,"unidad",75],
["Sandía",30,0.6,7.6,0.2,"tajada",280],["Aguacate",160,2,8.5,14.7,"medio",80],["Brócoli",34,2.8,7,0.4,"ración",150],["Ensalada mixta",20,1.2,3.5,0.2,"plato",150],["Tomate",18,0.9,3.9,0.2,"unidad",120],
["Aceite de oliva",884,0,0,100,"cucharada",10],["Almendras",579,21,22,50,"puñado",25],["Nueces",654,15,14,65,"puñado",25],["Crema de cacahuete",588,25,20,50,"cucharada",16],
["Hummus",166,8,14,9.6,"ración",50],["Chocolate negro 85%",600,10,20,50,"onza",10],["Miel",304,0.3,82,0,"cucharada",20],["Galletas",480,7,68,20,"unidad",8],
["Tortilla de patata",196,6.5,14,13,"pincho",120],["Pizza",266,11,33,10,"porción",110],["Hamburguesa completa",250,13,24,11,"unidad",220],["Patatas fritas de bolsa",536,7,53,35,"bolsa",40],
["Café con leche",30,1.9,2.8,1.2,"taza",200],["Zumo de naranja",45,0.7,10,0.2,"vaso",200],["Refresco de cola",42,0,10.6,0,"lata",330],["Cerveza",43,0.5,3.6,0,"caña",200]
];
for (const r of MORE_FOODS) if (!FOODS.some(x => x[0].toLowerCase() === r[0].toLowerCase())) FOODS.push(r);
FOODS.splice(0, FOODS.length, ...FOODS.map(([name,kcal,p,c,f,sn,sg]) => ({name,kcal,p,c,f,servings:[{n:sn,g:sg}]})));
// búsqueda sin tildes y por varias palabras ("pollo asado", "platano")
const fnorm = s => String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
function foodMatch(name, q){ const n = fnorm(name), w = fnorm(q).split(/\s+/).filter(Boolean); if (!w.length) return 1; if (!w.every(x => n.includes(x))) return 0; return n.startsWith(w[0]) ? 3 : n.split(/[^a-z0-9ñ]+/).some(t => t.startsWith(w[0])) ? 2 : 1; }
const MEALS = ["Desayuno","Comida","Cena","Snacks","Intra"];
const INTRA = "Intra";

/* ================= estado y almacenamiento ================= */
const S = { workouts:[], diary:{}, foods:[], routines:[], exlib:[], body:{},
  settings:{kcal:2200,p:140,c:230,f:70,days:4,rest:90,stepGoal:10000,addEx:false}, active:null, media:{}, health:{days:{}, wos:[]} };
let tab = "home", day = today(), metric = "kg", progEx = "";
let memMode = false, activeLoaded = false, user = null;
const AI_ON = false;   // IA de pago desactivada (no cuesta nada)
const SIGNUP_OPEN = import.meta.env.VITE_ALLOW_SIGNUP === "true";
const TRAIN_ON = true;   // pestaña Gym
const STRAVA_SOON = true;   // Strava oculto por ahora (poner false para volver a mostrarlo)
const INVITE_REQUIRED = import.meta.env.VITE_INVITE_REQUIRED === "true";
const smp = AI_ON ? {} : null;
const MAX_VIDEO_MB = 50;
let rest = null, audio = null, banner = "", importState = null;

function applyDoc(id, v){
  if (id.startsWith("w-")) { S.workouts = S.workouts.filter(w=>"w-"+w.id!==id); if (v) S.workouts.push(v); S.workouts.sort((a,b)=>b.start-a.start); }
  else if (id.startsWith("d-")) { if (v && v.entries && v.entries.length) S.diary[id.slice(2)] = v.entries; else delete S.diary[id.slice(2)]; }
  else if (id==="settings") S.settings = {...S.settings, ...(v||{})};
  else if (id==="foods") S.foods = v?.list || [];
  else if (id==="plan") S.plan = v?.days || {};
  else if (id==="plandates") S.planDates = v?.days ? v : null;
  else if (id==="routines") S.routines = v?.list || [];
  else if (id==="exlib") S.exlib = v?.list || [];
  else if (id==="body") S.body = v?.log || {};
  else if (id==="active") S.active = v || null;
  else if (id==="media"){ S.media = JSON.parse(JSON.stringify(v?.map || {})); for (const m of Object.values(S.media)) m.url = mediaUrls[m.id] || ""; queueMediaUrls(); }
  else if (id==="health") S.health = {days:v?.days||{}, wos:v?.wos||[]};
  else if (id==="fast") S.fast = {active:v?.active||null, log:v?.log||[], plan:v?.plan||16};
  else if (id==="strava") S.strava = v?.connected ? v : null;
  else if (id==="garmin") S.garmin = v?.connected ? v : null;
  else if (id==="whoop") S.whoop = v?.connected ? v : null;
  else if (id==="aiplan") S.aiplan = v?.plan ? v : null;
  else if (id==="sports") S.sports = v?.list || [];
  else if (id==="sportcoach") S.scoach = v?.plans || {};
  else if (id==="races") S.races = v?.list || [];
  else if (id==="xlplan") S.xlplan = v?.weeks ? v : null;
  else if (id==="injuries"){ S.injuries = v?.list || []; S.injConsent = !!v?.consent; }
  else if (id==="zones") S.zones = v?.map || {};
}
let q = Promise.resolve();
function enqueue(fn){ const p = q.then(fn); q = p.catch(()=>{}); return p; }
const strip = (id, v) => { if (id!=="media" || !v?.map) return v; const map = {}; for (const [k,m] of Object.entries(v.map)) map[k] = {id:m.id, type:m.type}; return {map}; };
const sent = new Map();                                  // id → lo último que este dispositivo guardó
const canon = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);
async function put(id, v){
  applyDoc(id, v); sent.set(id, canon(strip(id, v)));
  try { await enqueue(async () => { const { error } = await sb.from("docs").upsert({user_id:user.id, id, data:strip(id, v)}); if (error) throw error; }); return true; }
  catch(e){ console.error(e); setBanner("No se pudo guardar el último cambio. Revisa la conexión e inténtalo otra vez."); return false; }
}
async function putMany(pairs, onProgress){
  pairs.forEach(([id,v]) => { applyDoc(id, v); sent.set(id, canon(strip(id, v))); });
  try { for (let i=0; i<pairs.length; i+=100){ const rows = pairs.slice(i,i+100).map(([id,v]) => ({user_id:user.id, id, data:strip(id, v)}));
      await enqueue(async () => { const { error } = await sb.from("docs").upsert(rows); if (error) throw error; }); onProgress?.(Math.min(i+100, pairs.length), pairs.length); }
    return true; }
  catch(e){ console.error(e); setBanner("No se pudo guardar todo. Revisa la conexión e inténtalo otra vez."); return false; }
}
async function del(id){
  applyDoc(id, null); sent.set(id, null);
  try { await enqueue(async () => { const { error } = await sb.from("docs").delete().eq("user_id", user.id).eq("id", id); if (error) throw error; }); return true; }
  catch(e){ console.error(e); setBanner("No se pudo borrar. Inténtalo otra vez."); return false; }
}
const putDay = d => S.diary[d]?.length ? put("d-"+d, {entries:S.diary[d]}) : del("d-"+d);
function setBanner(t){ banner = t; const b = $("bannerBox"); if (b){ b.textContent = t; b.hidden = !t; } }

/* ---- vídeos (Supabase Storage, carpeta privada por usuario) ---- */
const mediaUrls = {}; let mediaT = null;
function queueMediaUrls(){ clearTimeout(mediaT); mediaT = setTimeout(resolveMediaUrls, 50); }
async function resolveMediaUrls(){
  if (!sb || !user) return; const missing = Object.values(S.media).map(m=>m.id).filter(id => id && !mediaUrls[id]); if (!missing.length) return;
  const { data, error } = await sb.storage.from("videos").createSignedUrls(missing, 60*60*24*7); if (error || !data) return;
  for (const d of data) if (d.signedUrl) mediaUrls[d.path] = d.signedUrl;
  for (const m of Object.values(S.media)) m.url = mediaUrls[m.id] || "";
  if (sheetCtx?.kind==="exinfo"){ const prev = sheetCtx.prev; openExInfo(sheetCtx.name, sheetCtx.from); sheetCtx.prev = prev; }
  render();
}
const assets = {
  async upload(file){ const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g,"");
    const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from("videos").upload(path, file, {contentType:file.type || undefined, upsert:false});
    if (error) throw {code: /mime|type/i.test(error.message) ? "invalid_request" : "upload", message:error.message};
    const { data } = await sb.storage.from("videos").createSignedUrl(path, 60*60*24*7); mediaUrls[path] = data?.signedUrl || "";
    return {id:path, url:mediaUrls[path], contentType:file.type}; },
  async delete(path){ await sb.storage.from("videos").remove([path]); }
};

/* ---- descargas ---- */
const dl = { async save({filename, data}){
  const blob = data instanceof Blob ? data : new Blob([data], {type: filename.endsWith(".json") ? "application/json" : "text/csv;charset=utf-8"});
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };

/* ---- IA (función /api/estimate en Vercel) ---- */
async function aiEstimate(text, image){
  const { data:{ session } } = await sb.auth.getSession();
  const r = await fetch("/api/estimate", {method:"POST", headers:{"content-type":"application/json", authorization:"Bearer " + (session?.access_token || "")}, body:JSON.stringify({text, image})});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw {code: j.code || (r.status===429 ? "rate_limited" : r.status===401 ? "not_granted" : r.status===402 ? "premium" : r.status===404 ? "disabled" : "error")};
  return j;
}

/* ---- arranque: sesión, carga de datos y sincronización en vivo ---- */
let renderT = null, renderPending = false;
const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest("#main, #sheet"); };
const scheduleRender = () => { clearTimeout(renderT); renderT = setTimeout(() => { if (typing()) renderPending = true; else render(); }, 120); };
document.addEventListener("focusout", () => { if (renderPending) setTimeout(() => { if (renderPending && !typing()){ renderPending = false; render(); } }, 60); });
async function loadAll(){
  const rows = []; for (let from = 0;; from += 1000){
    const { data, error } = await sb.from("docs").select("id,data").order("id").range(from, from+999);
    if (error) throw error; rows.push(...data); if (data.length < 1000) break; }
  Object.assign(S, {injuries:[], injConsent:false, xlplan:null, races:[], zones:{}, scoach:{}, sports:[], fast:null, strava:null, garmin:null, whoop:null, aiplan:null, plan:{}, planDates:null, workouts:[], diary:{}, foods:[], routines:[], exlib:[], body:{}, media:{}, health:{days:{}, wos:[]}, settings:{kcal:2200,p:140,c:230,f:70,days:4,rest:90,stepGoal:10000,addEx:false}, active:null});
  for (const r of rows) applyDoc(r.id, r.data);
  activeLoaded = true;
}
async function start(u){
  if (user) return; user = u; $("auth").hidden = true; $("app").hidden = false;
  setBanner("Cargando tus datos…"); render();
  try { await loadAll(); setBanner(""); loadPremium(); } catch(e){ console.error(e); setBanner("No se pudieron cargar tus datos. Revisa la conexión y vuelve a abrir la app."); }
  render(); checkHash(); stravaSync(false);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) stravaSync(false); });
  if (!S.settings.onboarded && !location.hash.includes("watch")) openGoalWizard(true);
  sb.channel("docs-" + user.id).on("postgres_changes", {event:"*", schema:"public", table:"docs", filter:`user_id=eq.${user.id}`}, p => {
    const id = p.new?.id ?? p.old?.id; if (!id || id==="active") return;
    const v = p.eventType==="DELETE" ? null : p.new.data;
    if (sent.has(id) && sent.get(id) === (v == null ? null : canon(v))) return;   // es nuestro propio cambio: ya está en pantalla
    applyDoc(id, v); scheduleRender();
  }).subscribe();
}
function authView(mode, msg){
  if (mode==="signup" && !SIGNUP_OPEN) mode = "login";
  const A = $("auth"); A.hidden = false; $("app").hidden = true;
  const m = msg ? `<p class="${msg.ok?"note":"msg"}" style="${msg.ok?"color:var(--ok)":""}">${esc(msg.t)}</p>${msg.resend?`<button type="button" class="btn soft" data-resend="${esc(msg.resend)}">Reenviar email de confirmación</button>`:""}` : "";
  if (mode==="reset"){ A.className = "auth"; A.innerHTML = `<form class="auth-card" id="fReset"><h1>Nueva contraseña</h1><label class="f">Contraseña nueva<input id="aPass" type="password" minlength="6" required autocomplete="new-password"></label>${m}<button class="btn" type="submit">Guardar contraseña</button></form>`; return; }
  const signup = mode==="signup", forgot = mode==="forgot";
  const card = `<form class="auth-card" id="fAuth" data-mode="${mode}">
    <div class="brand"><span class="brand-mark" aria-hidden="true"></span><h1>BEINGHEALTHY</h1></div>
    <p class="note">${signup?(INVITE_REQUIRED?"Crea tu cuenta con tu email. Necesitas el código de invitación que te han pasado.":"Crea tu cuenta para guardar tus entrenos y comidas."):forgot?"Te enviamos un email para cambiar la contraseña.":SIGNUP_OPEN?"Tus entrenos, comidas y progreso en un solo sitio.":"Acceso solo por invitación. Entra con el email y la contraseña que te han dado."}</p>
    <label class="f">Email<input id="aEmail" type="email" required autocomplete="email"></label>
    ${forgot?"":`<label class="f">Contraseña${signup?" (mín. 6 caracteres)":""}<input id="aPass" type="password" minlength="6" required autocomplete="${signup?"new-password":"current-password"}"></label>`}
    ${signup?`<label class="consent"><input type="checkbox" id="aConsent" required> <span>He leído y acepto los <a href="/terminos.html" target="_blank" rel="noopener">términos de uso</a> y la <a href="/privacidad.html" target="_blank" rel="noopener">política de privacidad</a>, y doy mi consentimiento expreso para que se traten los datos de salud que yo introduzca (peso, comidas, entrenos y actividad).</span></label>`:""}
    ${signup&&INVITE_REQUIRED?`<label class="f">Código de invitación<input id="aInvite" required autocomplete="off" autocapitalize="characters" placeholder="ABCD-1234"></label>`:""}
    ${m}<button class="btn" type="submit">${signup?"Crear cuenta":forgot?"Enviar email":"Entrar"}</button>
    <div class="auth-links">${signup?`<button type="button" class="link" data-auth="login">Ya tengo cuenta</button>`:SIGNUP_OPEN?`<button type="button" class="link" data-auth="signup">Crear cuenta</button>`:"<span></span>"}
      ${forgot?`<button type="button" class="link" data-auth="login">Volver</button>`:`<button type="button" class="link" data-auth="forgot">He olvidado mi contraseña</button>`}</div>
    <p class="note legal"><a href="/terminos.html" target="_blank" rel="noopener">Términos</a> · <a href="/privacidad.html" target="_blank" rel="noopener">Privacidad</a></p></form>`;
  A.className = "landing"; A.innerHTML = landingHTML(card, mode);
}
const ICONS = {
  pie:'<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>',
  doc:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  report:'<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  lift:'<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  food:'<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2.5 1-4 3.5-4 7v3h4"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  play:'<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l6-3.5z"/>',
  watch:'<rect x="6" y="6" width="12" height="12" rx="3"/><path d="M9 6l1-3h4l1 3M9 18l1 3h4l1-3M12 9.5V12l1.5 1.5"/>',
  swap:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>',
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M16 8v8"/>',
  ring:'<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 8 8"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
  fire:'<path d="M12 21c-3.9 0-7-2.8-7-6.5 0-3.2 2.4-5.2 3.6-7.5.6 1.8 1.6 2.8 2.9 3.3C11.3 7.5 12.5 4.8 15 3c-.3 3 3.9 5.6 3.9 11.2C18.9 18.3 15.9 21 12 21z"/>'};
const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;
function landingHTML(card, mode){
  const feat = (k,t,d) => `<div class="lf-item"><span class="lf-ic">${ic(k)}</span><h3>${t}</h3><p>${d}</p></div>`;
  const faq = (q,a) => `<details class="lf-faq"><summary>${q}</summary><p>${a}</p></details>`;
  return `<header class="lh"><div class="lh-in"><a class="brand" href="/"><span class="brand-mark" aria-hidden="true"></span><b>BEINGHEALTHY</b></a>
      <div class="lmenu-links">
        <details class="ldrop"><summary>Funciones <span aria-hidden="true">▾</span></summary>
          <div class="ldrop-p">
            <a href="#sec-free"><b>🍽️ Tu plan y tu diario</b><small>Plan ya puesto, gramos y ✓, calorías y macros</small></a>
            <a href="#sec-free"><b>🥦 Nutrientes</b><small>Fibra, azúcar, sal, vitaminas y minerales</small></a>
            <a href="#sec-prem"><b>✨ Plan a medida</b><small>Tu menú semanal con gramos, al momento</small></a>
            <a href="#sec-prem"><b>📄 Estudio del nutricionista</b><small>Sube el PDF o una foto y se usa en tu plan</small></a>
            <a href="#sec-prem"><b>⏱️ Ayuno y 📊 informe semanal</b><small>Cronómetro de ayuno y resumen de tu semana</small></a>
            <a href="#sec-prem"><b>🔗 Garmin y WHOOP</b><small>Tus entrenos y calorías quemadas, solos</small></a>
          </div></details>
        <a href="#sec-prem">Premium</a><a href="#sec-faq">Preguntas</a></div>
      <nav>${SIGNUP_OPEN?`<button class="btn soft lnav-cta" data-auth="signup" data-go>Crear cuenta</button>`:""}<button class="btn ghost" data-auth="login" data-go>Entrar</button>
        <details class="lburger"><summary aria-label="Abrir menú"><span></span><span></span><span></span></summary>
          <div class="lburger-p">
            <a href="#sec-free">🍽️ Funciones</a><a href="#sec-prem">⭐ Premium</a><a href="#sec-steps">🚀 Cómo empezar</a><a href="#sec-faq">❓ Preguntas frecuentes</a>
            ${SIGNUP_OPEN?`<button class="btn" data-auth="signup" data-go>Crear cuenta gratis</button>`:""}<button class="btn ghost" data-auth="login" data-go>Entrar</button>
          </div></details></nav></div></header>
    <section class="hero"><div class="hero-txt">
        <span class="kicker">Gratis · En el móvil y el ordenador</span>
        <h1>Tu dieta, <em>al gramo</em>, sin complicarte.</h1>
        <p class="lead">Tu plan de comidas hecho a tu medida (o el de tu nutricionista), ya puesto cada día. Escribe los gramos, marca ✓ y la app calcula tus calorías, tus macros y hasta tus vitaminas.</p>
        <div class="hero-cta">${SIGNUP_OPEN?`<button class="btn big" data-auth="signup" data-go>Crear cuenta gratis</button>`:""}<button class="btn ghost big" data-auth="login" data-go>Ya tengo cuenta</button></div>
        <p class="note">Funciona en iPhone, Android y ordenador. Se instala en la pantalla de inicio como una app.</p>
      </div>
      <div class="hero-side">
        <div class="phone ph3" aria-hidden="true">
          <div class="p3-bar"><b>Hoy</b><span class="p3-av">A</span></div>
          <div class="p3-wk">${["L","M","X","J","V","S","D"].map((l,i) => `<span class="${i<3?"on":""} ${i===3?"t":""}"><small>${l}</small><i>${i<3?"✓":""}</i></span>`).join("")}</div>
          <div class="p3-card"><div class="p3-arc"><svg viewBox="0 0 240 132"><path d="M20 120 A100 100 0 0 1 220 120" pathLength="100" class="bg"/><path d="M20 120 A100 100 0 0 1 220 120" pathLength="100" class="fg" style="stroke-dasharray:72 100"/></svg><span><b>624</b><small>kcal por comer</small></span></div>
            <div class="p3-chips"><span class="p">Proteína <b>118/140 g</b></span><span class="c">Carbos <b>165/230 g</b></span><span class="f">Grasa <b>48/70 g</b></span></div></div>
          <div class="p3-sec"><b>Comidas</b><span>Mira el diario</span></div>
          <div class="p3-grid"><div class="c1"><b>Desayuno</b><small>412 kcal · Avena, plátano</small></div><div class="c2"><b>Comida</b><small>640 kcal · Pollo con arroz</small></div>
            <div class="c0"><b>Cena</b><span>Regístralo</span></div><div class="c0"><b>Snacks</b><span>Regístralo</span></div></div>
          <div class="p3-intra"><span>⚡</span><div><b>Intra · durante el entreno</b><small>1:45 · ≈ 1.250 kcal · 105 g de hidratos</small></div></div>
          <div class="p3-nav"><span class="on">Hoy</span><span>Diario</span><span>Nutrientes</span><span>Progreso</span><i>+</i></div>
        </div>
      </div>
    </section>
    <section class="lf" id="sec-free"><h2 class="lsec">Todo lo que necesitas para comer bien</h2>
      <div class="lf-grid">
        ${feat("food","Tu plan, ya puesto","Mete tu plan semanal o de un mes y cada día aparece en su desayuno, comida, cena y snacks. Solo escribes los gramos y marcas ✓.")}
        ${feat("ring","Calorías y macros del día","Tarjetas claras con lo que llevas y lo que te queda: calorías, proteínas, hidratos y grasas, y tu semana de un vistazo.")}
        ${feat("pie","Nutrientes como un profesional","Fibra, azúcar, grasas saturadas, sal, potasio, calcio, hierro y vitaminas de cada día o de la semana, con tu objetivo y lo que te falta.")}
        ${feat("target","Tu objetivo, calculado","Con tu peso, altura, edad y actividad te proponemos calorías y proteína. Si tu plan trae objetivo por día, se usa ese.")}
        ${feat("chart","Tu progreso a la vista","Peso corporal y calorías de las últimas semanas, para ver la tendencia y no fijarte en un solo día.")}
        ${feat("fire","Racha de días","Cada día que apuntas suma a tu racha. Ver la llama encendida ayuda a no saltarse días.")}
        ${feat("swap","Trae tus datos","Importa tu plan de comidas o tu historial de MyFitnessPal, y descarga los tuyos cuando quieras.")}
        ${feat("lock","Privado","Tus datos solo los ves tú. Puedes descargarlos o borrar tu cuenta en cualquier momento.")}
      </div></section>
    <section class="lf lprem" id="sec-prem"><h2 class="lsec">Con Premium, como tener un entrenador</h2><p class="note lprem-sub">3 € al mes · por Bizum · sin permanencia</p>
      <div class="lf-grid">
        ${feat("spark","Plan de nutrición a medida","Respondes unas preguntas (objetivo, entrenos, lo que te gusta y lo que no) y te crea al momento tu menú semanal con platos, gramos y calorías. Cambias los platos que quieras.")}
        ${feat("doc","Sube el estudio de tu nutricionista","PDF o foto: la app lee tu metabolismo, % de grasa, masa muscular, proteína recomendada… y crea el plan con esos datos. Si trae menú, lo carga tal cual.")}
        ${feat("scan","Foto al código de barras","Haz una foto al código del paquete y la app trae sus calorías, macros, fibra, azúcar y sal.")}
        ${feat("timer","Ayuno intermitente","Cronometra tus ayunos 16:8, 18:6… con un anillo de progreso y tu historial.")}
        ${feat("report","Informe semanal","Tu media de calorías y proteína, los días que cumpliste, tu mejor día, tu peso y un consejo cada semana.")}
        ${feat("link","Garmin y WHOOP","Tus entrenos llegan solos con las calorías que has quemado, y con WHOOP también tu recuperación.")}
      </div></section>
    <section class="lsteps" id="sec-steps"><h2 class="lsec">Empieza en un minuto</h2>
      <ol><li><b>Crea tu cuenta</b><span>Con tu email y una contraseña. Confirma desde el correo que te llega.</span></li>
        <li><b>Pon tu objetivo o tu plan</b><span>Calcula tus calorías en un paso, mete el plan que ya sigues o crea uno a tu medida.</span></li>
        <li><b>Apunta lo que comes</b><span>Gramos y ✓, o el botón + para registrar rápido. Lo demás lo calcula la app.</span></li></ol></section>
    <section class="lauth" id="lauth"><div class="lauth-txt"><h2 class="lsec">${mode==="signup"?"Crea tu cuenta":mode==="forgot"?"Recupera tu contraseña":"Entra en tu cuenta"}</h2><p class="note">${mode==="signup"?"Es gratis. Solo necesitas un email.":mode==="forgot"?"Te enviamos un enlace para elegir una nueva.":"¿Aún no tienes cuenta? Créala gratis en un minuto."}</p></div>${card}</section>
    <section class="lfaqs" id="sec-faq"><h2 class="lsec">Preguntas frecuentes</h2>
      ${faq("¿Cuánto cuesta?","La app es gratis. El plan a medida, la foto al código de barras y el resto de extras son Premium: 3 € al mes, que se pagan por Bizum desde la propia app. No se renueva solo: cada mes decides si sigues.")}
      ${faq("¿Tengo que descargar algo?","No. Es una web que funciona en el navegador. En el iPhone, abre la web en Safari, pulsa Compartir y «Añadir a pantalla de inicio» para tenerla como una app.")}
      ${faq("¿Puedo meter la dieta que ya sigo?","Sí. En Perfil › Mi plan de comidas importas tu plan o lo montas a mano. Con Premium también puedes subir el PDF o una foto del plan o estudio de tu nutricionista. A partir de ahí, cada día te aparece ya puesto.")}
      ${faq("¿Cómo funciona el plan a medida?","Respondes unas preguntas (o subes el estudio de tu nutricionista) y la app calcula tus calorías y macros y monta un menú de lunes a domingo con recetas sencillas españolas y sus gramos. Respeta alergias y lo que no comes, y puedes cambiar cualquier plato.")}
      ${faq("¿Qué relojes y apps se pueden conectar?","Con Premium, Garmin y WHOOP. Tus entrenos aparecen con sus calorías y, si quieres, se suman a lo que puedes comer ese día.")}
      ${faq("¿Y si un producto no sale al hacerle la foto?","Los datos vienen de Open Food Facts, una base de datos abierta. Si un producto no está, créalo en «Crear» copiando la etiqueta y se queda guardado para la próxima vez.")}
      ${faq("¿Puedo pasar mis datos de MyFitnessPal?","Sí. Exporta el archivo «Nutrition Summary» desde la web de MyFitnessPal e impórtalo en Perfil › Importar.")}
      ${faq("¿Quién puede ver mis datos?","Solo tú. Cada cuenta ve únicamente sus propios datos. Más detalles en la política de privacidad.")}
      ${faq("¿Sirve como consejo médico o nutricional?","No. Es una herramienta para registrar lo que comes y ver tu progreso. Las calorías propuestas son orientativas: para un plan de dieta, consulta a un dietista-nutricionista.")}
    </section>
    <footer class="lfoot"><span>© ${new Date().getFullYear()} BEINGHEALTHY</span><span><a href="/terminos.html">Términos</a> · <a href="/privacidad.html">Privacidad</a></span></footer>`;
}
document.addEventListener("click", e => {
  const a = e.target.closest(".lh a[href^='#sec-']");
  if (a){ e.preventDefault(); document.getElementById(a.getAttribute("href").slice(1))?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth", block:"start"}); }
  document.querySelectorAll(".ldrop[open], .lburger[open]").forEach(d => { if (!d.contains(e.target) || a || e.target.closest("[data-auth]")) d.open = false; });
});
document.addEventListener("keydown", e => { if (e.key === "Escape") document.querySelectorAll(".ldrop[open], .lburger[open]").forEach(d => d.open = false); });
document.addEventListener("click", async e => { const rs = e.target.closest("[data-resend]");
  if (rs){ rs.disabled = true; const { error } = await sb.auth.resend({type:"signup", email:rs.dataset.resend, options:{emailRedirectTo:location.origin}});
    authView("login", error ? {t: /rate|seconds|limit/i.test(error.message) ? "Espera un minuto antes de pedir otro email." : "No se pudo reenviar. Inténtalo en un rato."} : {ok:true, t:"Te hemos enviado otro email de confirmación. Revisa también el spam."}); return; }
  const b = e.target.closest("[data-auth]"); if (!b) return; authView(b.dataset.auth);
  if (b.hasAttribute("data-go")) setTimeout(() => { $("lauth")?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth", block:"start"}); $("aEmail")?.focus({preventScroll:true}); }, 30); });
document.addEventListener("input", e => { if (/^c(Sex|Age|H|W|Act|Goal)$/.test(e.target.id)){ const t = coachTarget(coachVals()), el = $("cTarget"); if (el) el.innerHTML = t ? `${t.fromStudy ? "Objetivo según tu estudio" : "Tu objetivo"}: <b>${fmt(t.kcal)} kcal</b> · <b>${t.p} g</b> proteína · ${t.c} g hidratos · ${t.f} g grasa` : "Rellena edad, altura y peso para calcular tu objetivo."; if ($("cGo")) $("cGo").disabled = !t; } });
document.addEventListener("change", e => { if (/^c(Sex|Act|Goal)$/.test(e.target.id)) e.target.dispatchEvent(new Event("input", {bubbles:true})); });
document.addEventListener("submit", async e => {
  if (e.target.id==="fAuth"){ e.preventDefault(); const mode = e.target.dataset.mode, email = $("aEmail").value.trim(), pass = $("aPass")?.value, btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    if (mode==="login"){ const { error } = await sb.auth.signInWithPassword({email, password:pass}); if (error && /confirm/i.test(error.message)){ authView("login", {t:"Confirma tu email antes de entrar: revisa tu bandeja de entrada y la carpeta de spam.", resend:email}); }
      else if (error) authView("login", {t: /confirm/i.test(error.message) ? "Confirma tu email antes de entrar (revisa tu bandeja de entrada)." : SIGNUP_OPEN ? "Email o contraseña incorrectos." : "Email o contraseña incorrectos. Si aún no tienes acceso, pídeselo a quien te pasó el enlace."}); }
    else if (mode==="signup"){ const invite = ($("aInvite")?.value || "").trim().toUpperCase();
      const meta = {consent_at:new Date().toISOString(), consent_version:"2026-11"}; if (invite) meta.invite = invite;
      const { data, error } = await sb.auth.signUp({email, password:pass, options:{emailRedirectTo:location.origin, data:meta}});
      if (error) authView("signup", {t: /registered|exists/i.test(error.message) ? "Ya hay una cuenta con ese email. Entra con tu contraseña." : /password/i.test(error.message) ? "La contraseña debe tener al menos 6 caracteres." : /signups? (are )?not allowed|disabled/i.test(error.message) ? "El registro está cerrado ahora mismo." : /rate|limit/i.test(error.message) ? "Demasiados intentos. Espera unos minutos." : INVITE_REQUIRED ? "Ese código de invitación no es válido o ya se ha usado." : "No se pudo crear la cuenta. Inténtalo otra vez."});
      else if (!data.session) authView("login", {ok:true, t:"Te hemos enviado un email para confirmar la cuenta. Ábrelo y luego entra aquí. Si no llega, mira en spam.", resend:email}); }
    else { const { error } = await sb.auth.resetPasswordForEmail(email, {redirectTo:location.origin}); authView("login", error ? {t:"No se pudo enviar el email."} : {ok:true, t:"Si existe una cuenta con ese email, te llegará un enlace para cambiar la contraseña."}); } }
  if (e.target.id==="fReset"){ e.preventDefault(); const { error } = await sb.auth.updateUser({password:$("aPass").value});
    if (error) authView("reset", {t:"No se pudo cambiar. Usa al menos 6 caracteres."}); else { $("auth").hidden = true; if (!user){ const { data:{ session } } = await sb.auth.getSession(); if (session) start(session.user); } } }
});
async function init(){
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key){ $("auth").hidden = false; $("auth").innerHTML = `<div class="auth-card"><h1>Falta configuración</h1><p class="note">Añade VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en las variables de entorno (archivo .env en local o en Vercel) y vuelve a desplegar.</p></div>`; return; }
  sb = createClient(url, key);
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev==="PASSWORD_RECOVERY") { authView("reset"); return; }
    if (ev==="SIGNED_OUT") { location.reload(); return; }
    if (session?.user && !user && ev!=="INITIAL_SESSION") setTimeout(() => start(session.user), 0);
  });
  const { data:{ session } } = await sb.auth.getSession();
  if (session?.user && !location.hash.includes("type=recovery")) start(session.user); else if (!location.hash.includes("type=recovery")) authView("login");
}
async function deleteAccount(){
  const { data:{ session } } = await sb.auth.getSession();
  const r = await fetch("/api/delete-account", {method:"POST", headers:{authorization:"Bearer " + (session?.access_token || "")}});
  const j = await r.json().catch(() => ({})); return {ok:r.ok, code:j.code};
}
async function deleteAllData(){
  const { error } = await sb.from("docs").delete().eq("user_id", user.id);
  const paths = Object.values(S.media).map(m=>m.id).filter(Boolean);
  const { data:files } = await sb.storage.from("videos").list(user.id, {limit:1000});
  const all = [...new Set([...paths, ...(files||[]).map(f=>`${user.id}/${f.name}`)])];
  if (all.length) await sb.storage.from("videos").remove(all);
  return !error;
}

/* ================= cálculos ================= */
const doneSets = w => w.exercises.reduce((n,e)=>n+e.sets.length,0);
const volume = w => w.exercises.reduce((v,e)=>v+e.sets.reduce((a,s)=>a+(+s.kg||0)*(+s.reps||0),0),0);
function prevFor(name){ for (const w of S.workouts){ const e = w.exercises.find(x=>x.name===name); if (e) return e.sets; } return null; }
function allExerciseNames(){ const used = []; for (const w of S.workouts) for (const e of w.exercises) if (!used.includes(e.name)) used.push(e.name);
  const rest = [...LIB.map(x=>x[0]), ...S.exlib.map(x=>x.name)].filter(n=>!used.includes(n)); return {used, all:[...used, ...rest]}; }
const dayTotals = d => (S.diary[d]||[]).reduce((t,e)=>({kcal:t.kcal+(+e.kcal||0),p:t.p+(+e.p||0),c:t.c+(+e.c||0),f:t.f+(+e.f||0)}),{kcal:0,p:0,c:0,f:0});
const workoutDays = () => new Set(S.workouts.map(w=>iso(new Date(w.start))));
function bestsBefore(name, beforeStart){ let kg=0, rm=0, has=false;
  for (const w of S.workouts) if (w.start<beforeStart) for (const e of w.exercises) if (e.name===name) for (const s of e.sets){ has=true; kg=Math.max(kg,+s.kg||0); rm=Math.max(rm,e1rm(+s.kg||0,+s.reps||0)); }
  return {kg,rm,has}; }

/* ================= render principal ================= */
function themePref(){ try { return localStorage.getItem("bh-theme") || "auto"; } catch { return "auto"; } }
function setTheme(v){ try { localStorage.setItem("bh-theme", v); } catch {} applyTheme(); }
function applyTheme(){ const v = themePref(), r = document.documentElement; if (v === "auto") delete r.dataset.theme; else r.dataset.theme = v;
  const dark = v === "dark" || (v === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute("content", dark ? "#120F24" : "#F1EFFA")); }
function render(){
  if (!TRAIN_ON && tab==="train") tab = "home";
  const SP = sportsOn(); if (!SP && tab === "train") tab = "home";
  const tb = $("tabbar"); tb.classList.toggle("six", SP); tb.querySelector('[data-tab="train"]').hidden = !SP; tb.querySelector('[data-tab="profile"]').hidden = true;
  document.querySelectorAll("#tabbar button").forEach(b => { b.toggleAttribute("aria-current", b.dataset.tab===tab); if (b.dataset.tab===tab) b.setAttribute("aria-current","page");
    b.classList.toggle("live", b.dataset.tab==="train" && !!S.active); });
  const TT = {home:"Hoy", train:"Deportes", food:"Diario", nutri:"Nutrición", progress:"Progreso"};
  const ini = ((user?.email || "?")[0] || "?").toUpperCase();
  const appbar = TT[tab] ? `<div class="appbar"><b class="ab-t">${TT[tab]}</b>${isPremium() ? "" : `<button class="prem-pill" data-act="prof-sec" data-k="premium">Pásate a Premium</button>`}<button class="ab-av" data-act="tab" data-tab="profile" aria-label="Perfil y ajustes">${esc(ini)}</button></div>` : "";
  const top = appbar + (trk ? `<button class="trk-pill" data-act="fab-sport"><i aria-hidden="true"></i>${esc(SPORT[trk.type]?.n||"Actividad")} · <span data-trk>${clock(elapsed(trk)*1000)}</span>${trk.status==="pause"?" · en pausa":""}<span class="prof-ch" aria-hidden="true">›</span></button>` : "") + `<div id="bannerBox" class="banner" ${banner?"":"hidden"}>${esc(banner)}</div>`;
  const views = {home:viewHome, train:viewTrain, food:viewFood, nutri:viewNutri, progress:viewProgress, profile:viewProfile};
  renderPending = false; const y = scrollY;
  $("main").innerHTML = top + views[tab]();
  const fresh = tab !== lastTab;
  if (fresh){ lastTab = tab; $("main").classList.remove("enter"); void $("main").offsetWidth; $("main").classList.add("enter");
    requestAnimationFrame(() => document.querySelectorAll("[data-ring]").forEach(el => el.style.strokeDashoffset = el.dataset.ring)); }
  else { $("main").classList.remove("enter"); document.querySelectorAll("[data-ring]").forEach(el => { el.style.transition = "none"; el.style.strokeDashoffset = el.dataset.ring; }); if (scrollY !== y) scrollTo(0, y); }
  document.body.classList.remove("sportapp");
  if (tab==="profile" && profSec==="admin") drawAdmin();
  tick();
}
let lastTab = null;

/* ---------- confeti ---------- */
function confetti(){
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas"); c.className = "confetti"; document.body.appendChild(c);
  const x = c.getContext("2d"), W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio;
  const cols = ["#2C6CF0","#F5A64C","#1B8550","#7C55E6","#0D9DAE","#E8364F"];
  const P = Array.from({length:140}, () => ({x:W/2 + (Math.random()-.5)*W*.2, y:H*.35, vx:(Math.random()-.5)*W*.018, vy:-Math.random()*H*.022 - H*.006,
    r:(4 + Math.random()*5)*devicePixelRatio, c:cols[Math.random()*cols.length|0], a:Math.random()*6, s:(Math.random()-.5)*.3}));
  const t0 = performance.now();
  (function f(t){ const k = (t - t0) / 1800; x.clearRect(0,0,W,H);
    for (const p of P){ p.vy += H*.0009; p.x += p.vx; p.y += p.vy; p.a += p.s; x.save(); x.globalAlpha = Math.max(0, 1-k); x.translate(p.x,p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r/2,-p.r/4,p.r,p.r/2); x.restore(); }
    if (k < 1) requestAnimationFrame(f); else c.remove(); })(t0);
}

/* ---------- racha ---------- */
function streak(){
  const active = d => (S.diary[d]||[]).length || S.workouts.some(w => iso(new Date(w.start))===d);
  let d = today(); if (!active(d)) d = addDays(d,-1); let n = 0;
  while (active(d) && n < 999){ n++; d = addDays(d,-1); }
  return n;
}
function greet(){ const h = new Date().getHours(); return h<6 ? "Buenas noches" : h<14 ? "Buenos días" : h<21 ? "Buenas tardes" : "Buenas noches"; }

/* ---------- Inicio ---------- */
function viewHome(){
  const t = today(), ws = weekStart(t), wd = workoutDays();
  const count = [...wd].filter(d=>d>=ws && d<=addDays(ws,6)).length;
  const tot = dayTotals(t), remaining = goalsFor(t).kcal - tot.kcal + exAdd(t);
  const dots = ["L","M","X","J","V","S","D"].map((l,i)=>{ const d = addDays(ws,i); return `<div>${l}<i class="${wd.has(d)?"on":""} ${d===t?"today":""}"></i></div>`; }).join("");
  const feed = S.workouts.slice(0,15).map(workoutCard).join("");
  const st = streak(), td = parseDay(today());
  const strip = ["L","M","X","J","V","S","D"].map((l,i) => { const d = addDays(ws,i), has = (S.diary[d]||[]).length, isT = d===t;
    return `<button class="wk-d ${has?"on":""} ${isT?"today":""} ${d>t?"fut":""}" data-act="wk-day" data-d="${d}" aria-label="${dayLabel(d)}${has?", con comidas apuntadas":""}"><span>${l}</span><i>${has?"✓":""}</i></button>`; }).join("");
  return `<div class="wk"><div class="wk-days">${strip}</div><div class="wk-fire ${st?"on":""}" title="${st} ${st===1?"día":"días"} seguidos apuntando"><span aria-hidden="true">🔥</span><b>${st}</b></div></div>
  ${true ? homeFood(t, tot, remaining) : `<div class="top">${S.active?`<button class="btn" data-act="tab" data-tab="train">Seguir entreno · <span data-elapsed></span></button>`:""}</div>
  <div class="grid2">
    <div class="card"><h2>Esta semana</h2><div><span class="big">${count}</span> <span class="note">/ ${S.settings.days} entrenos</span></div><div class="dots">${dots}</div></div>
    <div class="card today"><h2>Hoy</h2><div><span class="big" style="color:${remaining<0?"var(--danger)":"var(--accent)"}">${fmt(Math.abs(remaining))}</span> <span class="note">kcal ${remaining<0?"de más":"restantes"}</span></div>
      <div class="note tnum">P ${r0(tot.p)} · C ${r0(tot.c)} · G ${r0(tot.f)} g</div>
      <button class="btn soft" data-act="tab" data-tab="food">Abrir diario</button></div>
  </div>
  <div class="top"><h2>Entrenos</h2>${S.workouts.length?`<span class="note">${S.workouts.length} en total</span>`:""}</div>
  ${feed || `<div class="empty"><span>Aún no hay entrenos guardados. Empieza uno o importa tu historial de Hevy o Strong.</span>
     <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><button class="btn" data-act="start-empty">Empezar entreno</button><button class="btn ghost" data-act="tab" data-tab="profile">Importar</button></div></div>`}`}`;
}
function homeFood(t, tot, remaining){
  const g = goalsFor(t), P = curPlan(t), dishes = P.dishes || {}, ex = exAdd(t), kgoal = g.kcal + ex;
  const meals = MEALS.map(m => { if (m === INTRA) return intraHome(t); const items = (P[m]||[]).filter(f => !f.opt || f.opt === (planOpts(P[m]).length ? planOpts(P[m])[0] : null));
      const logged = (S.diary[t]||[]).filter(e => e.meal===m), lk = logged.reduce((a,e)=>a+(+e.kcal||0),0);
      const sub = logged.length ? `${fmt(lk)} kcal · ${esc(logged.slice(0,2).map(e => e.name).join(", "))}${logged.length>2?"…":""}` : dishes[m] ? esc(dishes[m]) : items.length ? esc(items.filter(f => !/aceite|leche desnatada \(en el café\)/i.test(f.name)).slice(0,3).map(f => f.name.replace(/\s*\(.*?\)/g,"")).join(", ")) : "";
      return `<div class="ml-row ${logged.length?"done":""}"><button class="ml-n" data-act="tab" data-tab="food"><b>${m}</b>${sub?`<small>${sub}</small>`:""}</button>
        ${logged.length ? `<span class="ml-ok" aria-label="Apuntado">✓</span><button class="ml-add" data-act="home-add" data-meal="${m}" aria-label="Añadir más a ${m}">+</button>` : `<button class="reg-btn" data-act="home-add" data-meal="${m}">Regístralo</button>`}</div>`; }).join("");
  const nutriCard = `<button class="card nutri-cta" data-act="open-nutri"><span class="chat-av" aria-hidden="true">✨</span><span><b>${S.aiplan?.plan ? "Tu plan a medida" : "Crea tu plan a medida"}</b><small>${isPremium() ? (S.aiplan?.plan ? esc(S.aiplan.plan.title) : "Tu entrenador personal te prepara el menú de la semana") : "Entrenador de nutrición · Premium"}</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`;
  const pct = Math.min(100, kgoal ? tot.kcal/kgoal*100 : 0);
  return `<div class="card arc-card">
      <button class="arc-b" data-act="tab" data-tab="food" aria-label="${fmt(tot.kcal)} de ${fmt(kgoal)} kcal">
        <svg class="arc" viewBox="0 0 240 132" aria-hidden="true"><path class="arc-bg" d="M20 120 A100 100 0 0 1 220 120" pathLength="100"/><path class="arc-fg ${remaining<0?"over":""}" d="M20 120 A100 100 0 0 1 220 120" pathLength="100" style="stroke-dasharray:${pct} 100"/></svg>
        <span class="arc-c"><b class="${remaining<0?"neg":""}">${fmt(Math.abs(remaining))}</b><small>${remaining<0?"kcal de más":"kcal por comer"}</small></span>
      </button>
      <span class="arc-sub">${fmt(tot.kcal)} comidas · objetivo ${fmt(kgoal)}${ex ? ` · +${fmt(ex)} ejercicio` : ""}</span>
      <button class="chips" data-act="nutri-go" data-k="mac">${[["Proteína",tot.p,g.p,"p"],["Carbos",tot.c,g.c,"c"],["Grasa",tot.f,g.f,"f"]].map(([l,v,o,k]) => `<span class="chip-m ${k}">${l} <b>${r0(v)}/${r0(o)} g</b></span>`).join("")}</button>
    </div>
    ${whoopHome(t)}
    ${actsOn(t).length ? `<div class="st-day">${actsOn(t).map(actChip).join("")}</div>` : ""}
    ${S.fast?.active ? `<button class="card nutri-cta" data-act="fast-open"><span class="chat-av" aria-hidden="true">⏳</span><span><b>Ayunando · <span data-fast="t"></span></b><small data-fast="left"></small></span><span class="prof-ch" aria-hidden="true">›</span></button>` : ""}
    <div class="sec-h"><h3>Comidas</h3><button class="link" data-act="tab" data-tab="food">Mira el diario</button></div>
    <div class="ml">${meals}</div>
    ${weightCard()}
    ${hasPlanFor(t) ? "" : `<button class="card nutri-cta" data-act="prof-sec" data-k="plan"><span class="chat-av" aria-hidden="true">📋</span><span><b>Importa tu plan de comidas</b><small>Y cada día verás aquí lo que te toca comer</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`}
    ${nutriCard}`;
}
const WTYPES = {Running:"Correr",Walking:"Caminar",Cycling:"Ciclismo",TraditionalStrengthTraining:"Fuerza",FunctionalStrengthTraining:"Fuerza funcional",HighIntensityIntervalTraining:"HIIT",
  Swimming:"Natación",Soccer:"Fútbol",Basketball:"Baloncesto",Tennis:"Tenis",Paddle:"Pádel",PickleBall:"Pickleball",Elliptical:"Elíptica",Rowing:"Remo",Yoga:"Yoga",Hiking:"Senderismo",CoreTraining:"Core",
  Cooldown:"Enfriamiento",StairClimbing:"Escaleras",MixedCardio:"Cardio mixto",Dance:"Baile",Boxing:"Boxeo",CrossTraining:"Cross training",Pilates:"Pilates",Other:"Otro"};
const wname = t => WTYPES[t] || t.replace(/([a-z])([A-Z])/g,"$1 $2");
function wline(w){ const parts = [fmtDur(w.end-w.start)]; if (w.km) parts.push(r1(w.km).toLocaleString("es-ES")+" km"); if (w.kcal) parts.push(fmt(w.kcal)+" kcal");
  return `<div class="li" style="cursor:default"><span class="n"><b>${esc(wname(w.type))}</b><small>${dayLabel(iso(new Date(w.start)))} · ${parts.join(" · ")}</small></span><span class="note">⌚</span></div>`; }
function activityCard(){
  const H = S.health, t = today(), dates = Object.keys(H.days).sort();
  if (!dates.length && !H.wos.length) return `<div class="card"><h2>Actividad · Apple Watch</h2><p class="note">Trae tus pasos, calorías activas y entrenos del Apple Watch.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="shortcut-guide">Configurar atajo</button><button class="btn ghost" data-act="tab" data-tab="profile">Importar historial</button></div></div>`;
  const ref = H.days[t] ? t : dates[dates.length-1], d = H.days[ref] || {steps:0,kcal:0}, goal = S.settings.stepGoal || 10000;
  const bars = []; for (let i=6;i>=0;i--){ const k = addDays(ref||t,-i); bars.push({k, v:H.days[k]?.steps||0}); }
  const mx = Math.max(goal, ...bars.map(b=>b.v));
  const svg = `<svg viewBox="0 0 210 64" role="img" aria-label="Pasos de los últimos 7 días" style="width:100%;max-width:260px;height:auto">${bars.map((b,i)=>{ const h = b.v/mx*48;
    return `<rect x="${i*30+5}" y="${52-h}" width="20" height="${Math.max(h,1)}" rx="3" fill="${b.v>=goal?"var(--ok)":"var(--accent)"}" opacity="${b.k===ref?1:.55}"/><text x="${i*30+15}" y="63" text-anchor="middle" font-size="9" fill="var(--muted)">${"DLMXJVS"[parseDay(b.k).getDay()]}</text>`; }).join("")}
    <line x1="0" x2="210" y1="${52-goal/mx*48}" y2="${52-goal/mx*48}" stroke="var(--muted)" stroke-dasharray="3 3"/></svg>`;
  const recent = [...H.wos].sort((a,b)=>b.start-a.start).slice(0,3);
  return `<div class="card"><div class="top"><h2>Actividad · Apple Watch</h2><span class="note">${ref===t?"Hoy":"Último dato: "+dayLabel(ref).toLowerCase()}</span></div>
    <div class="top" style="align-items:flex-end"><div><span class="big">${fmt(d.steps)}</span> <span class="note">/ ${fmt(goal)} pasos</span>
      <div class="bar" style="margin-top:8px;width:180px;max-width:100%"><i style="width:${Math.min(100,d.steps/goal*100)}%;background:${d.steps>=goal?"var(--ok)":"var(--accent)"}"></i></div>
      <div class="note tnum" style="margin-top:6px">${fmt(d.kcal)} kcal activas</div></div>${svg}</div>
    ${recent.length?`<div class="list">${recent.map(wline).join("")}</div>`:""}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn soft" data-act="watch-paste">Pegar datos de hoy</button><button class="btn ghost" data-act="shortcut-guide">Configurar atajo</button></div></div>`;
}
function workoutCard(w){
  const d = iso(new Date(w.start)), t = new Date(w.start);
  const lines = w.exercises.slice(0,4).map(e=>`<div>${e.sets.length} series · <b>${esc(e.name)}</b></div>`).join("") + (w.exercises.length>4?`<div>+ ${w.exercises.length-4} ejercicios más</div>`:"");
  return `<button class="card wcard" data-act="open-workout" data-id="${esc(w.id)}">
    <div><h3>${esc(w.title||"Entreno")}${w.example?'<span class="ex-tag">ejemplo</span>':""}</h3><div class="note">${dayLabel(d)} · ${pad(t.getHours())}:${pad(t.getMinutes())}</div></div>
    <div class="wstats"><div><span>Duración</span><b>${w.end?fmtDur(w.end-w.start):"—"}</b></div><div><span>Volumen</span><b>${fmt(volume(w))} kg</b></div>${w.prs?`<div><span>Récords</span><b class="trophy">🏆 ${w.prs}</b></div>`:""}</div>
    <div class="wlines">${lines}</div></button>`;
}

/* ---------- Entrenar ---------- */
let exSport = (() => { try { return localStorage.getItem("bh-sport") === "gym" ? "gym" : "run"; } catch { return "run"; } })(), scWeek = null, scEdit = null;
function viewTrain(){
  if (S.active) return viewActive();
  if (exSport !== "gym") exSport = "run";
  const pill = (k, e, n) => `<button data-act="ex-sport" data-k="${k}" aria-pressed="${exSport===k}">${e} ${n}</button>`;
  return `<div class="dep-pills" role="tablist">${pill("run","🏃","Running")}${pill("gym","🏋️","Gym")}</div>
  ${exSport === "gym" ? viewGym() : spView("run")}`;
}
function gymBW(){ const lastW = Object.entries(S.body||{}).sort(([x],[y]) => x<y?1:-1)[0]?.[1]?.kg; return +lastW || +S.settings.profile?.w || 0; }
function gymSex(){ return S.settings.profile?.sex || S.aiplan?.req?.sex || "m"; }
function gymData(before){ const bw = gymBW() || 75, sex = gymSex(); const ex = exerciseRanks(S.workouts, bw, sex, before); const mr = muscleRanks(ex, muscleOf);
  const vals = Object.values(mr).map(m=>m.score); const overall = vals.length ? vals.reduce((a,x)=>a+x,0)/vals.length * (0.7 + 0.3*vals.length/GYM_MUSCLES.length) : 0;
  return {bw, sex, ex, mr, overall, measured: vals.length}; }
function gymTarget(name, score, D){ const t = tierOf(score); if (t.nextAt==null) return "Rango máximo";
  if (isBW(name)){ const r = repsFor(name, t.nextAt, D.bw, D.sex); return `${t.nextName}: ${r} reps`; }
  return `${t.nextName}: ${String(kgFor(name, t.nextAt, D.bw, D.sex)).replace(".",",")} kg × 5`; }
function gymNext(){ const G = S.settings.gym; if (!G?.ids?.length) return null;
  const rs = G.ids.map(id=>S.routines.find(r=>r.id===id)).filter(Boolean); if (!rs.length) return null;
  const last = S.workouts.find(w=>rs.some(r=>r.name===w.title)); if (!last) return rs[0];
  const i = rs.findIndex(r=>r.name===last.title); return rs[(i+1)%rs.length]; }
function viewGym(){
  const D = gymData(), T = tierOf(D.overall), next = gymNext();
  const exs = Object.values(D.ex).sort((a,b)=>b.score-a.score);
  const hero = `<div class="card gym-hero" style="--tc:${D.measured?T.color:"var(--muted)"}">
    <div class="gh-top">${badge(D.measured?T:{color:"var(--muted)",sub:"?"}, 64)}<div><span class="note">Tu rango general</span><b class="gh-t">${D.measured?T.label:"Sin rango"}</b>
      <span class="note">${D.measured?`${fmt(T.points)} puntos · ${D.measured} de ${GYM_MUSCLES.length} grupos medidos`:"Apunta entrenos con peso para descubrir tu rango"}</span></div></div>
    ${D.measured && T.nextAt!=null?`<div class="gh-bar"><i style="width:${Math.round(T.pct*100)}%"></i></div><span class="note">Siguiente: ${T.nextName}</span>`:""}
    ${gymBW()?"":`<p class="note" style="margin:0">Los rangos se calculan con tu peso corporal. <button class="link" data-act="fab-weight">Apunta tu peso</button> para que sean exactos (ahora uso 75 kg).</p>`}</div>`;
  const map = `<div class="card"><div class="top"><h2>Tus músculos</h2><button class="link" data-act="gym-tiers">Rangos ›</button></div>
    ${bodyMap(D.mr)}
    <div class="gym-mus">${GYM_MUSCLES.map(m=>{ const r = D.mr[m], t = r?tierOf(r.score):null;
      return `<div class="gm-row">${t?badge(t,26):`<span class="tier-b off" style="width:26px;height:26px" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/></svg></span>`}
        <span class="gm-n"><b>${m}</b><small>${t?t.label:"Sin datos"}</small></span><span class="gm-bar"><i style="width:${t?Math.max(4,Math.min(100,r.score/1.8*100)):0}%;background:${t?t.color:"transparent"}"></i></span></div>`; }).join("")}</div>
    ${(()=>{ const weak = GYM_MUSCLES.filter(m=>D.mr[m]).sort((a,b)=>D.mr[a].score-D.mr[b].score)[0], none = GYM_MUSCLES.filter(m=>!D.mr[m]);
      return none.length && D.measured ? `<p class="note" style="margin:0">Sin medir: ${none.join(", ")}. Haz algún ejercicio de esos grupos para completar tu mapa.</p>` : weak && D.measured>2 ? `<p class="note" style="margin:0">Tu punto débil: <b>${weak}</b>. Dale prioridad en tus próximos entrenos.</p>` : ""; })()}</div>`;
  const nextCard = next ? `<div class="card gym-next"><span class="note">Siguiente entreno de tu plan</span><h2>${esc(next.name)}</h2>
      <div class="rx">${next.exercises.map(e=>`${esc(e.name)} <span class="note">${e.sets}×${esc(e.reps||"")}</span>`).join("<br>")}</div>
      <button class="btn" data-act="start-routine" data-id="${esc(next.id)}">Empezar ${esc(next.name)}</button>
      <button class="link" data-act="gym-plan">Cambiar mi plan</button></div>`
    : `<button class="card nutri-cta" data-act="gym-plan"><span class="chat-av" aria-hidden="true">🏋️</span><span><b>Crea tu plan de gym</b><small>Rutinas a tu medida según tus días, objetivo y material</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`;
  const ranks = exs.length ? `<div class="card"><div class="top"><h2>Rangos por ejercicio</h2><span class="note">${exs.length}</span></div><div class="list">
    ${exs.slice(0,10).map(r=>{ const t = tierOf(r.score); return `<button class="li gx-row" data-act="ex-info" data-name="${esc(r.name)}">${badge(t,30)}<span class="n"><b>${esc(r.name)}</b><small>${t.label} · mejor: ${r.kg?`${String(r1(r.kg)).replace(".",",")} kg × `:""}${r.reps}</small><small class="gx-next">${esc(gymTarget(r.name, r.score, D))}</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`; }).join("")}</div></div>` : "";
  const routines = S.routines.map(r=>`<div class="card rcard"><div class="top"><h3>${esc(r.name)}${r.example?'<span class="ex-tag">ejemplo</span>':""}</h3>
      <button class="iconb" data-act="edit-routine" data-id="${esc(r.id)}" aria-label="Editar rutina">✎</button></div>
      <div class="rx">${r.exercises.map(e=>esc(e.name)).join(", ")||"Sin ejercicios"}</div>
      <button class="btn soft" data-act="start-routine" data-id="${esc(r.id)}">Empezar rutina</button></div>`).join("");
  const examples = `<div class="card gx-ex"><div class="top"><h2>Ejemplos para empezar</h2><button class="link" data-act="exlib-open">Ejercicios ›</button></div>
    <div class="tpl-row">${TEMPLATES.map(t=>`<button class="tpl" data-act="tpl-open" data-id="${t.id}"><b>${esc(t.name)}</b><small>${esc(t.sub)}</small><span class="note">${t.ex.length} ejercicios</span></button>`).join("")}</div>
    <button class="btn soft" data-act="exlib-open">📚 Biblioteca de ejercicios con explicación</button></div>`;
  return `${hero}${nextCard}${examples}${map}
  <div class="grid2"><button class="btn block" data-act="start-empty">+ Entreno vacío</button><button class="btn ghost block" data-act="open-lib">Mis ejercicios</button></div>
  ${(()=>{ const n = unreviewed().length; return n ? `<div class="card"><h3>${n} ejercicio${n>1?"s":""} importado${n>1?"s":""} por revisar</h3><p class="note">Ponles nombre en español, su grupo muscular y tu vídeo.</p><button class="btn soft" data-act="open-lib">Revisar</button></div>` : ""; })()}
  ${ranks}
  <div class="top"><h2>Rutinas</h2><button class="link" data-act="new-routine">+ Nueva rutina</button></div>
  ${routines || `<div class="empty">Crea tu plan arriba o tus propias rutinas para empezar tus entrenos con un toque.</div>`}
  ${S.workouts.length?`<div class="top"><h2>Historial</h2><span class="note">${S.workouts.length} entrenos</span></div>${S.workouts.slice(0,10).map(workoutCard).join("")}`:""}`;
}
function openGymPlan(){
  const G = S.settings.gym || {}, o = (id, v, l, cur) => `<label class="seg-o"><input type="radio" name="${id}" value="${v}" ${String(cur)===String(v)?"checked":""}><span>${l}</span></label>`;
  openSheet("Tu plan de gym", `<p class="note">Te preparo las rutinas de la semana. Cada día te propongo el peso para seguir progresando.</p>
    <div class="f"><span>¿Cuántos días a la semana?</span><div class="seg-g">${[2,3,4,5,6].map(d=>o("gpDays",d,d,G.days||S.settings.days||3)).join("")}</div></div>
    <div class="f"><span>Objetivo</span><div class="seg-g">${o("gpGoal","mus","Ganar músculo",G.goal||"mus")}${o("gpGoal","str","Fuerza",G.goal)}${o("gpGoal","fat","Perder grasa",G.goal)}</div></div>
    <div class="f"><span>¿Dónde entrenas?</span><div class="seg-g">${o("gpEq","gym","Gimnasio",G.equip||"gym")}${o("gpEq","db","Mancuernas",G.equip)}${o("gpEq","home","Casa sin material",G.equip)}</div></div>
    <div class="f"><span>Experiencia</span><div class="seg-g">${o("gpLv","beg","Empiezo",G.level)}${o("gpLv","mid","Algo de experiencia",G.level||"mid")}${o("gpLv","adv","Avanzado",G.level)}</div></div>
    <button class="btn" data-act="gym-plan-make">${G.ids?.length?"Rehacer mi plan":"Crear mi plan"}</button>
    ${G.ids?.length?`<p class="note" style="margin:0">Se cambian las rutinas de tu plan actual. Tus otras rutinas y tu historial no se tocan.</p>
    <button class="btn danger-soft" data-act="gym-plan-del">🗑️ Borrar mi plan de gym</button>`:""}`);
}
async function makeGymRoutines(){
  const v = n => document.querySelector(`input[name=${n}]:checked`)?.value;
  const opts = {days:+v("gpDays")||3, goal:v("gpGoal")||"mus", equip:v("gpEq")||"gym", level:v("gpLv")||"mid"};
  const old = S.settings.gym?.ids || [];
  const R = makeGymPlan(opts).map(r=>({id:rid(), name:r.name, exercises:r.exercises, gym:true}));
  await put("routines", {list:[...R, ...S.routines.filter(r=>!old.includes(r.id) && !r.example)]});
  await put("settings", {...S.settings, days:opts.days, gym:{...opts, ids:R.map(r=>r.id), at:Date.now()}});
  closeSheet(); tab = "train"; exSport = "gym"; render(); scrollTo(0,0);
}
function openTiers(){
  const D = gymData();
  openSheet("Rangos", `<p class="note">Tu rango en cada ejercicio sale de tu mejor serie (1RM estimado) comparada con tu peso corporal${D.sex==="f"?" (con estándares para mujer)":""}. El de cada músculo combina sus ejercicios, y el general, todos tus músculos.</p>
    <div class="list">${TIERS.map((t,i)=>`<div class="li" style="cursor:default">${badge({...t, sub:i===TIERS.length-1?"★":"I"},30)}<span class="n"><b>${t.n}</b><small>${["Empezando","Primeros meses","Base sólida","Nivel intermedio","Intermedio avanzado","Avanzado","Élite"][i]}</small></span></div>`).join("")}</div>
    <p class="note">Cada rango tiene tres niveles: III, II y I. Si cambias tu peso corporal, los rangos se recalculan.</p>`);
}
function viewActive(){
  const a = S.active;
  const vol = a.exercises.reduce((v,e)=>v+e.sets.filter(s=>s.done).reduce((x,s)=>x+(+s.kg||0)*(+s.reps||0),0),0);
  const nd = a.exercises.reduce((n,e)=>n+e.sets.filter(s=>s.done).length,0);
  const cards = a.exercises.map((e,ei)=>{
    const prev = prevFor(e.name) || []; let num = 0;
    const rows = e.sets.map((s,si)=>{ const lab = s.t==="w"?"W":s.t==="f"?"F":s.t==="d"?"D":String(++num); const p = prev[si];
      return `<div class="set ${s.done?"done":""}" data-ei="${ei}" data-si="${si}">
        <button class="st st-${s.t}" data-act="settype" aria-label="Tipo de serie: ${lab}">${lab}</button>
        <button class="prev" data-act="useprev" ${p?"":"disabled"}>${p?`${r1(p.kg)} kg × ${p.reps}`:"—"}</button>
        <input id="kg-${ei}-${si}" inputmode="decimal" data-f="kg" value="${esc(s.kg)}" placeholder="${p?r1(p.kg):""}" aria-label="Kilos">
        <input id="rp-${ei}-${si}" inputmode="numeric" data-f="reps" value="${esc(s.reps)}" placeholder="${p?p.reps:""}" aria-label="Repeticiones">
        <button class="chk" data-act="check" aria-label="Marcar serie hecha">✓</button>
        <button class="x" data-act="delset" aria-label="Quitar serie">×</button></div>${restLine(e, ei, s, si)}`; }).join("");
    return `<div class="ex-card" data-ei="${ei}"><div class="ex-head"><button class="exname" data-act="ex-info" data-name="${esc(e.name)}"><span class="play ${S.media[e.name]?"has":""}" aria-hidden="true">▶</span><h3>${esc(e.name)}</h3></button><div class="tools">
      ${ei>0?`<button class="iconb" data-act="ex-up" aria-label="Subir ejercicio">↑</button>`:""}<button class="iconb" data-act="ex-remove" aria-label="Quitar ejercicio">🗑</button></div></div>
      ${(()=>{ const g = suggest(e.name, prevFor(e.name), e.reps); return g ? `<button class="sugchip ${g.up?"up":""}" data-act="gym-sug" data-ei="${ei}" title="${esc(g.why)}">🎯 Hoy: ${g.kg?`${String(g.kg).replace(".",",")} kg × `:""}${g.reps} reps${g.up?" · ¡sube!":""}<small>${esc(g.why)}</small></button>` : e.reps ? `<span class="note">Objetivo: ${esc(e.reps)} reps</span>` : ""; })()}
      <button class="restchip" data-act="ex-rest" data-ei="${ei}" data-si="-1">⏱ Descanso: ${fmtRest(e.rest ?? restFor(e.name))}</button>
      <div class="set-h"><span>Serie</span><span>Anterior</span><span>Kg</span><span>Reps</span><span>✓</span><span></span></div>${rows}
      <button class="addset" data-act="addset">+ Añadir serie</button></div>`; }).join("");
  return `<div class="live-head">
    <div class="top"><input class="title-in" id="wTitle" value="${esc(a.title)}" aria-label="Nombre del entreno"><button class="btn" data-act="finish">Terminar</button></div>
    <div class="wstats"><div><span>Duración</span><b data-elapsed>0:00</b></div><div><span>Volumen</span><b id="liveVol">${fmt(vol)} kg</b></div><div><span>Series</span><b id="liveSets">${nd}</b></div></div>
  </div>
  <div id="liveMsg" class="msg" hidden></div>
  ${cards || `<div class="empty">Añade tu primer ejercicio para empezar a apuntar series.</div>`}
  <button class="btn block" data-act="add-ex">+ Añadir ejercicio</button>
  <div id="discardBox"><button class="btn danger block" data-act="discard">Descartar entreno</button></div>
  <p class="note">Toca el número de serie para marcarla como calentamiento (W), al fallo (F) o drop set (D). Toca «Anterior» para copiar lo que hiciste la última vez.</p>`;
}
let saveT = null;
function saveActive(){ clearTimeout(saveT); saveT = setTimeout(() => { if (S.active) put("active", S.active); }, 700); }
function updateLiveStats(){ const a = S.active; if (!a) return;
  const vol = a.exercises.reduce((v,e)=>v+e.sets.filter(s=>s.done).reduce((x,s)=>x+(+s.kg||0)*(+s.reps||0),0),0);
  const nd = a.exercises.reduce((n,e)=>n+e.sets.filter(s=>s.done).length,0);
  if ($("liveVol")) $("liveVol").textContent = fmt(vol)+" kg"; if ($("liveSets")) $("liveSets").textContent = nd; }
function startWorkout(title, exercises){
  if (S.active){ tab = "train"; render(); return; }
  exercises.forEach(e => { if (e.rest==null) e.rest = restFor(e.name); });
  S.active = {id:rid(), title, start:Date.now(), exercises};
  activeLoaded = true; put("active", S.active); tab = "train"; render(); scrollTo(0,0);
}
const blankSets = (n, types) => Array.from({length:n}, (_,i)=>({t:types?.[i]||"n", kg:"", reps:"", done:false}));
async function finishWorkout(){
  const a = S.active;
  const exs = a.exercises.map(e=>({name:e.name, sets:e.sets.filter(s=>s.done).map(s=>({t:s.t, kg:+String(s.kg).replace(",",".")||0, reps:+s.reps||0}))})).filter(e=>e.sets.length);
  if (!exs.length){ const m = $("liveMsg"); m.textContent = "Marca al menos una serie como hecha (✓) antes de terminar."; m.hidden = false; scrollTo(0,0); return; }
  const prList = [];
  for (const e of exs){ const b = bestsBefore(e.name, a.start); if (!b.has) continue;
    const kg = Math.max(...e.sets.map(s=>s.kg)), rm = Math.max(...e.sets.map(s=>e1rm(s.kg,s.reps)));
    if (kg>b.kg) prList.push(`${e.name}: ${r1(kg)} kg de peso máximo`); else if (rm>b.rm+0.01) prList.push(`${e.name}: ${r0(rm)} kg de 1RM estimado`); }
  const D0 = gymData();
  const w = {id:String(a.start), title:a.title.trim()||"Entreno", start:a.start, end:Date.now(), exercises:exs, prs:prList.length, prList};
  clearTimeout(saveT); stopRest();
  S.active = null; await put("w-"+w.id, w); await del("active");
  const D1 = gymData(), ups = [];
  for (const e of exs){ const b = D0.ex[e.name], n = D1.ex[e.name]; if (!n) continue; const t1 = tierOf(n.score), t0 = b ? tierOf(b.score) : null;
    if (!t0 || t1.label !== t0.label && n.score > b.score) ups.push({name:e.name, t:t1, first:!t0}); }
  tab = "train"; exSport = "gym"; render();
  confetti();
  openSheet("Entreno guardado", `<div class="done-hero"><span class="note">${esc(w.title)}</span><span class="big">${fmt(volume(w))} kg</span><span class="note">${fmtDur(w.end-w.start)} · ${doneSets(w)} series · ${exs.length} ejercicios</span></div>
    ${ups.length?`<div class="card"><h2>⬆️ Rangos</h2>${ups.map(u=>`<div class="gx-up">${badge(u.t,28)}<span>${esc(u.name)}: ${u.first?"empiezas en":"subes a"} <b>${u.t.label}</b></span></div>`).join("")}</div>`:""}
    ${prList.length?`<div class="card"><h2>🏆 Nuevos récords</h2>${prList.map(p=>`<div>${esc(p)}</div>`).join("")}</div>`:""}
    <button class="btn soft" data-act="routine-from" data-id="${esc(w.id)}">Guardar como rutina</button><button class="btn" data-act="close">Listo</button>`);
}

/* descanso */
const REST_OPTS = [0,30,45,60,75,90,120,150,180,240,300];
const fmtRest = sec => sec>0 ? clock(sec*1000) : "Sin descanso";
const restFor = name => S.settings.restByEx?.[name] ?? S.settings.rest ?? 90;
const restOf = (e, s) => s.rest ?? e.rest ?? restFor(e.name);
function restLine(e, ei, s, si){
  const sec = restOf(e, s), live = rest && rest.ei===ei && rest.si===si;
  if (live) return `<button class="restline live" data-act="set-rest" data-ei="${ei}" data-si="${si}" aria-label="Cambiar descanso de esta serie">⏱ <span data-restlive>${clock(rest.end-Date.now())}</span></button>`;
  return `<button class="restline ${s.done?"ok":""} ${sec>0?"":"off"}" data-act="set-rest" data-ei="${ei}" data-si="${si}" aria-label="Cambiar descanso de esta serie">${s.done?"✓ ":"⏱ "}${sec>0?clock(sec*1000):"sin descanso"}${s.rest!=null?" ·":""}</button>`;
}
function nextSetText(){ const a = S.active; if (!a || !rest) return "";
  for (let ei=rest.ei; ei<a.exercises.length; ei++){ const e = a.exercises[ei]; const from = ei===rest.ei ? rest.si+1 : 0;
    for (let si=from; si<e.sets.length; si++){ const s = e.sets[si]; if (s.done) continue; const p = (prevFor(e.name)||[])[si];
      const kg = s.kg!=="" ? s.kg : p ? r1(p.kg) : "", reps = s.reps!=="" ? s.reps : p ? p.reps : "";
      return `Siguiente: ${e.name}${kg!==""||reps!==""?` · ${kg||0} kg × ${reps||"?"}`:""}`; } }
  return "Último ejercicio: puedes terminar el entreno"; }
function startRest(sec, ei, si){ rest = {end:Date.now()+sec*1000, total:sec*1000, ei, si}; $("restNext").textContent = nextSetText(); tick(); }
function stopRest(){ const live = document.querySelector("[data-restlive]"); if (live){ const b = live.parentElement; b.classList.remove("live"); b.classList.add("ok"); b.textContent = "✓ descanso hecho"; }
  rest = null; $("restbar").hidden = true; }
function openRestPicker(ei, si){
  const e = S.active.exercises[ei], forSet = si>=0, cur = forSet ? restOf(e, e.sets[si]) : (e.rest ?? restFor(e.name));
  openSheet(forSet ? "Descanso tras esta serie" : "Descanso de " + e.name, `<p class="note">${forSet ? "Solo para esta serie. Útil si haces un calentamiento corto o una serie más pesada." : "Se usa en todas las series de este ejercicio y la app lo recuerda para la próxima vez."}</p>
    <div class="restgrid">${REST_OPTS.map(v=>`<button data-act="rest-pick" data-v="${v}" aria-pressed="${v===cur}">${v?clock(v*1000):"Sin descanso"}</button>`).join("")}</div>
    ${forSet?`<button class="btn soft" data-act="rest-all">Usar ${fmtRest(cur)} en todas las series de este ejercicio</button>`:""}`, {kind:"restpick", ei, si});
}
function beep(){ try { audio ||= new (window.AudioContext||window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = 880; g.gain.setValueAtTime(.2, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime+.6);
  o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime+.6); } catch {} }
function tick(){
  if (S.fast?.active) document.querySelectorAll("[data-fast]").forEach(el => { const ms = Date.now() - S.fast.active.start, goal = S.fast.active.hours*3600e3;
    el.textContent = el.dataset.fast === "left" ? (ms >= goal ? "¡Objetivo cumplido!" : "Quedan " + clock(goal - ms)) : clock(ms);
    if (el.dataset.fast === "ring") el.textContent = ""; });
  if (trk) trkUpdate();
  if (S.active) document.querySelectorAll("[data-elapsed]").forEach(el => el.textContent = clock(Date.now()-S.active.start));
  if (rest){ const left = rest.end-Date.now();
    if (left<=0){ stopRest(); beep(); try { navigator.vibrate?.([200,100,200]); } catch {} }
    else { $("restbar").hidden = false; $("restT").textContent = clock(left); $("restProg").style.width = (100*left/rest.total)+"%";
      document.querySelectorAll("[data-restlive]").forEach(el => el.textContent = clock(left)); } }
}
setInterval(tick, 1000);

/* ---------- Diario ---------- */
function viewFood(){
  const tot = dayTotals(day), g = goalsFor(day), exK = exAdd(day), remaining = g.kcal - tot.kcal + exK;
  const mac = (lab,v,goal,color) => `<div class="macro"><span>${lab}</span><b>${r0(v)} <span class="note">/ ${goal} g</span></b><div class="bar"><i style="width:${Math.min(100,goal?v/goal*100:0)}%;background:${color}"></i></div></div>`;
  const meals = MEALS.map(m=>{
    const list = (S.diary[day]||[]).filter(e=>e.meal===m), k = list.reduce((a,e)=>a+(+e.kcal||0),0);
    const y = (S.diary[addDays(day,-1)]||[]).some(e=>e.meal===m);
    return `<div class="card meal ${m===INTRA?"meal-intra":""}"><div class="meal-h"><h3>${m===INTRA?"⚡ Intra · durante el entreno":m}</h3><b>${fmt(k)}</b></div>${m===INTRA?intraLine(day):""}
      ${list.map(e=>`${e.plan?`<div class="entry-wrap"><button class="pl-chk on" data-act="plan-undo" data-id="${esc(e.id)}" aria-label="Desmarcar ${esc(e.name)}" title="Desmarcar">✓</button>`:""}<button class="entry" data-act="edit-entry" data-id="${esc(e.id)}"><span class="n">${esc(e.name)}${e.ex?'<span class="ex-tag">ejemplo</span>':""}<small>${entryDetail(e)}</small></span><span class="k">${fmt(e.kcal)}</span></button>${e.plan?"</div>":""}`).join("")}
      ${planRows(m)}
      <div class="meal-f"><button class="link" data-act="add-food" data-meal="${m}">+ AÑADIR ALIMENTO</button>${!list.length&&y?`<button class="link" data-act="copy-yesterday" data-meal="${m}" style="color:var(--muted)">Copiar de ayer</button>`:""}</div></div>`; }).join("");
  return `<div class="daynav"><button class="iconb" data-act="day-prev" aria-label="Día anterior">‹</button>
    <div style="text-align:center"><div class="lbl">${dayLabel(day)}</div>${day!==today()?`<button class="link" data-act="day-today" style="padding:0;font-size:13px">Volver a hoy</button>`:""}</div>
    <button class="iconb" data-act="day-next" aria-label="Día siguiente">›</button></div>
  <div class="card"><h2>Calorías restantes</h2>${g.fromPlan?`<p class="note goal-src">Objetivo del día según tu plan: ${esc(g.label)}</p>`:""}
    ${(() => { const R = 54, C = 2*Math.PI*R, pct = Math.min(1, g.kcal ? tot.kcal/g.kcal : 0), over = tot.kcal > g.kcal;
      return `<div class="ring-wrap"><svg class="ring" viewBox="0 0 132 132" role="img" aria-label="${fmt(tot.kcal)} de ${fmt(g.kcal)} kcal">
        <circle cx="66" cy="66" r="${R}" class="ring-bg"/><circle cx="66" cy="66" r="${R}" class="ring-fg ${over?"over":""}" stroke-dasharray="${C}" style="stroke-dashoffset:${C}" data-ring="${C*(1-pct)}"/></svg>
        <div class="ring-c"><b class="${remaining<0?"neg":""}">${fmt(Math.abs(remaining))}</b><span>${remaining<0?"de más":"restantes"}</span></div></div>`; })()}
    <div class="equation ${exK?"ex":""}"><div><div class="big">${fmt(g.kcal)}</div><span>Objetivo</span></div><div class="op">−</div><div><div class="big">${fmt(tot.kcal)}</div><span>Alimentos</span></div>${exK?`<div class="op">+</div><div><div class="big">${fmt(exK)}</div><span>Ejercicio</span></div>`:""}</div>
    ${actsOn(day).length ? `<div class="st-day">${actsOn(day).map(actChip).join("")}</div>` : ""}
    <div class="macros">${mac("Carbohidratos",tot.c,g.c,"var(--carb)")}${mac("Grasas",tot.f,g.f,"var(--fat)")}${mac("Proteínas",tot.p,g.p,"var(--prot)")}</div>
    ${planBar()}</div>
  ${meals}`;
}
/* ---------- Nutrientes (al estilo MyFitnessPal) ---------- */
let nutriSub = "nut", nutriRange = "dia";
const NUTRI = [ // clave, nombre, unidad, objetivo(g, kcal), tipo: goal = llegar · limit = no pasarse · none = sin objetivo, sangría
  ["p","Proteínas","g",g=>g.p,"goal",0], ["c","Carbohidratos","g",g=>g.c,"goal",0], ["fib","Fibra","g",g=>Math.round(Math.max(25,14*g.kcal/1000)),"goal",1],
  ["azu","Azúcar","g",g=>Math.round(90*g.kcal/2000),"limit",1], ["f","Grasas","g",g=>g.f,"goal",0], ["sat","Saturadas","g",g=>Math.round(g.kcal*.1/9),"limit",1],
  ["poli","Poliinsaturadas","g",null,"none",1], ["mono","Monoinsaturadas","g",null,"none",1], ["col","Colesterol","mg",()=>300,"limit",0],
  ["na","Sodio","mg",()=>2000,"limit",0], ["k","Potasio","mg",()=>3500,"goal",0], ["ca","Calcio","mg",()=>800,"goal",0], ["fe","Hierro","mg",()=>14,"goal",0],
  ["mg","Magnesio","mg",()=>375,"goal",0], ["va","Vitamina A","µg",()=>800,"goal",0], ["vc","Vitamina C","mg",()=>80,"goal",0], ["vd","Vitamina D","µg",()=>5,"goal",0],
  ["b12","Vitamina B12","µg",()=>2.5,"goal",0], ["fol","Ácido fólico","µg",()=>200,"goal",0] ];
const nutriDays = () => nutriRange === "sem" ? Array.from({length:7}, (_,i) => addDays(day, i-6)) : [day];
function entryMicros(e){
  const base = microFor(e.name), m = e.per?.m ? {...(base||{}), ...e.per.m} : base; if (!m) return null;
  const g = +e.g || (e.per?.kcal ? (+e.kcal||0) / e.per.kcal * 100 : 0), k = g/100;
  const o = {}; for (const key of MICRO_KEYS) o[key] = (+m[key]||0) * k; o.na = o.sal * 400; return o;
}
function nutriData(){
  const ds = nutriDays(), logged = ds.filter(d => (S.diary[d]||[]).length), n = Math.max(1, logged.length);
  const tot = {kcal:0,p:0,c:0,f:0}, items = [], meals = Object.fromEntries(MEALS.map(m=>[m,0])); let kcalNoData = 0, noData = 0;
  for (const d of ds) for (const e of (S.diary[d]||[])){
    for (const k of ["kcal","p","c","f"]) tot[k] += +e[k]||0;
    meals[e.meal] = (meals[e.meal]||0) + (+e.kcal||0);
    const m = entryMicros(e); if (m) items.push({e, m}); else { noData++; kcalNoData += +e.kcal||0; }
  }
  const val = {}; for (const r of NUTRI) val[r[0]] = (["p","c","f"].includes(r[0]) ? tot[r[0]] : items.reduce((a,x)=>a+(x.m[r[0]]||0),0)) / n;
  for (const k in tot) tot[k] /= n; for (const k in meals) meals[k] /= n;
  return {tot, val, items, meals, noData, kcalNoData:kcalNoData/n, n, logged:logged.length, g:goalsFor(day)};
}
const nfmt = (v, u) => u === "g" ? (v < 10 ? String(r1(v)).replace(".",",") : fmt(v)) : (v < 10 ? String(r1(v)).replace(".",",") : fmt(v));
function viewNutri(){
  if (nutriSub === "ia") return `<div class="seg nu-seg" role="tablist">${[["cal","Calorías"],["nut","Nutrientes"],["mac","Macros"],["ia","✨ Mi plan"]].map(([k,l])=>`<button role="tab" data-act="nutri-sub" data-k="${k}" ${nutriSub===k?'aria-selected="true" class="on"':""}>${l}</button>`).join("")}</div>` + viewCoach();
  const D = nutriData(), g = D.g, sem = nutriRange === "sem";
  const head = `<div class="daynav"><button class="iconb" data-act="day-prev" aria-label="Día anterior">‹</button>
    <div style="text-align:center"><div class="lbl">${sem ? `Semana hasta ${dayLabel(day).toLowerCase()}` : dayLabel(day)}</div>${day!==today()?`<button class="link" data-act="day-today" style="padding:0;font-size:13px">Volver a hoy</button>`:""}</div>
    <button class="iconb" data-act="day-next" aria-label="Día siguiente">›</button></div>
    <div class="seg nu-seg" role="tablist">${[["cal","Calorías"],["nut","Nutrientes"],["mac","Macros"],["ia","✨ Mi plan"]].map(([k,l])=>`<button role="tab" data-act="nutri-sub" data-k="${k}" ${nutriSub===k?'aria-selected="true" class="on"':""}>${l}</button>`).join("")}</div>
    <div class="nu-range">${[["dia","Día"],["sem","Semana"]].map(([k,l])=>`<button data-act="nutri-range" data-k="${k}" class="${nutriRange===k?"on":""}">${l}</button>`).join("")}${sem?`<span class="note">Media de ${D.logged || 0} día${D.logged===1?"":"s"} con registros</span>`:""}</div>`;
  if (!D.items.length && !D.noData) return head + `<div class="card nu-empty"><h3>Aún no hay nada apuntado</h3><p class="note">Cuando añadas comidas en el Diario, aquí verás tus proteínas, hidratos, grasas, fibra, azúcar, vitaminas y minerales.</p><button class="btn" data-act="tab" data-tab="food">Ir al Diario</button></div>`;
  let body = "";
  if (nutriSub === "cal"){
    const totK = D.tot.kcal || 1, cols = ["var(--accent)","var(--carb)","var(--prot)","var(--fat)"];
    body = `<div class="card"><div class="nu-big"><div><b>${fmt(D.tot.kcal)}</b><span>Total</span></div><div><b>${fmt(g.kcal)}</b><span>Objetivo</span></div><div><b class="${D.tot.kcal>g.kcal?"neg":""}">${fmt(g.kcal - D.tot.kcal)}</b><span>Restan</span></div></div>
      <div class="bar nu-main"><i style="width:${Math.min(100, D.tot.kcal/g.kcal*100)}%"></i></div></div>
      <div class="card"><div class="top"><h3>Alimentos más ricos en calorías</h3>${isPremium() ? "" : `<span aria-hidden="true">👑</span>`}</div>
        ${isPremium() ? (topFoods("kcal", nutriDays()).map(([n,v]) => `<div class="nu-row"><div class="nu-l"><span>${esc(n)}</span><b>${fmt(v/(D.n||1))} kcal</b></div><div class="bar"><i style="width:${v/(D.tot.kcal*(D.n||1)||1)*100}%"></i></div></div>`).join("") || `<p class="note">Apunta comidas para verlo.</p>`)
          : `<p class="note">Pásate a Premium para saber qué alimentos que has registrado te aportan más calorías.</p><button class="btn soft" data-act="prof-sec" data-k="premium">Ver Premium</button>`}</div>
      <div class="card"><h3>Por comida</h3>${MEALS.map((m,i)=>`<div class="nu-row"><div class="nu-l"><span>${m}</span><span class="note">${fmt(D.meals[m])} kcal · ${r0(D.meals[m]/totK*100)} %</span></div><div class="bar"><i style="width:${D.meals[m]/totK*100}%;background:${cols[i]}"></i></div></div>`).join("")}</div>`;
  } else if (nutriSub === "mac"){
    const kp = D.tot.p*4, kc = D.tot.c*4, kf = D.tot.f*9, sum = kp+kc+kf || 1, gs = g.p*4 + g.c*4 + g.f*9 || 1;
    const pc = [kc/sum*100, kf/sum*100, kp/sum*100], gp = [g.c*4/gs*100, g.f*9/gs*100, g.p*4/gs*100];
    const pie = `conic-gradient(var(--carb) 0 ${pc[0]}%, var(--fat) ${pc[0]}% ${pc[0]+pc[1]}%, var(--prot) ${pc[0]+pc[1]}% 100%)`;
    body = `<div class="card nu-mac"><div class="nu-pie" style="background:${sum>1?pie:"var(--line)"}"><span>${fmt(D.tot.kcal)}<small>kcal</small></span></div>
      <div class="nu-tbl"><div class="nu-th"><span></span><span>Total</span><span>Objetivo</span></div>
      ${[["Carbohidratos","var(--carb)",D.tot.c],["Grasas","var(--fat)",D.tot.f],["Proteínas","var(--prot)",D.tot.p]].map(([l,c,gr],i)=>`<div class="nu-tr"><span><i class="dot" style="background:${c}"></i>${l}<small class="note">${r0(gr)} g</small></span><b>${r0(pc[i])} %</b><span>${r0(gp[i])} %</span></div>`).join("")}</div></div>
      <p class="note nu-foot">Porcentaje de las calorías que vienen de cada macro (4 kcal por gramo de proteína o hidrato, 9 por gramo de grasa).</p>`;
  } else {
    body = `<div class="card nu-list"><div class="nu-th"><span></span><span>Total</span><span>Objetivo</span><span>Restan</span></div>
      ${NUTRI.map(([k,l,u,gf,type,ind]) => { const v = D.val[k], goal = gf ? gf(g) : null, left = goal!=null ? goal - v : null;
        const pct = goal ? Math.min(100, v/goal*100) : 0, bad = type==="limit" && left < 0, ok = type==="goal" && left <= 0;
        const col = bad ? "var(--danger)" : ok ? "var(--ok)" : ["p"].includes(k)?"var(--prot)":["c","fib","azu"].includes(k)?"var(--carb)":["f","sat","poli","mono"].includes(k)?"var(--fat)":"var(--accent)";
        return `<button class="nu-item ${ind?"ind":""}" data-act="nutri-detail" data-k="${k}"><div class="nu-tr"><span class="nu-n">${l}</span><b>${nfmt(v,u)}</b><span>${goal!=null?nfmt(goal,u):"-"}</span><span class="${bad?"neg":ok?"pos":""}">${left==null?"-":ok?"✓":nfmt(left,u)}</span><span class="nu-u">${u} ›</span></div>
          ${goal!=null?`<div class="bar"><i style="width:${pct}%;background:${col}"></i></div>`:""}</button>`; }).join("")}</div>
      ${D.noData?`<p class="note nu-foot">${D.noData} alimento${D.noData>1?"s":""} sin datos de vitaminas y minerales (${fmt(D.kcalNoData)} kcal): cuentan en calorías y macros pero no en el resto.</p>`:""}
      <p class="note nu-foot">Fibra, azúcar, vitaminas y minerales son estimaciones a partir de tablas de composición de alimentos (o de la etiqueta, si le hiciste foto al código). Objetivos orientativos según las recomendaciones de la UE y la OMS para adultos; el azúcar, las saturadas, el colesterol y el sodio son límites que conviene no pasar.</p>`;
  }
  return head + body;
}
function premLock(title, text){
  return `<div class="prem-lock"><span class="prem-badge">⭐ Premium</span><h3>${title}</h3><p class="note">${text}</p>
    <button class="btn" data-act="prof-sec" data-k="premium" onclick="document.querySelector('#sheet').hidden=true">Pásate a Premium</button></div>`;
}
function topFoods(key, days, n = 5){
  const agg = {}; for (const d of days) for (const e of (S.diary[d]||[])){ let v = ["kcal","p","c","f"].includes(key) ? +e[key]||0 : (entryMicros(e)?.[key] || 0); if (v > 0) agg[e.name] = (agg[e.name]||0) + v; }
  return Object.entries(agg).sort((a,b) => b[1]-a[1]).slice(0, n);
}
function openNutriDetail(k){
  const r = NUTRI.find(x => x[0]===k); if (!r) return; const [, l, u] = r, D = nutriData();
  const get = x => ["p","c","f"].includes(k) ? (+x.e[k]||0) : (x.m[k]||0);
  const src = ["p","c","f"].includes(k) ? nutriDays().flatMap(d => (S.diary[d]||[]).map(e => ({e}))) : D.items;
  const agg = {}; for (const x of src){ const v = get(x); if (v > 0) agg[x.e.name] = (agg[x.e.name]||0) + v; }
  const list = Object.entries(agg).sort((a,b)=>b[1]-a[1]), tot = list.reduce((a,x)=>a+x[1],0) || 1;
  openSheet(l, list.length ? `<p class="note">${nutriRange==="sem"?"Últimos 7 días":dayLabel(day)}: de dónde sale tu ${l.toLowerCase()}.</p>
    ${list.slice(0,15).map(([n,v])=>`<div class="nu-row"><div class="nu-l"><span>${esc(n)}</span><b>${nfmt(v,u)} ${u}</b></div><div class="bar"><i style="width:${v/tot*100}%"></i></div></div>`).join("")}`
    : `<p class="note">Ningún alimento apuntado aporta ${l.toLowerCase()}.</p>`);
}
/* ---------- Plan de nutrición a medida (entrenador personal, sin IA de pago) ---------- */
const coach = {step:null, day:1, err:"", pre:null, found:null, menu:null, reading:""};
const foodDB = () => [...EXTRA_FOODS, ...FOODS.map(({name,kcal,p,c,f}) => ({name,kcal,p,c,f})), ...PLANNER_FOODS];
// objetivo: el del estudio si lo trae (completando lo que falte), si no el calculado
const AF = {sed:1.2, lig:1.375, mod:1.55, alt:1.725};
// objetivo del plan teniendo en cuenta el estudio: kcal y macros si las trae; si no, su metabolismo medido, su rango de proteína y su % de grasa
function coachTarget(v){
  const S = v.study || {}, w = +v.w || 70;
  if (!S.kcal && !S.bmr) return calcGoals(v);
  let kcal, note = [];
  if (S.kcal) kcal = S.kcal;
  else {
    const lowFat = S.bf != null && S.bf < (v.sex === "f" ? 18 : 10);
    const gf = v.goal === "lose" ? (lowFat ? .92 : .85) : v.goal === "gain" ? 1.1 : 1;
    kcal = Math.round(S.bmr * (AF[v.act] || 1.55) * gf / 10) * 10;
    note.push(`metabolismo en reposo ${fmt(S.bmr)} kcal × actividad`);
    if (lowFat && v.goal === "lose") note.push("déficit suave porque tu grasa ya es baja");
  }
  const ffm = S.fatKg != null ? w - S.fatKg : null;
  let p = S.p;
  if (!p && S.pmax) p = v.goal === "keep" ? Math.round((S.pmin + S.pmax) / 2) : S.pmax;
  if (!p) p = Math.round((ffm || w * .85) * (v.goal === "keep" ? 1.9 : 2.3));
  if (+v.train >= 3 && v.goal !== "keep") p = Math.max(p, Math.round(w * 1.6));            // si entrena fuerza, mínimo 1,6 g/kg
  const f = S.f || Math.max(Math.round(w * .8), Math.round(kcal * .27 / 9)), c = S.c || Math.max(80, Math.round((kcal - p * 4 - f * 9) / 4));
  return {kcal, p, c, f, fromStudy:true, note:note.join(" · ")};
}
// tarjeta con los datos del estudio y qué significan
function studySummary(v){
  const S = v.study; if (!S || !(S.bmr || S.bf != null || S.muscleKg || S.imc)) return "";
  const m = v.sex === "f", tiles = [];
  const add = (l, val, st, cls = "") => tiles.push(`<div class="sv ${cls}"><span>${l}</span><b>${val}</b>${st?`<small>${st}</small>`:""}</div>`);
  if (S.bmr) add("Metabolismo en reposo", `${fmt(S.bmr)} kcal`, "lo que gastas sin moverte");
  if (S.pmin) add("Proteína recomendada", `${S.pmin}-${S.pmax} g/día`, "según tu nutricionista");
  if (S.imc) add("IMC", String(S.imc).replace(".", ","), S.imc < 18.5 ? "bajo" : S.imc < 25 ? "normal" : S.imc < 30 ? "sobrepeso" : "obesidad", S.imc >= 18.5 && S.imc < 25 ? "ok" : "warn");
  if (S.bf != null){ const lo = m ? 21 : 8, hi = m ? 32 : 20; add("Grasa corporal", `${String(S.bf).replace(".", ",")} %${S.fatKg?` · ${String(S.fatKg).replace(".", ",")} kg`:""}`, S.bf < lo ? "muy baja" : S.bf < (m ? 25 : 14) ? "baja / atlética" : S.bf <= hi ? "saludable" : "alta", S.bf <= hi && S.bf >= lo ? "ok" : "warn"); }
  if (S.muscleKg) add("Masa muscular", `${String(S.muscleKg).replace(".", ",")} kg${S.musclePct?` · ${S.musclePct} %`:""}`, "");
  if (S.visceral != null) add("Grasa visceral", String(S.visceral).replace(".", ","), S.visceral <= 12 ? "saludable (1-12)" : "alta (más de 12)", S.visceral <= 12 ? "ok" : "warn");
  if (S.waterPct) add("Agua corporal", `${S.waterPct} %`, S.waterPct >= (m ? 45 : 50) ? "bien hidratado" : "algo baja", S.waterPct >= (m ? 45 : 50) ? "ok" : "warn");
  if (S.metaAge) add("Edad metabólica", `${S.metaAge} años`, v.age ? (S.metaAge <= v.age ? "igual o menor que tu edad 👍" : "mayor que tu edad") : "");
  const warn = S.bf != null && v.goal === "lose" && S.bf < (m ? 18 : 10) ? `<div class="conn-msg">Tu grasa corporal ya es baja (${S.bf} %). Perder más no suele ser lo ideal: plantéate «mantenerme» o «ganar músculo». Si eliges perder grasa, el plan usará un déficit muy suave.</div>` : "";
  return `<div class="card"><div class="top"><h2>Tu estudio${S.date?` · ${S.date}`:""}</h2></div><div class="sv-grid">${tiles.join("")}</div>${warn}
    <p class="note" style="margin:0">Ahora responde las preguntas de abajo (lo que falte o quieras cambiar) y crearé tu plan teniendo en cuenta todo esto.</p></div>`;
}
function studyTips(v){
  const S = v.study || {}, T = [];
  if (S.bmr) T.push(`Tu metabolismo en reposo medido es de ${fmt(S.bmr)} kcal: el plan parte de ese dato y le suma tu actividad.`);
  if (S.pmin) T.push(`Tu nutricionista te recomienda ${S.pmin}-${S.pmax} g de proteína al día: repártela entre todas las comidas.`);
  if (S.bf != null && S.bf < (v.sex === "f" ? 18 : 10)) T.push("Con tu % de grasa tan bajo, prioriza ganar o mantener músculo: no recortes mucho las calorías.");
  if (S.visceral > 12) T.push("Tu grasa visceral está alta: reduce ultraprocesados, alcohol y azúcar, y camina a diario.");
  if (S.waterPct && S.waterPct < (v.sex === "f" ? 45 : 50)) T.push("Tu agua corporal es algo baja: bebe más a lo largo del día.");
  return T;
}
async function readStudy(file){
  coach.reading = "Abriendo el archivo…"; coach.err = ""; coach.step = "form"; render();
  try {
    const text = await fileText(file, m => { coach.reading = m; const el = $("studyMsg"); if (el) el.textContent = m; });
    const st = parseStudy(text), menu = parsePlan(text, foodDB());
    coach.pre = {...(coach.pre||{}), ...st.vals}; coach.found = st.found; coach.menu = menu.count >= 5 ? menu : null; coach.reading = "";
    if (!st.found.length && !coach.menu) coach.err = "No he encontrado datos en el archivo. Si es una foto, que se lea bien y esté recta; si no, rellena las preguntas a mano.";
  } catch(e){ console.error(e); coach.reading = ""; coach.err = "No se pudo leer el archivo. Prueba con el PDF original o con una foto más nítida."; }
  render(); scrollTo({top:0});
}
async function applyMenu(){
  const M = coach.menu; if (!M) return;
  const conv = d => { const o = {}; for (const m of MEALS) if (d.meals[m]?.length) o[m] = d.meals[m].filter(i => i.per).map(i => ({name:i.name, per:i.per, servings:[], g:i.g, ...(i.opt?{opt:i.opt}:{})}));
    if (M.target?.kcal) o.target = {kcal:M.target.kcal, p:M.target.p, label:`${fmt(M.target.kcal)} kcal${M.target.p?` · ${M.target.p} g proteína`:""}`}; return o; };
  if (M.kind === "month"){ const days = M.days.filter(d => d.key.startsWith("d")).sort((a,b) => +a.key.slice(1) - +b.key.slice(1));
    const P = {mode:"month", title:"Plan de mi nutricionista", length:days.length, days:days.map(conv)}; S.planDates = P; await put("plandates", P); }
  else { const W = {};
    if (M.kind === "single") for (let i=1;i<=7;i++) W[i] = conv(M.days[0]);
    else { for (const d of M.days) W[+d.key.slice(1)] = conv(d); const first = M.days[0]; for (let i=1;i<=7;i++) if (!W[i]) W[i] = conv(first); }
    S.plan = W; await savePlan(); if (S.planDates){ S.planDates = null; del("plandates"); } }
  if (M.target?.kcal) await put("settings", {...S.settings, kcal:M.target.kcal, ...(M.target.p?{p:M.target.p}:{})});
  coach.menu = null; tab = "food"; day = today(); render(); setBanner("✓ Menú de tu nutricionista cargado: cada día verás en el Diario lo que te toca."); setTimeout(() => setBanner(""), 6000);
}
const ACTS = [["sed","Poco (oficina, casi sin moverme)"],["lig","Algo (camino, 1-2 entrenos)"],["mod","Bastante (3-4 entrenos)"],["alt","Mucho (5+ entrenos o trabajo físico)"]];
const DIETS = [["omni","Como de todo"],["nopork","Sin cerdo"],["pesc","Pescetariana"],["veg","Vegetariana"],["vegan","Vegana"]];
const ALG = ["Gluten","Lactosa","Huevo","Frutos secos","Marisco","Pescado","Soja","Sésamo"];
function coachReq(){ const pr = S.settings.profile || {}, lastW = Object.entries(S.body||{}).sort(([a],[b]) => a<b?1:-1)[0]?.[1]?.kg;
  return {sex:pr.sex||"m", age:pr.age||"", h:pr.h||"", w:lastW||pr.w||"", act:pr.act||"mod", goal:pr.goal||"lose", train:3, sport:"", diet:"omni", alg:[], avoid:"", like:"", cook:"normal", budget:"normal", extra:"", ...(S.aiplan?.req||{}), ...(coach.pre||{})}; }
function coachVals(){ const g = id => $(id)?.value ?? "";
  return {sex:g("cSex"), age:parseNum(g("cAge")), h:parseNum(g("cH")), w:parseNum(g("cW")), act:g("cAct"), goal:g("cGoal"), train:+g("cTrain"), sport:g("cSport").trim(),
    diet:g("cDiet"), alg:[...document.querySelectorAll("[name=cAlg]:checked")].map(x => x.value), avoid:g("cAvoid").trim(), like:g("cLike").trim(), cook:g("cCook"), budget:g("cBudget"), extra:g("cExtra").trim(), ...(coach.pre?.study && $("cUseStudy")?.checked !== false ? {study:coach.pre.study} : {study:null})}; }
const coachDayTot = day => { const o = {kcal:0,p:0,c:0,f:0}; for (const m in day.meals) day.meals[m].items.forEach(i => { for (const k in o) o[k] += i.per[k]*i.g/100; }); return o; };
function viewCoach(){
  if (!isPremium()) return `<div class="card prem"><span class="prem-badge">⭐ Premium</span><h3>Tu plan de nutrición a medida</h3>
    <p class="note">Como un entrenador personal: respondes unas preguntas (objetivo, entrenos, lo que te gusta y lo que no) y la app te crea un <b>menú semanal completo</b>, con platos, gramos y tus calorías y proteína de cada día. Lo cargas en tu Diario con un toque y lo puedes ir ajustando.</p>
    <button class="btn" data-act="prof-sec" data-k="premium">Hazte Premium</button></div>`;
  const A = S.aiplan;
  if (A?.plan && coach.step !== "form") return coachView(A);
  const v = coachReq(), t = coachTarget(v);
  const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([k,l]) => `<option value="${k}" ${String(cur)===String(k)?"selected":""}>${l}</option>`).join("")}</select>`;
  const studyCard = `<div class="card study"><div class="st-h"><span class="chat-av" aria-hidden="true">📄</span><div><b>¿Tienes un estudio de tu nutricionista?</b><small>Súbelo (PDF o foto) y rellenaré las preguntas con sus datos</small></div></div>
    ${coach.reading ? `<div class="ai-wait"><span class="spin" aria-hidden="true"></span><span id="studyMsg">${esc(coach.reading)}</span></div>`
      : `<label class="btn soft" style="cursor:pointer;text-align:center">📄 Subir estudio (PDF o foto)<input type="file" id="studyFile" accept="application/pdf,.pdf,image/*" hidden></label>`}
    ${coach.found?.length ? `<div class="conn-msg ok">✓ Del estudio he sacado: ${esc(coach.found.join(", "))}. Revísalo abajo.</div>` : ""}
    ${coach.menu ? `<div class="conn-msg ok">📋 Tu estudio trae un menú (${coach.menu.days.length} ${coach.menu.days.length===1?"día":"días"}, ${coach.menu.count} alimentos${coach.menu.nodata?`, ${coach.menu.nodata} sin reconocer`:""}).</div>
      <button class="btn" data-act="study-menu">Usar el menú del estudio tal cual</button>` : ""}</div>`;
  return studyCard + studySummary(v) + `<div class="card"><h2>Tu plan a medida</h2><p class="note">Responde y tu entrenador te creará al momento un menú semanal a tu medida, con gramos y calorías de cada día.</p>
    <div class="grid2"><label class="f">Sexo${sel("cSex",[["m","Hombre"],["f","Mujer"]],v.sex)}</label><label class="f">Edad<input id="cAge" inputmode="numeric" value="${v.age}"></label>
    <label class="f">Altura (cm)<input id="cH" inputmode="numeric" value="${v.h}"></label><label class="f">Peso (kg)<input id="cW" inputmode="decimal" value="${v.w}"></label></div>
    <label class="f">¿Qué quieres conseguir?${sel("cGoal",[["lose","Perder grasa"],["keep","Mantenerme y comer mejor"],["gain","Ganar músculo"]],v.goal)}</label>
    <label class="f">¿Cuánto te mueves?${sel("cAct",ACTS,v.act)}</label>
    <div class="grid2"><label class="f">Días que entrenas${sel("cTrain",[0,1,2,3,4,5,6,7].map(n=>[n, n===0?"Ninguno":n+" a la semana"]),v.train)}</label><label class="f">¿Qué entrenas?<input id="cSport" value="${esc(v.sport)}" placeholder="Pesas, correr…"></label></div>
    <label class="f">Tipo de alimentación${sel("cDiet",DIETS,v.diet)}</label>
    <fieldset class="alg"><legend>Alergias e intolerancias</legend><p class="note" style="margin:0">Lo que marques no saldrá nunca en tu plan.</p>
      <div class="alg-g">${ALG.map(a => `<label class="alg-c"><input type="checkbox" name="cAlg" value="${a}" ${(v.alg||[]).includes(a)?"checked":""}><span>${a}</span></label>`).join("")}</div></fieldset>
    <label class="f">Otras cosas que NO comes<input id="cAvoid" value="${esc(v.avoid)}" placeholder="Ej.: no me gusta el brócoli ni el atún"></label>
    <label class="f">Comidas que te gustan<input id="cLike" value="${esc(v.like)}" placeholder="Ej.: pasta, tortilla, pollo al curry"></label>
    <div class="grid2"><label class="f">Tiempo para cocinar${sel("cCook",[["poco","Poco"],["normal","Normal"],["mucho","Me gusta cocinar"]],v.cook)}</label><label class="f">Presupuesto${sel("cBudget",[["low","Ajustado"],["normal","Normal"]],v.budget)}</label></div>
    <label class="f">Algo más<input id="cExtra" value="${esc(v.extra)}" placeholder="Ej.: como en el trabajo, ceno tarde…"></label>
    ${v.study?.kcal || v.study?.bmr ? `<label class="tgl"><input type="checkbox" id="cUseStudy" checked><span>Usar los datos del estudio de mi nutricionista para el objetivo</span></label>` : ""}
    <div class="coach-t" id="cTarget">${t ? `${t.fromStudy ? "Objetivo según tu estudio" : "Tu objetivo"}: <b>${fmt(t.kcal)} kcal</b> · <b>${t.p} g</b> proteína · ${t.c} g hidratos · ${t.f} g grasa` : "Rellena edad, altura y peso para calcular tu objetivo."}</div>
    ${coach.err ? `<div class="conn-msg">${esc(coach.err)}</div>` : ""}
    <button class="btn" data-act="coach-go" ${t?"":"disabled"} id="cGo">✨ Crear mi plan</button>
    ${A?.plan ? `<button class="btn ghost" data-act="coach-back">Volver a mi plan</button>` : ""}
    <p class="note" style="margin:0">Orientativo: no sustituye a un médico ni a un dietista-nutricionista colegiado. Si tienes una enfermedad, estás embarazada o tomas medicación, consúltalo antes.</p></div>`;
}
function coachView(A){
  const P = A.plan, D = P.days.find(x => x.d===coach.day) || P.days[0], T = D ? coachDayTot(D) : null;
  const bad = planConflicts(P, A.req), sin = avoidLabels(A.req);
  return `${bad.length ? `<div class="card warn-card"><b>⚠️ Este plan tiene cosas que dijiste que no comes</b><p class="note" style="margin:0">${esc(bad.join(", "))}. Pulsa «Otra propuesta» para hacerlo de nuevo sin ellas.</p><button class="btn" data-act="coach-again">🔀 Hacer otro plan sin eso</button></div>` : ""}
    <div class="card coach-head"><span class="prem-badge">✨ Tu plan</span><h2 class="coach-title">${esc(P.title)}</h2><p class="note">${esc(P.summary)}</p>
      ${sin.length ? `<p class="note sin-line" style="margin:0">🚫 Sin: <b>${esc(sin.join(", "))}</b></p>` : ""}
      <div class="nu-big"><div><b>${fmt(P.target.kcal)}</b><span>kcal/día</span></div><div><b>${P.target.p} g</b><span>proteína</span></div><div><b>${P.target.c} g</b><span>hidratos</span></div></div>
      ${A.applied ? `<div class="conn-msg ok">✓ Es tu plan actual: ya lo tienes cada día en el Diario.</div>` : `<button class="btn" data-act="coach-apply">✅ Usar este plan en mi Diario</button>`}</div>
    <div class="chips coach-days" role="tablist">${P.days.map(x => `<button class="chip" role="tab" data-act="coach-day" data-d="${x.d}" aria-pressed="${x.d===D?.d}">${WDAYS[x.d-1].slice(0,3)}${x.train?" 🏋️":""}</button>`).join("")}</div>
    ${D ? `<div class="card"><div class="top"><h2>${WDAYS[D.d-1]}${D.train?" · día de entreno":""}</h2><span class="note">${fmt(T.kcal)} kcal · ${r0(T.p)} g P</span></div>
      ${MEALS.filter(m => D.meals[m]).map(m => { const x = D.meals[m], k = x.items.reduce((a,i)=>a+i.per.kcal*i.g/100,0);
        return `<div class="coach-meal"><div class="coach-m"><span>${m}</span><span class="note">${fmt(k)} kcal</span><button class="link" data-act="coach-swap" data-d="${D.d}" data-m="${m}" aria-label="Cambiar ${m.toLowerCase()} del ${WDAYS[D.d-1].toLowerCase()}">↻ Cambiar</button></div><b>${esc(x.t)}</b>
          <ul>${x.items.map(i => `<li><span>${esc(i.name)}</span><span>${fmt(i.g)} g</span></li>`).join("")}</ul></div>`; }).join("")}
      <p class="note" style="margin:0">P ${r0(T.p)} g · C ${r0(T.c)} g · G ${r0(T.f)} g</p></div>` : ""}
    ${P.tips.length ? `<div class="card"><h2>Consejos de tu entrenador</h2><ul class="coach-tips">${P.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul></div>` : ""}
    <div class="card"><h2>¿Quieres cambiar algo?</h2><p class="note">Pulsa «↻ Cambiar» en cualquier plato para cambiarlo por otro, o pide una propuesta nueva entera.</p>
      <button class="btn soft" data-act="coach-again">🔀 Otra propuesta</button>
      <button class="btn ghost" data-act="coach-new">Cambiar mis respuestas</button>
      <button class="btn danger-soft" data-act="coach-del">🗑️ Borrar este plan</button></div>
    <p class="note chat-foot">Orientativo: no sustituye a un médico ni a un dietista-nutricionista colegiado.</p>`;
}
function coachRun(reuse){
  const req = reuse ? S.aiplan.req : coachVals(), t = coachTarget(req);
  if (!t){ coach.err = "Revisa edad, altura y peso."; render(); return; }
  const plan = makePlan(req, t, Date.now());
  if (plan && t.fromStudy){ const S = req.study || {}; plan.summary = `Basado en tu estudio nutricional${S.date?` del ${S.date}`:""}${t.note?` (${t.note})`:""}. ` + plan.summary; plan.tips = [...studyTips(req), ...plan.tips].slice(0, 6); plan.study = true; }
  if (!plan){ coach.err = `Con esas restricciones no encuentro platos suficientes para todas las comidas${avoidLabels(req).length ? ` (he quitado: ${avoidLabels(req).join(", ")})` : ""}. Quita alguna de «cosas que no comes».`; render(); return; }
  const bad = planConflicts(plan, req); if (bad.length){ coach.err = "No he podido hacer un plan sin: " + bad.join(", ") + ". Revisa «cosas que no comes»."; render(); return; }
  S.aiplan = {req, plan, created:Date.now(), applied:false}; put("aiplan", S.aiplan);
  coach.step = null; coach.day = 1; coach.err = ""; render(); scrollTo({top:0}); confetti();
}
function coachSwap(d, m){
  const A = S.aiplan; swapMeal(A.plan, A.req, d, m);
  S.aiplan = {...A, applied:false}; put("aiplan", S.aiplan); render();
}
async function coachApply(){
  const A = S.aiplan, P = A.plan, days = {};
  if (planConflicts(P, A.req).length){ render(); scrollTo(0,0); return; }
  for (const d of P.days){ const T = coachDayTot(d), o = {target:{kcal:r0(T.kcal), p:r0(T.p), label:`${fmt(T.kcal)} kcal · ${r0(T.p)} g proteína`}, dishes:{}};
    for (const m in d.meals){ o[m] = d.meals[m].items.map(i => ({name:i.name, per:i.per, servings:[], g:i.g})); o.dishes[m] = d.meals[m].t; }
    days[d.d] = o; }
  S.plan = days; await savePlan();
  if (S.planDates){ S.planDates = null; del("plandates"); }
  await put("settings", {...S.settings, kcal:P.target.kcal, p:P.target.p, c:P.target.c, f:P.target.f, profile:{...(S.settings.profile||{}), sex:A.req.sex, age:A.req.age, h:A.req.h, w:A.req.w, act:A.req.act, goal:A.req.goal}});
  S.aiplan = {...A, applied:true}; put("aiplan", S.aiplan);
  tab = "food"; day = today(); render(); setBanner("✓ Plan cargado: cada día verás en el Diario lo que te toca, con sus gramos."); setTimeout(() => setBanner(""), 6000);
}

const FASTS = [[12,"12:12"],[14,"14:10"],[16,"16:8"],[18,"18:6"],[20,"20:4"]];
function fastStart(){ if (!isPremium()) return openSheet("Ayuno intermitente", premLock("Ayuno intermitente", "Cronometra tus ayunos 16:8, 18:6… con un anillo de progreso y tu historial de la semana."));
  S.fast = {...(S.fast||{log:[], plan:16}), active:{start:Date.now(), hours:S.fast?.plan||16}}; put("fast", S.fast); openFast(); render(); }
function fastStop(){ const F = S.fast; if (!F?.active) return; const end = Date.now(), h = (end - F.active.start)/3600e3;
  S.fast = {...F, active:null, log:[{start:F.active.start, end, goal:F.active.hours, hours:Math.round(h*10)/10}, ...(F.log||[])].slice(0, 60)}; put("fast", S.fast);
  if (h >= F.active.hours) confetti(); openFast(); render(); }
function openFast(){
  if (!isPremium()) return openSheet("Ayuno intermitente", premLock("Ayuno intermitente", "Cronometra tus ayunos 16:8, 18:6… con un anillo de progreso y tu historial de la semana."));
  const F = S.fast || {log:[], plan:16}, A = F.active, ms = A ? Date.now() - A.start : 0, goal = (A?.hours || F.plan || 16)*3600e3, pct = Math.min(1, ms/goal), C = 2*Math.PI*70;
  const end = A ? new Date(A.start + goal) : null;
  openSheet("Ayuno intermitente", `<div class="fast">
    <div class="chips fast-plans">${FASTS.map(([h,l]) => `<button class="chip" data-act="fast-plan" data-h="${h}" aria-pressed="${(A?.hours||F.plan||16)===h}">${l}</button>`).join("")}</div>
    <div class="fast-ring"><svg viewBox="0 0 160 160" aria-hidden="true"><circle cx="80" cy="80" r="70" class="fr-bg"/><circle cx="80" cy="80" r="70" class="fr-fg" style="stroke-dasharray:${C};stroke-dashoffset:${C*(1-pct)}"/></svg>
      <div class="fast-c">${A ? `<span class="note">Llevas</span><b data-fast="t">${clock(ms)}</b><span class="note" data-fast="left"></span>` : `<span class="note">Ayuno</span><b>${(F.plan||16)} h</b><span class="note">sin empezar</span>`}</div></div>
    ${A ? `<p class="note" style="text-align:center">Empezaste a las ${new Date(A.start).toTimeString().slice(0,5)} · terminas ${end.toDateString()===new Date().toDateString()?"hoy":"mañana"} a las ${end.toTimeString().slice(0,5)}</p><button class="btn danger" data-act="fast-stop">Terminar ayuno</button>`
      : `<button class="btn" data-act="fast-start">Empezar ayuno ahora</button>`}
    ${(F.log||[]).length ? `<div class="card fast-log"><h2>Últimos ayunos</h2>${F.log.slice(0,7).map(x => `<div class="nu-l"><span>${dayLabel(iso(new Date(x.end)))}</span><b class="${x.hours>=x.goal?"pos":""}">${String(x.hours).replace(".",",")} h ${x.hours>=x.goal?"✓":`/ ${x.goal} h`}</b></div>`).join("")}</div>` : ""}
    <p class="note">Orientativo. Si tienes diabetes, estás embarazada, tomas medicación o has tenido problemas con la comida, consúltalo con tu médico antes de ayunar.</p></div>`);
  tick();
}
// 3) informe semanal
function openReport(){
  if (!isPremium()) return openSheet("Informe semanal", premLock("Tu informe semanal", "Cada semana, un resumen de cómo has comido: media de calorías y proteína, días que cumpliste, tu mejor día, peso, ejercicio y lo que más has comido."));
  const t = today(), days = Array.from({length:7}, (_,i) => addDays(t, i-6)), logged = days.filter(d => (S.diary[d]||[]).length);
  const sum = d => (S.diary[d]||[]).reduce((a,e) => ({kcal:a.kcal+(+e.kcal||0), p:a.p+(+e.p||0)}), {kcal:0, p:0});
  const vals = logged.map(d => ({d, ...sum(d), g:goalsFor(d)}));
  const avgK = vals.reduce((a,x)=>a+x.kcal,0)/(vals.length||1), avgP = vals.reduce((a,x)=>a+x.p,0)/(vals.length||1);
  const onT = vals.filter(x => Math.abs(x.kcal - x.g.kcal) <= x.g.kcal*.1).length, protOk = vals.filter(x => x.p >= x.g.p*.9).length;
  const best = vals.slice().sort((a,b) => Math.abs(a.kcal-a.g.kcal) - Math.abs(b.kcal-b.g.kcal))[0];
  const W = Object.entries(S.body||{}).filter(([d]) => d >= addDays(t,-13)).sort(([a],[b]) => a<b?-1:1), dw = W.length >= 2 ? W[W.length-1][1].kg - W[0][1].kg : null;
  const acts = allActs().filter(a => a.day >= days[0]), exK = acts.reduce((a,x)=>a+(x.kcal||0),0);
  const fasts = (S.fast?.log||[]).filter(x => iso(new Date(x.end)) >= days[0]);
  const g = goalsFor(t), st = streak();
  const tip = !vals.length ? "Esta semana no has apuntado nada. Empieza por una comida al día: lo importante es la constancia."
    : protOk < vals.length/2 ? `Te ha faltado proteína ${vals.length-protOk} de ${vals.length} días. Añade un lácteo proteico o un poco más de carne, pescado, huevo o legumbre en la cena.`
    : avgK > g.kcal*1.1 ? "Te has pasado de calorías de media. Revisa los snacks y el aceite: suelen ser lo que más suma sin darte cuenta."
    : avgK < g.kcal*.85 ? "Has comido bastante por debajo de tu objetivo. Comer demasiado poco cansa y hace perder músculo: intenta acercarte más."
    : "¡Buena semana! Has estado cerca de tu objetivo. Sigue así.";
  openSheet("Informe semanal", `<div class="rep"><p class="note">${dayLabel(days[0])} – ${dayLabel(t).toLowerCase()}</p>
    <div class="rep-grid">
      <div><b>${logged.length}/7</b><span>días apuntados</span></div><div><b>${fmt(avgK)}</b><span>kcal de media (objetivo ${fmt(g.kcal)})</span></div>
      <div><b>${r0(avgP)} g</b><span>proteína de media (objetivo ${g.p})</span></div><div><b>${onT}</b><span>días dentro de tu objetivo (±10 %)</span></div>
      <div><b>${dw==null?"—":(dw>0?"+":"")+String(r1(dw)).replace(".",",")+" kg"}</b><span>cambio de peso (2 semanas)</span></div><div><b>🔥 ${st}</b><span>días de racha</span></div>
      ${acts.length ? `<div><b>${acts.length}</b><span>actividades · ${fmt(exK)} kcal</span></div>` : ""}${fasts.length ? `<div><b>${fasts.length}</b><span>ayunos · ${fasts.filter(x=>x.hours>=x.goal).length} completados</span></div>` : ""}
    </div>
    ${best ? `<div class="conn-msg ok">🏆 Tu mejor día: ${dayLabel(best.d).toLowerCase()} (${fmt(best.kcal)} kcal)</div>` : ""}
    <div class="card"><h2>Consejo de la semana</h2><p>${tip}</p></div>
    ${vals.length ? `<div class="card"><h2>Lo que más has comido</h2>${topFoods("kcal", days, 5).map(([n,v]) => `<div class="nu-l"><span>${esc(n)}</span><b>${fmt(v)} kcal</b></div>`).join("")}</div>` : ""}</div>`);
}
function openFab(){
  const T = (act, ico, l, sub, prem) => `<button class="fab-t" data-act="${act}"><span class="fab-i" aria-hidden="true">${ico}</span><b>${l}${prem && !isPremium() ? " ⭐" : ""}</b>${sub?`<small>${sub}</small>`:""}</button>`;
  const R = (act, ico, l) => `<button class="fab-r" data-act="${act}"><span aria-hidden="true">${ico}</span>${l}<span class="prof-ch" aria-hidden="true">›</span></button>`;
  openSheet("Registrar", `<div class="fab-grid">${T("fab-food","🔍","Registrar alimento",mealNow())}${T("fab-photo","▥","Foto al código de barras","",true)}</div>
    <div class="fab-list">${trk ? R("fab-sport", "🔴", "Actividad en curso") : ""}${R("fast-open", S.fast?.active ? "⏳" : "⏱️", S.fast?.active ? "Ayuno en curso" : "Ayuno intermitente ⭐")}${R("week-report","📊","Informe semanal ⭐")}${sportsOn() ? R("fab-gym","🏋️", S.active ? "Seguir entreno" : "Empezar entreno") : ""}${R("fab-weight","⚖️","Peso")}${R("fab-ex","🔥","Ejercicio (Garmin o WHOOP)")}${R("fab-plan","✨","Mi plan a medida")}</div>`);
}
/* ---------- Deportes y GPS ---------- */
let trk = null, trkWatch = null, trkMap = null, trkLine = null, trkHere = null, trkLock = null, trkSaveT = 0, trkErr = "", detailMap = null;
try { const x = JSON.parse(localStorage.getItem("bh-trk") || "null"); if (x && x.start && Date.now() - x.start < 12*3600e3){ trk = x; if (trk.status === "run"){ trk.moving += Math.max(0, (x.savedAt||Date.now()) - trk.lastResume); trk.status = "pause"; } } } catch {}
const trkStore = () => { try { if (trk) localStorage.setItem("bh-trk", JSON.stringify({...trk, savedAt:Date.now()})); else localStorage.removeItem("bh-trk"); } catch {} };
const sportKg = () => gymBW() || +S.settings.profile?.w || 75;
function openSports(){
  const tile = s => `<button class="sp-t" data-act="sport-pick" data-k="${s.k}"><span aria-hidden="true">${s.e}</span><b>${esc(s.n)}</b></button>`;
  const all = Object.values(SPORT);
  openSheet("Deportes", `<p class="note">Elige el deporte y pulsa empezar. Los que llevan GPS dibujan tu recorrido en el mapa y miden distancia y ritmo.</p>
    <h2>Con GPS</h2><div class="sp-grid">${all.filter(s=>s.gps).map(tile).join("")}</div>
    <h2>Otros deportes</h2><div class="sp-grid">${all.filter(s=>!s.gps).map(tile).join("")}</div>
    <button class="btn ghost" data-act="sport-manual">+ Añadir uno que ya hiciste</button>`);
}
function openSportManual(k){
  openSheet("Añadir actividad", `<label class="f">Deporte<select id="smType">${Object.values(SPORT).map(s=>`<option value="${s.k}" ${s.k===(k||"run")?"selected":""}>${s.e} ${esc(s.n)}</option>`).join("")}</select></label>
    <label class="f">Día<input type="date" id="smDay" value="${today()}" max="${today()}"></label>
    <div class="grid2"><label class="f">Duración (min)<input id="smMin" inputmode="numeric" placeholder="45"></label><label class="f">Distancia (km)<input id="smKm" inputmode="decimal" placeholder="opcional"></label></div>
    <span class="msg" id="smMsg" hidden></span>
    <button class="btn" data-act="sport-manual-save">Guardar</button>`);
}
function saveSportManual(){
  const type = $("smType").value, day = $("smDay").value || today(), min = +$("smMin").value.replace(",", "."), km = +($("smKm").value||"0").replace(",", ".") || 0;
  if (!(min > 0)){ const m = $("smMsg"); m.textContent = "Pon cuántos minutos duró."; m.hidden = false; return; }
  const start = parseDay(day).getTime() + 12*3600e3, dur = Math.round(min*60);
  const a = {id:"a"+Date.now(), type, name:"", start, day, dur, km:Math.round(km*100)/100, kcal:kcalFor(type, sportKg(), dur, km)};
  put("sports", {list:[a, ...(S.sports||[])]}).then(() => { closeSheet(); render(); });
}
function trkStart(type, ses){
  trk = newTrack(type); if (ses) trk.ses = ses; trkErr = ""; trkStore(); trkShow();
}
function trkShow(){
  const T = SPORT[trk.type] || SPORT.other, gps = T.gps;
  let box = $("trk"); if (!box){ box = document.createElement("div"); box.id = "trk"; box.className = "trk"; document.body.appendChild(box); }
  box.hidden = false; document.body.style.overflow = "hidden";
  box.innerHTML = `${gps ? `<div class="trk-map" id="trkMap"></div>` : `<div class="trk-hero"><span aria-hidden="true">${T.e}</span></div>`}
    <div class="trk-panel">
      <div class="trk-top"><b>${T.e} ${esc(T.n)}</b>${gps ? `<span class="trk-gps" id="trkGps">GPS…</span>` : ""}<button class="iconb" data-act="trk-min" aria-label="Minimizar">⌄</button></div>
      <div class="trk-big"><b id="trkTime">0:00</b><span>Tiempo</span></div>
      <div class="trk-stats">${gps ? `<div><b id="trkKm">0,00</b><span>km</span></div><div><b id="trkPace">—</b><span>${T.unit==="speed"?"km/h":"min/km"}</span></div>` : ""}<div><b id="trkKcal">0</b><span>kcal</span></div></div>
      <div class="trk-btns" id="trkBtns"></div>
      <p class="note trk-note" id="trkNote"></p>
    </div>`;
  if (gps){
    if (trkMap){ trkMap.remove(); trkMap = null; trkLine = null; trkHere = null; }
    const last = trk.pts[trk.pts.length-1];
    trkMap = makeMap($("trkMap"), {center: last ? [last[0], last[1]] : null});
    if (trk.pts.length){ trkLine = drawRoute(trkMap, trk.pts); trkHere = hereMarker(trkMap, [last[0], last[1]]); }
    setTimeout(() => trkMap?.invalidateSize(), 60);
    trkWatchOn();
  }
  trkButtons(); trkUpdate();
}
function trkHide(){ const b = $("trk"); if (b) b.hidden = true; document.body.style.overflow = ""; }
function trkButtons(){
  const st = trk.status, B = $("trkBtns"); if (!B) return;
  B.innerHTML = st === "ready" ? `<button class="btn trk-go" data-act="trk-go">Empezar</button><button class="btn ghost" data-act="trk-cancel">Cancelar</button>`
    : st === "run" ? `<button class="btn trk-pause" data-act="trk-pause">Pausar</button>`
    : `<button class="btn trk-go" data-act="trk-resume">Seguir</button><button class="btn danger" data-act="trk-finish">Terminar</button>`;
  const N = $("trkNote");
  if (N) N.textContent = trkErr || (SPORT[trk.type]?.gps ? (st === "ready" ? "Espera a que el GPS marque buena señal (± pocos metros) y pulsa Empezar." : "Deja la app abierta y la pantalla encendida: el iPhone no deja que una web use el GPS con la pantalla bloqueada.") : "Las calorías se calculan con tu peso y el tipo de deporte.");
}
function trkUpdate(){
  if (!trk) return; document.querySelectorAll("[data-trk]").forEach(el => el.textContent = clock(elapsed(trk)*1000)); if (!$("trkTime")) return;
  const sec = elapsed(trk), km = trk.m/1000, T = SPORT[trk.type] || SPORT.other;
  $("trkTime").textContent = clock(sec*1000);
  if ($("trkKm")) $("trkKm").textContent = km.toFixed(2).replace(".", ",");
  if ($("trkPace")) $("trkPace").textContent = T.unit === "speed" ? speed(sec, km) : pace(sec, km);
  $("trkKcal").textContent = fmt(kcalFor(trk.type, sportKg(), sec, km));
  const g = $("trkGps"); if (g) { g.textContent = trk.acc == null ? "Buscando GPS…" : `GPS ± ${trk.acc} m`; g.className = "trk-gps " + (trk.acc == null ? "" : trk.acc <= 15 ? "ok" : trk.acc <= 35 ? "mid" : "bad"); }
}
function trkWatchOn(){
  if (trkWatch != null || !navigator.geolocation) { if (!navigator.geolocation){ trkErr = "Este móvil no deja usar el GPS desde la web."; trkButtons(); } return; }
  trkWatch = navigator.geolocation.watchPosition(pos => {
    if (!trk) return; if (trkErr){ trkErr = ""; trkButtons(); }
    const ll = [pos.coords.latitude, pos.coords.longitude], added = addPoint(trk, pos);
    if (trkMap){ trkHere = hereMarker(trkMap, ll, trkHere); if (added){ trkLine = drawRoute(trkMap, trk.pts, trkLine); } if (trk.status !== "pause") trkMap.panTo(ll, {animate:true}); if (trkMap.getZoom() < 14) trkMap.setView(ll, 16); }
    if (Date.now() - trkSaveT > 5000){ trkSaveT = Date.now(); trkStore(); }
    trkUpdate();
  }, err => {
    if (err.code !== 1 && trk?.acc != null) return;
    trkErr = err.code === 1 ? "No hay permiso de ubicación. En el iPhone: Ajustes › Privacidad y seguridad › Localización › Safari (o Sitios web de Safari) › «Al usar la app» y activa «Ubicación exacta». Luego vuelve a abrir esto." : "No llega la señal GPS. Sal a un sitio abierto y espera unos segundos.";
    trkButtons();
  }, {enableHighAccuracy:true, maximumAge:0, timeout:20000});
}
function trkWatchOff(){ if (trkWatch != null){ navigator.geolocation.clearWatch(trkWatch); trkWatch = null; } }
async function trkWake(on){ try { if (on && "wakeLock" in navigator){ trkLock = await navigator.wakeLock.request("screen"); } else if (!on && trkLock){ await trkLock.release(); trkLock = null; } } catch {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && trk?.status === "run") trkWake(true); });
function trkGo(){ trk.status = "run"; trk.start = Date.now(); trk.lastResume = Date.now(); trk.pts = trk.pts.slice(-1); trk.m = 0; trk.elev = 0; trkWake(true); trkStore(); trkButtons(); trkUpdate(); try { navigator.vibrate?.(80); } catch {} }
function trkPause(){ if (trk.status !== "run") return; trk.moving += Date.now() - trk.lastResume; trk.status = "pause"; markGap(trk); trkWake(false); trkStore(); trkButtons(); trkUpdate(); }
function trkResume(){ trk.status = "run"; trk.lastResume = Date.now(); trkWake(true); trkStore(); trkButtons(); }
function trkEnd(){ trkWatchOff(); trkWake(false); if (trkMap){ trkMap.remove(); trkMap = null; trkLine = trkHere = null; } trk = null; trkStore(); trkHide(); render(); }
function trkFinish(){
  const T = SPORT[trk.type] || SPORT.other, sec = elapsed(trk), km = trk.m/1000, kcal = kcalFor(trk.type, sportKg(), sec, km);
  trkHide();
  openSheet("Actividad terminada", `${T.gps && trk.pts.length > 1 ? `<div class="sp-map" id="spMap"></div>` : `<div class="done-hero"><span style="font-size:44px" aria-hidden="true">${T.e}</span></div>`}
    <div class="sp-stats"><div><span>Tiempo</span><b>${clock(sec*1000)}</b></div>${T.gps ? `<div><span>Distancia</span><b>${km.toFixed(2).replace(".", ",")} km</b></div><div><span>${T.unit==="speed"?"Velocidad":"Ritmo"}</span><b>${T.unit==="speed"?speed(sec, km)+" km/h":pace(sec, km)+" /km"}</b></div>` : ""}<div><span>Calorías</span><b>${fmt(kcal)}</b></div>${trk.elev > 5 ? `<div><span>Desnivel +</span><b>${Math.round(trk.elev)} m</b></div>` : ""}</div>
    <label class="f">¿Qué tal ha ido? Esfuerzo<select id="spRpe"><option value="">Sin indicar</option>${[1,2,3,4,5,6,7,8,9,10].map(n=>`<option value="${n}">${n} · ${["Muy suave","Suave","Suave","Moderado","Algo duro","Duro","Duro","Muy duro","Máximo","Máximo"][n-1]}</option>`).join("")}</select></label>
    <label class="f">Nombre<input id="spName" placeholder="${esc(T.n)} ${dayLabel(today()).toLowerCase()}"></label>
    ${sec < 30 ? `<p class="note">La actividad dura menos de 30 segundos.</p>` : ""}
    <button class="btn" data-act="trk-save">Guardar actividad</button>
    <button class="btn soft" data-act="trk-back">Seguir con la actividad</button>
    <button class="btn danger" data-act="trk-discard">Borrar</button>`, {kind:"trkdone"});
  if ($("spMap")){ if (detailMap) detailMap.remove(); detailMap = makeMap($("spMap"), {interactive:false}); drawRoute(detailMap, trk.pts); setTimeout(() => { detailMap.invalidateSize(); fitRoute(detailMap, trk.pts); }, 80); }
}
function trkSave(){
  const sec = elapsed(trk), km = Math.round(trk.m/10)/100, d = new Date(trk.start);
  const a = {id:"a"+trk.start, type:trk.type, name:($("spName")?.value||"").trim(), start:trk.start, day:iso(d), dur:sec, km, elev:Math.round(trk.elev)||0,
    kcal:kcalFor(trk.type, sportKg(), sec, trk.m/1000), ...(trk.pts.length > 1 ? {route:packRoute(trk.pts)} : {})};
  const ses = trk.ses; if (ses?.k){ a.csport = ses.k; if (ses.w != null) spSetDone(ses.k, ses.w, ses.i, true); }
  const rpe = +($("spRpe")?.value||0); if (rpe) a.rpe = rpe;
  put("sports", {list:[a, ...(S.sports||[]).filter(x=>x.id!==a.id)]}).then(ok => { if (!ok) return; trkEnd(); closeSheet(); confetti(); });
}
function openSport(id){
  const a = (S.sports||[]).find(x=>x.id===id); if (!a) return; const T = SPORT[a.type] || SPORT.other, km = +a.km || 0;
  openSheet(a.name || T.n, `${a.route?.length > 1 ? `<div class="sp-map big" id="spMap"></div>` : ""}
    <span class="note">${T.e} ${esc(T.n)} · ${dayLabel(a.day)} · ${pad(new Date(a.start).getHours())}:${pad(new Date(a.start).getMinutes())}</span>
    <div class="sp-stats"><div><span>Tiempo</span><b>${clock(a.dur*1000)}</b></div>${km ? `<div><span>Distancia</span><b>${String(km.toFixed(2)).replace(".", ",")} km</b></div><div><span>${T.unit==="speed"?"Velocidad":"Ritmo"}</span><b>${T.unit==="speed"?speed(a.dur, km)+" km/h":pace(a.dur, km)+" /km"}</b></div>` : ""}<div><span>Calorías</span><b>${fmt(a.kcal||0)}</b></div>${a.elev > 5 ? `<div><span>Desnivel +</span><b>${a.elev} m</b></div>` : ""}</div>
    <button class="btn danger" data-act="sport-del" data-id="${esc(a.id)}">Borrar actividad</button>`);
  if ($("spMap")){ if (detailMap) detailMap.remove(); detailMap = makeMap($("spMap")); drawRoute(detailMap, a.route); setTimeout(() => { detailMap.invalidateSize(); fitRoute(detailMap, a.route); }, 80); }
}
/* ---------- Strava ---------- */
let stravaMsg = "", stravaBusy = false, stravaSetup = false;
const SPORTS = {Run:"Carrera",TrailRun:"Trail",VirtualRun:"Carrera (cinta)",Walk:"Caminata",Hike:"Senderismo",Ride:"Bici",MountainBikeRide:"Bici de montaña",GravelRide:"Gravel",EBikeRide:"Bici eléctrica",VirtualRide:"Bici (rodillo)",
  Swim:"Natación",WeightTraining:"Pesas",Workout:"Entreno",Crossfit:"CrossFit",HighIntensityIntervalTraining:"HIIT",Yoga:"Yoga",Pilates:"Pilates",Elliptical:"Elíptica",StairStepper:"Escaleras",Rowing:"Remo",
  Soccer:"Fútbol",Tennis:"Tenis",Padel:"Pádel",Basketball:"Baloncesto",Badminton:"Bádminton",Golf:"Golf",Kayaking:"Kayak",Surfing:"Surf",AlpineSki:"Esquí",Snowboard:"Snowboard",RockClimbing:"Escalada",Boxing:"Boxeo"};
const GSPORTS = {RUNNING:"Carrera",TREADMILL_RUNNING:"Carrera (cinta)",TRAIL_RUNNING:"Trail",STREET_RUNNING:"Carrera",TRACK_RUNNING:"Pista",CYCLING:"Bici",ROAD_BIKING:"Bici de carretera",MOUNTAIN_BIKING:"Bici de montaña",GRAVEL_CYCLING:"Gravel",INDOOR_CYCLING:"Bici (rodillo)",
  WALKING:"Caminata",HIKING:"Senderismo",LAP_SWIMMING:"Natación (piscina)",OPEN_WATER_SWIMMING:"Natación (aguas abiertas)",SWIMMING:"Natación",STRENGTH_TRAINING:"Fuerza",CARDIO:"Cardio",HIIT:"HIIT",YOGA:"Yoga",PILATES:"Pilates",
  ELLIPTICAL:"Elíptica",INDOOR_ROWING:"Remo",ROWING:"Remo",STAIR_CLIMBING:"Escaleras",TENNIS:"Tenis",PADEL:"Pádel",SOCCER:"Fútbol",BASKETBALL:"Baloncesto",BOXING:"Boxeo",OTHER:"Actividad"};
const SPORT_ICO = t => SPORT[t]?.e || (/run/i.test(t) ? "🏃" : /ride|cycl|bik/i.test(t) ? "🚴" : /swim/i.test(t) ? "🏊" : /walk|hik/i.test(t) ? "🚶" : /weight|strength|crossfit|workout|hiit|cardio/i.test(t) ? "🏋️" : /yoga|pilates/i.test(t) ? "🧘" : /soccer/i.test(t) ? "⚽" : /tennis|padel|badminton/i.test(t) ? "🎾" : "💪");
const WSPORTS = {running:"Carrera",cycling:"Bici",walking:"Caminata",hiking:"Senderismo",weightlifting:"Pesas","powerlifting":"Powerlifting","functional-fitness":"Entreno funcional",hiit:"HIIT",yoga:"Yoga",pilates:"Pilates",
  swimming:"Natación",tennis:"Tenis",padel:"Pádel",soccer:"Fútbol",basketball:"Baloncesto",boxing:"Boxeo",rowing:"Remo",spin:"Spinning",crossfit:"CrossFit",elliptical:"Elíptica","stairmaster":"Escaleras",activity:"Actividad"};
const sportName = t => SPORT[t]?.n || SPORTS[t] || GSPORTS[t] || WSPORTS[t] || String(t||"Actividad").replace(/_/g," ").toLowerCase().replace(/^./, c => c.toUpperCase()).replace(/([a-z])([A-Z])/g,"$1 $2");
const allActs = () => [...(S.strava?.list || []).map(a => ({...a, src:"strava"})), ...(S.garmin?.list || []).map(a => ({...a, src:"garmin"})), ...(S.whoop?.list || []).map(a => ({...a, src:"whoop"})), ...(S.sports || []).map(a => ({...a, src:"app"}))].sort((a,b) => b.start - a.start);
const actsOn = d => allActs().filter(a => a.day === d);
const actLink = a => a.src==="whoop" || a.src==="app" ? "" : a.src==="garmin" ? (a.gid ? `https://connect.garmin.com/modern/activity/${a.gid}` : "") : `https://www.strava.com/activities/${a.id}`;
const exKcal = d => actsOn(d).reduce((a,x) => a + (+x.kcal||0), 0);
const exAdd = d => S.settings.addEx ? exKcal(d) : 0;
const fmtMin = sec => { const m = Math.round(sec/60); return m >= 60 ? `${Math.floor(m/60)} h ${m%60 ? (m%60)+" min" : ""}`.trim() : `${m} min`; };
const actChip = a => `<button class="st-chip" data-act="ana-open" data-id="${esc(a.id)}">${SPORT_ICO(a.type)} ${esc(a.name || sportName(a.type))} · ${actLine(a)} ›</button>`;
const actLine = a => [fmtMin(a.dur), a.km ? String(r1(a.km)).replace(".",",")+" km" : "", a.kcal ? fmt(a.kcal)+" kcal" : ""].filter(Boolean).join(" · ");
async function stravaCall(action, svc = "strava", extra){
  const { data:{ session } } = await sb.auth.getSession();
  const r = await fetch("/api/" + svc, {method:"POST", headers:{"content-type":"application/json", authorization:"Bearer " + (session?.access_token || "")}, body:JSON.stringify({action, ...(extra||{})})});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw {code:j.code || r.status, detail:j.detail}; return j;
}
async function stravaSync(force, only){
  if (stravaBusy || !isPremium()) return;
  const svcs = ["strava","whoop"].filter(sv => S[sv] && (!only || only===sv) && (force || Date.now() - (S[sv].synced||0) >= 10*60*1000)); if (!svcs.length) return;
  stravaBusy = true; if (force){ stravaMsg = "Sincronizando…"; render(); }
  for (const sv of svcs){ const N = sv==="whoop" ? "WHOOP" : "Strava";
    try { const d = await stravaCall("sync", sv); applyDoc(sv, d); if (force) stravaMsg = d.connected ? `✓ ${N} al día. ${(d.list||[]).length} actividades de los últimos meses.` : `${N} se ha desconectado (quitaste el permiso). Vuelve a conectarlo.`; }
    catch(e){ if (force) stravaMsg = stravaErr(e); } }
  stravaBusy = false; if (force || tab !== "profile") render();
}
const stravaErr = e => e.code==="whoop_disabled" ? (isOwner() ? "WHOOP aún no está activado: crea tu app en developer.whoop.com y pon WHOOP_CLIENT_ID y WHOOP_CLIENT_SECRET en Vercel." : "La conexión con WHOOP estará disponible muy pronto.") : e.code==="whoop_rate" ? "WHOOP está saturado ahora mismo. Prueba en unos minutos." : !isOwner() && ["disabled","no_table","strava_disabled","garmin_disabled",404,500,501].includes(e.code)
  ? (e.code==="garmin_disabled" ? "La conexión con Garmin estará disponible muy pronto." : "Esta conexión no está disponible ahora mismo. Inténtalo más tarde.")
  : e.code==="disabled" ? "No funciona porque en Vercel SUPABASE_SERVICE_ROLE_KEY no tiene la clave SECRETA de Supabase (sb_secret_… o service_role). Cámbiala y haz Redeploy."
  : e.code==="garmin_disabled" ? "Garmin aún no está activado: falta que Garmin apruebe tu acceso y poner GARMIN_CLIENT_ID y GARMIN_CLIENT_SECRET en Vercel."
  : e.code==="bad_app" ? "Revisa los datos: el Client ID son solo números y el Client Secret es un código largo de letras y números." : e.code==="premium" ? "Conectar Strava o Garmin es Premium." : e.code==="garmin_disabled" ? "Falta configurar Garmin en Vercel (GARMIN_CLIENT_ID y GARMIN_CLIENT_SECRET)." : e.code==="strava_disabled" ? "Falta configurar Strava en Vercel (STRAVA_CLIENT_ID y STRAVA_CLIENT_SECRET)." : e.code==="no_table" ? "Falta crear la tabla: ejecuta supabase/strava.sql en Supabase." : e.code==="strava_rate" ? "Strava está saturado ahora mismo. Prueba en unos minutos." : e.code==="disabled" ? "Falta la clave secreta de Supabase en Vercel." : e.code===404 ? "Solo funciona en la web publicada." : "No se pudo hablar con Strava. Inténtalo otra vez.";
function connSection(){
  const msg = stravaMsg ? `<div class="conn-msg ${/^✓/.test(stravaMsg)?"ok":""}" role="status">${esc(stravaMsg)}</div>` : "";
  if (!isPremium()) return `<div class="card prem"><span class="prem-badge">⭐ Premium</span><h3>Conecta tu reloj Garmin o tu WHOOP</h3>
      <p class="note">Con Premium, cada carrera, salida en bici o entreno que guardes en tu reloj <b>Garmin</b> o en tu <b>WHOOP</b> llega solo a la app con sus calorías: en Inicio, en el Diario y en Progreso. Eliges el que uses.</p>
      <div class="conn-logos"><span class="gm-logo" aria-hidden="true">G</span><span class="wh-logo" aria-hidden="true">W</span></div>
      <button class="btn" data-act="prof-sec" data-k="premium">Hazte Premium</button></div>${msg}`;
  const C = S.strava, G = S.garmin, last = C?.list?.[0], glast = G?.list?.[0];
  return `${msg}<p class="note">Conecta el que uses. Las actividades salen en Inicio, en el Diario y en Progreso.</p>
    ${!C && STRAVA_SOON ? `` : `<div class="card strava"><div class="st-h"><span class="st-logo" aria-hidden="true">S</span><div><b>Strava</b><small>${C ? `Conectado${C.athlete ? " como "+esc(C.athlete) : ""}` : "No conectado"}</small></div>${C?`<span class="st-on">●</span>`:""}</div>
    ${C ? `<p class="note">Tus actividades llegan solas cada vez que abres la app. ${last ? `Última: ${SPORT_ICO(last.type)} ${esc(sportName(last.type))}, ${dayLabel(last.day).toLowerCase()}.` : "Aún no hay actividades en los últimos 3 meses."}</p>
      <button class="btn soft" data-act="strava-sync" ${stravaBusy?"disabled":""}>Sincronizar ahora</button>
      <button class="btn danger" data-act="conn-off" data-s="strava">Desconectar Strava</button>`
    : stravaSetup ? stravaSetupForm()
    : `<p class="note">Trae tus actividades de los últimos 3 meses y las nuevas cada vez que abras la app.</p><button class="btn st-btn" data-act="conn-on" data-s="strava">Conectar con Strava</button>`}</div>`}
    <div class="card garmin"><div class="st-h"><span class="gm-logo" aria-hidden="true">G</span><div><b>Garmin Connect</b><small>${G ? "Conectado" : "No conectado"}</small></div>${G?`<span class="st-on">●</span>`:""}</div>
    ${G ? `<p class="note">Cada actividad que guarde tu reloj llega sola a la app al sincronizarse con Garmin Connect. ${glast ? `Última: ${SPORT_ICO(glast.type)} ${esc(sportName(glast.type))}, ${dayLabel(glast.day).toLowerCase()}.` : "Aún no ha llegado ninguna: aparecerán desde tu próxima actividad."}</p>
      <button class="btn danger" data-act="conn-off" data-s="garmin">Desconectar Garmin</button>`
    : `<p class="note">Las actividades nuevas de tu reloj llegan solas. Garmin no envía las anteriores a la conexión.</p><button class="btn gm-btn" data-act="conn-on" data-s="garmin">Conectar con Garmin</button>`}</div>
    ${whoopCard()}
    ${C || G || S.whoop ? `<div class="card"><label class="tgl"><input type="checkbox" id="stAddEx" ${S.settings.addEx?"checked":""}><span>Sumar las calorías del ejercicio a lo que puedes comer ese día</span></label>
      <p class="note" style="margin:0">Desactívalo si tu plan ya cuenta con el ejercicio.</p></div>` : ""}
    <p class="note">Solo se leen tus actividades; la app nunca publica nada en tus cuentas. Puedes quitar el permiso cuando quieras desde aquí o desde la propia app de Garmin Connect o WHOOP.</p>`;
}
/* ---------- WHOOP: sueño, recuperación, esfuerzo y monitor de salud ---------- */
const whDays = () => Object.entries(S.whoop?.days || {}).sort(([a], [b]) => a < b ? -1 : 1);
function whLatest(){   // el día más reciente con datos (hoy si ya hay)
  const L = whDays().filter(([, d]) => d.rec != null || d.sleep || d.strain != null);
  return L.length ? L.at(-1) : null;
}
const recCol = p => p == null ? "var(--muted)" : p >= 67 ? "#16A34A" : p >= 34 ? "#E5A50A" : "#E5484D";
const dec = (v, n = 1) => v == null ? "--" : String(Math.round(v * 10 ** n) / 10 ** n).replace(".", ",");
const hTxt = h => { if (h == null) return "--"; const m = Math.round(h * 60); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`; };
function whRing(val, max, col, txt, label){
  const pct = val == null ? 0 : Math.max(2, Math.min(100, val / max * 100));
  return `<div class="wr"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="wr-bg"/><circle cx="50" cy="50" r="42" class="wr-fg" pathLength="100" style="stroke:${col};stroke-dasharray:${pct} 100"/></svg>
    <span class="wr-v"><b>${txt}</b></span><span class="wr-l">${label}</span></div>`;
}
function whRings(d){
  const sp = d?.sleep?.perf;
  return `<div class="wrings">${whRing(sp, 100, "#8069F7", sp == null ? "--" : sp + " %", "Sueño")}${whRing(d?.rec, 100, recCol(d?.rec), d?.rec == null ? "--" : d.rec + " %", "Recuperación")}${whRing(d?.strain, 21, "#F08A4B", dec(d?.strain), "Esfuerzo")}</div>`;
}
const whWake = () => S.settings.whWake || "07:30";
function whBedtime(need){
  if (!need) return null; const [h, m] = whWake().split(":").map(Number); let t = h * 60 + m - Math.round(need * 60) - 15;
  t = (t % 1440 + 1440) % 1440; return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
function whAdvice(d){
  if (!d) return "";
  const out = [];
  if (d.rec != null) out.push(d.rec < 34 ? "Recuperación baja: hoy mejor entreno suave, no recortes hidratos y prioriza dormir."
    : d.rec < 67 ? "Recuperación media: entreno moderado y reparte la proteína en 3-4 tomas."
    : "Recuperación alta: buen día para apretar. Mete hidratos en la comida de antes del entreno.");
  if (d.sleep?.perf != null && d.sleep.perf < 70) { const b = whBedtime(d.sleep.need); out.push(`Dormiste menos de lo que necesitas${b ? `: esta noche intenta acostarte a las ${b}` : ""}.`); }
  return out.join(" ");
}
function whoopHome(t){
  if (!S.whoop) return "";
  const L = whLatest(); if (!L) return "";
  const [k, d] = L, kc = S.whoop.days?.[t]?.kcal;
  return `<button class="card whh" data-act="wh-open"><span class="whh-h"><span class="wh-logo" aria-hidden="true">W</span><b>Tu día con WHOOP</b><small>${k === t ? "Hoy" : dayLabel(k)}${kc ? ` · ${fmt(kc)} kcal gastadas` : ""}</small><span class="prof-ch" aria-hidden="true">›</span></span>
    ${whRings(d)}<span class="note whh-adv">${whAdvice(d)}</span></button>`;
}
function whStat(lbl, v, unit, key, digits, better){
  const L = whDays(), last = L.at(-1)?.[1]?.[key] != null ? L.at(-1)[1][key] : v;
  const prev = L.slice(0, -1).map(([, d]) => d[key]).filter(x => x != null), base = prev.length >= 3 ? prev.reduce((a, b) => a + b, 0) / prev.length : null;
  let tr = "";
  if (v != null && base != null){ const diff = v - base, sig = Math.abs(diff) >= Math.max(0.5, Math.abs(base) * 0.03);
    if (sig){ const good = better === 0 ? null : (diff > 0) === (better > 0); tr = `<small class="${good == null ? "" : good ? "pos" : "neg"}">${diff > 0 ? "▲" : "▼"} ${dec(Math.abs(diff), digits)} vs media</small>`; }
    else tr = `<small>= media (${dec(base, digits)})</small>`; }
  return `<div class="wh-st"><span>${lbl}</span><b>${v == null ? "--" : dec(v, digits)}<i>${v == null ? "" : unit}</i></b>${tr || `<small>${v == null ? "Sin datos" : ""}</small>`}</div>`;
}
function whRecStrainChart(){
  const L = whDays().slice(-7); if (!L.length) return `<p class="note">Sin datos aún.</p>`;
  const W = 600, H = 200, B = 26, T = 14, bw = W / L.length;
  const bars = L.map(([k, d], i) => { const h = d.rec == null ? 0 : (H - B - T) * d.rec / 100; return `<rect x="${i * bw + bw * .2}" y="${H - B - h}" width="${bw * .6}" height="${h}" rx="6" fill="${recCol(d.rec)}" opacity=".85"/>
      ${d.rec != null ? `<text x="${i * bw + bw / 2}" y="${H - B - h - 5}" text-anchor="middle" class="wc-t">${d.rec}%</text>` : ""}<text x="${i * bw + bw / 2}" y="${H - 6}" text-anchor="middle" class="wc-x">${shortDay(k)}</text>`; }).join("");
  const pts = L.map(([, d], i) => d.strain == null ? null : [i * bw + bw / 2, H - B - (H - B - T) * d.strain / 21]).filter(Boolean);
  return `<svg class="wc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Recuperación y esfuerzo de los últimos 7 días">${bars}
    ${pts.length > 1 ? `<polyline points="${pts.map(p => p.join(",")).join(" ")}" fill="none" stroke="#F08A4B" stroke-width="3"/>` : ""}${pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="#F08A4B"/>`).join("")}</svg>
    <p class="note" style="margin:0">Barras: recuperación · línea naranja: esfuerzo (0-21)</p>`;
}
function openWhoop(){
  const W = S.whoop; if (!W) return;
  const L = whLatest(), d = L?.[1] || {}, k = L?.[0], sl = d.sleep;
  const wk = addDays(today(), -6), acts = (W.list || []).filter(a => a.day >= wk);
  const z = acts.reduce((a, x) => { (x.z || []).forEach((m, i) => a[i] += m || 0); return a; }, [0, 0, 0, 0, 0, 0]);
  const strMin = Math.round(acts.filter(a => /weight|strength|functional|power|crossfit|lift|fuerza/i.test(a.type || "")).reduce((a, x) => a + (x.dur || 0), 0) / 60);
  const kc = whDays().slice(-7).map(([, x]) => x.kcal).filter(Boolean), kAvg = kc.length ? Math.round(kc.reduce((a, b) => a + b, 0) / kc.length) : null;
  const asleep = sl ? Math.max(0, (sl.bed || 0) - (sl.awake || 0)) : null, bed = whBedtime(sl?.need);
  const stage = (v, c, l) => v ? `<i style="flex:${v};background:${c}" title="${l} ${hTxt(v)}"></i>` : "";
  const ser = key => whDays().slice(-14).filter(([, x]) => x[key] != null).map(([kk, x]) => ({x:shortDay(kk), y:x[key]}));
  openSheet("WHOOP", `<div class="stack wh">
    <p class="note" style="margin:0">${k ? (k === today() ? "Hoy" : dayLabel(k)) : ""}${W.synced ? ` · sincronizado ${new Date(W.synced).toLocaleTimeString("es-ES", {hour:"2-digit", minute:"2-digit"})}` : ""}</p>
    ${whRings(d)}
    ${whAdvice(d) ? `<p class="wh-adv">${whAdvice(d)}</p>` : ""}
    ${W.sleepScope === false ? `<p class="note warn-card" style="margin:0">Para ver tu sueño, desconecta WHOOP y vuelve a conectarlo: hace falta un permiso nuevo.</p>` : ""}

    <h3 class="wh-h">El sueño</h3>
    <div class="card-in wh-sleep">
      <div class="wh-row"><div><span class="note">Dormiste</span><b>${hTxt(asleep)}</b></div><div><span class="note">Necesitabas</span><b>${hTxt(sl?.need)}</b></div></div>
      ${sl ? `<div class="wh-stages">${stage(sl.light, "#B8A9FF", "Ligero")}${stage(sl.deep, "#5B3FD9", "Profundo")}${stage(sl.rem, "#F08A4B", "REM")}${stage(sl.awake, "#D6D3E6", "Despierto")}</div>
      <div class="wh-leg"><span><i style="background:#B8A9FF"></i>Ligero ${hTxt(sl.light)}</span><span><i style="background:#5B3FD9"></i>Profundo ${hTxt(sl.deep)}</span><span><i style="background:#F08A4B"></i>REM ${hTxt(sl.rem)}</span></div>
      <p class="note" style="margin:0">Eficiencia ${sl.eff ?? "--"} % · Constancia ${sl.cons ?? "--"} %${sl.dist != null ? ` · ${sl.dist} interrupciones` : ""}</p>` : `<p class="note" style="margin:0">Sin datos de sueño.</p>`}
      <div class="wh-row wh-bed"><div><span class="note">Hora de dormir recomendada</span><b>${bed || "--:--"}</b></div>
        <label class="f">Me levanto a las<input id="whWake" type="time" value="${whWake()}"></label><button class="btn soft" data-act="wh-wake">Guardar</button></div>
    </div>

    <h3 class="wh-h">Monitor de salud</h3>
    <div class="wh-grid">
      ${whStat("FC en reposo", d.rhr, " lpm", "rhr", 0, -1)}${whStat("VFC", d.hrv, " ms", "hrv", 0, 1)}
      ${whStat("Frec. respiratoria", d.rr, " rpm", "rr", 1, 0)}${whStat("Oxígeno en sangre", d.spo2, " %", "spo2", 1, 1)}
      ${whStat("Temp. cutánea", d.skin, " °C", "skin", 1, 0)}${whStat("FC máxima (perfil)", W.body?.maxHr, " lpm", "_", 0, 0)}
    </div>

    <h3 class="wh-h">Esfuerzo y recuperación · 7 días</h3>
    <div class="card-in">${whRecStrainChart()}</div>

    <h3 class="wh-h">Mi panel</h3>
    <div class="wh-grid">
      <div class="wh-st"><span>Zonas FC 1-3 (semana)</span><b>${fmt(z[1] + z[2] + z[3])}<i> min</i></b></div>
      <div class="wh-st"><span>Zonas FC 4-5 (semana)</span><b>${fmt(z[4] + z[5])}<i> min</i></b></div>
      <div class="wh-st"><span>Tiempo de fuerza (semana)</span><b>${fmt(strMin)}<i> min</i></b></div>
      <div class="wh-st"><span>Calorías gastadas hoy</span><b>${W.days?.[today()]?.kcal ? fmt(W.days[today()].kcal) : "--"}<i> kcal</i></b><small>${kAvg ? `media 7 días: ${fmt(kAvg)}` : ""}</small></div>
    </div>
    <div class="card-in">${lineChart(ser("hrv"), {color:"#8069F7", label:"Variabilidad de la FC (ms)", empty:"Sin datos de VFC."})}</div>
    <div class="card-in">${lineChart(ser("rhr"), {color:"#E5484D", label:"FC en reposo (lpm)", empty:"Sin datos de FC en reposo."})}</div>
    <p class="note" style="margin:0">WHOOP no comparte con otras apps el monitor de estrés, los pasos, el VO₂ máx ni la frecuencia cardiaca en directo: eso solo lo verás en la app de WHOOP.</p>
    <button class="btn soft" data-act="strava-sync" data-s="whoop" ${stravaBusy ? "disabled" : ""}>Sincronizar ahora</button>
  </div>`);
}
function whoopCard(){
  const W = S.whoop, last = W?.list?.[0], R = W?.recovery;
  return `<div class="card"><div class="st-h"><span class="wh-logo" aria-hidden="true">W</span><div><b>WHOOP</b><small>${W ? `Conectado${W.athlete ? " como "+esc(W.athlete) : ""}` : "No conectado"}</small></div>${W?`<span class="st-on">●</span>`:""}</div>
    ${W ? `${R ? `<div class="wh-rec ${R.pct>=67?"g":R.pct>=34?"y":"r"}"><b>${R.pct} %</b><span>Recuperación${R.hrv?` · VFC ${R.hrv} ms`:""}${R.rhr?` · FC reposo ${R.rhr}`:""}</span></div>` : ""}
      <p class="note">Tus entrenos de WHOOP llegan con sus calorías cada vez que abres la app. ${last ? `Último: ${SPORT_ICO(last.type)} ${esc(sportName(last.type))}, ${dayLabel(last.day).toLowerCase()}${last.strain?` · esfuerzo ${String(last.strain).replace(".",",")}`:""}.` : "Aún no hay entrenos en los últimos 3 meses."}</p>
      ${whLatest() ? `<button class="btn" data-act="wh-open">Ver sueño, recuperación y salud</button>` : ""}
      <button class="btn soft" data-act="strava-sync" data-s="whoop" ${stravaBusy?"disabled":""}>Sincronizar ahora</button>
      <button class="btn danger" data-act="conn-off" data-s="whoop">Desconectar WHOOP</button>`
    : `<p class="note">Trae tus entrenos con las calorías que mide tu WHOOP, y tu % de recuperación de cada día.</p><button class="btn wh-btn" data-act="conn-on" data-s="whoop">Conectar con WHOOP</button>`}</div>`;
}
function stravaSetupForm(){
  const host = location.host;
  return `<div class="st-setup"><p class="note"><b>Strava pide un paso más:</b> para conectar hace falta tener <b>Strava de pago</b> y crear tu propia «app» en Strava (gratis, 2 minutos, solo la primera vez).</p>
    <ol class="st-steps">
      <li>Abre <a href="https://www.strava.com/settings/api" target="_blank" rel="noopener">strava.com/settings/api</a> (mejor desde el ordenador) e inicia sesión.</li>
      <li>Rellena: <b>Application Name</b> «BEINGHEALTHY ${esc((user?.email||"").split("@")[0])}», <b>Category</b> «Training», <b>Website</b> <code>https://${esc(host)}</code></li>
      <li>En <b>Authorization Callback Domain</b> pon exactamente: <span class="copy"><code>${esc(host)}</code><button class="btn soft" data-act="copy" data-v="${esc(host)}">Copiar</button></span></li>
      <li>Guarda (si pide icono, sube cualquier imagen). Copia aquí tu <b>Client ID</b> y tu <b>Client Secret</b> (pulsa «show» para verlo):</li></ol>
    <label class="f">Client ID<input id="stCid" inputmode="numeric" autocomplete="off" placeholder="184523"></label>
    <label class="f">Client Secret<input id="stSec" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="a1b2c3…"></label>
    <button class="btn st-btn" data-act="strava-app">Guardar y conectar</button>
    <p class="note" style="margin:0">Tu Client Secret solo lo guarda el servidor de la app y solo se usa para leer tus actividades.</p></div>`;
}
function stravaCard(){
  const L = allActs(); if (!L.length && !S.strava && !S.garmin && !S.whoop) return "";
  const ws = weekStart(today()), wk = L.filter(a => a.day >= ws), km = wk.reduce((a,x)=>a+(x.km||0),0), kc = wk.reduce((a,x)=>a+(x.kcal||0),0), dur = wk.reduce((a,x)=>a+(x.dur||0),0);
  const bars = []; for (let i=27;i>=0;i--){ const d = addDays(today(),-i); bars.push({x:shortDay(d), y:exKcal(d)}); }
  const mx = Math.max(1, ...bars.map(b=>b.y));
  return `<div class="card"><div class="top"><h2>Actividades</h2><span class="note">${[S.sports?.length?"App":"", S.strava?"Strava":"", S.garmin?"Garmin":"", S.whoop?"WHOOP":""].filter(Boolean).join(" · ")}</span></div>
    <div class="nu-big"><div><b>${wk.length}</b><span>esta semana</span></div><div><b>${String(r1(km)).replace(".",",")}</b><span>km</span></div><div><b>${fmt(kc)}</b><span>kcal</span></div></div>
    <div class="st-bars" role="img" aria-label="Calorías de ejercicio por día, últimas 4 semanas">${bars.map(b=>`<i style="height:${Math.max(2,b.y/mx*100)}%" title="${b.x}: ${fmt(b.y)} kcal"></i>`).join("")}</div>
    <p class="note" style="margin:0">Calorías de ejercicio por día · últimas 4 semanas · ${fmtMin(dur)} esta semana</p>
    <div class="list">${L.slice(0,8).map(a => { const href = actLink(a), inner = `<span class="st-i" aria-hidden="true">${SPORT_ICO(a.type)}</span><span class="n"><b>${esc(a.name || sportName(a.type))}</b><small>${dayLabel(a.day)} · ${actLine(a)}</small></span>`;
      return a.src==="app" ? `<button class="li st-act" data-act="sport-open" data-id="${esc(a.id)}">${inner}<span class="prof-ch" aria-hidden="true">›</span></button>` : href ? `<a class="li st-act" href="${href}" target="_blank" rel="noopener">${inner}<span class="st-v ${a.src}">Ver en ${a.src==="garmin"?"Garmin":"Strava"} ›</span></a>` : `<div class="li st-act">${inner}</div>`; }).join("") || `<div class="li note">Aún no hay actividades.</div>`}</div></div>`;
}
/* ---------- plan semanal ---------- */
const WDAYS = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const wdayOf = d => (parseDay(d).getDay()+6)%7 + 1;   // 1 = lunes … 7 = domingo
const planDay = n => S.plan?.[n] || {};
const planHas = n => MEALS.some(m => (planDay(n)[m]||[]).length);
function datedPlan(d){                                            // plan mensual: día N del plan = día N del mes
  const P = S.planDates; if (!P?.days) return null;
  if (P.mode === "month"){ const n = Math.min(parseDay(d).getDate(), P.days.length); return P.days[n-1] ? {...P.days[n-1], _n:n} : null; }
  return P.days[d] || null; }
const curPlan = d => datedPlan(d) || planDay(wdayOf(d));           // lo que toca ese día
const planIdFor = d => datedPlan(d) ? d : String(wdayOf(d));
const hasPlanFor = d => MEALS.some(m => (curPlan(d)[m]||[]).length);
function goalsFor(d){            // objetivo del día: el del plan si lo trae, si no el general (+ ajuste por peso)
  const T = curPlan(d).target, A = +S.settings.kAdj || 0;
  const b = T ? {...S.settings, kcal:T.kcal, p:T.p ?? S.settings.p, fromPlan:true, label:T.label || `${fmt(T.kcal)} kcal · ${T.p} g proteína`} : S.settings;
  if (!A) return b;
  return {...b, kcal:(+b.kcal||0) + A, c:Math.max(0, Math.round((+b.c||0) + A/4)), ...(b.label ? {label:`${b.label} · ajuste por peso ${A>0?"+":""}${A} kcal`} : {})};
}
/* ---------- tendencia de peso → ajuste del plan ---------- */
const lastKg = () => +Object.entries(S.body||{}).filter(([,v]) => v?.kg && !v.example).sort(([a],[b]) => a<b?-1:1).at(-1)?.[1]?.kg || 0;
function weightTrend(){
  const from = addDays(today(), -28), E = Object.entries(S.body||{}).filter(([d,v]) => v?.kg && !v.example && d >= from).sort(([a],[b]) => a<b?-1:1);
  if (E.length < 3) return null;
  const t0 = parseDay(E[0][0]), xs = E.map(([d]) => (parseDay(d)-t0)/864e5), ys = E.map(([,v]) => +v.kg), span = xs.at(-1);
  if (span < 10) return null;
  const n = xs.length, mx = xs.reduce((a,b)=>a+b,0)/n, my = ys.reduce((a,b)=>a+b,0)/n;
  const sl = xs.reduce((a,x,i)=>a+(x-mx)*(ys[i]-my),0) / (xs.reduce((a,x)=>a+(x-mx)**2,0) || 1);
  return {wk:Math.round(sl*7*100)/100, kg:ys.at(-1), weeks:Math.max(1, Math.round(span/7)), last:E.at(-1)[0]};
}
const GOAL_TXT = {lose:"perder grasa", gain:"ganar músculo", keep:"mantenerte"};
function weightAdvice(){
  const T = weightTrend(); if (!T) return null;
  const goal = S.aiplan?.req?.goal || S.settings.profile?.goal || "keep", wk = T.wk, pct = wk / T.kg * 100; let d = 0, why = "";
  if (goal === "lose"){ if (wk > -0.1){ d = -150; why = "no estás bajando"; } else if (pct < -1){ d = 150; why = "estás bajando demasiado rápido y puedes perder músculo"; } }
  else if (goal === "gain"){ if (wk < 0.05){ d = 150; why = "no estás subiendo"; } else if (wk > 0.5){ d = -100; why = "estás subiendo demasiado rápido (más grasa de la cuenta)"; } }
  else { if (wk > 0.3){ d = -100; why = "estás subiendo"; } else if (wk < -0.3){ d = 100; why = "estás bajando"; } }
  const k = +goalsFor(today()).kcal || 0, floor = (S.aiplan?.req?.sex || S.settings.profile?.sex) === "f" ? 1300 : 1500;
  if (d < 0 && k + d < floor) d = 0;
  return {...T, goal, d, why, k, key:T.last + ":" + d};
}
const wkTxt = wk => `${wk>0?"+":""}${String(wk).replace(".", ",")} kg/semana`;
function weightCard(){
  const A = weightAdvice(), lk = Object.keys(S.body||{}).filter(d => S.body[d]?.kg && !S.body[d].example).sort().at(-1);
  if (A?.d && S.settings.wAdvSeen !== A.key)
    return `<div class="card wadv"><div class="wadv-h"><span class="chat-av" aria-hidden="true">⚖️</span><div><b>Ajuste según tu peso</b><small>${wkTxt(A.wk)} en las últimas ${A.weeks} semana${A.weeks>1?"s":""}</small></div></div>
      <p class="note" style="margin:0">Quieres ${GOAL_TXT[A.goal]} y ${A.why}. Te propongo ${A.d<0?"bajar":"subir"} <b>${Math.abs(A.d)} kcal</b> al día: ${fmt(A.k)} → <b>${fmt(A.k + A.d)} kcal</b>${A.d<0?" (quitando sobre todo hidratos)":" (sobre todo en hidratos)"}.</p>
      <div class="wadv-b"><button class="btn" data-act="w-adj" data-d="${A.d}" data-key="${esc(A.key)}">Aplicar ajuste</button><button class="btn ghost" data-act="w-skip" data-key="${esc(A.key)}">Ahora no</button></div></div>`;
  if (lk && lk < addDays(today(), -7) && (S.aiplan?.plan || S.settings.profile?.goal))
    return `<button class="card nutri-cta" data-act="fab-weight"><span class="chat-av" aria-hidden="true">⚖️</span><span><b>Apunta tu peso de esta semana</b><small>Así ajusto tu plan si no avanzas como quieres</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`;
  return "";
}

/* ---------- Intra: lo que comes durante el entreno ----------
   Datos reales: el entreno de TrainingPeaks (o el que metes tú) → kJ de trabajo ≈ kcal gastadas.
   Tú eliges los hidratos por hora (CH/h) o reponer las kcal del entreno repartidas por horas,
   y la app te da varias opciones de comida hora a hora. */
const IN_GPH = [30, 45, 60, 75, 90, 120];
const flash = t => { setBanner(t); setTimeout(() => setBanner(""), 4000); };
const inFood = n => FOODS.find(x => x.name === n);
const chPer = n => (inFood(n)?.c || 0) / 100;                 // g de hidratos por gramo (de la base de alimentos)
// piezas con mucha energía y pocas unidades; cantidades exactas en gramos/ml
const PIECE = {
  gel:   {n:"Gel energético", g:40, txt:"1 gel (40 g)"},
  bar:   {n:"Barrita energética", g:40, txt:"1 barrita (40 g)"},
  ban:   {n:"Plátano", g:120, txt:"1 plátano (120 g)"},
};
const pieceCh = k => Math.round(PIECE[k].g * chPer(PIECE[k].n));
// opciones: qué va en el bidón y qué piezas
const IN_OPTS = [
  {id:"gel",  t:"Solo geles",                 drink:null,  solid:["gel"]},
  {id:"mix",  t:"Bidón de hidratos + geles",  drink:"mix", solid:["gel"]},
  {id:"iso",  t:"Isotónica + geles",          drink:"iso", solid:["gel"]},
  {id:"bar",  t:"Barritas + geles",           drink:null,  solid:["bar", "gel"]},
  {id:"ban",  t:"Plátano + geles",            drink:null,  solid:["ban", "gel"]},
];
const r5 = m => Math.max(5, Math.round(m / 5) * 5);
function inBuild(o, total, dur){
  const items = [], plan = []; let left = total;
  const bottles = dur >= 50 ? Math.max(1, Math.round(dur / 60)) : 0;
  if (o.drink === "iso" && bottles){
    const ch = Math.round(500 * chPer("Bebida isotónica")), n = Math.min(bottles, Math.max(1, Math.round(left * .6 / ch)));
    items.push(["Bebida isotónica", 500 * n]); left -= ch * n;
    for (let i = 0; i < n; i++) plan.push({at:Math.round(i * dur / n), to:Math.round((i + 1) * dur / n), txt:`bidón ${n > 1 ? i + 1 : ""} de isotónica (500 ml · ${ch} g HC), a sorbos`.replace("bidón  ", "bidón ")});
  }
  if (o.drink === "mix" && bottles){
    const want = left * .7 / bottles, pw = Math.min(90, Math.max(30, Math.round(want / chPer("Hidratos en polvo") / 10) * 10)), ch = Math.round(pw * chPer("Hidratos en polvo"));
    items.push(["Hidratos en polvo", pw * bottles]); left -= ch * bottles;
    for (let i = 0; i < bottles; i++) plan.push({at:Math.round(i * dur / bottles), to:Math.round((i + 1) * dur / bottles), txt:`bidón ${bottles > 1 ? i + 1 + " " : ""}(500 ml de agua + ${pw} g de hidratos en polvo · ${ch} g HC), a sorbos`});
  }
  // piezas: primero la sólida (barrita/plátano) al principio, luego geles
  const sol = [];
  if (o.solid[0] !== "gel" && left > 0){ const k = o.solid[0], n = Math.min(2, Math.max(1, Math.round(left * .4 / pieceCh(k)))); for (let i = 0; i < n; i++){ sol.push(k); left -= pieceCh(k); } }
  const ng = Math.max(0, Math.round(left / pieceCh("gel"))); for (let i = 0; i < ng; i++) sol.push("gel");
  if (sol.length){
    const first = Math.min(20, r5(dur * .3)), last = Math.max(first, dur - 15), step = sol.length > 1 ? (last - first) / (sol.length - 1) : 0;
    sol.forEach((k, i) => plan.push({at:sol.length > 1 ? r5(first + step * i) : r5(Math.min(dur / 2, 40)), txt:`${PIECE[k].txt} · ${pieceCh(k)} g HC`, k}));
    const cnt = {}; sol.forEach(k => cnt[k] = (cnt[k] || 0) + 1);
    Object.entries(cnt).forEach(([k, n]) => items.push([PIECE[k].n, PIECE[k].g * n]));
  }
  const g = Math.round(items.reduce((a, [n, gr]) => a + gr * chPer(n), 0));
  plan.sort((a, b) => a.at - b.at || (a.to ? -1 : 1));
  const pieces = sol.length + plan.filter(x => x.to != null).length;
  return {...o, items, plan, g, pieces, nSol:sol.length};
}
const inKcal = s => +s.kcal || +s.kj || 0;    // kJ de trabajo ≈ kcal gastadas (rendimiento ~24 % × 4,184)
function intraPlan(s){
  const P = S.settings.intraPref || {}, h = s.dur / 60, kc = inKcal(s);
  const mode = P.mode === "kcal" && kc ? "kcal" : "ch";
  let gph = mode === "kcal" ? Math.round(kc / h / 4) : (+P.gph || 60), capped = false;
  if (mode === "kcal" && gph > 120){ gph = 120; capped = true; }
  const total = Math.round(gph * h), opts = IN_OPTS.map(o => inBuild(o, total, s.dur));
  return {mode, gph, capped, h, kc, total, opts, opt:opts.find(o => o.id === P.opt) || opts[1]};
}
const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
const mm = m => `${m}'`;
const inSrc = s => s.src === "tp" ? "TrainingPeaks" : s.src === "plan" ? "tu plan" : "metido por ti";
const inItemsTxt = o => o.items.map(([n, g]) => n === "Bebida isotónica" ? `${fmt(g)} ml de isotónica` : n === "Hidratos en polvo" ? `${fmt(g)} g de hidratos en polvo` : `${fmt(Math.round(g / (Object.values(PIECE).find(p => p.n === n)?.g || g)))} × ${n.toLowerCase()}`).join(" + ");
// hoja con los modos (CH/h o reponer kcal), las opciones y el horario exacto
function openIntraOpts(d){
  const s = intraSes(d); if (!s) return openIntra(d);
  const P = intraPlan(s);
  openSheet("⚡ Qué tomar durante el entreno", `<div class="stack">
    <div class="in-ses"><div><b>${esc(s.name || "Entreno")}</b><small>${hm(s.dur)}${s.kj ? ` · ${fmt(s.kj)} kJ` : ""}${s.kcal ? ` · ${fmt(s.kcal)} kcal` : ""} · ${inSrc(s)}</small></div><button class="btn soft" data-act="intra-edit" data-d="${d}">✏️ Cambiar entreno</button></div>
    <div class="seg"><button aria-pressed="${P.mode === "ch"}" class="${P.mode === "ch" ? "on" : ""}" data-act="intra-mode" data-m="ch" data-d="${d}">Elijo los CH/h</button><button aria-pressed="${P.mode === "kcal"}" class="${P.mode === "kcal" ? "on" : ""}" data-act="intra-mode" data-m="kcal" data-d="${d}" ${P.kc ? "" : "disabled"}>Reponer kcal del entreno</button></div>
    ${P.mode === "ch" ? `<div><p class="note" style="margin:0 0 8px">Hidratos por hora (CH/h) que quieres tomar:</p><div class="in-add">${IN_GPH.map(g => `<button class="chip ${g === P.gph ? "on" : ""}" aria-pressed="${g === P.gph}" data-act="intra-gph" data-g="${g}" data-d="${d}">${g} g/h</button>`).join("")}</div>
      <p class="note" style="margin:8px 0 0">${P.gph > 90 ? "Más de 90 g/h solo si tienes el estómago entrenado." : P.gph > 60 ? "Más de 60 g/h: pruébalo antes en entrenos, no el día de la carrera." : "Con menos de 1 h de entreno normalmente no hace falta tomar nada."}</p></div>`
      : `<p class="note" style="margin:0">Gastas ≈ <b>${fmt(P.kc)} kcal</b> en ${hm(s.dur)} → ${fmt(Math.round(P.kc / P.h))} kcal por hora → <b>${P.gph} g de hidratos por hora</b>.${P.capped ? " Lo dejo en 120 g/h: es lo máximo que el cuerpo absorbe; el resto lo repones después." : ""}</p>`}
    ${!P.kc ? `<p class="note" style="margin:0">Para «reponer kcal» mete los kJ del entreno. <button class="link" data-act="intra-edit" data-d="${d}">Meter kJ</button></p>` : ""}
    <h4 class="in-sec">Elige cómo tomarlo · ${fmt(P.total)} g de hidratos</h4>
    ${P.opts.map(o => `<button class="in-opt ${o.id === P.opt.id ? "on" : ""}" aria-pressed="${o.id === P.opt.id}" data-act="intra-opt" data-o="${o.id}" data-d="${d}">
      <span class="in-opt-h"><b>${o.t}</b><span class="note">${fmt(o.g)} g · ${o.pieces} ${o.pieces === 1 ? "cosa" : "cosas"}</span></span>
      <span class="note">Llevas: ${inItemsTxt(o) || "nada"}</span>
      ${o.id === P.opt.id ? o.plan.map(x => `<span class="in-hr"><span>${x.to != null ? `${mm(x.at)}–${mm(x.to)}` : `min ${x.at}`}</span><span>${x.to != null ? x.txt[0].toUpperCase() + x.txt.slice(1) : x.txt}</span></span>`).join("") : ""}
    </button>`).join("")}
    <p class="note" style="margin:0">Pon una alarma en el reloj a los minutos que marca y olvídate. Agua según sed. Los hidratos salen de la base de alimentos de la app.</p>
    ${P.opt.items.length ? `<button class="btn" data-act="intra-logall" data-d="${d}">Apuntar «${P.opt.t}» en Intra</button>` : ""}</div>`);
}
function intraSes(d){
  const m = S.settings.intra?.[d]; if (m?.dur) return m;
  if (d === today() && sportsOn()){ try {
    const x = todayFor("run").map(o => o.x).find(x => x.t !== "S" && x.dur);
    if (x) return {dur:Math.round(x.dur), name:"Entreno de hoy de tu plan de running", src:"plan"};
  } catch {} }
  return null;
}
// Intra en Hoy: como Snacks (apuntas lo que quieras) + botón para que la IA calcule qué tomar
function intraHome(t){
  const logged = (S.diary[t] || []).filter(e => e.meal === INTRA), lk = logged.reduce((a, e) => a + (+e.kcal || 0), 0), gc = logged.reduce((a, e) => a + (+e.c || 0), 0);
  const s = intraSes(t), P = s ? intraPlan(s) : null;
  const sub = logged.length ? `${fmt(lk)} kcal · ${fmt(gc)} g hidratos${P?.total ? ` de ${fmt(P.total)} g` : ""} · ${esc(logged.slice(0, 2).map(e => e.name).join(", "))}${logged.length > 2 ? "…" : ""}`
    : P ? `${esc(s.name || "Entreno")} · objetivo ${fmt(P.total)} g de hidratos (${P.gph} g/h)` : "Lo que comes durante el entreno: geles, isotónica, plátano…";
  return `<div class="ml-row ml-intra ${logged.length ? "done" : ""}"><button class="ml-n" data-act="tab" data-tab="food"><b>⚡ Intra</b><small>${sub}</small></button>
    <span class="ml-ib"><button class="reg-btn" data-act="home-add" data-meal="${INTRA}">${logged.length ? "+ Añadir" : "Regístralo"}</button>
    <button class="ia-btn" data-act="${s ? "intra-open" : "intra-edit"}" data-d="${t}">✨ ${s ? "Qué tomar" : "Calcular con IA"}</button>${s ? `<button class="link" data-act="intra-edit" data-d="${t}">Cambiar entreno</button>` : ""}</span></div>`;
}
function intraLine(d){
  const s = intraSes(d), gc = (S.diary[d] || []).filter(e => e.meal === INTRA).reduce((a, e) => a + (+e.c || 0), 0);
  if (!s) return `<div class="intra-q"><span class="note">Apunta lo que tomes entrenando, o deja que la IA calcule qué tomar.</span><button class="link" data-act="intra-edit" data-d="${d}">✨ Calcular</button></div>`;
  const P = intraPlan(s);
  return `<div class="intra-q"><span class="note">✨ ${esc(s.name || "Entreno")}: objetivo <b>${fmt(P.total)} g</b> de hidratos (${P.gph} g/h) · llevas ${fmt(gc)} g</span><span class="in-lk"><button class="link" data-act="intra-open" data-d="${d}">Ver qué tomar</button><button class="link" data-act="intra-edit" data-d="${d}">Cambiar entreno</button></span></div>`;
}
let tpEv = [];
async function tpLoad(d){
  const box = $("tpRes"); if (!box) return; box.innerHTML = `<p class="note" style="margin:0">Buscando en TrainingPeaks…</p>`;
  try { const { data:{ session } } = await sb.auth.getSession();
    const r = await fetch("/api/tp", {method:"POST", headers:{"content-type":"application/json", authorization:"Bearer " + (session?.access_token || "")}, body:JSON.stringify({url:S.settings.tpIcs, from:d, to:d})});
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.code || r.status); tpEv = j.events || []; box.innerHTML = tpRes(d);
  } catch (e) { box.innerHTML = `<p class="note" style="margin:0">No he podido leer el calendario de TrainingPeaks${String(e.message) === "not_tp" ? " (el enlace no es de TrainingPeaks)" : ""}. Revisa el enlace o mételo a mano.</p>`; }
}
function tpRes(d){
  return tpEv.length ? tpEv.map((e, i) => `<button class="in-opt" data-act="intra-tp-use" data-i="${i}" data-d="${d}"><span class="in-opt-h"><b>${esc(e.name)}</b><span class="note">${e.dur ? hm(e.dur) : "sin duración"}</span></span>
      <span class="note">${[e.kj ? fmt(e.kj) + " kJ" : "", e.kcal ? fmt(e.kcal) + " kcal" : "", e.tss ? "TSS " + e.tss : "", e.km ? e.km + " km" : ""].filter(Boolean).join(" · ") || "TrainingPeaks no manda kJ en el calendario: mételos tú"}</span></button>`).join("")
    : `<p class="note" style="margin:0">No hay entrenos en TrainingPeaks para este día.</p>`;
}
function openIntra(d){
  const s = S.settings.intra?.[d] || intraSes(d) || {}, tp = S.settings.tpIcs;
  openSheet("⚡ Intra · tu entreno", `<div class="stack">
    <div class="card-in"><b>TrainingPeaks</b>
      ${tp ? `<p class="note" style="margin:4px 0 8px">Calendario conectado. <button class="link" data-act="intra-tp-off" data-d="${d}">Desconectar</button></p><button class="btn soft" data-act="intra-tp" data-d="${d}">Traer el entreno de este día</button><div id="tpRes" class="stack" style="margin-top:8px"></div>`
        : `<p class="note" style="margin:4px 0 8px">Pega el enlace de tu calendario de TrainingPeaks (en la web de TrainingPeaks, en tus ajustes, busca sincronizar el calendario con iCal / .ics; es de TrainingPeaks Premium).</p>
        <label class="f">Enlace del calendario<input id="tpUrl" type="url" inputmode="url" placeholder="webcal://…trainingpeaks.com/…"></label><button class="btn soft" data-act="intra-tp-save" data-d="${d}">Conectar</button>`}
    </div>
    <p class="note" style="margin:0">O mételo a mano con los datos de TrainingPeaks:</p>
    <label class="f">Entreno<input id="inName" value="${esc(s.name || "")}" placeholder="Ej.: Tirada larga Z2"></label>
    <div class="grid2"><label class="f">Duración (min)<input id="inDur" inputmode="numeric" value="${s.dur || ""}"></label><label class="f">kJ del entreno<input id="inKj" inputmode="numeric" value="${s.kj || ""}" placeholder="De TrainingPeaks"></label></div>
    <label class="f">o kcal estimadas (si TrainingPeaks o Garmin te las da)<input id="inKcal" inputmode="numeric" value="${s.kcal || ""}" placeholder="Opcional"></label>
    <p class="note" style="margin:0">Con los kJ de trabajo calculo las kcal: 1 kJ ≈ 1 kcal gastada (el cuerpo rinde ~24 % y 1 kcal = 4,184 kJ). No me invento nada: si falta el dato, te lo pido.</p>
    <button class="btn" data-act="intra-save" data-d="${d}" data-src="${esc(s.src || "")}">Guardar</button>
    ${S.settings.intra?.[d] ? `<button class="btn ghost" data-act="intra-clear" data-d="${d}">Quitar este entreno</button>` : ""}</div>`);
}

function planLabel(d){ const P = datedPlan(d); if (!P) return `Plan del ${WDAYS[wdayOf(d)-1].toLowerCase()}`;
  return `${esc(S.planDates.title||"Plan")} · día ${P._n}`; }
const planDraft = {};                                 // gramos escritos hoy, antes de añadir
const nutr = (f, g) => { const k = (+g||0)/100; return {kcal:f.per.kcal*k, p:f.per.p*k, c:f.per.c*k, f:f.per.f*k}; };
const savePlan = () => put("plan", {days:S.plan});
function planStatus(){
  const P = S.planDates; if (P?.days) return `${esc(P.title || "Plan mensual")} · ${P.length || P.days.length} días`;
  return Object.keys(S.plan||{}).some(k => planHas(k)) ? "Plan semanal" : "Sin plan · impórtalo aquí"; }
function planSection(){
  const P = S.planDates, weekly = Object.keys(S.plan||{}).some(k => planHas(k));
  return `<div class="card"><h2>Tu plan</h2>
    <p class="note">${P?.days ? `Tienes el plan mensual <b>${esc(P.title||"")}</b>: el día ${parseDay(today()).getDate()} del mes toca el día ${Math.min(parseDay(today()).getDate(), P.days.length)} del plan.` : weekly ? "Tienes un plan semanal: cada día de la semana aparece ya puesto en el Diario." : "Aún no tienes plan. Impórtalo (semanal o de un mes) y cada día aparecerá ya puesto en el Diario: solo tendrás que escribir los gramos."}</p>
    <label class="btn" style="cursor:pointer;text-align:center">${P?.days||weekly ? "Importar otro plan" : "Importar mi plan"} (.json)<input type="file" id="impPlan" accept=".json,application/json" hidden></label>
    <button class="btn ghost" data-act="plan-edit" data-d="${wdayOf(today())}">${weekly ? "Editar plan semanal" : "Crear plan semanal a mano"}</button>
    ${P?.days ? `<span class="note"><button class="link" data-act="plan30-off">Quitar plan mensual</button></span>` : ""}
    ${P?.days || weekly ? `<button class="btn danger-soft" data-act="mealplan-del">🗑️ Borrar mi plan de comidas</button>` : ""}</div>`;
}
function planEmpty(){
  const n = wdayOf(day); if (hasPlanFor(day)) return "";
  const any = Object.keys(S.plan||{}).some(k=>planHas(k));
  return `<div class="card plan-empty"><div><h3>Tu plan de comidas</h3><p class="note">${any ? `No tienes nada planificado para el ${WDAYS[n-1].toLowerCase()}.` : "Importa tu plan (semanal o de un mes): cada día aparecerá ya puesto en su desayuno, comida y cena, y solo tendrás que escribir los gramos."}</p></div><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="btn" style="cursor:pointer">Importar mi plan<input type="file" id="impPlan" accept=".json,application/json" hidden></label><button class="btn ghost" data-act="plan-edit" data-d="${n}">${any?"Editar plan":"Crear a mano"}</button></div></div>`;
}
const planOpts = items => [...new Set(items.map(f=>f.opt).filter(Boolean))];
function planOpt(m, items){
  const o = planOpts(items); if (!o.length) return null;
  const logged = (S.diary[day]||[]).find(e => e.meal===m && e.plan && e.opt); if (logged) return logged.opt;
  return planDraft[day+"|"+m+"|opt"] ?? o[0];
}
function planPending(m){            // [alimento, índice] planificados para este día y comida que aún no están apuntados
  const n = planIdFor(day), items = curPlan(day)[m] || [], L = (S.diary[day]||[]).filter(e => e.meal===m && e.plan);
  if (L.some(e => e.plan===n+"-"+m)) return [];   // apuntado con la versión anterior
  const done = new Set(L.map(e => e.plan)), o = planOpt(m, items);
  return items.map((f,i)=>[f,i]).filter(([f,i]) => !done.has(n+"-"+m+"-"+i) && (!f.opt || f.opt===o));
}
const planG = (m,i,f) => parseNum(planDraft[day+"|"+m+"|"+i] ?? f.g);
function planRows(m){
  const pend = planPending(m); if (!pend.length) return "";
  const items = curPlan(day)[m], opts = planOpts(items), o = planOpt(m, items);
  const anyOptLogged = (S.diary[day]||[]).some(e => e.meal===m && e.plan && e.opt);
  const chips = opts.length>1 && !anyOptLogged ? `<div class="chips pl-opts">${opts.map(x=>`<button class="chip" data-act="plan-opt" data-m="${m}" data-o="${esc(x)}" aria-pressed="${x===o}">${esc(x)}</button>`).join("")}</div>` : "";
  const rows = pend.map(([f,i]) => { const key = day+"|"+m+"|"+i, g = planDraft[key] ?? f.g, v = nutr(f, parseNum(g));
    return `<div class="pl-row pend"><button class="pl-chk" data-act="plan-one" data-m="${m}" data-i="${i}" aria-label="Apuntar ${esc(f.name)}">✓</button>
      <span class="n">${esc(f.name)}<small data-plk="${esc(key)}">${fmt(v.kcal)} kcal · P ${r0(v.p)} · C ${r0(v.c)} · G ${r0(v.f)}</small></span>
      <label class="pl-g"><input id="pl-${esc(key)}" data-pl="${esc(key)}" inputmode="decimal" value="${esc(g)}" aria-label="Gramos de ${esc(f.name)}"><span>g</span></label></div>`; }).join("");
  const tot = pend.reduce((a,[f,i]) => a + nutr(f, planG(m,i,f)).kcal, 0);
  const dish = curPlan(day).dishes?.[m];
  return `<div class="pl-box"><div class="pl-tag">Según tu plan · escribe los gramos y marca ✓</div>${dish?`<div class="pl-dish">${esc(dish)}</div>`:""}${chips}${rows}
    ${pend.length>1?`<button class="btn soft pl-all" data-act="plan-add" data-m="${m}"><span data-plt="${m}">Apuntar todo · ${fmt(tot)} kcal</span></button>`:""}</div>`;
}
function planBar(){
  const n = wdayOf(day); if (!hasPlanFor(day)) return "";
  const pend = MEALS.flatMap(m => planPending(m).map(([f,i]) => nutr(f, planG(m,i,f)).kcal));
  const dated = !!datedPlan(day);
  return `<div class="plan-bar"><span>${pend.length ? `${planLabel(day)}: <b data-plday>${fmt(pend.reduce((a,b)=>a+b,0))} kcal</b> por apuntar` : `${planLabel(day)} apuntado ✓`}</span>
    <span>${pend.length?`<button class="link" data-act="plan-add-all">Apuntar todo el día</button>`:""}</span></div>
`;
}
function updatePlanRow(key){
  const [d, m, i] = key.split("|"), f = curPlan(d)[m]?.[+i]; if (!f) return;
  const v = nutr(f, parseNum(planDraft[key] ?? f.g)); const el = document.querySelector(`[data-plk="${CSS.escape(key)}"]`);
  if (el) el.textContent = `${fmt(v.kcal)} kcal · P ${r0(v.p)} · C ${r0(v.c)} · G ${r0(v.f)}`;
  const t = document.querySelector(`[data-plt="${CSS.escape(m)}"]`); if (t) t.textContent = `Apuntar todo · ${fmt(planPending(m).reduce((a,[f2,j]) => a + nutr(f2, planG(m,j,f2)).kcal, 0))} kcal`;
  const dt = document.querySelector("[data-plday]"); if (dt) dt.textContent = fmt(MEALS.flatMap(mm => planPending(mm).map(([f2,j]) => nutr(f2, planG(mm,j,f2)).kcal)).reduce((a,b)=>a+b,0)) + " kcal";
}
function logPlan(m, list){
  const n = planIdFor(day);
  const entries = list.map(([f,i]) => ({f, i, g: planG(m,i,f)})).filter(x => x.g > 0).map(({f,i,g}) => { const v = nutr(f, g);
    return {id:rid(), meal:m, name:f.name, qty:g, unit:"g", g, per:f.per, servings:f.servings||[], kcal:v.kcal, p:v.p, c:v.c, f:v.f, plan:n+"-"+m+"-"+i, ...(f.opt?{opt:f.opt}:{}), src:"de tu plan"}; });
  if (entries.length) (S.diary[day] ||= []).push(...entries);
}
/* editor del plan */
function openPlanEditor(n){
  const P = planDay(n);
  openSheet("Plan semanal", `<div class="chips">${WDAYS.map((w,i)=>`<button class="chip" data-act="plan-day" data-d="${i+1}" aria-pressed="${i+1===n}">${w.slice(0,3)}${planHas(i+1)?" ·":""}</button>`).join("")}</div>
    <p class="note">Pon lo que sueles comer el ${WDAYS[n-1].toLowerCase()} y los gramos habituales. En el Diario podrás cambiar los gramos de cada día.</p>
    ${MEALS.filter(m => m !== INTRA || (P[m]||[]).length).map(m=>`<div class="card meal"><div class="meal-h"><h3>${m}</h3><b>${fmt((P[m]||[]).reduce((a,f)=>a+nutr(f,f.g).kcal,0))} kcal</b></div>
      ${(P[m]||[]).map((f,i)=>`<div class="pl-row" style="padding:8px 14px"><span class="n">${esc(f.name)}<small>${f.opt?esc(f.opt)+" · ":""}${fmt(f.per.kcal)} kcal / 100 g</small></span>
        <label class="pl-g"><input id="pe-${n}-${m}-${i}" data-pe="${n}|${m}|${i}" inputmode="decimal" value="${esc(f.g)}" aria-label="Gramos habituales"><span>g</span></label>
        <button class="x" data-act="plan-del" data-m="${m}" data-i="${i}" aria-label="Quitar">×</button></div>`).join("")}
      <div class="meal-f"><button class="link" data-act="plan-pick" data-m="${m}">+ AÑADIR ALIMENTO</button></div></div>`).join("")}
    <label class="btn ghost" style="cursor:pointer;text-align:center">Importar mi plan (.json)<input type="file" id="impPlan" accept=".json,application/json" hidden></label>
    <div id="planCopy"><button class="btn ghost" data-act="plan-copy">Copiar el ${WDAYS[n-1].toLowerCase()} a otros días</button></div>
    <button class="btn" data-act="close">Listo</button>`, {kind:"plan", n});
}
function openPlanPicker(n, m){
  openSheet(`Añadir a ${m} · ${WDAYS[n-1]}`, `<button class="link" data-act="plan-back" style="align-self:flex-start">‹ Volver al plan</button>
    <input id="ppq" placeholder="Busca un alimento" autocomplete="off" aria-label="Buscar alimento"><div id="ppres"></div>
    <p class="note">¿No está? Créalo con los valores de la etiqueta:</p>
    <div class="grid2"><label class="f">Nombre<input id="ppN"></label><label class="f">Kcal / 100 g<input id="ppK" inputmode="decimal"></label>
      <label class="f">Proteínas / 100 g<input id="ppP" inputmode="decimal"></label><label class="f">Carbohidratos / 100 g<input id="ppC" inputmode="decimal"></label>
      <label class="f">Grasas / 100 g<input id="ppF" inputmode="decimal"></label><label class="f">Gramos habituales<input id="ppG" inputmode="decimal" value="100"></label></div>
    <span class="msg" id="ppMsg" hidden></span><button class="btn soft" data-act="plan-create">Crear y añadir</button>`, {kind:"planpick", n, m, q:""});
  drawPlanPicker();
}
function drawPlanPicker(){
  const c = sheetCtx, f = c.q.trim().toLowerCase(), seen = new Set();
  c.list = [...S.foods, ...recentFoods(), ...FOODS].filter(x => { if (seen.has(x.name)) return false; seen.add(x.name); return !f || foodMatch(x.name, f) > 0; }).slice(0,30);
  $("ppres").innerHTML = `<div class="list">${c.list.map((x,i)=>`<button class="li" data-act="plan-pick-food" data-i="${i}"><span class="n">${esc(x.name)}<small>${fmt(x.kcal)} kcal · P ${r1(x.p)} · C ${r1(x.c)} · G ${r1(x.f)} por 100 g</small></span><span>+</span></button>`).join("") || `<div class="li note" style="cursor:default">Sin resultados</div>`}</div>`;
}
function planAddFood(n, m, x, g){
  const P = (S.plan[n] ||= {}); (P[m] ||= []).push({name:x.name, per:{kcal:+x.kcal, p:+x.p, c:+x.c, f:+x.f}, servings:x.servings||[], g:r0(g)});
  savePlan(); openPlanEditor(n);
}
function entryDetail(e){ const parts = []; if (e.qty) parts.push(`${r1(e.qty)} ${e.unit==="g"?"g":e.unit}`); parts.push(`P ${r0(e.p)} · C ${r0(e.c)} · G ${r0(e.f)}`); if (e.src) parts.push(e.src); return esc(parts.join(" · ")); }

/* ---------- Progreso ---------- */
function lineChart(points, o){
  const W=600,H=220,L=46,R=14,T=14,B=30;
  if (!points.length) return `<p class="note">${o.empty}</p>`;
  const ys = points.map(p=>p.y).concat(o.goal!=null?[o.goal]:[]);
  let lo = Math.min(...ys), hi = Math.max(...ys); if (o.zero) lo = 0; if (hi===lo){ hi+=5; lo=Math.max(0,lo-5); }
  const span = hi-lo, st = Math.pow(10,Math.floor(Math.log10(span/4))), nice = [1,2,2.5,5,10].map(m=>m*st).find(s=>span/s<=5) || st*10;
  lo = Math.floor(lo/nice)*nice; hi = Math.ceil(hi/nice)*nice;
  const x = i => points.length===1 ? (L+W-R)/2 : L + i*(W-L-R)/(points.length-1);
  const y = v => T + (hi-v)/(hi-lo)*(H-T-B);
  let g = "";
  for (let v=lo; v<=hi+1e-9; v+=nice) g += `<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="var(--muted)">${r1(v).toLocaleString("es-ES")}</text>`;
  const every = Math.ceil(points.length/6);
  points.forEach((p,i)=>{ if (i%every===0 || i===points.length-1) g += `<text x="${x(i)}" y="${H-8}" text-anchor="middle" font-size="11" fill="var(--muted)">${p.x}</text>`; });
  if (o.bars){ const bw = Math.max(6,(W-L-R)/points.length*0.6);
    points.forEach((p,i)=>{ if (p.y>0) g += `<rect x="${x(i)-bw/2}" y="${y(p.y)}" width="${bw}" height="${Math.max(0,y(lo)-y(p.y))}" rx="3" fill="${o.goal&&p.y>o.goal?(o.okOver?"var(--ok)":"var(--danger)"):o.color}"/>`; });
    if (o.goal) g += `<line x1="${L}" x2="${W-R}" y1="${y(o.goal)}" y2="${y(o.goal)}" stroke="var(--ink)" stroke-dasharray="5 4" stroke-width="1.5"/>`;
  } else { const d = points.map((p,i)=>(i?"L":"M")+x(i)+" "+y(p.y)).join(" ");
    g += `<path d="${d} L${x(points.length-1)} ${y(lo)} L${x(0)} ${y(lo)} Z" fill="${o.color}" opacity=".12"/><path d="${d}" fill="none" stroke="${o.color}" stroke-width="2.5" stroke-linejoin="round"/>`;
    points.forEach((p,i)=> g += `<circle cx="${x(i)}" cy="${y(p.y)}" r="${i===points.length-1?5:3}" fill="${o.color}"/>`); }
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${g}</svg></div>`;
}
function viewProgress(){
  const {used} = allExerciseNames(); if (!used.includes(progEx)) progEx = used[0] || "";
  const sessions = [...S.workouts].reverse().map(w=>({w, e:w.exercises.find(e=>e.name===progEx)})).filter(x=>x.e);
  const val = s => metric==="kg" ? Math.max(...s.e.sets.map(z=>+z.kg||0)) : metric==="rm" ? Math.max(...s.e.sets.map(z=>e1rm(+z.kg||0,+z.reps||0))) : s.e.sets.reduce((a,z)=>a+(+z.kg||0)*(+z.reps||0),0);
  const pts = sessions.slice(-20).map(s=>({x:shortDay(iso(new Date(s.w.start))), y:r1(val(s))}));
  let rec = "";
  if (sessions.length){ const all = sessions.flatMap(s=>s.e.sets);
    const bestKg = Math.max(...all.map(s=>+s.kg||0)), bestRm = Math.max(...all.map(s=>e1rm(+s.kg||0,+s.reps||0))), bestVol = Math.max(...sessions.map(s=>s.e.sets.reduce((a,z)=>a+(+z.kg||0)*(+z.reps||0),0))), bestReps = Math.max(...all.map(s=>+s.reps||0));
    rec = `<div class="records"><div><span>Peso máximo</span><b>${r1(bestKg)} kg</b></div><div><span>1RM estimado</span><b>${r0(bestRm)} kg</b></div><div><span>Mejor volumen</span><b>${fmt(bestVol)} kg</b></div><div><span>Más reps</span><b>${bestReps}</b></div></div>`; }
  // músculos esta semana
  const ws = weekStart(today()), cnt = {};
  for (const w of S.workouts){ const d = iso(new Date(w.start)); if (d<ws) continue; for (const e of w.exercises){ const m = muscleOf(e.name); cnt[m] = (cnt[m]||0)+e.sets.filter(s=>s.t!=="w").length; } }
  const maxM = Math.max(1,...Object.values(cnt));
  const mus = MUSCLES.filter(m=>cnt[m]).map(m=>`<div class="mrow"><span>${m}</span><div class="bar"><i style="width:${cnt[m]/maxM*100}%;background:var(--accent)"></i></div><b>${cnt[m]}</b></div>`).join("");
  // peso corporal
  const bw = Object.entries(S.body).sort(([a],[b])=>a<b?-1:1);
  const bwPts = bw.slice(-30).map(([d,v])=>({x:shortDay(d), y:+v.kg}));
  const bwDiff = bw.length>1 ? r1(bw[bw.length-1][1].kg - bw[0][1].kg) : null;
  const kp = []; for (let i=13;i>=0;i--){ const d = addDays(today(),-i); kp.push({x:shortDay(d), y:r0(dayTotals(d).kcal)}); }
  const seg = (m,l) => `<button data-act="metric" data-m="${m}" aria-pressed="${metric===m}">${l}</button>`;
  return `<h1>Progreso</h1>
  ${TRAIN_ON ? `  <div class="card"><h2>Ejercicio</h2>
    ${used.length?`<select id="progEx" aria-label="Ejercicio">${used.map(n=>`<option ${n===progEx?"selected":""}>${esc(n)}</option>`).join("")}</select>
    <button class="btn soft" data-act="ex-info" data-name="${esc(progEx)}">▶ Ver vídeo y técnica</button><div class="seg">${seg("kg","Peso máx.")}${seg("rm","1RM est.")}${seg("vol","Volumen")}</div>
    ${lineChart(pts,{color:"var(--accent)",label:"Progreso de "+progEx,empty:""})}${rec}`:`<p class="note">Cuando guardes entrenos verás aquí tu progreso por ejercicio.</p>`}</div>
  <div class="card"><h2>Series por músculo · esta semana</h2>${mus || `<p class="note">Sin series esta semana todavía.</p>`}</div>
` : ""}
  <button class="card nutri-cta" data-act="week-report"><span class="chat-av" aria-hidden="true">📊</span><span><b>Informe semanal${isPremium()?"":" ⭐"}</b><small>Tu resumen de los últimos 7 días</small></span><span class="prof-ch" aria-hidden="true">›</span></button>
  ${stravaCard()}
  <div class="card"><div class="top"><h2>Peso corporal</h2>${bwDiff!=null?`<span class="note tnum">${bwDiff>0?"+":""}${bwDiff.toLocaleString("es-ES")} kg desde ${shortDay(bw[0][0])}</span>`:""}</div>
    <form id="fWeight" style="display:flex;gap:8px"><input id="bwIn" inputmode="decimal" placeholder="Peso de hoy (kg)" value="${S.body[today()]?.kg??""}" aria-label="Peso de hoy en kg"><button class="btn" type="submit">Guardar</button></form>
    ${lineChart(bwPts,{color:"var(--ok)",label:"Peso corporal",empty:"Apunta tu peso para ver la tendencia."})}
    ${(() => { const A = weightAdvice(), adj = +S.settings.kAdj || 0;
      return (A ? `<p class="note" style="margin:0">Tendencia: <b>${wkTxt(A.wk)}</b>${A.d ? "" : ` · vas bien para ${GOAL_TXT[A.goal]}`}.</p>` : `<p class="note" style="margin:0">Apunta tu peso 1-2 veces por semana: con 10 días de datos ajusto tus calorías si no avanzas.</p>`)
        + (adj ? `<p class="note" style="margin:0">Ajuste por peso activo: <b>${adj>0?"+":""}${adj} kcal/día</b>. <button class="link" data-act="w-reset">Quitar ajuste</button></p>` : ""); })()}</div>
  <div class="card"><div class="top"><h2>Calorías · 14 días</h2><span class="note">línea = objetivo</span></div>${lineChart(kp,{bars:true,zero:true,goal:S.settings.kcal,color:"var(--prot)",label:"Calorías de los últimos 14 días"})}</div>`;
}

/* ---------- Perfil ---------- */
function viewProfile(){
  const g = S.settings, mk = r0(g.p*4+g.c*4+g.f*9);
  const imp = importState ? `<div class="card imp"><h3>${esc(importState.title)}</h3><p class="note">${esc(importState.summary)}</p>
      ${importState.review?`<button class="btn" data-act="open-review">Revisar ${importState.review} ejercicio${importState.review>1?"s":""} importado${importState.review>1?"s":""}</button>`:""}
      ${importState.items?.length?`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="imp-confirm" ${importState.busy?"disabled":""}>${importState.busy?"Importando…":"Importar"}</button><button class="btn ghost" data-act="imp-cancel" ${importState.busy?"disabled":""}>Cancelar</button></div>`:`<button class="btn ghost" data-act="imp-cancel">Cerrar</button>`}
      <span class="note" id="impProg">${esc(importState.progress||"")}</span></div>` : "";
  const back = t => `<div class="prof-back"><button class="iconb" data-act="prof-sec" data-k="" aria-label="Volver al perfil">‹</button><h1>${t}</h1></div>`;
  const S2 = {
    plan: ["Mi plan de comidas", planSection()],
    admin: ["Administración", adminSection()],
    conn: ["Conexiones", connSection()],
    premium: ["Premium", `<div class="card"><h2>Premium</h2>${isPremium() ? `<div class="prem"><span class="prem-badge">⭐ ${esc(premiumStatus())}</span>${premFeats(true)}
      ${premium?.until && !isFreePremium() && !adminInfo.admin ? `<details class="lf-faq"><summary>Renovar Premium</summary>${payGuide(true)}</details>` : ""}</div>` : premiumPitch()}
    ${adminInfo.admin ? `<button class="btn" data-act="admin">Panel de administración</button>` : ""}</div>`],
    goals: ["Objetivos", `<form class="card" id="fGoals"><div class="top"><h2>Objetivos diarios</h2><button type="button" class="link" data-act="wizard">Calcular mis objetivos</button></div>
    <div class="grid2"><label class="f">Calorías (kcal)<input id="gKcal" type="number" min="0" step="10" value="${g.kcal}"></label>
      <label class="f">Proteínas (g)<input id="gP" type="number" min="0" step="5" value="${g.p}"></label>
      <label class="f">Carbohidratos (g)<input id="gC" type="number" min="0" step="5" value="${g.c}"></label>
      <label class="f">Grasas (g)<input id="gF" type="number" min="0" step="5" value="${g.f}"></label>
      <label class="f">Entrenos por semana<input id="gDays" type="number" min="1" max="7" value="${g.days}"></label>
      <label class="f">Descanso por defecto (s)<input id="gRest" type="number" min="0" step="15" value="${g.rest}"></label></div>
    <p class="note tnum">Tus macros suman ${fmt(mk)} kcal${Math.abs(mk-g.kcal)>100?` (${mk>g.kcal?"+":""}${fmt(mk-g.kcal)} respecto al objetivo)`:""}.</p>
    <button class="btn" type="submit">Guardar objetivos</button><span class="note" id="goalMsg"></span></form>`],
    account: ["Cuenta", `<div class="card"><h2>Cuenta</h2><p style="overflow-wrap:anywhere;margin:0"><b>${esc(user?.email||"")}</b></p>
    <form id="fPass" class="stack"><label class="f">Cambiar contraseña<input id="newPass" type="password" minlength="6" autocomplete="new-password" placeholder="Nueva contraseña (mín. 6 caracteres)"></label><button class="btn soft" type="submit">Guardar contraseña</button><span class="note" id="passMsg"></span></form></div><button class="btn ghost block" data-act="logout">Cerrar sesión</button>`],
    io: ["Importar y exportar", `<div class="card"><h2>Importar</h2>
    <label class="f" ${TRAIN_ON?"":"hidden"}>Entrenos · CSV de Hevy o Strong<input type="file" id="impW" accept=".csv,text/csv"></label>
    <label class="f">Comidas · CSV de MyFitnessPal<input type="file" id="impF" accept=".csv,text/csv"></label>
    <label class="f">Copia de seguridad o plan semanal (.json)<input type="file" id="impJ" accept=".json,application/json"></label>
    <p class="note">En Hevy: Perfil › Ajustes › Exportar e importar datos › Exportar entrenos. En MyFitnessPal (web): Ajustes › Exportar datos; usa el archivo «Nutrition Summary». Si vuelves a importar el mismo archivo no se duplica nada.</p></div>${imp}<div class="card"><h2>Exportar</h2>
    ${dl?`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-act="export-json">Copia completa (.json)</button><button class="btn ghost" data-act="export-w">Entrenos (.csv)</button><button class="btn ghost" data-act="export-f">Comidas (.csv)</button></div>`:`<p class="note">Las descargas no están disponibles en esta vista.</p>`}</div>`],
    privacy: ["Privacidad y datos", `<div class="card"><h2>Tus datos y tu cuenta</h2><p class="note">Tus datos solo los ves tú. Puedes descargarlos en «Exportar», borrarlos o eliminar tu cuenta por completo.</p>
    <div id="wipeBox" class="stack"><button class="btn danger block" data-act="wipe">Borrar todos mis datos</button><button class="btn danger block" data-act="delacc">Eliminar mi cuenta</button></div></div><div class="card"><h2>Documentos legales</h2><p class="note legal"><a href="/terminos.html" target="_blank" rel="noopener">Términos de uso</a> · <a href="/privacidad.html" target="_blank" rel="noopener">Política de privacidad</a></p></div>`],
  };
  if (profSec && S2[profSec]) return back(S2[profSec][0]) + S2[profSec][1];
  const name = (user?.email || "").split("@")[0], ini = (name[0] || "?").toUpperCase();
  const row = (k, ico, t, sub, act = "prof-sec") => `<button class="prof-row" data-act="${act}" data-k="${k}"><span class="prof-ic" aria-hidden="true">${ico}</span><span class="prof-t"><b>${t}</b>${sub?`<small>${sub}</small>`:""}</span><span class="prof-ch" aria-hidden="true">›</span></button>`;
  return `<h1>Perfil</h1>
  <div class="card prof-head"><span class="prof-av" aria-hidden="true">${esc(ini)}</span><div class="prof-id"><b>${esc(name)}</b><small>${esc(user?.email||"")}</small></div>
    ${isPremium() ? `<span class="prof-badge on">⭐ Premium</span>` : `<button class="prof-badge" data-act="prof-sec" data-k="premium">Hazte Premium</button>`}</div>
  <div class="prof-group">
    ${row("premium","⭐","Premium", isPremium() ? esc(premiumStatus()) : "Plan a medida, código de barras, ayuno…")}
    ${row("plan","🍽️","Mi plan de comidas", planStatus())}
    ${row("goals","🎯","Objetivos", `${fmt(g.kcal)} kcal · ${g.p} g proteína`)}
  </div>
  <div class="prof-group">
    ${row("conn","🔗","Conexiones", (() => { const on = [S.strava?"Strava":"", S.garmin?"Garmin":"", S.whoop?"WHOOP":""].filter(Boolean); return on.length ? on.join(", ") + (on.length>1?" conectados":" conectado") : "Garmin o WHOOP ⭐"; })())}
    ${row("inj","🩹","Lesiones", (S.injuries||[]).length ? `${S.injuries.length} apuntada${S.injuries.length>1?"s":""}${S.injuries.some(x=>x.status!=="ok")?" · alguna sin recuperar":""}` : "Tu preparador las tiene en cuenta", "inj-open")}
    ${row("theme","🌙","Modo noche", ({auto:"Automático (como tu móvil)", light:"Apagado", dark:"Encendido"})[themePref()], "theme-cycle")}
    ${row("account","👤","Cuenta", "Email y contraseña")}
    ${row("io","📥","Importar y exportar", "Tu plan, copias de seguridad, MyFitnessPal")}
    ${row("privacy","🔒","Privacidad y datos", "Borrar datos, eliminar cuenta, términos")}
  </div>
  ${isOwner() ? `<div class="prof-group">${row("admin","🛠️","Portal de administrador","Ver usuarios y dar Premium")}</div>` : ""}
  <button class="btn ghost block prof-out" data-act="logout">Cerrar sesión</button>`;
}
/* ================= hoja inferior ================= */
let sheetCtx = null, profSec = null;
function openSheet(title, html, ctx){ sheetCtx = ctx||null; $("sheetTitle").textContent = title; $("sheetBody").innerHTML = html; $("sheet").hidden = false; document.body.style.overflow = "hidden"; }
function closeSheet(){ stopScan(); if (sheetCtx?.kind==="wizard" && !S.settings.onboarded) put("settings", {...S.settings, onboarded:true}); if (sheetCtx?.kind==="watch") clearHash(); if (sheetCtx?.kind==="plan"){ clearTimeout(window._pe); savePlan(); setTimeout(render, 0); } $("sheet").hidden = true; document.body.style.overflow = ""; sheetCtx = null; }

/* --- selector de ejercicios --- */
function openPicker(target){
  const ctx = {kind:"picker", target, sel:[], filter:"", muscle:""};
  openSheet("Añadir ejercicio", `<input id="pkSearch" placeholder="Buscar ejercicio" autocomplete="off" aria-label="Buscar ejercicio">
    <div class="chips" id="pkChips"></div><div id="pkList"></div>
    <button class="btn" id="pkGo" data-act="picker-confirm" disabled>Añadir</button>`, ctx);
  drawPicker();
}
function drawPicker(){
  const c = sheetCtx; const {used, all} = allExerciseNames(); const f = c.filter.trim().toLowerCase();
  $("pkChips").innerHTML = ["", ...MUSCLES.slice(0,-1)].map(m=>`<button class="chip" data-act="pk-muscle" data-m="${m}" aria-pressed="${c.muscle===m}">${m||"Todos"}</button>`).join("");
  const list = all.filter(n=>(!f || n.toLowerCase().includes(f)) && (!c.muscle || muscleOf(n)===c.muscle));
  const exact = all.some(n=>n.toLowerCase()===f);
  $("pkList").innerHTML = `<div class="list">${f && !exact?`<button class="li" data-act="pk-create"><span class="n">Crear «${esc(c.filter.trim())}»<small>Ejercicio nuevo</small></span><span>+</span></button>`:""}
    ${list.slice(0,80).map(n=>`<div class="pkrow"><button class="iconb play-b ${S.media[n]?"has":""}" data-act="ex-info" data-name="${esc(n)}" data-from="picker" aria-label="Ver vídeo de ${esc(n)}">▶</button><button class="li ${c.sel.includes(n)?"sel":""}" data-act="pk-toggle" data-name="${esc(n)}"><span class="n">${esc(n)}<small>${muscleOf(n)}${used.includes(n)?" · usado":""}</small></span><span class="ck">${c.sel.includes(n)?"✓":""}</span></button></div>`).join("") || `<div class="li note">Sin resultados</div>`}</div>`;
  $("pkGo").disabled = !c.sel.length; $("pkGo").textContent = c.sel.length ? `Añadir ${c.sel.length} ejercicio${c.sel.length>1?"s":""}` : "Añadir";
}
function pickerConfirm(){
  const c = sheetCtx; if (!c.sel.length) return;
  if (c.target==="active"){ for (const n of c.sel){ const p = prevFor(n); S.active.exercises.push({name:n, rest:restFor(n), sets:blankSets(p?p.length:3, p?.map(s=>s.t))}); }
    closeSheet(); saveActive(); render(); }
  else if (c.target==="wedit"){ const w = c.wdraft; w.exercises.push(...c.sel.map(n=>({name:n, sets:[{t:"n",kg:0,reps:0}]}))); openWorkoutEditor(w.id, w); }
  else { routineDraft.exercises.push(...c.sel.map(n=>({name:n, sets:3}))); openRoutineEditor(); }
}

/* --- ejemplos: rutinas para copiar y biblioteca de ejercicios --- */
function openTemplate(id){
  const t = TEMPLATES.find(x=>x.id===id); if (!t) return;
  const saved = S.routines.some(r=>r.tpl===t.id);
  openSheet(t.name, `<p class="note" style="margin:0">${esc(t.sub)}</p>
    <div class="list">${t.ex.map(([n,ss,r])=>`<button class="li" data-act="ex-info" data-name="${esc(n)}" data-from="tpl"><span class="n"><b>${esc(n)}</b><small>${muscleOf(n)} · ${ss} series × ${esc(r)}</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`).join("")}</div>
    <p class="note" style="margin:0">Toca un ejercicio para ver cómo se hace. Descansa 1:30-3 min en los básicos y 1 min en los de aislamiento.</p>
    <button class="btn" data-act="tpl-start" data-id="${t.id}">Empezar ahora</button>
    <button class="btn soft" data-act="tpl-save" data-id="${t.id}" ${saved?"disabled":""}>${saved?"✓ Ya está en tus rutinas":"Guardar en mis rutinas"}</button>`);
}
let exlibM = "";
function openExLib(m){
  if (m != null) exlibM = m;
  const names = Object.keys(EXD).filter(n=>!exlibM || muscleOf(n)===exlibM).sort((a,b)=>MUSCLES.indexOf(muscleOf(a))-MUSCLES.indexOf(muscleOf(b)) || EXD[a].l-EXD[b].l);
  openSheet("Biblioteca de ejercicios", `<p class="note" style="margin:0">Elige un ejercicio para ver cómo se hace, el error típico y las series recomendadas.</p>
    <div class="chips">${["", ...MUSCLES.slice(0,-1)].map(x=>`<button class="chip" data-act="exlib-open" data-m="${x}" aria-pressed="${exlibM===x}">${x||"Todos"}</button>`).join("")}</div>
    <div class="list">${names.map(n=>{ const X = EXD[n]; return `<button class="li" data-act="ex-info" data-name="${esc(n)}" data-from="ejlib"><span class="n"><b>${esc(n)}</b><small>${muscleOf(n)} · ${esc(X.e)} · ${LVL[X.l]}</small></span><span class="prof-ch" aria-hidden="true">›</span></button>`; }).join("")}</div>`);
}

/* --- editor de rutinas --- */
let routineDraft = null;
function openRoutineEditor(){
  const r = routineDraft;
  openSheet(r.isNew?"Nueva rutina":"Editar rutina", `<label class="f">Nombre<input id="rdName" value="${esc(r.name)}" placeholder="Empuje" autocomplete="off"></label>
    <div class="list">${r.exercises.map((e,i)=>`<div class="li" style="cursor:default"><span class="n">${esc(e.name)}<small>${e.sets} series</small></span>
      <span style="display:flex;gap:2px"><button class="iconb" data-act="rd-minus" data-i="${i}" aria-label="Menos series">−</button><button class="iconb" data-act="rd-plus" data-i="${i}" aria-label="Más series">+</button><button class="iconb" data-act="rd-remove" data-i="${i}" aria-label="Quitar">×</button></span></div>`).join("") || `<div class="li note" style="cursor:default">Aún sin ejercicios</div>`}</div>
    <button class="btn soft" data-act="rd-add">+ Añadir ejercicio</button>
    <button class="btn" data-act="rd-save">Guardar rutina</button>
    ${r.isNew?"":`<div id="rdDel"><button class="btn danger block" data-act="rd-delete">Borrar rutina</button></div>`}`, {kind:"routine"});
}
const syncDraftName = () => { const n = $("rdName"); if (n && routineDraft) routineDraft.name = n.value; };

/* --- ficha de ejercicio con vídeo --- */
function exHistory(name){ const out = []; for (const w of S.workouts){ const e = w.exercises.find(x=>x.name===name); if (e) out.push({w,e}); if (out.length>=3) break; } return out; }
function openExInfo(name, from){
  const m = S.media[name], hist = exHistory(name);
  const yt = "https://www.youtube.com/results?search_query=" + encodeURIComponent("técnica " + name + " gimnasio");
  const media = m && !m.url ? `<div class="vid-empty">Cargando vídeo…</div>` : m ? (m.type?.startsWith("image/") ? `<img class="vid" src="${esc(m.url)}" alt="Demostración de ${esc(name)}">` : `<video class="vid" src="${esc(m.url)}" controls playsinline loop muted autoplay></video>`)
    : `<div class="vid-empty">Aún no hay vídeo para este ejercicio.${assets?"<br>Sube uno tuyo o un GIF de la técnica.":""}</div>`;
  let all = []; for (const w of S.workouts) for (const e of w.exercises) if (e.name===name) all.push(...e.sets);
  const best = all.length ? Math.max(...all.map(s=>+s.kg||0)) : null, rm = all.length ? Math.max(...all.map(s=>e1rm(+s.kg||0,+s.reps||0))) : null;
  const X = EXD[name];
  openSheet(name, `${from==="picker"||from==="lib"?`<button class="link" data-act="ex-info-back" style="align-self:flex-start">‹ Volver a ${from==="lib"?"mis ejercicios":"la lista"}</button>`:from==="ejlib"?`<button class="link" data-act="exlib-open" style="align-self:flex-start">‹ Volver a la biblioteca</button>`:""}
    ${media}
    <span class="note">${muscleOf(name)}${X?` · ${esc(X.e)} · ${LVL[X.l]}`:""}</span>
    ${X?`<div class="card exd"><h4>Cómo se hace</h4><ol>${X.s.map(t=>`<li>${esc(t)}</li>`).join("")}</ol>
      <p class="exd-x"><b>Error típico:</b> ${esc(X.x)}</p><p class="exd-r"><b>Recomendado:</b> ${esc(X.r)}</p></div>`:""}
    ${from==="ejlib"||from==="tpl"?(S.active?`<button class="btn" data-act="gx-add" data-name="${esc(name)}">+ Añadir a mi entreno de ahora</button>`:`<button class="btn" data-act="gx-start" data-name="${esc(name)}">Empezar entreno con este ejercicio</button>`):""}
    ${(()=>{ if (!STD[name]) return ""; const D = gymData(), r = D.ex[name]; if (!r) return `<div class="card gx-rank"><span class="note">Haz una serie con peso de este ejercicio para ver tu rango.</span></div>`; const t = tierOf(r.score);
      return `<div class="card gx-rank">${badge(t,44)}<div><b>${t.label}</b><small class="note">${fmt(t.points)} puntos · ${esc(gymTarget(name, r.score, D))}</small><div class="gh-bar" style="--tc:${t.color}"><i style="width:${Math.round(t.pct*100)}%"></i></div></div></div>`; })()}
    <a class="btn ${m?"ghost":""} yt" href="${yt}" target="_blank" rel="noopener">Ver técnica en YouTube ↗</a>
    ${assets?`<label class="btn soft" style="cursor:pointer">${m?"Cambiar vídeo":"Subir vídeo o GIF"}<input type="file" id="exVid" accept="video/*,image/gif,image/webp,image/png,image/jpeg" hidden></label>
      <span class="note" id="vidMsg">${m?"":`Vídeos de hasta ${MAX_VIDEO_MB} MB. Graba tu serie con el móvil o guarda un GIF de la técnica.`}</span>
      ${m?`<div id="vidDel"><button class="btn danger block" data-act="vid-del">Quitar vídeo</button></div>`:""}`:`<p class="note">Entra con tu cuenta para subir vídeos.</p>`}
    <details class="card"><summary style="cursor:pointer;font-weight:600">Editar nombre y grupo muscular</summary>
      <div class="stack" style="margin-top:10px"><label class="f">Nombre<input id="exNewName" value="${esc(name)}"></label>
      <label class="f">Grupo muscular<select id="exMuscle">${MUSCLES.map(m=>`<option ${m===muscleOf(name)?"selected":""}>${m}</option>`).join("")}</select></label>
      ${suggestES(name)&&suggestES(name)!==name?`<button class="link" data-act="ex-sug" data-v="${esc(suggestES(name))}" style="align-self:flex-start">Usar «${esc(suggestES(name))}»</button>`:""}
      <p class="note">El cambio se aplica a todos tus entrenos, rutinas y al vídeo. Si eliges un nombre que ya existe, se junta su historial.</p>
      <button class="btn" data-act="ex-rename">Guardar</button><span class="note" id="renMsg"></span></div></details>
    ${best!=null?`<div class="records"><div><span>Peso máximo</span><b>${r1(best)} kg</b></div><div><span>1RM estimado</span><b>${r0(rm)} kg</b></div></div>`:""}
    ${hist.length?`<h2>Últimas veces</h2>${hist.map(({w,e})=>`<div class="tnum"><b>${dayLabel(iso(new Date(w.start)))}</b> · <span class="note">${e.sets.filter(s=>s.t!=="w").map(s=>`${r1(s.kg)}×${s.reps}`).join(", ")}</span></div>`).join("")}`:""}`,
    {kind:"exinfo", name, from, prev: from==="picker"||from==="lib" ? sheetCtx : null});
}
async function uploadVideo(file){
  const c = sheetCtx, msg = t => { const el = $("vidMsg"); if (el) el.textContent = t; };
  if (file.size > MAX_VIDEO_MB*1024*1024){ msg(`El archivo pesa más de ${MAX_VIDEO_MB} MB. Recórtalo o grábalo en menor calidad.`); return; }
  msg("Subiendo…");
  try { const old = S.media[c.name]; const r = await assets.upload(file);
    await put("media", {map:{...S.media, [c.name]:{id:r.id, url:r.url, type:r.contentType||file.type}}});
    if (old?.id && !Object.entries(S.media).some(([k,v])=>k!==c.name && v.id===old.id)) assets.delete(old.id).catch(()=>{});
    openExInfo(c.name, c.from); if (c.prev) sheetCtx.prev = c.prev; render(); }
  catch(e){ msg(e?.code==="not_granted" ? "No tienes permiso para subir archivos aquí." : e?.code==="invalid_request" ? "Ese formato no se puede subir. Prueba con MP4, MOV o GIF." : "No se pudo subir. Inténtalo otra vez."); }
}

/* --- biblioteca de ejercicios --- */
function openLibrary(prev){
  const ctx = prev || {kind:"lib", q:"", f:"all"};
  openSheet("Mis ejercicios", `<input id="libSearch" placeholder="Buscar ejercicio" autocomplete="off" value="${esc(ctx.q)}" aria-label="Buscar ejercicio"><div class="chips" id="libChips"></div><div id="libList"></div>
    <button class="btn soft" data-act="lib-new">+ Crear ejercicio</button>`, ctx);
  drawLibrary();
}
function drawLibrary(){
  const c = sheetCtx, {used, all} = allExerciseNames(), rev = unreviewed(), q = c.q.trim().toLowerCase();
  const chip = (f,l) => `<button class="chip" data-act="lib-f" data-f="${f}" aria-pressed="${c.f===f}">${l}</button>`;
  $("libChips").innerHTML = chip("all","Todos") + chip("used","Usados") + chip("video","Con vídeo") + (rev.length?chip("rev",`Por revisar (${rev.length})`):"");
  const list = all.filter(n => (!q || n.toLowerCase().includes(q)) && (c.f==="all" || (c.f==="used" && used.includes(n)) || (c.f==="video" && S.media[n]) || (c.f==="rev" && rev.includes(n))));
  $("libList").innerHTML = `${c.f==="rev"&&rev.length?`<button class="btn block" data-act="open-review" style="margin-bottom:10px">Revisar y traducir todos</button>`:""}<div class="list">${list.slice(0,150).map(n=>{ const k = sessionsOf(n);
    return `<button class="li" data-act="ex-info" data-name="${esc(n)}" data-from="lib"><span class="n">${esc(n)}${rev.includes(n)?'<span class="ex-tag">por revisar</span>':""}<small>${muscleOf(n)}${k?` · ${k} sesión${k>1?"es":""}`:""}</small></span><span class="play ${S.media[n]?"has":""}">▶</span></button>`; }).join("") || `<div class="li note" style="cursor:default">Nada por aquí.</div>`}</div>`;
}
async function renameExercise(oldN, newN, muscle, progress){
  newN = newN.trim(); if (!newN) return;
  if (newN !== oldN){
    const ws = S.workouts.filter(w=>w.exercises.some(e=>e.name===oldN)); let i = 0;
    for (const w of ws){ const w2 = JSON.parse(JSON.stringify(w)); w2.exercises.forEach(e=>{ if (e.name===oldN) e.name = newN; }); await put("w-"+w.id, w2); if (progress && ++i%5===0) progress(i, ws.length); }
    if (S.routines.some(r=>r.exercises.some(e=>e.name===oldN))) await put("routines", {list:S.routines.map(r=>({...r, exercises:r.exercises.map(e=>e.name===oldN?{...e,name:newN}:e)}))});
    if (S.active?.exercises.some(e=>e.name===oldN)){ S.active.exercises.forEach(e=>{ if (e.name===oldN) e.name = newN; }); await put("active", S.active); }
    if (S.media[oldN]){ const map = {...S.media}; if (!map[newN]) map[newN] = map[oldN]; delete map[oldN]; await put("media", {map}); }
  }
  const libHit = LIB.find(x=>x[0]===newN);
  const list = S.exlib.filter(x=>x.name!==oldN && x.name!==newN);
  if (!libHit || libHit[1]!==muscle) list.push({name:newN, muscle});
  await put("exlib", {list});
}
function openReview(){
  const names = unreviewed();
  if (!names.length){ openSheet("Revisar ejercicios", `<div class="empty">No queda ningún ejercicio por revisar.</div><button class="btn" data-act="open-lib">Ver mis ejercicios</button>`); return; }
  const targets = [...new Set([...LIB.map(x=>x[0]), ...S.exlib.map(x=>x.name)])].sort((a,b)=>a.localeCompare(b,"es"));
  openSheet("Revisar ejercicios importados", `<p class="note">He propuesto el nombre en español cuando lo he reconocido. Elige «Dejar como está» para mantener el nombre original; puedes cambiarlo luego desde «Mis ejercicios».</p>
    <div class="list">${names.map((n,i)=>{ const sug = suggestES(n);
      return `<div class="li" style="cursor:default;flex-wrap:wrap"><span class="n" style="flex:1 1 160px">${esc(n)}<small>${muscleOf(n)} · ${sessionsOf(n)} sesiones</small></span>
        <select data-rv="${i}" style="flex:1 1 180px" aria-label="Nombre para ${esc(n)}"><option value="">Dejar como está</option>${targets.map(t=>`<option ${t===sug?"selected":""}>${esc(t)}</option>`).join("")}</select></div>`; }).join("")}</div>
    <button class="btn" data-act="rv-apply">Aplicar cambios</button><span class="note" id="rvMsg"></span>`, {kind:"review", names});
}
async function applyReview(){
  const c = sheetCtx, btn = document.querySelector('[data-act="rv-apply"]'), msg = t => { const m = $("rvMsg"); if (m) m.textContent = t; };
  btn.disabled = true; const plan = c.names.map((n,i)=>({n, to:document.querySelector(`[data-rv="${i}"]`).value}));
  let done = 0; const keep = [];
  for (const {n,to} of plan){ if (to){ await renameExercise(n, to, muscleOf(to)); } else keep.push({name:n, muscle:muscleOf(n)}); msg(`${++done} de ${plan.length}…`); }
  if (keep.length) await put("exlib", {list:[...S.exlib.filter(x=>!keep.some(k=>k.name===x.name)), ...keep]});
  render(); openLibrary({kind:"lib", q:"", f:"used"});
}

/* --- editar entreno guardado --- */
function openWorkoutEditor(id, draft){
  const w = draft || JSON.parse(JSON.stringify(S.workouts.find(x=>x.id===id))); if (!w) return;
  const dt = new Date(w.start), loc = `${iso(dt)}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  openSheet("Editar entreno", `<label class="f">Nombre<input id="weTitle" value="${esc(w.title)}"></label>
    <div class="grid2"><label class="f">Inicio<input type="datetime-local" id="weStart" value="${loc}"></label><label class="f">Duración (min)<input id="weDur" inputmode="numeric" value="${r0((w.end-w.start)/60000)}"></label></div>
    ${w.exercises.map((e,ei)=>{ let n = 0; return `<div class="ex-card"><div class="ex-head"><h3>${esc(e.name)}</h3><button class="iconb" data-act="we-delex" data-ei="${ei}" aria-label="Quitar ejercicio">🗑</button></div>
      <div class="set-h" style="grid-template-columns:38px 1fr 1fr 26px"><span>Serie</span><span>Kg</span><span>Reps</span><span></span></div>
      ${e.sets.map((s,si)=>{ const lab = s.t==="w"?"W":s.t==="f"?"F":s.t==="d"?"D":String(++n);
        return `<div class="set" style="grid-template-columns:38px 1fr 1fr 26px"><button class="st st-${s.t}" data-act="we-type" data-ei="${ei}" data-si="${si}">${lab}</button>
          <input id="we-kg-${ei}-${si}" inputmode="decimal" data-we="${ei}:${si}:kg" value="${s.kg}" aria-label="Kilos"><input id="we-rp-${ei}-${si}" inputmode="numeric" data-we="${ei}:${si}:reps" value="${s.reps}" aria-label="Repeticiones">
          <button class="x" data-act="we-delset" data-ei="${ei}" data-si="${si}" aria-label="Quitar serie">×</button></div>`; }).join("")}
      <button class="addset" data-act="we-addset" data-ei="${ei}">+ Añadir serie</button></div>`; }).join("")}
    <button class="btn soft" data-act="we-addex">+ Añadir ejercicio</button>
    <button class="btn" data-act="we-save">Guardar cambios</button><button class="btn ghost" data-act="open-workout" data-id="${esc(w.id)}">Cancelar</button>`, {kind:"wedit", w});
}
function syncWE(){ const w = sheetCtx.w; w.title = $("weTitle").value;
  const st = parseAnyDate($("weStart").value.replace("T"," ")); const dur = parseNum($("weDur").value);
  if (st) w.start = st.getTime(); if (dur>0) w.end = w.start + dur*60000; }

/* --- detalle de entreno --- */
function openWorkout(id){
  const w = S.workouts.find(x=>x.id===id); if (!w) return;
  const t = new Date(w.start);
  openSheet(w.title||"Entreno", `<p class="note">${dayLabel(iso(t))} · ${pad(t.getHours())}:${pad(t.getMinutes())} · ${w.end?fmtDur(w.end-w.start):""} · ${fmt(volume(w))} kg</p>
    ${(w.prList||[]).length?`<div class="card"><h2>🏆 Récords</h2>${w.prList.map(p=>`<div>${esc(p)}</div>`).join("")}</div>`:""}
    ${w.exercises.map(e=>{ let n=0; return `<div class="card" style="gap:6px"><button class="exname" data-act="ex-info" data-name="${esc(e.name)}"><span class="play ${S.media[e.name]?"has":""}" aria-hidden="true">▶</span><h3 style="color:var(--accent)">${esc(e.name)}</h3></button>${e.sets.map(s=>`<div class="tnum" style="display:flex;gap:14px"><b style="width:22px" class="st-${s.t}">${s.t==="w"?"W":s.t==="f"?"F":s.t==="d"?"D":++n}</b><span>${r1(s.kg)} kg × ${s.reps}</span></div>`).join("")}</div>`; }).join("")}
    <button class="btn ghost" data-act="edit-workout" data-id="${esc(id)}">Editar entreno</button>
    <div class="grid2"><button class="btn" data-act="repeat-workout" data-id="${esc(id)}">Repetir entreno</button><button class="btn soft" data-act="routine-from" data-id="${esc(id)}">Guardar como rutina</button></div>
    <div id="wDel"><button class="btn danger block" data-act="del-workout" data-id="${esc(id)}">Borrar entreno</button></div>`, {kind:"workout", id});
}

/* --- añadir alimento --- */
function foodKey(f){ return f.name; }
function recentFoods(){ const seen = new Map(); const days = Object.keys(S.diary).sort().reverse();
  for (const d of days) for (const e of S.diary[d]) if (e.per && !seen.has(e.name)) seen.set(e.name, {name:e.name, ...e.per, servings:e.servings||[]});
  return [...seen.values()].slice(0,12); }
function openAddFood(meal){
  openSheet("Añadir a "+meal, `<div class="seg" id="ftabs"><button data-act="ftab" data-t="search" aria-pressed="true">Buscar</button><button data-act="ftab" data-t="scan" aria-pressed="false">Foto</button><button data-act="ftab" data-t="quick" aria-pressed="false">Rápido</button><button data-act="ftab" data-t="create" aria-pressed="false">Crear</button>${smp?`<button data-act="ftab" data-t="ai" aria-pressed="false">Con IA</button>`:""}</div><div id="fpane" class="stack"></div>`,
    {kind:"food", meal, t:"search", q:"", food:null});
  drawFood();
}
function drawFood(){
  const c = sheetCtx; document.querySelectorAll("#ftabs button").forEach(b=>b.setAttribute("aria-pressed", b.dataset.t===c.t));
  const P = $("fpane");
  if (c.t==="search"){
    if (c.food) return drawFoodDetail();
    P.innerHTML = `<input id="fq" placeholder="Busca un alimento" value="${esc(c.q)}" autocomplete="off" aria-label="Buscar alimento"><div id="fres"></div>`;
    drawFoodResults(); return;
  }
  if (c.t==="quick") P.innerHTML = `<p class="note">Apunta calorías y macros sin buscar el alimento.</p>
    <label class="f">Descripción (opcional)<input id="qName" placeholder="Menú del día"></label>
    <div class="grid2"><label class="f">Calorías<input id="qK" inputmode="numeric"></label><label class="f">Proteínas (g)<input id="qP" inputmode="decimal"></label>
    <label class="f">Carbohidratos (g)<input id="qC" inputmode="decimal"></label><label class="f">Grasas (g)<input id="qF" inputmode="decimal"></label></div>
    <span class="msg" id="qMsg" hidden></span><button class="btn" data-act="quick-add">Añadir a ${esc(c.meal)}</button>`;
  if (c.t==="create") P.innerHTML = `<p class="note">Copia los valores de la etiqueta (por 100 g). Se guarda en «Mis alimentos».</p>
    <label class="f">Nombre<input id="cName" placeholder="Tortitas de arroz Hacendado"></label>
    <div class="grid2"><label class="f">Kcal / 100 g<input id="cK" inputmode="decimal"></label><label class="f">Proteínas / 100 g<input id="cP" inputmode="decimal"></label>
    <label class="f">Carbohidratos / 100 g<input id="cC" inputmode="decimal"></label><label class="f">Grasas / 100 g<input id="cF" inputmode="decimal"></label>
    <label class="f">Ración (nombre)<input id="cSn" placeholder="unidad"></label><label class="f">Ración (g)<input id="cSg" inputmode="decimal" placeholder="9"></label></div>
    <span class="msg" id="cMsg" hidden></span><button class="btn" data-act="create-food">Crear y elegir cantidad</button>`;
  if (c.t==="scan" && !isPremium()){ P.innerHTML = premiumPitch(); return; }
  if (c.t==="scan"){ P.innerHTML = `<div class="scan-photo"><div class="scan-ill" aria-hidden="true">▥</div>
    <label class="btn" style="cursor:pointer;text-align:center">📷 Foto del código de barras<input type="file" id="scanPhoto" accept="image/*" capture="environment" hidden></label>
    <p class="note" id="scanMsg" style="text-align:center">Para productos envasados: foto al código, de cerca, de frente y con buena luz. Los datos vienen de Open Food Facts.</p></div>`; return; }
  if (c.t==="ai" && !isPremium()){ P.innerHTML = premiumPitch(); return; }
  if (c.t==="ai") P.innerHTML = `<p class="note">Describe lo que has comido y la IA calcula una estimación. Revísala antes de añadirla.</p>
    <textarea id="aiText" placeholder="Un plato de macarrones con tomate y atún, una manzana y un vaso de leche"></textarea>
    <button class="btn" data-act="ai-run" id="aiBtn">Calcular</button><div id="aiOut" class="stack"></div>`;
}
const parseNum = s => { s = String(s??"").trim().replace(/\s/g,""); if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g,"").replace(",","."); else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g,""); else s = s.replace(",","."); const n = parseFloat(s); return isFinite(n)?n:0; };
function drawFoodResults(){
  const c = sheetCtx, f = c.q.trim().toLowerCase();
  const pool = [...recentFoods().map(x=>({...x, tag:"Reciente"})), ...S.foods.map(x=>({...x, tag:"Mis alimentos"})), ...FOODS];
  const seen = new Set(); const list = pool.map((x, i) => ({x, i, sc: foodMatch(x.name, f)})).filter(({x, sc}) => { if (!sc || seen.has(x.name)) return false; seen.add(x.name); return true; })
    .sort((a, b) => f ? (b.sc - a.sc) || (a.x.tag ? -1 : 0) - (b.x.tag ? -1 : 0) || a.x.name.length - b.x.name.length : a.i - b.i).slice(0, 50).map(o => o.x);
  c.list = list;
  $("fres").innerHTML = `<div class="list">${list.map((x,i)=>{ const sv = x.servings?.[0]; const kc = sv ? x.kcal*sv.g/100 : x.kcal;
    return `<button class="li" data-act="pick-food" data-i="${i}"><span class="n">${esc(x.name)}<small>${x.tag?esc(x.tag)+" · ":""}${sv?`1 ${esc(sv.n)} (${sv.g} g)`:"100 g"}</small></span><span class="tnum">${fmt(kc)} kcal</span></button>`; }).join("") ||
    `<div class="li note" style="cursor:default">No está en la lista. Créalo en «Crear»${smp?" o calcúlalo «Con IA»":""}.</div>`}</div>`;
}
function drawFoodDetail(){
  const c = sheetCtx, x = c.food, units = [...(x.servings||[]).map(s=>s.n), "g"];
  const u0 = c.unit || units[0], q0 = c.qty ?? (u0==="g"?100:1);
  c.curUnit = u0;
  $("fpane").innerHTML = `${c.editId?"":`<button class="link" data-act="food-back" style="align-self:flex-start">‹ Volver</button>`}<h3>${esc(x.name)}</h3>
    <div class="grid2"><label class="f">Cantidad<input id="fdQ" inputmode="decimal" value="${q0}"></label><label class="f">Medida<select id="fdU">${units.map(u=>`<option value="${esc(u)}" ${u===u0?"selected":""}>${u==="g"?"gramos":esc(u)+" ("+x.servings.find(s=>s.n===u).g+" g)"}</option>`).join("")}</select></label></div>
    ${x.code?`<p class="note">Código ${esc(x.code)} · ${r1(x.kcal)} kcal, ${r1(x.p)} g proteína, ${r1(x.c)} g hidratos y ${r1(x.f)} g grasa por 100 g. Guardado en «Mis alimentos».</p>`:""}
    <div class="nutri" id="fdN"></div><button class="btn" data-act="food-add">${c.editId?"Guardar cambios":"Añadir a "+esc(c.meal)}</button>
    ${c.editId?`<button class="btn danger" data-act="entry-del">Quitar del diario</button>`:""}`;
  updateFoodDetail();
}
function foodCalc(){ const c = sheetCtx, x = c.food; const q = parseNum($("fdQ").value), u = $("fdU").value;
  const g = u==="g" ? q : q*(x.servings.find(s=>s.n===u)?.g||0); const k = g/100;
  return {qty:q, unit:u, g, kcal:x.kcal*k, p:x.p*k, c:x.c*k, f:x.f*k}; }
function updateFoodDetail(){ const v = foodCalc();
  $("fdN").innerHTML = `<div><b>${fmt(v.kcal)}</b><span>kcal</span></div><div><b style="color:var(--carb)">${r1(v.c)}</b><span>Carb. g</span></div><div><b style="color:var(--fat)">${r1(v.f)}</b><span>Grasas g</span></div><div><b style="color:var(--prot)">${r1(v.p)}</b><span>Prot. g</span></div>`; }
function addEntries(meal, entries){ (S.diary[day] ||= []).push(...entries.map(e=>({id:rid(), meal, ...e}))); putDay(day); render(); }
function openEditEntry(id){
  const e = (S.diary[day]||[]).find(x=>x.id===id); if (!e) return;
  if (e.per){ openSheet("Editar alimento", `<div id="fpane" class="stack"></div>`, {kind:"food", meal:e.meal, t:"search", food:{name:e.name, ...e.per, servings:e.servings||[]}, qty:e.qty, unit:e.unit, editId:id}); drawFoodDetail(); return; }
  openSheet("Editar entrada", `<label class="f">Descripción<input id="eN" value="${esc(e.name)}"></label>
    <div class="grid2"><label class="f">Calorías<input id="eK" inputmode="numeric" value="${r0(e.kcal)}"></label><label class="f">Proteínas (g)<input id="eP" inputmode="decimal" value="${r1(e.p)}"></label>
    <label class="f">Carbohidratos (g)<input id="eC" inputmode="decimal" value="${r1(e.c)}"></label><label class="f">Grasas (g)<input id="eF" inputmode="decimal" value="${r1(e.f)}"></label></div>
    <button class="btn" data-act="entry-save">Guardar cambios</button><button class="btn danger" data-act="entry-del">Quitar del diario</button>`, {kind:"entry", editId:id});
}
const aiErr = code => code==="not_granted" ? "Tu sesión ha caducado. Vuelve a entrar." : code==="premium" ? "Esta función es Premium." : code==="disabled" ? "La IA aún no está activada en la web (falta la clave de Anthropic en Vercel)." : code==="rate_limited" ? "Has hecho muchas fotos seguidas. Espera un poco y vuelve a probar." : code==="too_big" ? "La foto es demasiado grande. Prueba con otra." : "No se pudo analizar ahora. Inténtalo otra vez.";
function aiItems(res){ return (res?.items||[]).map(i => ({name:String(i.name), g:r0(parseNum(i.grams)), per:{kcal:parseNum(i.kcal100), p:parseNum(i.p100), c:parseNum(i.c100), f:parseNum(i.f100)}, on:true})); }
function drawAI(res, thumb){
  const c = sheetCtx, out = $("aiOut"); if (!out) return; c.ai = aiItems(res);
  if (!c.ai.length){ out.innerHTML = `<p class="msg">${esc(res?.note || "No he reconocido comida. Prueba con otra foto, con el plato entero y buena luz.")}</p>`; return; }
  out.innerHTML = `<div class="ai-res">${thumb?`<img src="${thumb}" alt="">`:""}<div><b>${esc(res.dish || "Tu comida")}</b><p class="note">Revisa los gramos: la IA calcula a ojo. Quita lo que no hayas comido.</p></div></div>
    ${res.note?`<p class="note ai-note">${esc(res.note)}</p>`:""}
    <div class="ai-list">${c.ai.map((i,k)=>`<div class="ai-it"><input type="checkbox" data-aion="${k}" checked aria-label="Incluir ${esc(i.name)}"><span class="n">${esc(i.name)}<small data-aim="${k}"></small></span>
      <label class="ai-g"><input data-aig="${k}" inputmode="decimal" value="${i.g}" aria-label="Gramos de ${esc(i.name)}">g</label><b data-aik="${k}"></b></div>`).join("")}</div>
    <button class="btn" data-act="ai-add" id="aiAdd"></button>`;
  updateAI();
}
function updateAI(){
  const c = sheetCtx; if (!c?.ai) return; let tot = 0, n = 0;
  c.ai.forEach((i,k) => { const v = nutr(i, i.g); const K = document.querySelector(`[data-aik="${k}"]`), M = document.querySelector(`[data-aim="${k}"]`);
    if (K) K.textContent = fmt(v.kcal) + " kcal"; if (M) M.textContent = `P ${r0(v.p)} · C ${r0(v.c)} · G ${r0(v.f)}`;
    if (i.on && i.g > 0){ tot += v.kcal; n++; } });
  const b = $("aiAdd"); if (b){ b.disabled = !n; b.textContent = `Añadir ${n>1?"todo ":""}a ${c.meal} · ${fmt(tot)} kcal`; }
}
async function runAI(){
  const text = $("aiText").value.trim(); if (!text) return;
  const btn = $("aiBtn"); btn.disabled = true; btn.textContent = "Calculando…"; $("aiOut").innerHTML = "";
  try { drawAI(await aiEstimate(text)); } catch(e){ $("aiOut").innerHTML = `<p class="msg">${aiErr(e.code)}</p>`; }
  btn.disabled = false; btn.textContent = "Calcular";
}
async function shrinkPhoto(file, max = 1280){
  const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); });
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth*k); c.height = Math.round(img.naturalHeight*k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src); return c.toDataURL("image/jpeg", .82);
}
async function platePhoto(file){
  const out = $("aiOut"), c = sheetCtx; if (!out) return;
  out.innerHTML = `<div class="ai-wait"><span class="spin" aria-hidden="true"></span>Mirando tu plato…</div>`;
  try {
    const url = await shrinkPhoto(file); if (sheetCtx !== c) return;
    out.querySelector(".ai-wait")?.insertAdjacentHTML("afterbegin", `<img src="${url}" alt="">`);
    const res = await aiEstimate(($("plateHint")?.value || "").trim(), url); if (sheetCtx !== c) return;
    drawAI(res, url);
  } catch(e){ if (sheetCtx === c) out.innerHTML = `<p class="msg">${aiErr(e.code)}</p>`; }
}

/* ================= Premium ================= */
let premium = null, adminInfo = {admin:false, phone:null, price:"3"};
const FREE_PREMIUM = ["ametsaule@gmail.com"];   // cuentas con Premium gratis para siempre
const isFreePremium = () => FREE_PREMIUM.includes((user?.email || "").toLowerCase());
async function callAdmin(action, body){
  const { data:{ session } } = await sb.auth.getSession();
  const r = await fetch("/api/admin", {method:"POST", headers:{"content-type":"application/json", authorization:"Bearer " + (session?.access_token || "")}, body:JSON.stringify({action, ...(body||{})})});
  const j = await r.json().catch(() => ({})); if (!r.ok) throw {code:j.code || r.status, detail:j.detail, status:r.status}; return j;
}
async function loadPremium(){
  const [p, a] = await Promise.allSettled([sb.from("premium").select("until,note").eq("user_id", user.id).maybeSingle(), callAdmin("me")]);
  premium = p.status==="fulfilled" ? p.value.data : null; if (a.status==="fulfilled") adminInfo = a.value;
  render(); if (sheetCtx?.kind==="food" && sheetCtx.t==="scan") drawFood();
}
const isPremium = () => adminInfo.admin || isFreePremium() || (!!premium && (!premium.until || premium.until >= today()));
const fmtPhone = p => String(p||"").replace(/\D/g,"").replace(/^(\d{3})(\d{3})(\d{3})$/,"$1 $2 $3");
function premiumStatus(){
  if (adminInfo.admin) return "Eres administrador: tienes todo activado.";
  if (isFreePremium()) return "Tienes Premium para siempre. 🎁";
  if (!premium) return "";
  if (!premium.until) return "Tienes Premium para siempre. 🎁";
  return premium.until >= today() ? `Tienes Premium hasta el ${longDay(premium.until)}.` : `Tu Premium terminó el ${longDay(premium.until)}.`;
}
function premFeats(on){
  const F = [
             ["code","▥","Foto al código de barras","Para lo envasado: foto al código y salen sus calorías, macros, fibra, azúcar y sal de la etiqueta."],
             ["nutri","✨","Plan de nutrición a medida","Como un entrenador personal: respondes unas preguntas y te crea al momento tu menú semanal con platos, gramos y calorías. Se carga en tu Diario y cambias los platos que quieras."],
             ["fast","⏱️","Ayuno intermitente","Cronometra tus ayunos 16:8, 18:6… con anillo de progreso e historial."],
             ["report","📊","Informe semanal","Media de calorías y proteína, días cumplidos, tu mejor día, peso y un consejo cada semana."],
             ["top","👑","Alimentos más ricos","Descubre qué alimentos te aportan más calorías, azúcar, sal, proteína…"],
             ["conn","🔗","Garmin o WHOOP","Tus carreras, salidas en bici y entrenos llegan solos con sus calorías. Conecta el que uses."]];
  return `<div class="prem-feats">${F.map(([k,i,t,d]) => `<div class="prem-f"><span class="prem-fi" aria-hidden="true">${i}</span><div><b>${t}</b><p class="note">${d}</p>
    ${on ? k==="fast" ? `<button class="btn soft" data-act="fast-open">Abrir</button>` : k==="report" ? `<button class="btn soft" data-act="week-report">Ver informe</button>` : k==="top" ? `<button class="btn soft" data-act="nutri-go" data-k="cal">Ver</button>` : k==="nutri" ? `<button class="btn soft" data-act="open-nutri">Crear mi plan</button>` : k==="conn" ? `<button class="btn soft" data-act="prof-sec" data-k="conn">Conectar</button>` : `<button class="btn ${k==="plate"?"":"soft"}" data-act="prem-use" data-k="${k}">${k==="plate"?"📸 Hacer foto al plato":"Hacer foto al código"}</button>` : ""}</div></div>`).join("")}</div>`;
}
const mealNow = () => { const h = new Date().getHours() + new Date().getMinutes()/60; return h < 11 ? "Desayuno" : h < 16.5 ? "Comida" : h < 20 ? "Snacks" : "Cena"; };
const BIZUM = "688756383";
function payGuide(renew){
  const ph = adminInfo.phone || BIZUM, price = esc(adminInfo.price || "3"), concept = `Premium ${user?.email || ""}`;
  return `<div class="pay"><h3>${renew ? "Cómo renovar" : "Cómo pagar"} · paso a paso</h3>
    <ol class="prem-steps">
      <li><span>Abre la app de <b>tu banco</b> y entra en <b>Bizum › Enviar dinero</b>.</span></li>
      <li><span>Envía <b>${price} €</b> a este número:</span><div class="copy"><code>${esc(fmtPhone(ph))}</code><button class="btn soft" data-act="copy" data-v="${esc(String(ph).replace(/\D/g,""))}">Copiar</button></div></li>
      <li><span>En el <b>concepto</b> pega esto, para que sepamos que es tu cuenta:</span><div class="copy"><code>${esc(concept)}</code><button class="btn soft" data-act="copy" data-v="${esc(concept)}">Copiar</button></div></li>
      <li><span>Confirma el Bizum en tu banco.</span></li>
      <li><span>Te activamos Premium en cuanto llegue el pago, normalmente <b>el mismo día</b>. Lo verás aquí arriba con la fecha hasta la que dura.</span></li>
    </ol>
    <details class="lf-faq pay-faq"><summary>Dudas sobre el pago</summary>
      <p><b>¿Cuánto dura?</b> Un mes desde que se activa. Si renuevas antes de que acabe, el mes nuevo se suma al que te queda.</p>
      <p><b>¿Se renueva solo?</b> No. No hay permanencia ni cobros automáticos: cada mes decides si sigues.</p>
      <p><b>¿Puedo pagar varios meses?</b> Sí: envía el importe de los meses que quieras (por ejemplo ${(+(adminInfo.price||3))*3} € = 3 meses) y pon en el concepto cuántos meses son.</p>
      <p><b>No tengo Bizum.</b> Bizum funciona con casi todos los bancos españoles: actívalo desde la app de tu banco con tu número de móvil.</p>
      <p><b>Pagué y no se ha activado.</b> Revisa que el concepto lleve tu email. Si pasa más de un día, escríbenos con la fecha y el importe del Bizum.</p>
    </details></div>`;
}
function premiumPitch(){
  return `<div class="prem"><span class="prem-badge">⭐ Premium</span><h3>Todo lo de Premium</h3>
    ${premFeats(false)}
    <div class="prem-price"><b>${esc(adminInfo.price||"3")} €</b><span>al mes · por Bizum · sin permanencia</span></div>
    ${premium?.until && premium.until < today() ? `<div class="conn-msg">${esc(premiumStatus())}. Renueva con los pasos de abajo.</div>` : ""}
    ${payGuide(!!premium)}
    <p class="note">Sin Premium puedes seguir usando el diario, tu plan, los nutrientes y el progreso, buscar alimentos y crear los tuyos con los datos de la etiqueta.</p></div>`;
}
const isOwner = () => adminInfo.admin || isFreePremium();
// Deportes solo para las cuentas creadas antes de esta fecha (y para el administrador); a los nuevos usuarios no les aparece
const SPORTS_CUTOFF = "2026-11-18T19:00:00Z";
const sportsOn = () => TRAIN_ON && !!user && (isOwner() || (user.created_at || "9999") < SPORTS_CUTOFF);
const adm = {users:null, q:"", f:"all", err:null, loading:false};
const premOn = P => P && (!P.until || P.until >= today());
function adminSection(){
  if (!adm.users && !adm.loading && !adm.err) loadAdmin();
  return `<div id="admStats" class="adm-stats"></div>
    <div class="card"><input id="admQ" value="${esc(adm.q)}" placeholder="Buscar por email" autocomplete="off" aria-label="Buscar usuario">
      <div class="chips" id="admF"></div><div id="admList" class="stack"><p class="note">Cargando usuarios…</p></div></div>
    <p class="note">Cuando te llegue un Bizum, busca el email que venga en el concepto y pulsa «+1 mes». «Regalar» da Premium para siempre.</p>
    <button class="btn ghost block" data-act="adm-reload">Actualizar lista</button>`;
}
async function loadAdmin(){
  adm.loading = true;
  try { const r = await callAdmin("list"); adm.users = r.users; adm.daily = r.daily || {}; adm.err = null; adm.noTable = !!r.noTable; }
  catch(e){ adm.err = e.code==="wrong_key" ? "En Vercel, SUPABASE_SERVICE_ROLE_KEY tiene la clave pública (publishable/anon). Tiene que ser la SECRETA: en Supabase › Project Settings › API Keys, la «secret» (sb_secret_…) o la «service_role» de Legacy API Keys. Cámbiala y haz Redeploy."
    : e.code==="not_granted" ? "Tu sesión ha caducado: cierra sesión y vuelve a entrar."
    : e.code==="supabase" ? `Supabase ha rechazado la clave secreta (${e.detail || "error " + e.status}). Revisa que en Vercel SUPABASE_SERVICE_ROLE_KEY sea la clave secreta completa, sin espacios, y haz Redeploy.`
    : e.code===403 ? "Esta cuenta no es administradora." : (e.code==="disabled" || e.code===501) ? "Falta poner SUPABASE_SERVICE_ROLE_KEY en Vercel (Settings › Environment Variables) y hacer Redeploy." : e.code===404 ? "El portal solo funciona en la web publicada (pesayplato.vercel.app)." : "No se pudo cargar la lista. Comprueba que has ejecutado supabase/premium.sql en Supabase."; }
  adm.loading = false; drawAdmin();
}
function drawAdmin(){
  const L = $("admList"); if (!L) return;
  if (adm.err){ L.innerHTML = `<p class="msg">${esc(adm.err)}</p>`; $("admStats").innerHTML = ""; return; }
  if (!adm.users){ return; }
  const U = adm.users, week = addDays(today(), -7), nAct = U.filter(u => premOn(u.premium)).length, nNew = U.filter(u => (u.created||"").slice(0,10) >= week).length;
  const la = u => u.use?.lastAct || "", t0 = today(), a1 = U.filter(u => la(u) >= t0).length, a7 = U.filter(u => la(u) > week).length, a30 = U.filter(u => u.use?.d30).length;
  const old = U.filter(u => (u.created||"").slice(0,10) <= week), ret = old.length ? Math.round(old.filter(u => la(u) > week).length / old.length * 100) : null;
  $("admStats").innerHTML = [["Usuarios", U.length], ["Con Premium", nAct], ["Nuevos (7 días)", nNew], ["Usan la app hoy", a1], ["Activos 7 días", a7], ["Activos 30 días", a30]].map(([l,v]) => `<div class="card adm-st"><b>${fmt(v)}</b><span>${l}</span></div>`).join("")
    + (()=>{ const days = Array.from({length:14}, (_, i) => addDays(t0, i - 13)), vals = days.map(d => adm.daily?.[d] || 0), mx = Math.max(1, ...vals);
      return `<div class="card adm-use"><div class="top"><h3>Personas que usan la app cada día</h3><span class="note">${ret != null ? `Siguen usándola: ${ret} %` : ""}</span></div>
        <div class="adm-bars">${days.map((d, i) => `<div class="adm-bar" title="${dayLabel(d)}: ${vals[i]}"><span>${vals[i] || ""}</span><i style="height:${Math.max(3, vals[i] / mx * 100)}%"></i><small>${parseDay(d).getDate()}</small></div>`).join("")}</div>
        <p class="note" style="margin:0">Cuenta a quien apunta comidas o entrenos ese día. «Siguen usándola»: de los que se dieron de alta hace más de 7 días, cuántos la han usado esta semana.</p></div>`; })();
  $("admF").innerHTML = [["all","Todos"],["act","Activos (7 días)"],["idle","Inactivos"],["on","Con Premium"],["off","Sin Premium"]].map(([k,l]) => `<button class="chip" data-act="adm-f" data-f="${k}" aria-pressed="${adm.f===k}">${l}</button>`).join("");
  const q = adm.q.trim().toLowerCase();
  const list = U.filter(u => (!q || (u.email||"").toLowerCase().includes(q)) && (adm.f==="all" || (adm.f==="act" ? la(u) > week : adm.f==="idle" ? !(la(u) > week) : (adm.f==="on") === !!premOn(u.premium))));
  const useTxt = u => { const l = la(u); if (!l) return `<span class="adm-dot off"></span>No ha apuntado nada en 30 días`; const n = Math.round((parseDay(t0) - parseDay(l)) / 864e5);
    return `<span class="adm-dot ${n <= 1 ? "on" : n <= 7 ? "mid" : "off"}"></span>${n === 0 ? "Activo hoy" : n === 1 ? "Activo ayer" : `Activo hace ${n} días`} · ${u.use.d30} día${u.use.d30 === 1 ? "" : "s"} en 30 d (${u.use.food30} con comidas, ${u.use.gym30} con entrenos)`; };
  L.innerHTML = (adm.noTable ? `<p class="msg">Falta crear la tabla de Premium: ejecuta supabase/premium.sql en Supabase › SQL Editor. Hasta entonces no podrás dar Premium.</p>` : "") + `<div class="list">${list.slice(0,300).map(u => { const P = u.premium, on = premOn(P);
    return `<div class="adm-u"><div class="n"><b>${esc(u.email)}</b><small>${on ? (P.until ? `⭐ Premium hasta el ${longDay(P.until)}` : "⭐ Premium para siempre 🎁") : P ? `Caducó el ${longDay(P.until)}` : "Sin Premium"} · alta ${u.created ? longDay(u.created.slice(0,10)) : "—"}${u.last ? ` · último acceso ${longDay(u.last.slice(0,10))}` : ""}</small><small class="adm-use-l">${useTxt(u)}</small></div>
      <div class="adm-b"><button class="btn soft" data-act="adm-grant" data-id="${esc(u.id)}" data-m="1">+1 mes</button>${P?.until===null && on ? "" : `<button class="btn ghost" data-act="adm-gift" data-id="${esc(u.id)}">Regalar</button>`}${P?`<button class="btn danger" data-act="adm-revoke" data-id="${esc(u.id)}">Quitar</button>`:""}</div></div>`; }).join("") || `<div class="li note">Nadie con ese filtro.</div>`}</div>`;
}
async function admDo(action, body, btn){
  btn.disabled = true; btn.textContent = "…";
  try { const g = await callAdmin(action, body); const r = await callAdmin("list"); adm.users = r.users; drawAdmin();
    if (action === "grant" && g?.mail){ const em = adm.users.find(u => u.id === body.user_id)?.email || "";
      setBanner(g.mail.ok ? `✓ Premium activado y email enviado a ${em}` : g.mail.reason === "no_config" ? "✓ Premium activado. No se ha mandado email: falta poner GMAIL_USER y GMAIL_APP_PASSWORD en Vercel." : `✓ Premium activado, pero el email no se pudo enviar (${g.mail.detail || "error"}).`);
      setTimeout(() => setBanner(""), 7000); }
    if (body.user_id === user.id) loadPremium(); }
  catch { btn.disabled = false; btn.textContent = "Error, reintenta"; }
}

/* ================= bienvenida: calcular objetivos ================= */
function calcGoals(v){
  const {sex, age, h, w, act, goal} = v; if (!(age>=14 && age<=100 && h>=120 && h<=230 && w>=30 && w<=300)) return null;
  const bmr = 10*w + 6.25*h - 5*age + (sex==="m" ? 5 : -161);          // Mifflin-St Jeor
  const tdee = bmr * ({sed:1.2, lig:1.375, mod:1.55, alt:1.725}[act] || 1.375);
  let kcal = tdee * ({lose:0.85, keep:1, gain:1.1}[goal] || 1);
  kcal = Math.max(kcal, sex==="m" ? 1500 : 1200, bmr);                    // no bajar de un mínimo prudente
  kcal = Math.round(kcal/10)*10;
  const p = Math.round(w * ({lose:2, keep:1.6, gain:1.8}[goal] || 1.6));
  const f = Math.round(kcal*0.27/9), c = Math.max(0, Math.round((kcal - p*4 - f*9)/4));
  return {kcal, p, c, f, tdee:Math.round(tdee/10)*10};
}
function openGoalWizard(first){
  const pr = S.settings.profile || {}, lastW = Object.entries(S.body||{}).sort(([a],[b])=>a<b?1:-1)[0]?.[1]?.kg;
  const opt = (id, cur, list) => `<select id="${id}">${list.map(([v,l])=>`<option value="${v}" ${v===cur?"selected":""}>${l}</option>`).join("")}</select>`;
  openSheet(first ? "Bienvenido a BEINGHEALTHY" : "Calcular mis objetivos", `${first?`<p class="note">Vamos a calcular cuántas calorías y proteína te convienen al día. Son 20 segundos; puedes cambiarlo cuando quieras en Perfil.</p>`:""}
    <div class="grid2"><label class="f">Sexo${opt("wSex", pr.sex||"m", [["m","Hombre"],["f","Mujer"]])}</label><label class="f">Edad<input id="wAge" type="number" inputmode="numeric" min="14" max="100" value="${pr.age||""}" placeholder="25"></label>
      <label class="f">Altura (cm)<input id="wH" type="number" inputmode="numeric" value="${pr.h||""}" placeholder="175"></label><label class="f">Peso (kg)<input id="wW" type="number" inputmode="decimal" value="${pr.w||lastW||""}" placeholder="75"></label></div>
    <label class="f">Actividad${opt("wAct", pr.act||"lig", [["sed","Poca: trabajo sentado y casi sin ejercicio"],["lig","Ligera: ejercicio 1–3 días por semana"],["mod","Moderada: ejercicio 3–5 días o trabajo de pie"],["alt","Alta: ejercicio intenso casi a diario o trabajo físico"]])}</label>
    <label class="f">Objetivo${opt("wGoal", pr.goal||"lose", [["lose","Perder grasa"],["keep","Mantenerme"],["gain","Ganar músculo"]])}</label>
    <div id="wRes" class="wres"></div>
    <button class="btn" data-act="wizard-save" id="wSave" disabled>Usar estos objetivos</button>
    ${first?`<button class="btn ghost" data-act="close">Ahora no</button>`:""}
    <p class="note">Cálculo orientativo (fórmula de Mifflin-St Jeor según tu actividad). No sustituye el consejo de un dietista-nutricionista; si tienes alguna condición de salud, consúltalo antes.</p>`, {kind:"wizard"});
  updateWizard();
}
function wizardVals(){ return {sex:$("wSex").value, age:parseNum($("wAge").value), h:parseNum($("wH").value), w:parseNum($("wW").value), act:$("wAct").value, goal:$("wGoal").value}; }
function updateWizard(){
  const v = wizardVals(), g = calcGoals(v), el = $("wRes"); if (!el) return;
  $("wSave").disabled = !g;
  el.innerHTML = g ? `<div class="wres-k"><b>${fmt(g.kcal)}</b><span>kcal al día</span></div>
      <div class="wres-m"><div><b>${g.p} g</b><span>Proteínas</span></div><div><b>${g.c} g</b><span>Carbohidratos</span></div><div><b>${g.f} g</b><span>Grasas</span></div></div>
      <p class="note">${v.goal==="lose"?`Un 15 % menos de lo que gastas (unas ${fmt(g.tdee)} kcal) para perder grasa poco a poco.`:v.goal==="gain"?`Un 10 % más de lo que gastas (unas ${fmt(g.tdee)} kcal) para ganar músculo sin coger mucha grasa.`:`Lo que gastas al día, aproximadamente.`}</p>`
    : `<p class="note">Rellena tu edad (14 o más), altura y peso para ver el cálculo.</p>`;
}

/* ================= códigos de barras ================= */
let scan = null;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform==="MacIntel" && navigator.maxTouchPoints > 1);
const CAM = {video:{facingMode:{ideal:"environment"}, width:{ideal:1920}, height:{ideal:1080}, advanced:[{focusMode:"continuous"}]}, audio:false};
async function zxReader(){
  const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]], [DecodeHintType.TRY_HARDER, true]]);
  return new BrowserMultiFormatReader(hints, {delayBetweenScanAttempts:150});
}
function stopScan(){ if (!scan) return; try { scan.stop?.(); } catch {} try { scan.stream?.getTracks().forEach(t => t.stop()); } catch {} clearInterval(scan.timer); clearTimeout(scan.hint); scan = null; }
async function startScan(){
  stopScan(); const v = $("scanV"), msg = t => { const el = $("scanMsg"); if (el) el.textContent = t; };
  if (!navigator.mediaDevices?.getUserMedia){ msg("Este navegador no deja usar la cámara. Haz una foto del código o escríbelo."); return; }
  const me = scan = {}, found = code => { if (scan !== me) return; stopScan(); try { navigator.vibrate?.(80); } catch {} lookupBarcode(code); };
  try {
    me.stream = await navigator.mediaDevices.getUserMedia(CAM).catch(() => navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}, audio:false}));
    if (scan !== me){ me.stream.getTracks().forEach(t=>t.stop()); return; }
    v.setAttribute("playsinline",""); v.muted = true; v.srcObject = me.stream; await v.play().catch(()=>{});
    msg("Pon el código de barras dentro del recuadro, a unos 15 cm.");
    me.hint = setTimeout(() => { if (scan === me) msg("¿No lo lee? Acércalo un poco, busca buena luz o pulsa «Hacer una foto del código»."); }, 8000);
    if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats().catch(()=>[])).includes("ean_13")){
      const det = new BarcodeDetector({formats:["ean_13","ean_8","upc_a","upc_e"]});
      me.timer = setInterval(async () => { if (scan !== me || v.readyState < 2) return;
        try { const r = await det.detect(v); if (r[0]?.rawValue) found(r[0].rawValue); } catch {} }, 250);
    } else {
      const reader = await zxReader(); if (scan !== me) return;
      const ctl = await reader.decodeFromStream(me.stream, v, (res) => { if (res) found(res.getText()); });
      me.stop = () => ctl.stop();
    }
  } catch(e){ if (scan === me) scan = null; msg(e?.name==="NotAllowedError" ? (IOS ? "No hay permiso para la cámara. En el iPhone: Ajustes › Safari › Cámara › Permitir, y vuelve a abrir la app. O usa «Hacer una foto del código»." : "No has dado permiso para la cámara. Puedes hacer una foto del código o escribirlo.") : "No se pudo abrir la cámara. Usa «Hacer una foto del código» o escribe los números."); }
}
async function scanPhoto(file){
  const msg = t => { const el = $("scanMsg"); if (el) el.textContent = t; }; msg("Leyendo la foto…");
  try {
    const reader = await zxReader();
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); });
    // las fotos del iPhone son enormes: probamos varios tamaños y giros
    for (const max of [1600, 1100, 2400, 800]) for (const rot of [0, 90]){
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth*k), h = Math.round(img.naturalHeight*k);
      const c = document.createElement("canvas"); c.width = rot ? h : w; c.height = rot ? w : h; const x = c.getContext("2d");
      if (rot){ x.translate(c.width/2, c.height/2); x.rotate(Math.PI/2); x.drawImage(img, -w/2, -h/2, w, h); } else x.drawImage(img, 0, 0, w, h);
      try { const r = reader.decodeFromCanvas(c); if (r){ URL.revokeObjectURL(img.src); return lookupBarcode(r.getText()); } } catch {}
    }
    URL.revokeObjectURL(img.src);
    msg("No encuentro el código en la foto. Hazla más cerca, de frente y con buena luz, y vuelve a probar.");
  } catch { msg("No se pudo leer la foto. Prueba a hacer otra."); }
}
async function lookupBarcode(code){
  const c = sheetCtx, msg = t => { const el = $("scanMsg"); if (el) el.textContent = t; };
  const mine = S.foods.find(f => f.code === code); if (mine){ c.t = "search"; c.food = mine; c.qty = null; c.unit = null; drawFood(); return; }
  msg(`Buscando ${code}…`);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_es,brands,nutriments,serving_quantity,quantity&lc=es`);
    const j = await r.json(); const pr = j.product, n = pr?.nutriments || {};
    let kcal = n["energy-kcal_100g"]; if (kcal == null && n["energy_100g"] != null) kcal = n["energy_100g"] / 4.184;
    if (!pr || kcal == null){ msg("Este producto no está en la base de datos o no tiene la información nutricional. Créalo en «Crear» copiando la etiqueta."); return; }
    const name = [pr.product_name_es || pr.product_name || "Producto " + code, (pr.brands||"").split(",")[0].trim()].filter(Boolean).join(" · ");
    const sq = parseFloat(pr.serving_quantity);
    const food = {name, code, kcal:r1(kcal), p:r1(n.proteins_100g||0), c:r1(n.carbohydrates_100g||0), f:r1(n.fat_100g||0), m:microFromOFF(n), servings: sq > 0 ? [{n:"ración", g:r1(sq)}] : []};
    await put("foods", {list:[...S.foods.filter(f => f.code !== code && f.name !== name), food]});
    if (sheetCtx !== c) return;
    c.t = "search"; c.food = food; c.qty = null; c.unit = null; drawFood();
  } catch { msg("No se pudo consultar el producto. Revisa la conexión e inténtalo otra vez."); }
}

/* ================= importar ================= */
function parseCSV(text){
  text = text.replace(/^﻿/,""); const first = text.split(/\r?\n/)[0] || "";
  const cnt = ch => first.split(ch).length; const delim = [",",";","\t"].sort((a,b)=>cnt(b)-cnt(a))[0];
  const rows = []; let row = [], cur = "", inQ = false;
  for (let i=0;i<text.length;i++){ const ch = text[i];
    if (inQ){ if (ch==='"'){ if (text[i+1]==='"'){ cur+='"'; i++; } else inQ = false; } else cur += ch; }
    else if (ch==='"') inQ = true; else if (ch===delim){ row.push(cur); cur=""; }
    else if (ch==="\n" || ch==="\r"){ if (ch==="\r" && text[i+1]==="\n") i++; row.push(cur); rows.push(row); row=[]; cur=""; }
    else cur += ch; }
  if (cur || row.length){ row.push(cur); rows.push(row); }
  return rows.filter(r=>r.some(c=>c.trim()!==""));
}
const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").trim();
function colIdx(h, ...keys){ for (const k of keys){ const i = h.findIndex(x=>x===k); if (i>=0) return i; } for (const k of keys){ const i = h.findIndex(x=>x.startsWith(k)); if (i>=0) return i; } return -1; }
const MON = {jan:0,ene:0,feb:1,mar:2,apr:3,abr:3,may:4,jun:5,jul:6,aug:7,ago:7,sep:8,sept:8,oct:9,nov:10,dec:11,dic:11};
function parseAnyDate(s){
  s = String(s||"").trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/))) return new Date(+m[1],m[2]-1,+m[3],+(m[4]||12),+(m[5]||0));
  if ((m = s.match(/^(\d{1,2})\s+([A-Za-zé.]+)\s+(\d{4}),?\s*(?:(\d{1,2}):(\d{2}))?/))){ const mo = MON[norm(m[2]).replace(".","").slice(0,4)] ?? MON[norm(m[2]).slice(0,3)]; if (mo!=null) return new Date(+m[3],mo,+m[1],+(m[4]||12),+(m[5]||0)); }
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})(?:,?\s+(\d{1,2}):(\d{2}))?/))){ let a=+m[1], b=+m[2], y=+m[3]; if (y<100) y+=2000; let d=a, mo=b; if (b>12 && a<=12){ d=b; mo=a; } return new Date(y,mo-1,d,+(m[4]||12),+(m[5]||0)); }
  const t = new Date(s); return isNaN(t) ? null : t;
}
function parseStrongDur(s){ const h = /(\d+)\s*h/.exec(s)?.[1]||0, m = /(\d+)\s*m/.exec(s)?.[1]||0; return (h*60 + +m)*60000; }
function importWorkoutsCSV(text, fname){
  const rows = parseCSV(text); if (rows.length<2) return {title:"Archivo vacío", summary:"No he encontrado filas en "+fname+"."};
  const h = rows[0].map(norm), body = rows.slice(1);
  let src, iTitle, iStart, iEnd, iEx, iType, iKg, iLbs, iReps, iDur, iOrder;
  if (h.includes("exercise_title") && h.includes("start_time")){ src = "Hevy";
    iTitle = colIdx(h,"title"); iStart = colIdx(h,"start_time"); iEnd = colIdx(h,"end_time"); iEx = colIdx(h,"exercise_title"); iType = colIdx(h,"set_type"); iKg = colIdx(h,"weight_kg"); iLbs = colIdx(h,"weight_lbs"); iReps = colIdx(h,"reps"); }
  else if (h.includes("exercise name") && h.includes("set order")){ src = "Strong";
    iTitle = colIdx(h,"workout name"); iStart = colIdx(h,"date"); iDur = colIdx(h,"duration"); iEx = colIdx(h,"exercise name"); iOrder = colIdx(h,"set order"); iKg = colIdx(h,"weight (kg)","weight"); iLbs = colIdx(h,"weight (lbs)"); iReps = colIdx(h,"reps"); }
  else { iStart = colIdx(h,"fecha","date"); iEx = colIdx(h,"ejercicio","exercise"); iKg = colIdx(h,"kg","peso","weight"); iReps = colIdx(h,"reps","repeticiones"); iTitle = colIdx(h,"entreno","rutina","workout","title");
    if (iStart<0 || iEx<0 || iReps<0) return {title:"Formato no reconocido", summary:`${fname} no parece una exportación de entrenos de Hevy ni de Strong. Necesito columnas de fecha, ejercicio, kg y repeticiones.`}; src = "CSV"; }
  const map = new Map(); let sets = 0, bad = 0;
  for (const r of body){
    const d = parseAnyDate(r[iStart]); if (!d){ bad++; continue; }
    const start = d.getTime(), title = (iTitle>=0 ? r[iTitle] : "") || "Entreno", key = start+"|"+title;
    let w = map.get(key); if (!w){ let end = iEnd>=0 ? parseAnyDate(r[iEnd])?.getTime() : null; if (!end && iDur>=0) end = start + parseStrongDur(r[iDur]||"");
      w = {id:String(start), title, start, end:end||start+3600e3, exercises:[], src}; map.set(key, w); }
    const name = (r[iEx]||"").trim(); if (!name) continue;
    let e = w.exercises[w.exercises.length-1]; if (!e || e.name!==name) w.exercises.push(e = {name, sets:[]});
    let kg = iKg>=0 && r[iKg]!=="" ? parseNum(r[iKg]) : (iLbs>=0 ? parseNum(r[iLbs])*0.453592 : 0);
    const st = norm(iType>=0 ? r[iType] : (iOrder>=0 && /^w/i.test(r[iOrder]) ? "warmup" : ""));
    e.sets.push({t: st.startsWith("warm")?"w": st.startsWith("fail")?"f": st.startsWith("drop")?"d":"n", kg:r1(kg), reps:r0(parseNum(r[iReps]))}); sets++;
  }
  const items = [...map.values()].filter(w=>w.exercises.length).sort((a,b)=>a.start-b.start);
  if (!items.length) return {title:"Nada que importar", summary:"No he encontrado entrenos válidos en "+fname+"."};
  const existing = items.filter(w=>S.workouts.some(x=>x.id===w.id)).length;
  return {kind:"workouts", items, title:`${src}: ${items.length} entrenos`,
    summary:`${fmt(sets)} series, del ${shortDay(iso(new Date(items[0].start)))} ${new Date(items[0].start).getFullYear()} al ${shortDay(iso(new Date(items[items.length-1].start)))} ${new Date(items[items.length-1].start).getFullYear()}.${existing?` ${existing} ya estaban y se actualizarán.`:""}${bad?` ${bad} filas sin fecha válida se saltarán.`:""}`};
}
function mapMeal(s){ const n = norm(s); if (/break|desayun/.test(n)) return "Desayuno"; if (/lunch|almuer|^comida/.test(n)) return "Comida"; if (/dinner|cena/.test(n)) return "Cena"; return "Snacks"; }
function importFoodCSV(text, fname){
  const rows = parseCSV(text); if (rows.length<2) return {title:"Archivo vacío", summary:"No he encontrado filas en "+fname+"."};
  const h = rows[0].map(norm);
  const iD = colIdx(h,"date","fecha"), iM = colIdx(h,"meal","comida","momento"), iK = colIdx(h,"calories","calorias","kcal","energia"),
        iP = colIdx(h,"protein (g)","proteinas (g)","protein","proteina"), iC = colIdx(h,"carbohydrates (g)","carbohidratos (g)","carbohydrates","carbohidratos","carbs"),
        iF = colIdx(h,"fat (g)","grasas (g)","grasa (g)","fat","grasas","grasa"), iN = colIdx(h,"food","alimento","nombre","name","note","nota");
  if (iD<0 || iK<0) return {title:"Formato no reconocido", summary:`${fname} no parece una exportación de MyFitnessPal. Usa el archivo «Nutrition Summary» (necesito columnas de fecha y calorías).`};
  const isMFP = iM>=0 && h.some(x=>x.startsWith("sodium")||x.startsWith("sodio")||x.startsWith("fiber")||x.startsWith("fibra"));
  const items = []; let bad = 0;
  for (const r of rows.slice(1)){ const d = parseAnyDate(r[iD]); if (!d){ bad++; continue; }
    const date = iso(d), meal = iM>=0 ? mapMeal(r[iM]) : "Snacks", label = iN>=0 && r[iN] && !/^(note|nota)/.test(h[iN]) ? r[iN] : (iM>=0 ? r[iM] : "Importado");
    items.push({id:"imp-"+date+"-"+norm(r[iM]||"x").replace(/[^a-z0-9]/g,"")+"-"+(iN>=0?norm(r[iN]).replace(/[^a-z0-9]/g,"").slice(0,20):items.length),
      date, meal, name: isMFP ? meal+" (MyFitnessPal)" : label, kcal:r0(parseNum(r[iK])), p:r1(iP>=0?parseNum(r[iP]):0), c:r1(iC>=0?parseNum(r[iC]):0), f:r1(iF>=0?parseNum(r[iF]):0), src:isMFP?"MyFitnessPal":"Importado"}); }
  if (!items.length) return {title:"Nada que importar", summary:"No he encontrado filas válidas en "+fname+"."};
  const days = [...new Set(items.map(i=>i.date))].sort();
  return {kind:"food", items, title:`${isMFP?"MyFitnessPal":"Comidas"}: ${days.length} día${days.length>1?"s":""}`,
    summary:`${items.length} registros del ${shortDay(days[0])} al ${shortDay(days[days.length-1])}. MyFitnessPal exporta el total de cada comida, no cada alimento, así que verás una línea por comida.${bad?` ${bad} filas sin fecha válida se saltarán.`:""}`};
}
function importJSON(text, fname){
  let d; try { d = JSON.parse(text); } catch { return {title:"Archivo no válido", summary:fname+" no es un JSON válido."}; }
  if (d?.app!=="pesa-y-plato") return {title:"Formato no reconocido", summary:"Este JSON no es una copia de BEINGHEALTHY."};
  if (d.plan30){ const n = d.plan30.days.length;
    const hoy = parseDay(today()).getDate();
    return {kind:"plan30", items:[d.plan30], title:`${d.plan30.title} · ${n} días`, summary:`Cada día del mes tendrá su menú: el día 1 de cada mes el menú del día 1, el día 2 el del día 2… Hoy (${hoy}) te toca el del día ${Math.min(hoy, n)}. Sustituye cualquier plan mensual que tuvieras.`}; }
  if (d.plan && !d.workouts && !d.diary){ const n = Object.values(d.plan).reduce((a,day)=>a+Object.values(day).reduce((b,l)=>b+l.length,0),0);
    return {kind:"backup", items:[d], title:"Plan semanal", summary:`${n} alimentos repartidos en ${Object.keys(d.plan).length} días. Sustituye por completo el plan que tengas ahora.`}; }
  return {kind:"backup", items:[d], title:"Copia de seguridad", summary:`${(d.workouts||[]).length} entrenos, ${Object.keys(d.diary||{}).length} días de comidas, ${(d.routines||[]).length} rutinas. Se mezclará con lo que ya tienes.`};
}
function loadScript(src){ return new Promise((ok,ko)=>{ const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
async function parseHealthFile(file){
  const setP = t => { importState.progress = t; const el = $("impProg"); if (el) el.textContent = t; };
  importState = {title:"Leyendo exportación de Salud…", summary:"Puede tardar un poco si tienes mucho historial. No cierres la app.", progress:"0 %"}; render();
  const cutoff = addDays(today(),-365), steps = {}, kcal = {}, wos = []; let cur = null;
  const attrs = l => { const o = {}; for (const m of l.matchAll(/(\w+)="([^"]*)"/g)) o[m[1]] = m[2]; return o; };
  const toMs = s => new Date(String(s).replace(" ","T").replace(" ","").replace(/([+-]\d{2})(\d{2})$/,"$1:$2")).getTime();
  const toKcal = (v,u) => u==="kJ" ? v/4.184 : u==="Cal"||u==="kcal" ? v : v;
  const toKm = (v,u) => u==="m" ? v/1000 : u==="mi" ? v*1.60934 : u==="yd" ? v*0.0009144 : v;
  const pushW = () => { if (cur && cur.d>=cutoff) wos.push({id:String(cur.start), type:cur.type, start:cur.start, end:cur.end, km:r1(cur.km||0), kcal:r0(cur.kcal||0)}); cur = null; };
  function line(l){
    if (l.includes("<Record ")){
      const isS = l.includes('"HKQuantityTypeIdentifierStepCount"'), isE = l.includes('"HKQuantityTypeIdentifierActiveEnergyBurned"'); if (!isS && !isE) return;
      const a = attrs(l), d = (a.startDate||"").slice(0,10); if (d<cutoff) return;
      const tgt = isS ? steps : kcal, src = a.sourceName||"?", v = isS ? +a.value||0 : toKcal(+a.value||0, a.unit);
      (tgt[d] ||= {}); tgt[d][src] = (tgt[d][src]||0) + v;
    } else if (l.includes("<Workout ")){
      const a = attrs(l);
      cur = {type:(a.workoutActivityType||"Other").replace("HKWorkoutActivityType",""), start:toMs(a.startDate), end:toMs(a.endDate), d:(a.startDate||"").slice(0,10),
        km: a.totalDistance ? toKm(+a.totalDistance, a.totalDistanceUnit) : 0, kcal: a.totalEnergyBurned ? toKcal(+a.totalEnergyBurned, a.totalEnergyBurnedUnit) : 0};
      if (/\/>\s*$/.test(l)) pushW();
    } else if (cur && l.includes("<WorkoutStatistics ")){
      const a = attrs(l), v = +a.sum||0;
      if (a.type?.includes("ActiveEnergyBurned")) cur.kcal = toKcal(v, a.unit); else if (a.type?.includes("Distance")) cur.km = toKm(v, a.unit);
    } else if (cur && l.includes("</Workout>")) pushW();
  }
  const dec = new TextDecoder(); let buf = "";
  const feed = (chunk, final) => { buf += dec.decode(chunk, {stream:!final}); const parts = buf.split("\n"); buf = final ? "" : parts.pop(); for (const l of parts) line(l); };
  try {
    const reader = file.stream().getReader(); let read = 0, last = 0;
    const progress = () => { const pct = Math.floor(read/file.size*100); if (pct!==last){ last = pct; setP(pct+" %"); } };
    if (/\.zip$/i.test(file.name) || file.type.includes("zip")){
      const fflate = await import("fflate");
      let found = false; const uz = new fflate.Unzip(); uz.register(fflate.UnzipInflate);
      uz.onfile = f => { if (/(^|\/)export\.xml$/.test(f.name)){ found = true; f.ondata = (err, dat, fin) => { if (!err) feed(dat, fin); }; f.start(); } };
      for (;;){ const {done, value} = await reader.read(); if (done){ uz.push(new Uint8Array(0), true); break; } read += value.length; uz.push(value); progress(); await new Promise(r=>setTimeout(r,0)); }
      if (!found) throw new Error("noxml");
    } else {
      for (;;){ const {done, value} = await reader.read(); if (done){ feed(new Uint8Array(0), true); break; } read += value.length; feed(value, false); progress(); }
    }
  } catch(e){ importState = {title:"No he podido leer el archivo", summary: e?.message==="noxml" ? "El .zip no contiene export.xml. Asegúrate de elegir la exportación de la app Salud." : "Si es un .zip, prueba a descomprimirlo en el iPhone (app Archivos) y elegir el archivo export.xml de dentro."}; render(); return; }
  const days = {}; const maxSrc = o => Math.max(0, ...Object.values(o||{}));
  for (const d of new Set([...Object.keys(steps), ...Object.keys(kcal)])) days[d] = {steps:r0(maxSrc(steps[d])), kcal:r0(maxSrc(kcal[d]))};
  const nd = Object.keys(days).length;
  if (!nd && !wos.length){ importState = {title:"Sin datos del último año", summary:"No he encontrado pasos, calorías ni entrenos del último año en esta exportación."}; render(); return; }
  const avg = r0(Object.values(days).reduce((a,b)=>a+b.steps,0)/Math.max(1,nd));
  importState = {kind:"health", items:[{days, wos}], title:`Apple Salud: ${nd} días`, summary:`Media de ${fmt(avg)} pasos al día y ${wos.length} entrenos del Watch en el último año. Se mezclará con lo que ya tienes.`};
  render();
}
const APP_LINK = location.origin + "/#watch";
function parseWatchText(t){
  const parts = String(t||"").split(/[;\n|]+/).map(x=>x.trim()).filter(Boolean); if (!parts.length) return null;
  let date = today(); const dm = parts[0].match(/^(\d{4}-\d{2}-\d{2})|^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (dm){ const d = parseAnyDate(parts.shift()); if (d) date = iso(d); }
  const nums = parts.map(x=>parseNum((x.match(/-?\d[\d.,]*/)||[""])[0]));
  if (!(nums[0]>0) && !(nums[1]>0)) return null;
  return {date, steps:r0(nums[0]||0), kcal:r0(nums[1]||0)};
}
async function saveWatch(v){ const prev = S.health.days[v.date]||{};
  return mergeHealth({days:{[v.date]:{steps:v.steps||prev.steps||0, kcal:v.kcal||prev.kcal||0}}, wos:[]}); }
function clearHash(){ try { if (location.hash) history.replaceState(null, "", location.pathname + location.search); } catch {} }
function openWatchPaste(){
  openSheet("Datos del Apple Watch", `<p class="note">Toca el cuadro y elige <b>Pegar</b>. Se guarda solo.</p>
    <input id="wPaste" placeholder="Toca aquí y pega" autocomplete="off" style="font-size:20px;padding:16px;text-align:center" aria-label="Pegar datos del atajo">
    <div id="wPasteMsg" class="note" style="text-align:center;min-height:20px"></div>`, {kind:"watch"});
  setTimeout(()=>$("wPaste")?.focus(), 50);
}
async function handleWatchPaste(text){
  const v = parseWatchText(text), m = $("wPasteMsg"); if (!m) return;
  if (!v){ m.innerHTML = `<span class="msg">No reconozco esto. Debería ser algo como «8432;512» (pasos;kcal).</span>`; return; }
  const ok = await saveWatch(v); clearHash();
  m.innerHTML = ok ? `<span style="color:var(--ok);font-weight:600">✓ Guardado: ${fmt(v.steps)} pasos · ${fmt(v.kcal)} kcal activas (${dayLabel(v.date).toLowerCase()})</span>` : `<span class="msg">No se pudo guardar. Inténtalo otra vez.</span>`;
  if (ok){ $("wPaste").value = ""; render(); }
}
function openShortcutGuide(){
  const step = (n, t, d) => `<div style="display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px"><span class="play has" style="width:26px;height:26px;font-size:13px;font-weight:700">${n}</span><div><b>${t}</b>${d?`<div class="note">${d}</div>`:""}</div></div>`;
  openSheet("Configurar atajo", `<p class="note">Se hace una sola vez en el iPhone (unos 3 minutos). Después, cada noche te llega un aviso: lo tocas, pegas y listo.</p>
    <div class="card"><h2>A · Crear el atajo</h2>
      ${step(1,"Abre la app Atajos y toca +","Llámalo «BEINGHEALTHY».")}
      ${step(2,"Añade «Buscar muestras de salud»","Tipo: Pasos · Fecha de inicio: hoy · Agrupar por: Día · Límite: 1.")}
      ${step(3,"Añade «Obtener detalles de muestras de salud»","Elige «Valor».")}
      ${step(4,"Repite los pasos 2 y 3 con «Energía activa»","")}
      ${step(5,"Añade «Texto»","Mete las dos variables «Valor» separadas por punto y coma: Valor;Valor (primero pasos, luego energía).")}
      ${step(6,"Añade «Copiar al portapapeles»","")}
      ${step(7,"Añade «Abrir URL» y pega este enlace:","")}
      <div style="display:flex;gap:8px"><input id="appLink" readonly value="${APP_LINK}" aria-label="Enlace de la app"><button class="btn" data-act="copy-link">Copiar</button></div><span class="note" id="copyMsg"></span></div>
    <div class="card"><h2>B · Que se ejecute solo cada noche</h2>
      ${step(1,"En Atajos, ve a Automatización y toca +","")}
      ${step(2,"Elige «Hora del día»","Por ejemplo 22:00, diariamente.")}
      ${step(3,"Marca «Ejecutar inmediatamente»","Así no te pregunta antes de ejecutarlo.")}
      ${step(4,"Elige el atajo «BEINGHEALTHY»","")}</div>
    <p class="note">Al abrirse, la app te mostrará la pantalla para pegar. Si la pruebas ahora a mano, pulsa este botón:</p>
    <button class="btn soft" data-act="watch-paste">Probar la pantalla de pegar</button>`, {kind:"guide"});
}
function mergeHealth(h){ const days = {...S.health.days, ...h.days}; const ids = new Set((h.wos||[]).map(w=>w.id));
  const keep = Object.keys(days).sort().slice(-400), dd = {}; for (const k of keep) dd[k] = days[k];
  const wos = [...S.health.wos.filter(w=>!ids.has(w.id)), ...(h.wos||[])].sort((a,b)=>b.start-a.start).slice(0,400);
  return put("health", {days:dd, wos}); }
async function runImport(){
  const st = importState; st.busy = true; render(); const prog = t => { st.progress = t; const el = $("impProg"); if (el) el.textContent = t; };
  let n = 0;
  if (st.kind==="workouts"){ await putMany(st.items.map(w=>["w-"+w.id, w]), (i,t)=>prog(`${i} de ${t}…`)); }
  else if (st.kind==="plan30"){ const P = st.items[0];
    await put("plandates", {mode:"month", title:P.title, length:P.days.length, days:P.days}); }
  else if (st.kind==="health"){ prog("Guardando…"); await mergeHealth(st.items[0]); }
  else if (st.kind==="food"){ const byDay = {}; for (const i of st.items) (byDay[i.date] ||= []).push(i);
    const days = Object.keys(byDay); for (const d of days){ const ids = new Set(byDay[d].map(i=>i.id));
      S.diary[d] = [...(S.diary[d]||[]).filter(e=>!ids.has(e.id)), ...byDay[d].map(({date,...e})=>e)]; await put("d-"+d, {entries:S.diary[d]}); if (++n%5===0) prog(`${n} de ${days.length} días…`); } }
  else { const d = st.items[0];
    for (const w of d.workouts||[]) await put("w-"+w.id, w);
    for (const [k,v] of Object.entries(d.diary||{})){ const ids = new Set(v.map(e=>e.id)); S.diary[k] = [...(S.diary[k]||[]).filter(e=>!ids.has(e.id)), ...v]; await put("d-"+k, {entries:S.diary[k]}); }
    const merge = (a,b) => [...a.filter(x=>!b.some(y=>y.id===x.id && x.id!=null || y.name===x.name)), ...b];
    if (d.routines) await put("routines", {list:merge(S.routines, d.routines)});
    if (d.foods) await put("foods", {list:merge(S.foods, d.foods)});
    if (d.plan) await put("plan", {days: (!d.workouts && !d.diary) ? d.plan : {...S.plan, ...d.plan}});
    if (d.exlib) await put("exlib", {list:merge(S.exlib, d.exlib)});
    if (d.body) await put("body", {log:{...S.body, ...d.body}});
    if (d.health) await mergeHealth(d.health);
    if (d.settings) await put("settings", {...S.settings, ...d.settings}); }
  const nRev = st.kind==="workouts" || st.kind==="backup" ? unreviewed().length : 0;
  importState = {review:nRev, title:"Importación terminada", summary: st.kind==="plan30" ? `Listo: hoy, día ${parseDay(today()).getDate()}, tienes en el Diario el menú del día ${datedPlan(today())?._n}. Cada mes vuelve a empezar por el día 1.` : st.kind==="health" ? "Datos de Salud importados. Mira la tarjeta de actividad en Inicio." : st.kind==="workouts" ? `${st.items.length} entrenos importados.` : st.kind==="food" ? `${st.items.length} registros de comida importados.` : "Copia restaurada."};
  render();
}

/* ================= exportar ================= */
const csvCell = v => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s; };
async function save(filename, data){ try { await dl.save({filename, data}); } catch(e){ if (e?.code!=="cancelled" && e?.code!=="dismissed") setBanner("No se pudo descargar el archivo."); } }
function exportJSON(){ const {active, media, ...rest} = S; save(`beinghealthy-${today()}.json`, JSON.stringify({app:"pesa-y-plato", version:2, exported:new Date().toISOString(), ...rest}, null, 1)); }
function exportW(){ const T = {n:"normal",w:"warmup",f:"failure",d:"dropset"}; const lines = [["title","start_time","end_time","exercise_title","set_index","set_type","weight_kg","reps"].join(",")];
  for (const w of [...S.workouts].reverse()) for (const e of w.exercises) e.sets.forEach((s,i)=>lines.push([w.title, new Date(w.start).toISOString(), new Date(w.end||w.start).toISOString(), e.name, i, T[s.t]||"normal", s.kg, s.reps].map(csvCell).join(",")));
  save(`entrenos-${today()}.csv`, lines.join("\n")); }
function exportF(){ const lines = [["Fecha","Comida","Alimento","Cantidad","Calorías","Proteínas (g)","Carbohidratos (g)","Grasas (g)"].join(",")];
  for (const d of Object.keys(S.diary).sort()) for (const e of S.diary[d]) lines.push([d, e.meal, e.name, e.qty?`${r1(e.qty)} ${e.unit}`:"", r0(e.kcal), r1(e.p), r1(e.c), r1(e.f)].map(csvCell).join(","));
  save(`comidas-${today()}.csv`, lines.join("\n")); }

/* ================= ejemplos ================= */
async function loadExamples(){
  const msg = t => { const el = $("exMsg"); if (el) el.textContent = t; }; msg("Cargando ejemplos…");
  const t = today();
  const R = [{id:"ex-push", name:"Empuje", exercises:[{name:"Press banca",sets:4},{name:"Press militar",sets:3},{name:"Elevaciones laterales",sets:3},{name:"Extensión de tríceps en polea",sets:3}], example:true},
             {id:"ex-pull", name:"Tirón", exercises:[{name:"Dominadas",sets:4},{name:"Remo con barra",sets:4},{name:"Jalón al pecho",sets:3},{name:"Curl con barra",sets:3}], example:true},
             {id:"ex-legs", name:"Pierna", exercises:[{name:"Sentadilla",sets:4},{name:"Peso muerto rumano",sets:3},{name:"Prensa",sets:3},{name:"Elevación de gemelos",sets:3}], example:true}];
  const base = {"Press banca":[55,8],"Press militar":[32.5,8],"Elevaciones laterales":[8,12],"Extensión de tríceps en polea":[20,12],"Dominadas":[0,7],"Remo con barra":[50,10],"Jalón al pecho":[45,10],"Curl con barra":[25,10],
    "Sentadilla":[70,8],"Peso muerto rumano":[60,10],"Prensa":[120,12],"Elevación de gemelos":[60,15]};
  const plan = [[-20,0],[-19,1],[-17,2],[-15,0],[-14,1],[-12,2],[-10,0],[-8,1],[-7,2],[-5,0],[-3,1],[-1,2]];
  let wk = 0;
  for (const [off, ri] of plan){ const r = R[ri], step = Math.floor(wk++/3); const start = parseDay(addDays(t,off)).getTime() + (18*60+ (off%3)*20)*60000;
    const exs = r.exercises.map(e=>{ const [kg,reps] = base[e.name]; const inc = kg>=50 ? 2.5 : kg>0 ? 1 : 0;
      const work = Array.from({length:e.sets},(_,i)=>({t:"n", kg:r1(kg+inc*step), reps:Math.max(5,reps-(i>1?1:0))}));
      return {name:e.name, sets: kg>=50 ? [{t:"w",kg:r1(kg*.5),reps:10}, ...work] : work}; });
    const w = {id:String(start), title:r.name, start, end:start+(55+off%4*6)*60000, exercises:exs, example:true}; await put("w-"+w.id, w); }
  await put("routines", {list:[...S.routines.filter(x=>!x.example), ...R]});
  const F = n => FOODS.find(f=>f.name===n);
  const mk = (meal, n, qty) => { const f = F(n), sv = f.servings[0], g = qty*sv.g, k = g/100; return {id:rid(), meal, name:f.name, qty, unit:sv.n, g, per:{kcal:f.kcal,p:f.p,c:f.c,f:f.f}, servings:f.servings, kcal:f.kcal*k, p:f.p*k, c:f.c*k, f:f.f*k, ex:true}; };
  const menus = [
    [["Desayuno","Copos de avena",1.5],["Desayuno","Leche semidesnatada",1],["Desayuno","Plátano",1],["Comida","Pechuga de pollo (cocinada)",1],["Comida","Arroz blanco (cocido)",1],["Comida","Ensalada mixta",1],["Comida","Aceite de oliva",1],["Snacks","Yogur proteico",1],["Snacks","Almendras",1],["Cena","Merluza",1],["Cena","Patata cocida",1],["Cena","Brócoli",1]],
    [["Desayuno","Pan integral",2],["Desayuno","Huevo",2],["Desayuno","Café con leche",1],["Comida","Lentejas (cocidas)",1],["Comida","Pan blanco",1],["Comida","Manzana",1],["Snacks","Proteína whey",1],["Snacks","Plátano",1],["Cena","Tortilla de patata",1.5],["Cena","Ensalada mixta",1],["Cena","Yogur natural",1]],
    [["Desayuno","Queso fresco batido 0%",1],["Desayuno","Fresas",1],["Desayuno","Copos de avena",1],["Comida","Pasta (cocida)",1],["Comida","Atún en lata (al natural)",2],["Comida","Tomate",1],["Snacks","Fiambre de pavo",4],["Snacks","Pan integral",2],["Cena","Salmón",1],["Cena","Boniato asado",1],["Cena","Aguacate",0.5]]];
  for (let i=6;i>=0;i--){ const d = addDays(t,-i); const ids = new Set(); const list = menus[i%3].filter(([m])=>!(i===0 && m==="Cena")).map(([m,n,q])=>mk(m,n,q));
    S.diary[d] = [...(S.diary[d]||[]), ...list]; await putDay(d); }
  const log = {...S.body}; for (let i=21;i>=0;i-=2){ const d = addDays(t,-i); if (!log[d]) log[d] = {kg:r1(82.6 - (21-i)*0.065 + ((i*7)%5-2)*0.12), example:true}; }
  await put("body", {log});
  msg("Ejemplos cargados. Mira Inicio, Diario y Progreso."); render();
}
async function clearExamples(){
  const msg = t => { const el = $("exMsg"); if (el) el.textContent = t; }; msg("Borrando ejemplos…");
  for (const w of S.workouts.filter(w=>w.example)) await del("w-"+w.id);
  for (const d of Object.keys(S.diary)) if (S.diary[d].some(e=>e.ex)){ S.diary[d] = S.diary[d].filter(e=>!e.ex); await putDay(d); }
  if (S.routines.some(r=>r.example)) await put("routines", {list:S.routines.filter(r=>!r.example)});
  if (Object.values(S.body).some(v=>v.example)) await put("body", {log:Object.fromEntries(Object.entries(S.body).filter(([,v])=>!v.example))});
  msg("Ejemplos borrados."); render();
}

/* ================= eventos ================= */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if (!el || el.disabled) return;
  const act = el.dataset.act, row = el.closest("[data-ei]"), ei = row ? +row.dataset.ei : -1, si = row?.dataset.si!=null ? +row.dataset.si : -1;
  const a = S.active, c = sheetCtx;
  if (act.startsWith("inj-") && injAction(act, el)) return;
  if (act === "ana-open"){ openAnalysis(el.dataset.id); return; }
  if (act.startsWith("sp-") && act !== "sp-x" && exSport && SPC[exSport] && spAction(act, el, exSport)) return;
  switch (act){
    case "conn-on": { const sv = el.dataset.s; el.disabled = true; el.textContent = `Abriendo ${{garmin:"Garmin",whoop:"WHOOP"}[sv]||"Strava"}…`;
      stravaCall("start", sv).then(r => { location.href = r.url; }).catch(e => { if (sv==="strava" && e.code==="needs_app"){ stravaSetup = true; stravaMsg = ""; } else stravaMsg = stravaErr(e); render(); scrollTo({top:0, behavior:"smooth"}); }); break; }
    case "strava-app": { const cid = $("stCid").value.trim(), sec = $("stSec").value.trim(); el.disabled = true; el.textContent = "Abriendo Strava…";
      stravaCall("app", "strava", {client_id:cid, client_secret:sec}).then(r => { location.href = r.url; }).catch(e => { stravaMsg = stravaErr(e); el.disabled = false; el.textContent = "Guardar y conectar"; const m = document.querySelector(".conn-msg"); if (m) m.innerHTML = `<b>${esc(stravaMsg)}</b>`; else el.insertAdjacentHTML("afterend", `<p class="note conn-msg"><b>${esc(stravaMsg)}</b></p>`); }); break; }
    case "strava-sync": stravaSync(true, el.dataset.s || "strava"); break;
    case "conn-off": { const N = {garmin:"Garmin", whoop:"WHOOP"}[el.dataset.s] || "Strava"; el.outerHTML = `<div class="stack"><p class="note">¿Desconectar ${N}? Se borran de la app las actividades traídas (en ${N} no se toca nada).</p><button class="btn danger" data-act="conn-off-yes" data-s="${el.dataset.s}">Sí, desconectar</button></div>`; break; }
    case "conn-off-yes": { const sv = el.dataset.s; el.disabled = true; stravaCall("disconnect", sv).then(() => { S[sv] = null; stravaMsg = `${{garmin:"Garmin",whoop:"WHOOP"}[sv]||"Strava"} desconectado.`; render(); }).catch(e => { stravaMsg = stravaErr(e); render(); }); break; }
    case "prof-sec": stravaMsg = ""; tab = "profile"; profSec = el.dataset.k || null; render(); scrollTo(0,0); break;
    case "tab": if (el.dataset.tab === "profile") profSec = null; tab = el.dataset.tab; closeSheet(); render(); scrollTo(0,0); break;
    case "close": closeSheet(); break;
    /* entreno */
    case "tpl-open": openTemplate(el.dataset.id); break;
    case "tpl-start": { const t = TEMPLATES.find(x=>x.id===el.dataset.id); if (!t) break; closeSheet(); startWorkout(t.name, t.ex.map(([n,ss,r])=>{ const pv = prevFor(n); return {name:n, reps:r, sets:blankSets(ss, pv?.map(x=>x.t))}; })); break; }
    case "tpl-save": { const t = TEMPLATES.find(x=>x.id===el.dataset.id); if (!t) break; if (S.routines.some(r=>r.tpl===t.id)){ el.textContent = "✓ Ya está en tus rutinas"; break; }
      put("routines", {list:[...S.routines, {id:rid(), name:t.name, tpl:t.id, exercises:t.ex.map(([n,ss,r])=>({name:n, sets:ss, reps:r}))}]}); el.textContent = "✓ Guardada en tus rutinas"; el.disabled = true; break; }
    case "exlib-open": openExLib(el.dataset.m); break;
    case "gx-add": { const n = el.dataset.name, pv = prevFor(n); if (!S.active) break; S.active.exercises.push({name:n, rest:restFor(n), sets:blankSets(pv?pv.length:3, pv?.map(x=>x.t))}); closeSheet(); saveActive(); tab = "train"; render(); break; }
    case "gx-start": { const n = el.dataset.name, pv = prevFor(n); closeSheet(); startWorkout(n, [{name:n, sets:blankSets(pv?pv.length:3, pv?.map(x=>x.t))}]); break; }
    case "start-empty": startWorkout("Entreno "+(["de domingo","de lunes","de martes","de miércoles","de jueves","de viernes","de sábado"][new Date().getDay()]), []); break;
    case "start-routine": { const r = S.routines.find(x=>x.id===el.dataset.id); if (r) startWorkout(r.name, r.exercises.map(x=>{ const p = prevFor(x.name); return {name:x.name, reps:x.reps, sets:blankSets(x.sets, p?.map(s=>s.t))}; })); break; }
    case "repeat-workout": { const w = S.workouts.find(x=>x.id===el.dataset.id); closeSheet(); if (w) startWorkout(w.title, w.exercises.map(x=>({name:x.name, sets:blankSets(x.sets.length, x.sets.map(s=>s.t))}))); break; }
    case "add-ex": openPicker("active"); break;
    case "settype": { const s = a.exercises[ei].sets[si]; s.t = {n:"w",w:"f",f:"d",d:"n"}[s.t]; saveActive(); render(); break; }
    case "useprev": { const p = (prevFor(a.exercises[ei].name)||[])[si]; if (p){ const s = a.exercises[ei].sets[si]; s.kg = String(r1(p.kg)); s.reps = String(p.reps); saveActive(); render(); } break; }
    case "check": { const s = a.exercises[ei].sets[si]; const p = (prevFor(a.exercises[ei].name)||[])[si];
      if (!s.done){ if (s.kg==="" && p) s.kg = String(r1(p.kg)); if (s.reps==="" && p) s.reps = String(p.reps);
        if (!(+s.reps>0)){ const r = $(`rp-${ei}-${si}`); r?.focus(); return; }
        s.done = true; try { audio ||= new (window.AudioContext||window.webkitAudioContext)(); } catch {} const sec = restOf(a.exercises[ei], s); if (sec>0) startRest(sec, ei, si); }
      else { s.done = false; if (rest && rest.ei===ei && rest.si===si) stopRest(); }
      saveActive(); render(); break; }
    case "delset": a.exercises[ei].sets.splice(si,1); saveActive(); render(); break;
    case "addset": { const sets = a.exercises[ei].sets, last = sets[sets.length-1]; sets.push({t:"n", kg:last?.kg??"", reps:last?.reps??"", done:false}); saveActive(); render(); break; }
    case "ex-remove": a.exercises.splice(ei,1); saveActive(); render(); break;
    case "ex-up": { const x = a.exercises.splice(ei,1)[0]; a.exercises.splice(ei-1,0,x); saveActive(); render(); break; }
    case "finish": finishWorkout(); break;
    case "watch-paste": openWatchPaste(); break;
    case "wizard": openGoalWizard(false); break;
    case "admin": profSec = "admin"; tab = "profile"; render(); break;
    case "adm-f": adm.f = el.dataset.f; drawAdmin(); break;
    case "adm-reload": adm.users = null; adm.err = null; render(); break;
    case "adm-grant": admDo("grant", {user_id:el.dataset.id, months:+el.dataset.m}, el); break;
    case "adm-gift": admDo("grant", {user_id:el.dataset.id, forever:true}, el); break;
    case "adm-revoke": admDo("revoke", {user_id:el.dataset.id}, el); break;
    case "copy": { const v = el.dataset.v, done = () => { const t = el.textContent; el.textContent = "Copiado ✓"; setTimeout(() => el.textContent = t, 1500); };
      try { navigator.clipboard.writeText(v).then(done, () => {}); } catch {} break; }
    case "wizard-save": { const v = wizardVals(), g = calcGoals(v); if (!g) break;
      put("settings", {...S.settings, kcal:g.kcal, p:g.p, c:g.c, f:g.f, onboarded:true, profile:v});
      if (v.w && !S.body[today()]) put("body", {log:{...S.body, [today()]:{kg:r1(v.w)}}});
      closeSheet(); tab = "food"; render(); setBanner(`Objetivo guardado: ${fmt(g.kcal)} kcal y ${g.p} g de proteína al día.`); setTimeout(() => setBanner(""), 5000); break; }
    case "logout": sb.auth.signOut(); break;
    case "wh-open": openWhoop(); break;
    case "wh-wake": { const v = $("whWake").value; if (/^\d{2}:\d{2}$/.test(v)){ put("settings", {...S.settings, whWake:v}); openWhoop(); } break; }
    case "intra-edit": openIntra(el.dataset.d || today()); break;
    case "intra-open": openIntraOpts(el.dataset.d || today()); break;
    case "intra-mode": case "intra-gph": case "intra-opt": {
      const P = {...(S.settings.intraPref || {})};
      if (act === "intra-mode") P.mode = el.dataset.m; if (act === "intra-gph"){ P.gph = +el.dataset.g; P.mode = "ch"; } if (act === "intra-opt") P.opt = el.dataset.o;
      put("settings", {...S.settings, intraPref:P}); render(); openIntraOpts(el.dataset.d); break; }
    case "intra-save": { const d = el.dataset.d, dur = parseNum($("inDur").value); if (!(dur > 0)){ $("inDur").focus(); break; }
      const intra = Object.fromEntries(Object.entries(S.settings.intra || {}).filter(([k]) => k >= addDays(today(), -30)));
      intra[d] = {name:$("inName").value.trim(), dur:Math.round(dur), kj:Math.round(parseNum($("inKj").value) || 0), kcal:Math.round(parseNum($("inKcal").value) || 0), src:el.dataset.src === "tp" ? "tp" : "manual"};
      put("settings", {...S.settings, intra}); closeSheet(); render(); openIntraOpts(d); break; }
    case "intra-clear": { const intra = {...(S.settings.intra || {})}; delete intra[el.dataset.d]; put("settings", {...S.settings, intra}); closeSheet(); render(); break; }
    case "intra-tp-save": { const u = $("tpUrl").value.trim(); if (!/trainingpeaks\.com/i.test(u)){ $("tpUrl").focus(); flash("Ese enlace no es de TrainingPeaks"); break; }
      put("settings", {...S.settings, tpIcs:u}); openIntra(el.dataset.d); break; }
    case "intra-tp-off": { const st = {...S.settings}; delete st.tpIcs; put("settings", st); openIntra(el.dataset.d); break; }
    case "intra-tp": tpLoad(el.dataset.d); break;
    case "intra-tp-use": { const e = tpEv[+el.dataset.i]; if (!e) break;
      $("inName").value = e.name || ""; if (e.dur) $("inDur").value = e.dur; $("inKj").value = e.kj || ""; $("inKcal").value = e.kcal || "";
      document.querySelector('[data-act="intra-save"]').dataset.src = "tp"; (e.dur ? (e.kj || e.kcal ? $("inDur") : $("inKj")) : $("inDur")).focus(); break; }
    case "intra-logall": { const d = el.dataset.d, s = intraSes(d); if (!s) break; const P = intraPlan(s);
      for (const [n, g0] of P.opt.items){ const F = inFood(n); if (!F) continue; const g = Math.round(g0), v = nutr({per:F}, g);
        (S.diary[d] ||= []).push({id:rid(), meal:INTRA, name:F.name, qty:g, unit:"g", g, per:{kcal:F.kcal, p:F.p, c:F.c, f:F.f}, servings:F.servings || [], kcal:v.kcal, p:v.p, c:v.c, f:v.f}); }
      putDay(d); closeSheet(); render(); flash(`✓ Apuntado en Intra: ${P.opt.t.toLowerCase()}`); break; }
    case "w-adj": { const adj = (+S.settings.kAdj || 0) + (+el.dataset.d || 0); put("settings", {...S.settings, kAdj:adj, wAdvSeen:el.dataset.key}); render(); setBanner(`✓ Ajustado: ${adj>0?"+":""}${adj} kcal al día sobre tu objetivo.`); setTimeout(() => setBanner(""), 5000); break; }
    case "w-skip": put("settings", {...S.settings, wAdvSeen:el.dataset.key}); render(); break;
    case "w-reset": put("settings", {...S.settings, kAdj:0}); render(); break;
    case "theme-cycle": { const order = ["auto","dark","light"]; setTheme(order[(order.indexOf(themePref())+1)%3]); render(); break; }
    case "wipe": $("wipeBox").innerHTML = `<div class="confirm"><span style="flex:1">Se borrarán todos tus entrenos, comidas, rutinas y vídeos. No se puede deshacer.</span><button class="btn danger" data-act="wipe-yes">Borrar todo</button><button class="btn ghost" data-act="tab" data-tab="profile">Cancelar</button></div>`; break;
    case "delacc": $("wipeBox").innerHTML = `<div class="confirm"><span style="flex:1">Se eliminará tu cuenta con todos tus entrenos, comidas, rutinas y vídeos. No se puede deshacer.</span><button class="btn danger" data-act="delacc-yes">Eliminar cuenta</button><button class="btn ghost" data-act="tab" data-tab="profile">Cancelar</button></div>`; break;
    case "delacc-yes": el.disabled = true; deleteAccount().then(r => { if (r.ok){ localStorage.clear(); location.reload(); } else setBanner(r.code==="disabled" ? "El borrado de cuenta aún no está configurado. Escribe al contacto de la política de privacidad." : "No se pudo eliminar la cuenta. Inténtalo otra vez."); }); break;
    case "wipe-yes": el.disabled = true; deleteAllData().then(ok => { if (ok) location.reload(); else setBanner("No se pudo borrar todo. Inténtalo otra vez."); }); break;
    case "open-lib": openLibrary(); break;
    case "lib-f": c.f = el.dataset.f; drawLibrary(); break;
    case "lib-new": { const n = (c.q||"").trim(); routineDraft = null; openSheet("Crear ejercicio", `<label class="f">Nombre<input id="newExName" value="${esc(n)}" placeholder="Remo en máquina"></label>
      <label class="f">Grupo muscular<select id="newExMuscle">${MUSCLES.map(m=>`<option>${m}</option>`).join("")}</select></label><span class="msg" id="newExMsg" hidden></span>
      <button class="btn" data-act="lib-create">Crear</button>`, {kind:"newex", prev:c}); break; }
    case "lib-create": { const n = $("newExName").value.trim(), m = $("newExMuscle").value; const em = $("newExMsg");
      if (!n){ em.textContent = "Escribe un nombre."; em.hidden = false; break; } if (allExerciseNames().all.includes(n)){ em.textContent = "Ya existe un ejercicio con ese nombre."; em.hidden = false; break; }
      put("exlib", {list:[...S.exlib, {name:n, muscle:m}]}).then(()=>{ openExInfo(n, "lib"); sheetCtx.prev = {kind:"lib", q:"", f:"all"}; }); break; }
    case "open-review": openReview(); break;
    case "rv-apply": applyReview(); break;
    case "ex-sug": $("exNewName").value = el.dataset.v; $("exMuscle").value = muscleOf(el.dataset.v); break;
    case "ex-rename": { const oldN = c.name, newN = $("exNewName").value.trim(), m = $("exMuscle").value, from = c.from, prev = c.prev, msg = $("renMsg");
      if (!newN){ msg.textContent = "Escribe un nombre."; break; } el.disabled = true; msg.textContent = "Guardando…";
      renameExercise(oldN, newN, m, (i,n)=>{ msg.textContent = `Actualizando entrenos ${i} de ${n}…`; }).then(()=>{ render(); openExInfo(newN, from); sheetCtx.prev = prev; const r = $("renMsg"); if (r) r.textContent = "Guardado."; }); break; }
    case "edit-workout": openWorkoutEditor(el.dataset.id); break;
    case "we-type": { syncWE(); const s = c.w.exercises[+el.dataset.ei].sets[+el.dataset.si]; s.t = {n:"w",w:"f",f:"d",d:"n"}[s.t]; openWorkoutEditor(c.w.id, c.w); break; }
    case "we-delset": syncWE(); c.w.exercises[+el.dataset.ei].sets.splice(+el.dataset.si,1); openWorkoutEditor(c.w.id, c.w); break;
    case "we-addset": { syncWE(); const sets = c.w.exercises[+el.dataset.ei].sets, l = sets[sets.length-1]; sets.push({t:"n", kg:l?.kg||0, reps:l?.reps||0}); openWorkoutEditor(c.w.id, c.w); break; }
    case "we-delex": syncWE(); c.w.exercises.splice(+el.dataset.ei,1); openWorkoutEditor(c.w.id, c.w); break;
    case "we-addex": syncWE(); { const w = c.w; openPicker("wedit"); sheetCtx.wdraft = w; } break;
    case "we-save": { syncWE(); const w = c.w; w.exercises = w.exercises.map(e=>({...e, sets:e.sets.map(s=>({t:s.t, kg:parseNum(s.kg), reps:r0(parseNum(s.reps))}))})).filter(e=>e.sets.length);
      w.title = w.title.trim() || "Entreno"; put("w-"+w.id, w); render(); openWorkout(w.id); break; }
    case "shortcut-guide": openShortcutGuide(); break;
    case "copy-link": { const inp = $("appLink"), m = $("copyMsg");
      try { navigator.clipboard.writeText(APP_LINK).then(()=>{ m.textContent = "Enlace copiado."; }, ()=>{ inp.select(); m.textContent = "Mantén pulsado el enlace y elige Copiar."; }); }
      catch { inp.select(); m.textContent = "Mantén pulsado el enlace y elige Copiar."; } break; }
    case "ex-info": openExInfo(el.dataset.name, el.dataset.from); if (el.dataset.from==="picker"||el.dataset.from==="lib") sheetCtx.prev = c; break;
    case "ex-info-back": { const p = c.prev; if (c.from==="lib"){ openLibrary(p); break; } openSheet("Añadir ejercicio", `<input id="pkSearch" placeholder="Buscar ejercicio" autocomplete="off" aria-label="Buscar ejercicio" value="${esc(p.filter)}"><div class="chips" id="pkChips"></div><div id="pkList"></div><button class="btn" id="pkGo" data-act="picker-confirm" disabled>Añadir</button>`, p); drawPicker(); break; }
    case "vid-del": $("vidDel").innerHTML = `<div class="confirm"><span style="flex:1">¿Quitar el vídeo de este ejercicio?</span><button class="btn danger" data-act="vid-del-yes">Quitar</button></div>`; break;
    case "vid-del-yes": { const old = S.media[c.name]; const map = {...S.media}; delete map[c.name]; put("media", {map});
      if (old?.id && assets && !Object.values(map).some(v=>v.id===old.id)) assets.delete(old.id).catch(()=>{}); const prev = c.prev; openExInfo(c.name, c.from); sheetCtx.prev = prev; render(); break; }
    case "discard": $("discardBox").innerHTML = `<div class="confirm"><span style="flex:1">¿Descartar este entreno? Se perderán las series.</span><button class="btn danger" data-act="discard-yes">Descartar</button><button class="btn ghost" data-act="discard-no">Seguir</button></div>`; break;
    case "discard-no": render(); break;
    case "discard-yes": clearTimeout(saveT); stopRest(); S.active = null; del("active"); render(); break;
    case "rest-minus": if (rest){ rest.end -= 15000; tick(); } break;
    case "rest-plus": if (rest){ rest.end += 15000; rest.total += 15000; tick(); } break;
    case "rest-skip": stopRest(); break;
    case "ex-rest": openRestPicker(ei, -1); break;
    case "set-rest": openRestPicker(ei, si); break;
    case "rest-pick": { const v = +el.dataset.v, e2 = S.active.exercises[c.ei];
      if (c.si>=0){ e2.sets[c.si].rest = v; if (rest && rest.ei===c.ei && rest.si===c.si){ if (v>0){ const used = rest.total-(rest.end-Date.now()); rest.total = v*1000; rest.end = Date.now()+Math.max(0, v*1000-used); } else stopRest(); } }
      else { e2.rest = v; put("settings", {...S.settings, restByEx:{...(S.settings.restByEx||{}), [e2.name]:v}}); }
      saveActive(); closeSheet(); render(); break; }
    case "rest-all": { const e2 = S.active.exercises[c.ei], v = restOf(e2, e2.sets[c.si]); e2.rest = v; e2.sets.forEach(x=>delete x.rest);
      put("settings", {...S.settings, restByEx:{...(S.settings.restByEx||{}), [e2.name]:v}}); saveActive(); closeSheet(); render(); break; }
    case "open-workout": openWorkout(el.dataset.id); break;
    case "del-workout": $("wDel").innerHTML = `<div class="confirm"><span style="flex:1">¿Borrar este entreno para siempre?</span><button class="btn danger" data-act="del-workout-yes" data-id="${esc(el.dataset.id)}">Borrar</button></div>`; break;
    case "del-workout-yes": del("w-"+el.dataset.id); closeSheet(); render(); break;
    case "routine-from": { const w = S.workouts.find(x=>x.id===el.dataset.id); if (!w) break;
      routineDraft = {isNew:true, id:rid(), name:w.title, exercises:w.exercises.map(x=>({name:x.name, sets:x.sets.filter(s=>s.t!=="w").length||x.sets.length}))}; openRoutineEditor(); break; }
    /* rutinas */
    case "new-routine": routineDraft = {isNew:true, id:rid(), name:"", exercises:[]}; openRoutineEditor(); break;
    case "edit-routine": { const r = S.routines.find(x=>x.id===el.dataset.id); if (r){ routineDraft = JSON.parse(JSON.stringify(r)); openRoutineEditor(); } break; }
    case "rd-add": syncDraftName(); openPicker("routine"); break;
    case "rd-minus": syncDraftName(); routineDraft.exercises[+el.dataset.i].sets = Math.max(1, routineDraft.exercises[+el.dataset.i].sets-1); openRoutineEditor(); break;
    case "rd-plus": syncDraftName(); routineDraft.exercises[+el.dataset.i].sets++; openRoutineEditor(); break;
    case "rd-remove": syncDraftName(); routineDraft.exercises.splice(+el.dataset.i,1); openRoutineEditor(); break;
    case "rd-save": { syncDraftName(); const {isNew, ...r} = routineDraft; r.name = r.name.trim() || "Rutina"; delete r.example;
      put("routines", {list:[...S.routines.filter(x=>x.id!==r.id), r]}); closeSheet(); tab = "train"; render(); break; }
    case "rd-delete": $("rdDel").innerHTML = `<div class="confirm"><span style="flex:1">¿Borrar la rutina?</span><button class="btn danger" data-act="rd-delete-yes">Borrar</button></div>`; break;
    case "rd-delete-yes": put("routines", {list:S.routines.filter(x=>x.id!==routineDraft.id)}); closeSheet(); render(); break;
    /* selector */
    case "pk-toggle": { const n = el.dataset.name, i = c.sel.indexOf(n); i>=0 ? c.sel.splice(i,1) : c.sel.push(n); drawPicker(); break; }
    case "pk-muscle": c.muscle = el.dataset.m; drawPicker(); break;
    case "pk-create": { const n = c.filter.trim(); if (!n) break; const m = c.muscle || muscleOf(n); put("exlib", {list:[...S.exlib, {name:n, muscle:m}]}); c.sel.push(n); c.filter = ""; $("pkSearch").value = ""; drawPicker(); break; }
    case "picker-confirm": pickerConfirm(); break;
    /* diario */
    case "day-prev": day = addDays(day,-1); render(); break;
    case "day-next": day = addDays(day,1); render(); break;
    case "day-today": day = today(); render(); break;
    case "nutri-sub": nutriSub = el.dataset.k; render(); break;
    case "open-nutri": tab = "nutri"; nutriSub = "ia"; render(); scrollTo(0,0); break;
    case "nutri-go": tab = "nutri"; nutriSub = el.dataset.k; nutriRange = "dia"; day = today(); render(); scrollTo(0,0); break;
    case "wk-day": day = el.dataset.d; tab = "food"; render(); scrollTo(0,0); break;
    case "home-add": day = today(); tab = "food"; render(); openAddFood(el.dataset.meal); break;
    case "fab": openFab(); break;
    case "fab-food": closeSheet(); day = today(); tab = "food"; render(); openAddFood(mealNow()); break;
    case "fab-photo": closeSheet(); if (!isPremium()){ profSec = "premium"; tab = "profile"; render(); break; } day = today(); tab = "food"; render(); openAddFood(mealNow()); sheetCtx.t = "scan"; drawFood(); document.querySelectorAll("#ftabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.t==="scan")); break;
    case "fab-weight": { closeSheet(); tab = "progress"; render(); setTimeout(() => { const i = $("bwIn"); if (i){ i.scrollIntoView({block:"center"}); i.focus(); } }, 80); break; }
    case "fab-ex": closeSheet(); profSec = "conn"; tab = "profile"; render(); scrollTo(0,0); break;
    case "fab-sport": closeSheet(); if (trk) trkShow(); else openSports(); break;
    case "sport-pick": closeSheet(); trkStart(el.dataset.k); break;
    case "sport-manual": openSportManual(el.dataset.k); break;
    case "sport-manual-save": saveSportManual(); break;
    case "trk-go": trkGo(); break;
    case "trk-pause": trkPause(); break;
    case "trk-resume": trkResume(); break;
    case "trk-finish": trkPause(); trkFinish(); break;
    case "trk-cancel": trkEnd(); break;
    case "trk-min": trkHide(); render(); break;
    case "trk-save": trkSave(); break;
    case "trk-discard": if (el.dataset.sure){ trkEnd(); closeSheet(); } else { el.dataset.sure = 1; el.textContent = "Toca otra vez para borrarla"; } break;
    case "trk-back": closeSheet(); trkShow(); break;
    case "sport-open": openSport(el.dataset.id); break;
    case "sport-del": if (el.dataset.sure){ put("sports", {list:S.sports.filter(a=>a.id!==el.dataset.id)}).then(() => { closeSheet(); render(); }); } else { el.dataset.sure = 1; el.textContent = "Toca otra vez para borrarla"; } break;
    case "ex-sport": exSport = el.dataset.k === "gym" ? "gym" : "run"; try { localStorage.setItem("bh-sport", exSport); } catch {} if (exSport === "run") spEnter(); closeSheet(); tab = "train"; render(); scrollTo(0,0); break;
    case "ex-back": exSport = null; render(); scrollTo(0,0); break;
    case "gym-plan": openGymPlan(); break;
    case "gym-plan-make": el.disabled = true; makeGymRoutines(); break;
    case "gym-tiers": openTiers(); break;
    case "fab-gym": closeSheet(); tab = "train"; if (!S.active) exSport = "gym"; render(); scrollTo(0,0); break;
    case "gym-sug": { const e = S.active?.exercises[+el.dataset.ei]; if (!e) break; const g = suggest(e.name, prevFor(e.name), e.reps); if (!g) break;
      e.sets.forEach(st => { if (st.done) return; if (st.t!=="w"){ if (st.kg==="" && g.kg) st.kg = String(g.kg); if (st.reps==="") st.reps = String(g.reps); } }); saveActive(); render(); break; }
    case "fab-plan": closeSheet(); tab = "nutri"; nutriSub = "ia"; render(); scrollTo(0,0); break;
    case "coach-go": coachRun(); break;
    case "coach-again": coachRun(true); break;
    case "coach-del": if (el.dataset.sure){ del("aiplan").then(() => { S.aiplan = null; render(); scrollTo(0,0); }); } else { el.dataset.sure = 1; el.textContent = "Toca otra vez para borrar"; el.classList.add("danger"); } break;
    case "mealplan-del": if (el.dataset.sure){ Promise.all([put("plan", {days:{}}), del("plandates")]).then(() => { S.plan = {}; S.planDates = null; render(); }); } else { el.dataset.sure = 1; el.textContent = "Toca otra vez para borrar"; el.classList.add("danger"); } break;
    case "gym-plan-del": if (el.dataset.sure){ { const ids = S.settings.gym?.ids || []; put("routines", {list:S.routines.filter(r=>!ids.includes(r.id))}).then(() => { const st = {...S.settings}; delete st.gym; return put("settings", st); }).then(() => { closeSheet(); render(); }); } } else { el.dataset.sure = 1; el.textContent = "Toca otra vez para borrar"; el.classList.add("danger"); } break;
    case "study-menu": el.disabled = true; applyMenu(); break;
    case "coach-swap": coachSwap(+el.dataset.d, el.dataset.m); break;
    case "coach-new": coach.step = "form"; coach.err = ""; render(); scrollTo(0,0); break;
    case "coach-back": coach.step = null; coach.err = ""; render(); break;
    case "coach-day": coach.day = +el.dataset.d; render(); break;
    case "coach-apply": el.disabled = true; coachApply(); break;
    case "nutri-range": nutriRange = el.dataset.k; render(); break;
    case "nutri-detail": if (!isPremium()){ openSheet("Premium", premLock("Alimentos más ricos en cada nutriente", "Toca cualquier nutriente y descubre qué alimentos te lo están aportando: las calorías, el azúcar, la sal, la proteína…")); break; } openNutriDetail(el.dataset.k); break;
    case "fast-start": fastStart(); break;
    case "fast-stop": fastStop(); break;
    case "fast-plan": S.fast = {...(S.fast||{log:[]}), plan:+el.dataset.h}; if (S.fast.active) S.fast.active.hours = +el.dataset.h; put("fast", S.fast); openFast(); break;
    case "fast-open": closeSheet(); openFast(); break;
    case "week-report": closeSheet(); openReport(); break;
    case "add-food": openAddFood(el.dataset.meal); break;
    case "plan-edit": openPlanEditor(+el.dataset.d || wdayOf(day)); break;
    case "plan-day": openPlanEditor(+el.dataset.d); break;
    case "plan-pick": openPlanPicker(c.n, el.dataset.m); break;
    case "plan-back": openPlanEditor(c.n); break;
    case "plan-pick-food": { const x = c.list[+el.dataset.i]; planAddFood(c.n, c.m, x, x.servings?.[0]?.g || 100); break; }
    case "plan-create": { const name = $("ppN").value.trim(), k = parseNum($("ppK").value), msg = $("ppMsg");
      if (!name || !(k>0)){ msg.textContent = "Pon al menos el nombre y las kcal por 100 g."; msg.hidden = false; break; }
      const x = {name, kcal:k, p:parseNum($("ppP").value), c:parseNum($("ppC").value), f:parseNum($("ppF").value), servings:[]};
      put("foods", {list:[...S.foods.filter(y=>y.name!==name), x]}); planAddFood(c.n, c.m, x, parseNum($("ppG").value) || 100); break; }
    case "plan-del": S.plan[c.n][el.dataset.m].splice(+el.dataset.i, 1); savePlan(); openPlanEditor(c.n); break;
    case "plan-copy": $("planCopy").innerHTML = `<div class="card stack"><b>Copiar el ${WDAYS[c.n-1].toLowerCase()} a:</b><div class="chips" style="flex-wrap:wrap">${WDAYS.map((w,i)=>i+1===c.n?"":`<label class="chip"><input type="checkbox" data-cp="${i+1}" style="width:auto;margin-right:4px">${w}</label>`).join("")}</div>
      <p class="note">Se sustituye lo que hubiera planificado esos días.</p><button class="btn" data-act="plan-copy-yes">Copiar</button></div>`; break;
    case "plan-copy-yes": { const src = JSON.stringify(planDay(c.n)); document.querySelectorAll("[data-cp]:checked").forEach(cb => { S.plan[cb.dataset.cp] = JSON.parse(src); }); savePlan(); openPlanEditor(c.n); break; }
    case "plan-opt": planDraft[day+"|"+el.dataset.m+"|opt"] = el.dataset.o; render(); break;
    case "plan30-off": el.parentElement.innerHTML = `¿Quitar el plan mensual? Lo ya apuntado se queda. <button class="link" data-act="plan30-off-yes">Quitar</button>`; break;
    case "plan30-off-yes": S.planDates = null; del("plandates"); render(); break;
    case "plan-undo": S.diary[day] = (S.diary[day]||[]).filter(e => e.id !== el.dataset.id); putDay(day); render(); break;
    case "plan-one": { const m = el.dataset.m, i = +el.dataset.i, f = curPlan(day)[m]?.[i]; if (f){ logPlan(m, [[f,i]]); putDay(day); render(); if (!MEALS.some(mm => planPending(mm).length)) confetti(); } break; }
    case "plan-add": logPlan(el.dataset.m, planPending(el.dataset.m)); putDay(day); render(); break;
    case "plan-add-all": MEALS.forEach(m => logPlan(m, planPending(m))); putDay(day); render(); confetti(); break;
    case "copy-yesterday": { const m = el.dataset.meal; const list = (S.diary[addDays(day,-1)]||[]).filter(x=>x.meal===m).map(({id,ex,...x})=>x); addEntries(m, list); break; }
    case "edit-entry": openEditEntry(el.dataset.id); break;
    case "prem-use": { day = today(); tab = "food"; render(); openAddFood(mealNow()); sheetCtx.t = "scan"; drawFood();
      document.querySelectorAll("#ftabs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.t==="scan"));
      $("scanPhoto")?.click(); break; }
    case "ftab": stopScan(); c.t = el.dataset.t; c.food = null; drawFood(); break;
    case "scan-lookup": { const v = ($("scanCode").value||"").replace(/\D/g,""); if (v.length >= 8) lookupBarcode(v); else $("scanMsg").textContent = "El código tiene que tener al menos 8 números."; break; }
    case "pick-food": c.food = c.list[+el.dataset.i]; c.qty = null; c.unit = null; drawFoodDetail(); break;
    case "food-back": c.food = null; drawFood(); break;
    case "food-add": { const v = foodCalc(); if (!(v.g>0)) break; const x = c.food;
      const entry = {name:x.name, qty:v.qty, unit:v.unit, g:v.g, per:{kcal:x.kcal,p:x.p,c:x.c,f:x.f, ...(x.m?{m:x.m}:{})}, servings:x.servings||[], kcal:v.kcal, p:v.p, c:v.c, f:v.f};
      if (c.editId){ const L = S.diary[day]; const i = L.findIndex(z=>z.id===c.editId); if (i>=0) L[i] = {...L[i], ...entry}; putDay(day); closeSheet(); render(); }
      else { addEntries(c.meal, [entry]); closeSheet(); } break; }
    case "quick-add": { const k = parseNum($("qK").value); if (!(k>0)){ const m = $("qMsg"); m.textContent = "Escribe las calorías."; m.hidden = false; break; }
      addEntries(c.meal, [{name:$("qName").value.trim()||"Añadido rápido", kcal:k, p:parseNum($("qP").value), c:parseNum($("qC").value), f:parseNum($("qF").value)}]); closeSheet(); break; }
    case "create-food": { const name = $("cName").value.trim(), k = parseNum($("cK").value);
      if (!name || !(k>0)){ const m = $("cMsg"); m.textContent = "Pon al menos el nombre y las kcal por 100 g."; m.hidden = false; break; }
      const sg = parseNum($("cSg").value); const f = {name, kcal:k, p:parseNum($("cP").value), c:parseNum($("cC").value), f:parseNum($("cF").value), servings: sg>0 ? [{n:$("cSn").value.trim()||"ración", g:sg}] : []};
      put("foods", {list:[...S.foods.filter(x=>x.name!==name), f]}); c.t = "search"; c.food = f; c.qty = null; c.unit = null; drawFood(); break; }
    case "ai-run": runAI(); break;
    case "ai-add": addEntries(c.meal, (c.ai||[]).filter(i => i.on && i.g > 0).map(i => ({name:i.name, qty:i.g, unit:"g", g:i.g, per:i.per, servings:[], ...nutr(i, i.g), src:"foto con IA"}))); closeSheet(); confetti(); break;
    case "entry-save": { const L = S.diary[day], i = L.findIndex(z=>z.id===c.editId); if (i>=0) L[i] = {...L[i], name:$("eN").value.trim()||L[i].name, kcal:parseNum($("eK").value), p:parseNum($("eP").value), c:parseNum($("eC").value), f:parseNum($("eF").value)};
      putDay(day); closeSheet(); render(); break; }
    case "entry-del": S.diary[day] = (S.diary[day]||[]).filter(z=>z.id!==c.editId); putDay(day); closeSheet(); render(); break;
    /* progreso */
    case "metric": metric = el.dataset.m; render(); break;
    /* perfil */
    case "imp-confirm": runImport(); break;
    case "imp-cancel": importState = null; render(); break;
    case "export-json": exportJSON(); break;
    case "export-w": exportW(); break;
    case "export-f": exportF(); break;
    case "load-ex": loadExamples(); break;
    case "clear-ex": clearExamples(); break;
  }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.dataset.f && S.active){ const row = t.closest("[data-ei]"); const s = S.active.exercises[+row.dataset.ei].sets[+row.dataset.si]; s[t.dataset.f] = t.value; updateLiveStats(); saveActive(); }
  else if (t.id==="wTitle" && S.active){ S.active.title = t.value; saveActive(); }
  else if (t.id==="pkSearch"){ sheetCtx.filter = t.value; drawPicker(); }
  else if (t.id==="admQ"){ adm.q = t.value; drawAdmin(); }
  else if (t.id==="libSearch"){ sheetCtx.q = t.value; drawLibrary(); }
  else if (t.dataset.we){ const [ei,si,f] = t.dataset.we.split(":"); sheetCtx.w.exercises[+ei].sets[+si][f] = t.value; }
  else if (t.id==="fq"){ sheetCtx.q = t.value; drawFoodResults(); }
  else if (t.id==="fdQ"){ updateFoodDetail(); }
  else if (t.dataset.aig != null && sheetCtx?.ai){ sheetCtx.ai[+t.dataset.aig].g = parseNum(t.value); updateAI(); }
  else if (t.dataset.pl){ planDraft[t.dataset.pl] = t.value; updatePlanRow(t.dataset.pl); }
  else if (t.dataset.pe){ const [n,m,i] = t.dataset.pe.split("|"); const it = S.plan[n]?.[m]?.[+i]; if (it){ it.g = parseNum(t.value); clearTimeout(window._pe); window._pe = setTimeout(savePlan, 600); } }
  else if (t.id==="ppq"){ sheetCtx.q = t.value; drawPlanPicker(); }
  else if (["wSex","wAge","wH","wW","wAct","wGoal"].includes(t.id)){ updateWizard(); }
  else if (t.id==="hPaste"){ const v = parseWatchText(t.value); if (v){ $("hSteps").value = v.steps||""; $("hKcal").value = v.kcal||""; $("hDate").value = v.date; } }
  else if (t.id==="wPaste"){ clearTimeout(window._wp); window._wp = setTimeout(()=>handleWatchPaste(t.value), 400); }
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.id==="fdU"){ const c = sheetCtx, x = c.food, gOf = u => u==="g" ? 1 : (x.servings.find(s=>s.n===u)?.g||1);
    const grams = parseNum($("fdQ").value) * gOf(c.curUnit); c.curUnit = t.value;
    $("fdQ").value = r1(grams/gOf(t.value)) || (t.value==="g"?100:1); updateFoodDetail(); }
  else if (t.id==="progEx"){ progEx = t.value; render(); }
  else if (t.id==="exVid" && t.files?.[0]){ const prev = sheetCtx.prev; await uploadVideo(t.files[0]); if (sheetCtx) sheetCtx.prev ||= prev; }
  else if (t.dataset.aion != null && sheetCtx?.ai){ sheetCtx.ai[+t.dataset.aion].on = t.checked; t.closest(".ai-it")?.classList.toggle("off", !t.checked); updateAI(); }
  else if (t.id==="studyFile" && t.files?.[0]){ readStudy(t.files[0]); t.value = ""; }
  else if (t.id==="cUseStudy"){ const el = $("cTarget"), tt = coachTarget(coachVals()); if (el && tt) el.innerHTML = `${tt.fromStudy ? "Objetivo según tu estudio" : "Tu objetivo"}: <b>${fmt(tt.kcal)} kcal</b> · <b>${tt.p} g</b> proteína · ${tt.c} g hidratos · ${tt.f} g grasa`; }
  else if (t.id==="platePhoto" && t.files?.[0]){ platePhoto(t.files[0]); t.value = ""; }
  else if (t.id==="scanPhoto" && t.files?.[0]){ stopScan(); scanPhoto(t.files[0]); t.value = ""; }
  else if (t.id==="impH" && t.files?.[0]){ parseHealthFile(t.files[0]); }
  else if (t.id==="stAddEx"){ await put("settings", {...S.settings, addEx:t.checked}); }
  else if (t.id==="gAddEx" || t.id==="gSteps"){ await put("settings", {...S.settings, addEx:$("gAddEx").checked, stepGoal:Math.max(0,parseNum($("gSteps").value))||10000}); }
  else if (t.type==="file" && !["exVid","studyFile","platePhoto","scanPhoto","xlFile"].includes(t.id) && t.files?.[0]){ const f = t.files[0]; const text = await f.text();
    importState = t.id==="impW" ? importWorkoutsCSV(text, f.name) : t.id==="impF" ? importFoodCSV(text, f.name) : importJSON(text, f.name);
    closeSheet(); tab = "profile"; profSec = "io";
    render(); document.querySelector(".imp")?.scrollIntoView({block:"center"}); }
});
document.addEventListener("submit", async e => {
  e.preventDefault();
  if (e.target.id==="fGoals"){ const g = {kcal:parseNum($("gKcal").value)||2200, p:parseNum($("gP").value), c:parseNum($("gC").value), f:parseNum($("gF").value), days:Math.min(7,Math.max(1,parseNum($("gDays").value)||4)), rest:Math.max(0,parseNum($("gRest").value)), stepGoal:S.settings.stepGoal||10000, addEx:!!S.settings.addEx, restByEx:S.settings.restByEx||{}};
    const ok = await put("settings", {...S.settings, ...g}); const m = $("goalMsg"); if (m) m.textContent = ok ? "Objetivos guardados." : "No se pudieron guardar."; }
  if (e.target.id==="fHealth"){ const d = $("hDate").value || today(), st = r0(parseNum($("hSteps").value)), kc = r0(parseNum($("hKcal").value)); const m = $("hMsg");
    if (!(st>0) && !(kc>0)){ m.textContent = "Escribe los pasos o las calorías, o pega lo que copió el atajo."; return; }
    const ok = await mergeHealth({days:{[d]:{steps:st || S.health.days[d]?.steps || 0, kcal:kc || S.health.days[d]?.kcal || 0}}, wos:[]});
    m.textContent = ok ? `Guardado: ${fmt(st)} pasos y ${fmt(kc)} kcal activas el ${dayLabel(d).toLowerCase()}.` : "No se pudo guardar."; return; }
  if (e.target.id==="fPass"){ const v = $("newPass").value, m = $("passMsg"); if (v.length<6){ m.textContent = "Usa al menos 6 caracteres."; return; }
    const { error } = await sb.auth.updateUser({password:v}); m.textContent = error ? "No se pudo cambiar. Inténtalo otra vez." : "Contraseña cambiada."; if (!error) $("newPass").value = ""; return; }
  if (e.target.id==="fWeight"){ const kg = parseNum($("bwIn").value); if (kg>0){ await put("body", {log:{...S.body, [today()]:{kg:r1(kg)}}}); render(); } }
});
document.addEventListener("keydown", e => { if (e.key==="Escape" && !$("sheet").hidden) closeSheet(); });

function checkHash(){
  const h = location.hash; if (h==="#watch") clearHash();
  const m = h.match(/^#(strava|garmin|whoop)=(\w+)/); if (!m || !user) return; clearHash();
  const N = {strava:"Strava", garmin:"Garmin", whoop:"WHOOP"}[m[1]];
  tab = "profile"; profSec = "conn"; stravaMsg = {ok: m[1]==="strava" ? "✓ Strava conectado. Tus actividades ya están en la app." : m[1]==="whoop" ? "✓ WHOOP conectado. Tus entrenos, sus calorías y tu recuperación ya están en la app." : "✓ Garmin conectado. A partir de ahora, cada actividad que guarde tu reloj llegará sola a la app.",
    cancel:`Has cancelado la conexión con ${N}.`, scope:"Para conectar, deja marcada la casilla de ver tus actividades.", premium:`Conectar ${N} es Premium.`, error:`No se pudo conectar con ${N}. Inténtalo otra vez.`}[m[2]] || "";
  if (m[1]==="garmin" && m[2]==="ok") applyDoc("garmin", {connected:true, list:[], synced:Date.now()});
  if (m[2]==="ok") confetti(); render(); }
window.addEventListener("hashchange", checkHash);
spInit({ S, esc, fmt, fmtMin, clock, addDays, parseDay, today, iso, dayLabel, weekStart, put, del, render: () => render(), openSheet, closeSheet, $, allActs, trkStart, sportName, SPORT_ICO, actLine, kcalFor, sportKg: () => sportKg(), confetti });
init();
})();

