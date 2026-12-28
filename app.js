/* Mes révisions — quiz, cartes mémoire espacées, phrases, rédaction, planning, résultats.
   Tout est gardé sur l'appareil (localStorage). Le contenu vient de content.json. */
'use strict';

/* ------------------------------------------------------------------ outils */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PARSER = new DOMParser();
const plain = h => (PARSER.parseFromString(String(h ?? ''), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
const hash = s => { let h = 5381; for (const ch of String(s)) h = ((h << 5) + h + ch.codePointAt(0)) | 0; return (h >>> 0).toString(36); };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => window.__TODAY || ymd(new Date());
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 86400000);
const fdate = (s, opt = { weekday: 'long', day: 'numeric', month: 'long' }) => toDate(s).toLocaleDateString('fr-FR', opt);
const pct = (s, t) => t ? Math.round(100 * s / t) : 0;
const scoreClass = p => p >= 80 ? 'g' : p >= 50 ? 'm' : 'b';
const plural = (n, a, b) => `${n} ${n > 1 ? (b || a + 's') : a}`;

const MAT = {
  hg: ['Histoire-géo', '#8d5524'], geo: ['Géographie', '#5c7f2a'], ses: ['SES', '#2e7d32'], es: ['Espagnol', '#c2185b'],
  en: ['Anglais', '#1565c0'], svt: ['SVT', '#558b2f'], snt: ['SNT', '#00838f'], pc: ['Physique-chimie', '#3949ab'],
  maths: ['Maths', '#c62828'], fr: ['Français', '#283593'], lang: ['Langues', '#6d7b1a'], rappel: ['Rappel', '#6a1b9a'],
  prep: ['Préparer', '#546e7a'], code: ['Code de la route', '#d9480f']
};
const matName = m => (MAT[m] || [m])[0];
const matColor = m => (MAT[m] || [0, '#777'])[1];
const chip = m => `<span class="chip" style="--m:${matColor(m)}">${esc(matName(m))}</span>`;

const SPEAK_ICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4zM16 8.5a5 5 0 0 1 0 7l-1.4-1.4a3 3 0 0 0 0-4.2zM18.8 5.7a9 9 0 0 1 0 12.6l-1.4-1.4a7 7 0 0 0 0-9.8z"/></svg>';
const sayBtn = (text, lang = 'fr-FR', label = 'Écouter') =>
  `<button class="say" data-say="${esc(text)}" data-lang="${lang}" type="button">${SPEAK_ICO}${label}</button>`;

/* ------------------------------------------------------------------ données de l'appareil */
const KEY = 'mes-revisions-v1';
const blank = () => ({ auto: null, v: 1, reglages: { prenom: '', mail: '', taille: 1, theme: 'clair', themeChoisi: false }, quiz: {}, cartes: {}, nouv: {}, log: [], plan: {}, redac: {}, fb: {}, envoi: null, vu: null, code: { series: [] }, recomp: null, codeJour: null });
let S;
function load() {
  try {
    const x = JSON.parse(localStorage.getItem(KEY));
    if (x && x.v === 1) { const s = Object.assign(blank(), x); if (!s.reglages.themeChoisi) s.reglages.theme = 'clair'; return s; }
  } catch (e) { }
  return blank();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Impossible d’enregistrer sur cet appareil.'); } }
function logIt(entry) {
  const before = S.recomp ? starsTotal() : null;
  S.log.push(Object.assign({ at: new Date().toISOString(), d: today() }, entry)); if (S.log.length > 3000) S.log = S.log.slice(-3000); save();
  if (before != null) { const after = rewardsCheck(); if (after > before) starGain(after - before); }
}

/* ------------------------------------------------------------------ contenu */
let C = null; const SET = {};
async function loadContent() {
  const r = await fetch('content.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('content');
  C = await r.json();
  C.sets.forEach(s => { SET[s.id] = s; });
}
const upcoming = s => s.date && s.date >= today();
const getQuiz = (sid, qid) => (SET[sid] && SET[sid].quiz.find(z => z.id === qid)) || null;

/* ------------------------------------------------------------------ lecture à voix haute */
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices(); } catch (e) { } }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text, lang = 'fr-FR') {
  if (!('speechSynthesis' in window)) { toast('La lecture à voix haute n’est pas disponible ici.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(plain(String(text).replace(/<svg[\s\S]*?<\/svg>/g, ' ')).replace(/…/g, '...'));
  u.lang = lang; u.rate = 0.92;
  const v = voices.find(v => v.lang === lang) || voices.find(v => v.lang && v.lang.startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-say]'); if (b) { e.preventDefault(); speak(b.dataset.say, b.dataset.lang); } });

/* ------------------------------------------------------------------ petits messages */
let toastT;
function toast(msg, ms = 2600) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms);
}

/* ------------------------------------------------------------------ cartes mémoire espacées */
const INTERVALLES = [0, 1, 3, 7, 14, 30];  // jours avant de revoir une carte, selon sa boîte (1 à 5)
const NOUVELLES_PAR_JOUR = 10, MAX_SEANCE = 20;
function deckCards(set) {
  const out = [];
  (set.cards || []).forEach(([f, b, x]) => out.push({ id: `c:${set.id}:${hash(f)}`, set: set.id, f, b, x, lang: set.lang || 'fr-FR' }));
  set.quiz.forEach(z => {
    const cours = z.id.startsWith('q1') || set.mat === 'maths';
    z.q.forEach(q => {
      const id = `q:${set.id}:${z.id}:${hash(q.q + q.doc)}`;
      const card = { id, set: set.id, f: q.q, doc: q.doc, b: q.o.slice(0, q.n || 1).join(' · '), x: q.x, lang: 'fr-FR', quiz: true };
      if ((cours && !q.doc) || S.cartes[id]) out.push(card);
    });
  });
  return out;
}
function allCards(onlyUpcoming) {
  return C.sets.filter(s => !onlyUpcoming || upcoming(s))
    .sort((a, b) => (upcoming(b) - upcoming(a)) || (upcoming(a) ? (a.date || '').localeCompare(b.date || '') : (b.date || '').localeCompare(a.date || '')))
    .flatMap(deckCards);
}
function cardStats(cards) {
  const t = today(); let due = 0, nouv = 0, sues = 0;
  cards.forEach(c => { const st = S.cartes[c.id]; if (!st) nouv++; else { if (st.due <= t) due++; if (st.b >= 3) sues++; } });
  return { due, nouv, sues, total: cards.length };
}
const NOUV_CODE = 8;   // les cartes du code ont leur propre quota de nouvelles cartes
const isCodeCard = c => (SET[c.set] || {}).mat === 'code';
function newLeftToday(code) { return Math.max(0, (code ? NOUV_CODE : NOUVELLES_PAR_JOUR) - (S.nouv[code ? today() + '|code' : today()] || 0)); }
function buildSession(cards) {
  const t = today();
  const due = cards.filter(c => S.cartes[c.id] && S.cartes[c.id].due <= t).sort((a, b) => S.cartes[a.id].due.localeCompare(S.cartes[b.id].due));
  const fresh = cards.filter(c => !S.cartes[c.id] && !isCodeCard(c)).slice(0, newLeftToday(false));
  const freshCode = cards.filter(c => !S.cartes[c.id] && isCodeCard(c)).slice(0, newLeftToday(true));
  return due.concat(fresh, freshCode).slice(0, MAX_SEANCE);
}
function enrolError(cardId) {  // une question ratée devient une carte à revoir aujourd'hui
  const st = S.cartes[cardId];
  if (!st) S.cartes[cardId] = { b: 0, due: today(), n: 0, ok: 0, ko: 1, err: 1 };
  else { st.b = 0; st.due = today(); st.ko = (st.ko || 0) + 1; }
}
function rateCard(card, knew) {
  const t = today(); let st = S.cartes[card.id];
  if (!st) { st = S.cartes[card.id] = { b: 0, due: t, n: 0, ok: 0, ko: 0 }; const k = isCodeCard(card) ? t + '|code' : t; S.nouv[k] = (S.nouv[k] || 0) + 1; }
  st.n++; st.last = t;
  if (knew) {
    st.ok++; st.b = Math.min(5, st.b + 1);
    let due = addDays(t, INTERVALLES[st.b]);
    const set = SET[card.set];
    if (set && upcoming(set) && set.date > t) { const veille = addDays(set.date, -1); if (due > veille) due = veille > t ? veille : addDays(t, 1); }
    st.due = due;
  } else { st.ko++; st.b = 0; st.due = t; }
  save();
}

/* ------------------------------------------------------------------ minuteur façon Time Timer
   Disque rouge sur un cadran de 60 minutes. Le temps est calculé à partir de l'heure de fin :
   il reste juste même si l'écran s'éteint ou si on change d'appli. Son doux + vibration à la fin. */
const PAUSE_MIN = 5, DUREES = [15, 20, 25];
const workMin = () => DUREES.includes(S.reglages.minuteur) ? S.reglages.minuteur : 25;
function T() {   // état du minuteur, gardé sur l'appareil
  if (!S.timer || !S.timer.mode) S.timer = { mode: 'travail', run: false, end: 0, left: workMin() * 60, total: workMin() * 60 };
  return S.timer;
}
function tLeft() { const x = T(); return x.run ? Math.max(0, Math.ceil((x.end - Date.now()) / 1000)) : x.left; }
let tLoop = null, tAudio = null, tWake = null, tMsg = '';
function tSound(kind) {
  try {
    if (!tAudio) return;
    tAudio.resume && tAudio.resume();
    const notes = kind === 'travail' ? [659.3, 784, 987.8] : [784, 659.3];
    notes.forEach((f, i) => {
      const t0 = tAudio.currentTime + i * 0.45, o = tAudio.createOscillator(), g = tAudio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
      o.connect(g).connect(tAudio.destination); o.start(t0); o.stop(t0 + 1.25);
    });
  } catch (e) { }
  try { navigator.vibrate && navigator.vibrate([400, 200, 400, 200, 400]); } catch (e) { }
}
async function tWakeOn() { try { if (!tWake && 'wakeLock' in navigator && document.visibilityState === 'visible') { tWake = await navigator.wakeLock.request('screen'); tWake.addEventListener('release', () => { tWake = null; }); } } catch (e) { tWake = null; } }
function tWakeOff() { try { tWake && tWake.release(); } catch (e) { } tWake = null; }
function tCheck() {   // passe de la séance à la pause, puis de la pause à l'arrêt
  const x = T(); if (!x.run || Date.now() < x.end) return false;
  if (x.mode === 'travail') {
    logIt({ k: 'pomo', min: workMin() });
    const pauseEnd = x.end + PAUSE_MIN * 60000;
    if (Date.now() < pauseEnd) {
      Object.assign(x, { mode: 'pause', run: true, end: pauseEnd, total: PAUSE_MIN * 60 });
      tMsg = `Bravo ! ${workMin()} minutes de travail. Pause de ${PAUSE_MIN} minutes : lève-toi, bois de l’eau.`;
      tSound('travail'); (document.querySelector('[data-tbox]') || toast(tMsg, 6000)); save(); return true;
    }
  }
  Object.assign(x, { mode: 'travail', run: false, end: 0, left: workMin() * 60, total: workMin() * 60 });
  tMsg = 'La pause est finie. Tu peux lancer une nouvelle séance.';
  tSound('pause'); (document.querySelector('[data-tbox]') || toast(tMsg, 6000)); tWakeOff(); stopTLoop(); save(); return true;
}
function startTLoop() { if (!tLoop) tLoop = setInterval(() => { if (tCheck()) tRefresh(); else tPaint(); }, 500); }
function stopTLoop() { clearInterval(tLoop); tLoop = null; }
function timerToggle() {
  const x = T();
  try { if (!tAudio) { const A = window.AudioContext || window.webkitAudioContext; if (A) tAudio = new A(); } tAudio && tAudio.resume && tAudio.resume(); } catch (e) { }
  if (x.run) { x.left = tLeft(); x.run = false; tWakeOff(); stopTLoop(); }
  else { x.end = Date.now() + x.left * 1000; x.run = true; tMsg = ''; tWakeOn(); startTLoop(); }
  save(); tRefresh();
}
function timerReset() { S.timer = null; T(); tMsg = ''; tWakeOff(); stopTLoop(); save(); tRefresh(); }
function timerSetDur(m) { const x = T(); if (x.run || x.mode !== 'travail') return; S.reglages.minuteur = m; Object.assign(x, { left: m * 60, total: m * 60 }); save(); tRefresh(); }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || !S || !S.timer) return;
  if (tCheck()) tRefresh(); else tPaint();
  if (T().run) { tWakeOn(); startTLoop(); }
});
/* le cadran : 0 en haut, les minutes vont dans le sens inverse des aiguilles, comme sur le vrai Time Timer */
function tPt(r, deg) { const a = deg * Math.PI / 180; return [50 - r * Math.sin(a), 50 - r * Math.cos(a)]; }
function tSector(sec) {
  const deg = Math.min(360, sec / 10);   // 60 minutes = 360 degrés
  if (deg <= 0.05) return '';
  if (deg >= 359.95) return 'M50 16A34 34 0 1 0 50 84A34 34 0 1 0 50 16Z';
  const [x, y] = tPt(34, deg);
  return `M50 50L50 16A34 34 0 ${deg > 180 ? 1 : 0} 0 ${x.toFixed(2)} ${y.toFixed(2)}Z`;
}
function tFace() {
  let s = '<circle cx="50" cy="50" r="48" class="tt-face"/>';
  for (let m = 0; m < 60; m++) {
    const big = m % 5 === 0, [x1, y1] = tPt(35.5, m * 6), [x2, y2] = tPt(big ? 39.5 : 37.6, m * 6);
    s += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" class="${big ? 'tt-tick big' : 'tt-tick'}"/>`;
  }
  return s;
}
function tLabels() {
  let s = '';
  for (let m = 0; m < 60; m += 5) { const [x, y] = tPt(43.6, m * 6); s += `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" class="tt-num">${m}</text>`; }
  return s;
}
const tFmt = s => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
function tAria(s) { const m = Math.ceil(s / 60); return `${T().mode === 'travail' ? 'Séance de travail' : 'Pause'} : il reste ${m} minute${m > 1 ? 's' : ''}`; }
function timerHTML(big) {
  const x = T(), left = tLeft(), work = x.mode === 'travail';
  const title = work ? `Séance de travail · ${workMin()} min` : `Pause · ${PAUSE_MIN} min`;
  const durs = DUREES.map(m => `<button data-tdur="${m}" class="${workMin() === m ? 'on' : ''}" ${x.run || !work ? 'disabled' : ''}>${m} min</button>`).join('');
  return `<div class="tt ${big ? 'tt-big' : ''} ${work ? '' : 'tt-pause'}">
    <div class="tt-head"><h2 style="margin:0" data-tlab>${title}</h2>${big ? '' : '<a class="btn ghost small" href="#/minuteur">Grand écran</a>'}</div>
    <svg class="tt-dial" viewBox="0 0 100 100" role="img" aria-label="${esc(tAria(left))}" data-tdial>
      ${tFace()}<path d="${tSector(left)}" class="tt-red" data-tsec/>${tLabels()}<circle cx="50" cy="50" r="5.5" class="tt-knob"/></svg>
    <div class="tt-digits" data-tdig aria-hidden="true">${tFmt(left)}</div>
    ${tMsg ? `<p class="tt-msg" role="status">${esc(tMsg)}</p>` : ''}
    <div class="tools tt-tools"><button class="btn" data-tgo>${x.run ? 'Pause' : (left < x.total ? 'Reprendre' : 'Démarrer')}</button><button class="btn ghost" data-treset>Recommencer</button></div>
    <div class="seg tt-durs" aria-label="Durée de la séance">${durs}</div>
    <p class="muted small tt-help">${work ? `${workMin()} minutes de travail, puis ${PAUSE_MIN} minutes de pause. Un son et une vibration t’avertissent.` : 'Lève-toi, bouge, bois de l’eau. La pause s’arrête toute seule.'}</p>
  </div>`;
}
function tBind(root) {
  $$('[data-tgo]', root).forEach(b => b.onclick = timerToggle);
  $$('[data-treset]', root).forEach(b => b.onclick = timerReset);
  $$('[data-tdur]', root).forEach(b => b.onclick = () => timerSetDur(+b.dataset.tdur));
}
function tPaint() {
  const left = tLeft();
  $$('[data-tsec]').forEach(e => e.setAttribute('d', tSector(left)));
  $$('[data-tdig]').forEach(e => e.textContent = tFmt(left));
  $$('[data-tdial]').forEach(e => e.setAttribute('aria-label', tAria(left)));
}
function tRefresh() { $$('[data-tbox]').forEach(box => { box.innerHTML = timerHTML(box.dataset.tbox === 'big'); tBind(box); }); }
function timerBox(big) { return `<div class="card" data-tbox="${big ? 'big' : 'small'}">${timerHTML(big)}</div>`; }
function viewTimer() {
  app().innerHTML = `<a class="back" href="#/">← Accueil</a>${timerBox(true)}`;
  tBind(app()); if (T().run) startTLoop();
}

/* ------------------------------------------------------------------ navigation */
const app = () => $('#app');
let current = null;   // activité en cours (quiz, cartes, phrases)
function go(h) { location.hash = h; }
window.addEventListener('hashchange', () => { stopMic(); current = null; render(); window.scrollTo(0, 0); });
function setTab(t) { $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === t)); }
function render() {
  if (!C) return;
  const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent);
  const [p, a, b] = parts;
  try { speechSynthesis.cancel(); } catch (e) { }
  updateStarsTop();
  if (!p) { setTab('home'); return viewHome(); }
  if (p === 'quiz' && a && b) { setTab('quiz'); return viewQuiz(a, b); }
  if (p === 'quiz') { setTab('quiz'); return viewSets(); }
  if (p === 'serie' && a) { setTab('quiz'); return viewSet(a); }
  if (p === 'cartes' && a) { setTab('cartes'); return viewCards(a); }
  if (p === 'cartes') { setTab('cartes'); return viewDecks(); }
  if (p === 'phrases' && a) { setTab('quiz'); return viewPhrases(a); }
  if (p === 'redac' && a) { setTab('quiz'); return viewRedac(a); }
  if (p === 'fiches') { setTab('fiches'); return viewFiches(); }
  if (p === 'fiche' && a) { setTab('fiches'); return viewFiche(a, b === 'feuille'); }
  if (p === 'planning') { setTab('planning'); return viewPlanning(); }
  if (p === 'resultats') { setTab('resultats'); return viewResults(); }
  if (p === 'reglages') { setTab(''); return viewSettings(); }
  if (p === 'minuteur') { setTab('home'); return viewTimer(); }
  if (p === 'code') { setTab('quiz'); return viewCode(); }
  if (p === 'etoiles') { setTab(''); return viewStars(); }
  go('#/');
}
function actionLink(a) {
  if (!a) return '';
  if (a.k === 'quiz') return `<a class="btn light" href="#/quiz/${a.set}/${a.quiz}">Ouvrir le quiz</a>`;
  if (a.k === 'cartes') return `<a class="btn light" href="#/cartes/${a.set}">Mes cartes</a>`;
  if (a.k === 'redac') return `<a class="btn light" href="#/redac/${a.set}">Rédiger pas à pas</a>`;
  if (a.k === 'code') return `<a class="btn light" href="#/code">Mes séries de code</a>`;
  if (a.k === 'fiche') return `<a class="btn light" href="#/fiche/${a.set}">Ma fiche</a><a class="btn light" href="#/fiche/${a.set}/feuille">Feuille blanche</a>`;
  return '';
}

/* ------------------------------------------------------------------ accueil */
function nextEval() { return (C.evals || []).filter(e => e.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0]; }
function planDay(d) { return (C.plan || []).find(x => x.date === d); }
function streak() {
  const days = new Set(S.log.map(l => l.d)); let n = 0, d = today();
  if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function blocHTML(day, b, i) {
  const k = `${day.date}|${i}`, done = !!S.plan[k];
  return `<div class="bloc${done ? ' done' : ''}">
    <input type="checkbox" class="check" data-plan="${k}" ${done ? 'checked' : ''} aria-label="Fait : ${esc(b.t)}">
    <div><div class="info">${chip(b.mat)}${b.h ? `<span class="when">${esc(b.h)}</span>` : ''}${b.bonus ? '<span class="chip grey">bonus</span>' : ''}</div>
    <div class="tt">${esc(b.t)}</div><div>${esc(b.d)}</div>${b.a ? `<div class="tools">${actionLink(b.a)}</div>` : ''}</div></div>`;
}
function bindPlanChecks(root) {
  $$('[data-plan]', root).forEach(cb => cb.addEventListener('change', () => {
    const k = cb.dataset.plan;
    if (cb.checked) { S.plan[k] = new Date().toISOString(); logIt({ k: 'plan', key: k }); } else { delete S.plan[k]; save(); }
    cb.closest('.bloc').classList.toggle('done', cb.checked);
  }));
}
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!location.hash || location.hash === '#/') render(); });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

function viewHome() {
  const t = today(), ev = nextEval(), day = planDay(t), st = cardStats(allCards(false));
  const sessionN = buildSession(allCards(false)).length;
  const prenom = S.reglages.prenom ? ' ' + esc(S.reglages.prenom) : '';
  let h = `<div class="hello"><h1>Bonjour${prenom} !</h1><div class="muted">${esc(fdate(t))}</div></div>`;
  if (C.version !== S.vu) h += `<div class="banner spread"><span><b>Nouveau :</b> du contenu a été ajouté (${esc(C.maj)}).</span><a class="btn" href="#/quiz" data-seen>Voir</a></div>`;
  if (installEvt && !standalone()) h += `<div class="banner spread"><span>Installe l’appli pour l’ouvrir d’un seul geste.</span><button class="btn" id="install">Installer</button></div>`;
  h += starsCard();
  if (ev) {
    const n = daysBetween(t, ev.date);
    h += `<div class="card"><div class="countdown"><div class="days"><b>${n}</b>${n > 1 ? 'jours' : 'jour'}</div>
      <div><div class="muted small">Prochaine évaluation</div><h2 style="margin:.1em 0">${esc(ev.t)}</h2>
      <div class="muted">${esc(fdate(ev.date))}${ev.h ? ', ' + esc(ev.h) : ''}</div></div></div>
      ${ev.set ? `<div class="tools"><a class="btn" href="#/fiche/${ev.set}">Ma fiche</a><a class="btn ghost" href="#/serie/${ev.set}">Quiz et activités</a></div>` : ''}</div>`;
  }
  const cb = codeBloc(t);
  h += `<div class="card"><h2>Aujourd’hui</h2>`;
  if (!day) h += cb ? blocHTML({ date: t }, cb, 'code') : `<p class="muted">Rien de prévu dans le planning aujourd’hui.</p>`;
  else if (day.pause || !day.blocs.length) h += `<p><b>Pause !</b> ${esc(day.note || 'Profite de ta journée.')}</p><p class="muted small">Si tu en as envie : quelques cartes mémoire, pas plus.</p>`;
  else {
    if (day.deco) h += `<div class="pouce"><b>D’abord une pause en rentrant : ${esc(day.deco)}.</b> Goûter, bouger, souffler. Ensuite on s’y met.</div>`;
    if (day.code) h += `<p class="muted small">Code de la route : ${esc(day.code)}</p>`;
    if (day.ev) h += `<p><b>${esc(day.ev)}</b></p>`;
    h += day.blocs.map((b, i) => blocHTML(day, b, i)).join('');
    if (cb) h += blocHTML(day, cb, 'code');
    if (day.note) h += `<p class="muted small">${esc(day.note)}</p>`;
  }
  h += `</div>`;
  h += `<div class="card"><div class="spread"><div><h2 style="margin:0">Cartes du jour</h2>
      <div class="muted">${st.due ? plural(st.due, 'carte') + ' à revoir' : 'Aucune carte à revoir'}${newLeftToday() && st.nouv ? ` · ${Math.min(newLeftToday(), st.nouv)} nouvelles` : ''}</div></div>
      <a class="btn${sessionN ? '' : ' ghost'}" href="#/cartes/jour">${sessionN ? 'Commencer' : 'Voir'}</a></div></div>`;
  h += timerBox(false);
  h += codeHomeCard();
  const sk = streak();
  if (sk > 1) h += `<p class="muted" style="text-align:center">🔥 ${sk} jours de suite. Continue comme ça !</p>`;
  app().innerHTML = h;
  bindPlanChecks(app());
  tBind(app()); if (T().run) startTLoop();
  const seen = $('[data-seen]'); if (seen) seen.addEventListener('click', () => { S.vu = C.version; save(); });
  const ins = $('#install'); if (ins) ins.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); };
}

/* ------------------------------------------------------------------ séries de quiz */
function bestOf(sid, qid) { const r = S.quiz[`${sid}/${qid}`]; return r ? r.best : null; }
function scoreBadge(sid, z) {
  const b = bestOf(sid, z.id);
  if (b == null) return `<span class="score n">à faire</span>`;
  const p = pct(b, z.q.length); return `<span class="score ${scoreClass(p)}">${b}/${z.q.length}</span>`;
}
function setCard(s, open) {
  const st = cardStats(deckCards(s));
  return `<div class="card set" style="--m:${matColor(s.mat)}">
    <div class="spread"><div>${chip(s.mat)}</div><span class="muted small">${esc(s.quand || '')}</span></div>
    <h3 style="margin:.4em 0"><a href="#/serie/${s.id}" style="color:inherit;text-decoration:none">${esc(s.t)}</a></h3>
    ${open ? s.quiz.map(z => `<div class="qrow"><div><div class="qt">${esc(z.t)}</div><div class="muted small">${z.q.length} questions</div></div>
      <div class="row">${scoreBadge(s.id, z)}<a class="btn light" href="#/quiz/${s.id}/${z.id}" aria-label="Commencer ${esc(z.t)}">Faire</a></div></div>`).join('') : ''}
    <div class="tools">${s.fiche ? `<a class="btn light" href="#/fiche/${s.id}">Fiche</a>` : ''}${open ? '' : `<a class="btn light" href="#/serie/${s.id}">${plural(s.quiz.length, 'quiz', 'quiz')}</a>`}
      <a class="btn light" href="#/cartes/${s.id}">Cartes${st.due ? ` <span class="badge">${st.due}</span>` : ''}</a>
      ${s.phrases ? `<a class="btn light" href="#/phrases/${s.id}">Phrases</a>` : ''}
      ${s.redac ? `<a class="btn light" href="#/redac/${s.id}">Rédaction</a>` : ''}
      ${(s.fichiers || []).map((f, i) => `<button class="btn light" data-file="${s.id}|${i}">${esc(f.t)}</button>`).join('')}</div></div>`;
}
function bindFiles(root) {
  $$('[data-file]', root).forEach(b => b.addEventListener('click', () => {
    const [sid, i] = b.dataset.file.split('|'); const f = SET[sid].fichiers[+i];
    const o = $('#overlay');
    o.innerHTML = `<div class="obar"><button class="btn ghost" id="oclose">← Retour</button><b>${esc(f.t)}</b></div><iframe src="${esc(f.f)}" title="${esc(f.t)}"></iframe>`;
    o.hidden = false; $('#oclose').onclick = () => { o.hidden = true; o.innerHTML = ''; };
    logIt({ k: 'fichier', set: sid, f: f.t });
  }));
}
function viewSets() {
  if (C.version !== S.vu) { S.vu = C.version; save(); }
  const up = C.sets.filter(s => upcoming(s) && s.mat !== 'code').sort((a, b) => a.date.localeCompare(b.date));
  const past = C.sets.filter(s => !upcoming(s) && s.mat !== 'code');
  const byMat = {}; past.forEach(s => (byMat[s.mat] = byMat[s.mat] || []).push(s));
  let h = `<h1>Mes quiz</h1>`;
  if (SET.code) h += `<div class="card set" style="--m:${matColor('code')}"><div class="spread"><div>${chip('code')}</div><span class="muted small">${esc(SET.code.quand || '')}</span></div>
    <h3 style="margin:.4em 0"><a href="#/code" style="color:inherit;text-decoration:none">Code de la route</a></h3><div class="muted small">Niveau examen, examens blancs, panneaux, mes séries.</div>
    <div class="tools"><a class="btn" href="#/code">Ouvrir</a></div></div>`;
  h += up.length ? `<h2>Pour mes prochaines évaluations</h2>` + up.map(s => setCard(s, true)).join('') : `<p class="muted">Pas d’évaluation à venir pour l’instant.</p>`;
  h += `<h2 style="margin-top:1.2em">Pour réviser plus tard</h2><p class="muted small">Les évaluations déjà passées : utile avant un bilan ou un contrôle de fin de trimestre.</p>`;
  h += Object.keys(byMat).sort((a, b) => matName(a).localeCompare(matName(b))).map(m =>
    `<details class="fold card"><summary><span>${chip(m)} <span class="muted small">${plural(byMat[m].length, 'série')}</span></span></summary>${byMat[m].map(s => setCard(s, false)).join('')}</details>`).join('');
  app().innerHTML = h; bindFiles(app());
}
function viewSet(id) {
  const s = SET[id]; if (!s) return go('#/quiz');
  app().innerHTML = `${s.mat === 'code' ? '<a class="back" href="#/code">← Code de la route</a>' : '<a class="back" href="#/quiz">← Mes quiz</a>'}${setCard(s, true)}
    ${s.quiz.map(z => z.d ? `<div class="card soft small"><b>${esc(z.t)} :</b> ${esc(z.d)}</div>` : '').join('')}`;
  bindFiles(app());
}

/* ------------------------------------------------------------------ quiz */
function viewQuiz(sid, qid, onlyIdx) {
  const s = SET[sid], z = getQuiz(sid, qid); if (!z) return go('#/quiz');
  const order = onlyIdx || z.q.map((_, i) => i);
  current = { k: 'quiz', sid, qid, order, pos: 0, ok: 0, wrong: [], start: Date.now(), opts: null, answered: false };
  quizStep();
}
function quizStep() {
  const q0 = current, s = SET[q0.sid], z = getQuiz(q0.sid, q0.qid);
  if (q0.pos >= q0.order.length) return quizEnd();
  const q = z.q[q0.order[q0.pos]];
  const nb = q.n || 1;
  q0.opts = shuffle(q.o.map((t, i) => ({ t, good: i < nb }))); q0.answered = false; q0.picked = new Set();
  app().innerHTML = `<div class="qhead"><a class="back" href="#/serie/${s.id}" aria-label="Quitter le quiz">✕</a>
      <div class="bar" aria-hidden="true"><i style="width:${pct(q0.pos, q0.order.length)}%"></i></div><span class="muted small">${q0.pos + 1}/${q0.order.length}</span></div>
    <div class="muted small">${chip(s.mat)} ${esc(z.t)}</div>
    ${q.doc ? `<div class="doc" style="--m:${matColor(s.mat)}">${q.doc}</div>` : ''}
    <div class="qtext">${q.q}</div>
    <div class="row" style="margin:-6px 0 12px">${sayBtn(q.q + ' ' + q0.opts.map(o => o.t).join(' ; '), 'fr-FR')}${q.tag ? `<span class="tag">${esc(q.tag)}</span>` : ''}</div>
    ${nb > 1 ? `<div class="multi">Plusieurs réponses : coche les <b>${nb}</b> bonnes réponses.</div>` : ''}
    <div class="opts">${q0.opts.map((o, i) => `<button class="opt${nb > 1 ? ' pick' : ''}" data-i="${i}"${nb > 1 ? ' aria-pressed="false"' : ''}>${o.t}</button>`).join('')}</div>
    ${nb > 1 ? `<div class="next"><button class="btn wide" id="valq" disabled>Valider (0/${nb})</button></div>` : ''}
    <div id="after"></div>`;
  if (nb === 1) { $$('.opt').forEach(b => b.addEventListener('click', () => quizAnswer([+b.dataset.i]))); return; }
  $$('.opt').forEach(b => b.addEventListener('click', () => {
    if (q0.answered) return;
    const i = +b.dataset.i;
    if (q0.picked.has(i)) q0.picked.delete(i); else if (q0.picked.size < nb) q0.picked.add(i); else return toast(`Tu as déjà coché ${nb} réponses : décoche-en une.`);
    b.classList.toggle('on', q0.picked.has(i)); b.setAttribute('aria-pressed', q0.picked.has(i));
    const v = $('#valq'); v.textContent = `Valider (${q0.picked.size}/${nb})`; v.disabled = q0.picked.size !== nb;
  }));
  $('#valq').onclick = () => { $('#valq').closest('.next').remove(); quizAnswer([...q0.picked]); };
}
function quizAnswer(sel) {
  const q0 = current; if (!q0 || q0.answered) return; q0.answered = true;
  const s = SET[q0.sid], z = getQuiz(q0.sid, q0.qid), idx = q0.order[q0.pos], q = z.q[idx], nb = q.n || 1;
  const good = sel.length === nb && sel.every(j => q0.opts[j].good);
  $$('.opt').forEach((b, j) => { b.disabled = true;
    if (q0.opts[j].good) b.classList.add('ok', ...(sel.includes(j) || nb === 1 ? [] : ['missed'])); else if (sel.includes(j)) b.classList.add('ko'); });
  if (good) q0.ok++; else { q0.wrong.push(idx); enrolError(`q:${s.id}:${z.id}:${hash(q.q + q.doc)}`); save(); }
  $('#after').innerHTML = `<div class="expl ${good ? 'ok' : 'ko'}"><b>${good ? 'Bonne réponse !' : 'Pas tout à fait.'}</b>
      ${good ? '' : nb > 1 ? `<div>Les bonnes réponses : ${q.o.slice(0, nb).map(t => `<b>${t}</b>`).join(' · ')}</div>` : `<div>La bonne réponse : <b>${q.o[0]}</b></div>`}${q.x ? `<div style="margin-top:6px">${q.x}</div>` : ''}
      ${good ? '' : '<div class="small muted" style="margin-top:6px">Cette question est ajoutée à tes cartes à revoir.</div>'}</div>
    <div class="next"><button class="btn wide" id="nextq">${q0.pos + 1 < q0.order.length ? 'Question suivante' : 'Voir mon résultat'}</button></div>`;
  $('#nextq').onclick = () => { q0.pos++; quizStep(); window.scrollTo(0, 0); };
  $('#nextq').focus({ preventScroll: true });
}
function quizEnd() {
  const q0 = current, s = SET[q0.sid], z = getQuiz(q0.sid, q0.qid), n = q0.order.length, p = pct(q0.ok, n);
  const full = n === z.q.length, key = `${s.id}/${z.id}`;
  const min = Math.min(40, Math.max(1, Math.round((Date.now() - q0.start) / 60000)));
  const r = S.quiz[key] || (S.quiz[key] = { best: null, n: 0, hist: [] });
  if (full) { r.best = Math.max(r.best ?? 0, q0.ok); r.last = q0.ok; }
  r.n++; r.hist.push({ d: today(), s: q0.ok, t: n, full });
  logIt({ k: 'quiz', set: s.id, quiz: z.id, s: q0.ok, t: n, full, min, tags: q0.wrong.map(i => z.q[i].tag).filter(Boolean) });
  let msg = p >= 90 ? 'Excellent !' : p >= 70 ? 'Très bien !' : p >= 50 ? 'Bien, continue !' : 'C’est en se trompant qu’on apprend.';
  if (z.exam && full) {
    const obj = codeCfg().objectif, x = { id: Date.now(), d: today(), s: Math.round(q0.ok * 40 / n), n: 40, src: 'exapp' };
    if (!S.code) S.code = { series: [] };
    S.code.series.push(x); save();
    logIt({ k: 'code', id: x.id, s: x.s, n: 40, src: 'exapp', dd: x.d });
    msg = x.s >= obj ? `Examen réussi : ${x.s}/40 ! 🎉` : `Pas encore : il faut ${obj}/40. Continue, tu progresses !`;
  }
  const wrong = q0.wrong.slice();
  app().innerHTML = `<div class="card" style="text-align:center"><div class="muted">${chip(s.mat)} ${esc(z.t)}</div>
      <div class="big" style="margin:.4em 0">${q0.ok} / ${n}</div><h2>${msg}</h2>
      <div class="bar" style="margin:10px 0"><i style="width:${p}%"></i></div>
      ${wrong.length ? `<p>Tes ${plural(wrong.length, 'erreur')} ${wrong.length > 1 ? 'sont' : 'est'} dans tes cartes : tu les reverras demain.</p>` : '<p>Aucune erreur, bravo !</p>'}
      <div class="tools" style="justify-content:center">${wrong.length ? '<button class="btn" id="redo">Refaire mes erreurs</button>' : ''}
      <button class="btn ghost" id="again">Tout refaire</button><a class="btn ghost" href="#/serie/${s.id}">Retour</a></div></div>
    ${wrong.length ? `<div class="card"><h3>À retenir</h3><ol class="endlist">${wrong.map(i => { const q = z.q[i]; return `<li>${q.doc && q.doc.includes('class="sign"') ? q.doc : ''}<div>${q.q}</div><div>${q.o.slice(0, q.n || 1).map(t => `<b>${t}</b>`).join(' · ')}</div>${q.x ? `<div class="muted small">${q.x}</div>` : ''}</li>`; }).join('')}</ol></div>` : ''}`;
  const redo = $('#redo'); if (redo) redo.onclick = () => { viewQuiz(s.id, z.id, shuffle(wrong)); window.scrollTo(0, 0); };
  $('#again').onclick = () => { viewQuiz(s.id, z.id); window.scrollTo(0, 0); };
}

/* ------------------------------------------------------------------ cartes */
function viewDecks() {
  const all = allCards(false), st = cardStats(all), sess = buildSession(all).length;
  const box = [0, 0, 0, 0, 0, 0]; all.forEach(c => { const x = S.cartes[c.id]; if (x) box[x.b]++; });
  const mx = Math.max(1, ...box);
  let h = `<h1>Mes cartes mémoire</h1>
    <div class="card"><div class="spread"><div><h2 style="margin:0">Cartes du jour</h2><div class="muted">${plural(st.due, 'carte')} à revoir · ${Math.min(newLeftToday(), st.nouv)} nouvelles</div></div>
    <a class="btn${sess ? '' : ' ghost'}" href="#/cartes/jour">${sess ? 'Commencer' : 'Rien pour aujourd’hui'}</a></div>
    <p class="muted small" style="margin-top:10px">Une carte sue revient de plus en plus tard : le lendemain, 3 jours après, une semaine, deux semaines, un mois. Une carte ratée revient tout de suite. C’est la meilleure façon de retenir longtemps.</p>
    <div class="boxes" aria-label="Cartes par boîte">${box.slice(1).map(n => `<i style="height:${Math.round(100 * n / mx)}%" title="${n}"></i>`).join('')}</div>
    <div class="spread muted small"><span>à apprendre</span><span>bien sues</span></div></div>`;
  const sets = C.sets.slice().sort((a, b) => (upcoming(b) - upcoming(a)) || (b.date || '').localeCompare(a.date || ''));
  h += `<h2>Par matière</h2>` + sets.map(s => {
    const x = cardStats(deckCards(s));
    return `<div class="card set" style="--m:${matColor(s.mat)}"><div class="spread"><div>${chip(s.mat)}${upcoming(s) ? ' <span class="chip grey">évaluation à venir</span>' : ''}</div>
      <a class="btn light" href="#/cartes/${s.id}">${x.due ? `Revoir <span class="badge">${x.due}</span>` : 'Ouvrir'}</a></div>
      <div style="font-weight:700;margin-top:6px">${esc(s.t)}</div><div class="muted small">${x.total} cartes · ${x.sues} bien sues · ${x.nouv} jamais vues</div></div>`;
  }).join('');
  app().innerHTML = h;
}
function viewCards(deck) {
  let cards, title;
  if (deck === 'jour') { cards = allCards(false); title = 'Cartes du jour'; }
  else { const s = SET[deck]; if (!s) return go('#/cartes'); cards = deckCards(s); title = s.t; }
  let queue = buildSession(cards), mode = 'session';
  if (!queue.length) {
    const st = cardStats(cards);
    app().innerHTML = `<a class="back" href="#/cartes">← Mes cartes</a><div class="card" style="text-align:center"><h2>${esc(title)}</h2>
      <p>Rien à revoir aujourd’hui${st.nouv ? ' (tu as déjà vu tes nouvelles cartes du jour)' : ''}. Bravo !</p>
      <p class="muted small">Tu veux quand même t’entraîner ? Les cartes reviennent quand même à leur date.</p>
      <button class="btn" id="free">M’entraîner librement (10 cartes)</button></div>`;
    $('#free').onclick = () => { current = { k: 'cartes', deck, title, queue: shuffle(cards).slice(0, 10), pos: 0, known: 0, seen: 0, again: {}, free: true, start: Date.now() }; cardStep(); };
    return;
  }
  current = { k: 'cartes', deck, title, queue, pos: 0, known: 0, seen: 0, again: {}, free: false, start: Date.now() };
  cardStep();
}
function cardStep(flipped) {
  const c0 = current;
  if (c0.pos >= c0.queue.length) return cardsEnd();
  const c = c0.queue[c0.pos], s = SET[c.set];
  app().innerHTML = `<div class="qhead"><a class="back" href="#/cartes" aria-label="Arrêter">✕</a>
      <div class="bar"><i style="width:${pct(c0.pos, c0.queue.length)}%"></i></div><span class="muted small">${c0.pos + 1}/${c0.queue.length}</span></div>
    <div class="muted small">${chip(s.mat)} ${esc(c0.title)}${S.cartes[c.id] && S.cartes[c.id].err ? ' <span class="chip grey">erreur de quiz</span>' : ''}</div>
    <div class="flash">${c.doc ? `<div class="doc" style="--m:${matColor(s.mat)}">${c.doc}</div>` : ''}
      <div class="front">${c.f}</div>${sayBtn(c.f, c.lang)}
      ${flipped ? `<div class="backside"><div><b>${c.b}</b></div>${c.x ? `<div class="cx">${c.x}</div>` : ''}<div style="margin-top:8px">${sayBtn(c.b, 'fr-FR')}</div></div>` : ''}</div>
    ${flipped ? `<p class="muted small" style="text-align:center">Sois honnête : c’est pour toi !</p><div class="answer2"><button class="btn kob" id="no">Je ne savais pas</button><button class="btn okb" id="yes">Je savais</button></div>`
      : `<p class="muted small" style="text-align:center">Dis la réponse dans ta tête ou à voix haute, puis retourne la carte.</p><button class="btn wide" id="flip">Retourner la carte</button>`}`;
  if (!flipped) { $('#flip').onclick = () => cardStep(true); $('#flip').focus({ preventScroll: true }); return; }
  const rate = knew => {
    c0.seen++;
    if (!c0.free) rateCard(c, knew);
    if (knew) c0.known++;
    else if ((c0.again[c.id] || 0) < 2) { c0.again[c.id] = (c0.again[c.id] || 0) + 1; c0.queue.push(c); }
    c0.pos++; cardStep(false);
  };
  $('#yes').onclick = () => rate(true); $('#no').onclick = () => rate(false);
}
function cardsEnd() {
  const c0 = current, min = Math.min(40, Math.max(1, Math.round((Date.now() - c0.start) / 60000)));
  logIt({ k: 'cartes', deck: c0.deck, n: c0.seen, ok: c0.known, min, free: c0.free });
  app().innerHTML = `<div class="card" style="text-align:center"><h2>Séance terminée !</h2><div class="big">${c0.known} / ${c0.seen}</div>
    <p>cartes sues du premier coup ou après une reprise.</p><p class="muted small">Les cartes ratées reviendront bientôt : c’est normal, c’est comme ça qu’on retient.</p>
    <div class="tools" style="justify-content:center"><a class="btn" href="#/">Accueil</a><a class="btn ghost" href="#/cartes">Mes cartes</a></div></div>`;
}

/* ------------------------------------------------------------------ construis ta phrase */
function viewPhrases(sid, idx = 0) {
  const s = SET[sid]; if (!s || !s.phrases) return go('#/quiz');
  if (idx >= s.phrases.length) {
    logIt({ k: 'phrases', set: sid, n: s.phrases.length, min: Math.min(40, Math.max(1, Math.round((Date.now() - (current && current.start || Date.now())) / 60000))) });
    app().innerHTML = `<div class="card" style="text-align:center"><h2>Toutes les phrases sont faites !</h2><p>Relis-les à voix haute une dernière fois : elles te serviront le jour J.</p>
      <div class="tools" style="justify-content:center"><button class="btn" id="re">Recommencer</button><a class="btn ghost" href="#/serie/${sid}">Retour</a></div></div>`;
    $('#re').onclick = () => viewPhrases(sid, 0); return;
  }
  const [chunks, hint] = s.phrases[idx];
  const st = { built: [], pool: shuffle(chunks.map((t, i) => ({ t, i }))), tries: 0 };
  if (!current || current.k !== 'phrases') current = { k: 'phrases', start: Date.now() };
  const lang = s.lang || 'fr-FR';
  const draw = (ok, bad) => {
    app().innerHTML = `<div class="qhead"><a class="back" href="#/serie/${sid}" aria-label="Quitter">✕</a><div class="bar"><i style="width:${pct(idx, s.phrases.length)}%"></i></div>
      <span class="muted small">${idx + 1}/${s.phrases.length}</span></div>
      <div class="muted small">${chip(s.mat)} Construis ta phrase</div>
      <p class="qtext">${esc(hint)}</p><p class="muted small">Touche les morceaux dans le bon ordre. Touche un morceau placé pour le retirer.</p>
      <div class="line${ok ? ' ok' : ''}" id="line">${st.built.map((c, k) => `<button class="chunk${bad === k ? ' bad' : ''}" data-b="${k}">${esc(c.t)}</button>`).join('') || '<span class="muted small">Ta phrase…</span>'}</div>
      <div class="pool">${st.pool.map((c, k) => `<button class="chunk" data-p="${k}">${esc(c.t)}</button>`).join('')}</div>
      <div class="tools">${ok ? `${sayBtn(chunks.join(' '), lang)}<button class="btn" id="nx">Phrase suivante</button>`
        : `<button class="btn" id="chk" ${st.pool.length ? 'disabled' : ''}>Vérifier</button>${st.tries >= 2 ? '<button class="btn ghost" id="sol">Voir la solution</button>' : ''}`}</div>`;
    $$('[data-p]').forEach(b => b.onclick = () => { st.built.push(st.pool.splice(+b.dataset.p, 1)[0]); draw(); });
    $$('[data-b]').forEach(b => b.onclick = () => { if (ok) return; st.pool.push(st.built.splice(+b.dataset.b, 1)[0]); draw(); });
    const chk = $('#chk'); if (chk) chk.onclick = () => {
      const first = st.built.findIndex((c, k) => c.t !== chunks[k]);
      if (first === -1) { draw(true); speak(chunks.join(' '), lang); } else { st.tries++; draw(false, first); toast('Presque ! Le morceau en rouge n’est pas à sa place.'); }
    };
    const sol = $('#sol'); if (sol) sol.onclick = () => { st.built = chunks.map((t, i) => ({ t, i })); st.pool = []; draw(true); };
    const nx = $('#nx'); if (nx) nx.onclick = () => viewPhrases(sid, idx + 1);
  };
  draw();
}

/* ------------------------------------------------------------------ rédaction pas à pas */
let chrono = { id: null, t: 0 };
function viewRedac(sid, idx = 0) {
  const s = SET[sid]; if (!s || !s.redac) return go('#/quiz');
  const parts = s.redac.parts, p = parts[idx], lang = s.lang || 'fr-FR';
  S.redac[sid] = S.redac[sid] || {}; const saved = S.redac[sid][idx] || '';
  clearInterval(chrono.id); chrono = { id: null, t: 0 };
  app().innerHTML = `<a class="back" href="#/serie/${sid}">← Retour</a>
    <div class="muted small">${chip(s.mat)} Je rédige pas à pas · partie ${idx + 1} sur ${parts.length}</div>
    <div class="card"><h2>${esc(p.es)}</h2><div class="row">${sayBtn(p.es, lang)}</div><p>${esc(p.fr)}</p>
      <div class="muted small" style="margin:8px 0 4px">Débuts de phrase (touche pour les ajouter) :</div>
      <div class="pool">${p.chips.map(c => `<button class="starter" data-chip="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <label for="ta" class="muted small">Ma réponse (elle reste sur cet appareil) :</label>
      <div class="tools" style="margin:4px 0 8px">${micBtn('ta')}</div>
      <textarea id="ta" spellcheck="true" lang="${lang.slice(0, 2)}">${esc(saved)}</textarea>
      <div class="tools"><button class="btn ghost" id="chr">Chrono : démarrer</button><span class="timer" id="chrv" style="font-size:1.4rem">00:00</span></div>
      <div class="tools"><button class="btn light" id="model">Voir la réponse modèle</button></div><div id="mod"></div></div>
    <div class="card checklist"><h3>Je vérifie ma réponse</h3>${s.redac.check.map((c, i) => `<label><input type="checkbox" data-c="${i}"> <span>${esc(c)}</span></label>`).join('')}</div>
    <div class="tools">${idx > 0 ? '<button class="btn ghost" id="prev">Partie précédente</button>' : ''}
      <button class="btn" id="done">${idx + 1 < parts.length ? 'J’ai fini, partie suivante' : 'J’ai fini !'}</button></div>`;
  const ta = $('#ta');
  ta.addEventListener('input', () => { S.redac[sid][idx] = ta.value; save(); });
  bindMic(ta, lang);
  $$('[data-chip]').forEach(b => b.onclick = () => { const v = ta.value; ta.value = (v && !/\s$/.test(v) ? v + ' ' : v) + b.dataset.chip.replace(/…$/, ' '); ta.focus(); ta.dispatchEvent(new Event('input')); });
  $('#model').onclick = () => { $('#mod').innerHTML = p.models.map(([lab, txt]) => `<div class="model">${lab ? `<b>${esc(lab)}</b><br>` : ''}${esc(txt)}<div style="margin-top:6px">${sayBtn(txt, lang)}</div></div>`).join('') + '<p class="muted small">Compare avec ta réponse : qu’est-ce qui te manquait ? Complète ta réponse.</p>'; };
  $('#chr').onclick = () => {
    if (chrono.id) { clearInterval(chrono.id); chrono.id = null; $('#chr').textContent = 'Chrono : reprendre'; return; }
    chrono.id = setInterval(() => { chrono.t++; const e = $('#chrv'); if (e) e.textContent = `${pad(Math.floor(chrono.t / 60))}:${pad(chrono.t % 60)}`; }, 1000);
    $('#chr').textContent = 'Chrono : pause';
  };
  const prev = $('#prev'); if (prev) prev.onclick = () => { viewRedac(sid, idx - 1); window.scrollTo(0, 0); };
  $('#done').onclick = () => {
    stopMic();
    logIt({ k: 'redac', set: sid, part: idx, chars: ta.value.length, min: Math.min(40, Math.max(1, Math.round(chrono.t / 60))) });
    clearInterval(chrono.id);
    if (idx + 1 < parts.length) { viewRedac(sid, idx + 1); window.scrollTo(0, 0); }
    else { toast('Bravo, tu as rédigé toutes les parties !'); go('#/serie/' + sid); }
  };
}

/* ------------------------------------------------------------------ dictée (reconnaissance vocale de Chrome) */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
const micBtn = id => SR
  ? `<button class="btn ghost mic" type="button" data-mic="${id}">🎤 Dicter</button><span class="interim muted small" id="interim-${id}"></span>`
  : `<span class="muted small">Pour dicter : touche le micro de ton clavier.</span>`;
function insertText(ta, txt) {
  txt = txt.trim(); if (!txt) return;
  txt = txt.replace(/\s*point à la ligne\s*/gi, '.\n').replace(/\s*point d['’]interrogation/gi, ' ?').replace(/\s*point d['’]exclamation/gi, ' !')
    .replace(/\s*virgule\s*/gi, ', ').replace(/\s*à la ligne\s*/gi, '\n');
  const pos = ta.selectionStart ?? ta.value.length, before = ta.value.slice(0, pos), after = ta.value.slice(pos);
  const prev = before.replace(/\s+$/, '');
  if (!prev || /[.!?\n]$/.test(prev) || /\n\s*$/.test(before)) txt = txt.charAt(0).toUpperCase() + txt.slice(1);
  const sep = before && !/\s$/.test(before) ? ' ' : '';
  ta.value = before + sep + txt + after;
  const c = (before + sep + txt).length; ta.selectionStart = ta.selectionEnd = c;
  ta.dispatchEvent(new Event('input'));
}
function stopMic() {
  if (rec) { const r = rec; rec = null; r.active = false; try { r.stop(); } catch (e) { } }
  $$('[data-mic]').forEach(b => { b.classList.remove('on'); b.textContent = '🎤 Dicter'; });
  $$('.interim').forEach(i => { i.textContent = ''; });
}
function bindMic(ta, lang) {
  const b = $(`[data-mic="${ta.id}"]`); if (!b) return;
  b.onclick = () => {
    if (rec) { stopMic(); return; }
    const r = new SR(); r.lang = lang; r.continuous = false; r.interimResults = true; r.active = true; rec = r;
    const live = $(`#interim-${ta.id}`);
    r.onresult = e => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) insertText(ta, res[0].transcript); else interim += res[0].transcript;
      }
      if (live) live.textContent = interim ? '… ' + interim : '';
    };
    r.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Autorise le micro pour cette appli dans Chrome, puis réessaie.');
      else if (e.error === 'network') toast('Il faut internet pour la dictée.');
      else toast('La dictée s’est arrêtée. Réessaie.');
      stopMic();
    };
    r.onend = () => { if (live) live.textContent = ''; if (r.active && rec === r) { try { r.start(); } catch (e) { stopMic(); } } };
    try { r.start(); } catch (e) { stopMic(); toast('La dictée n’a pas pu démarrer.'); return; }
    b.classList.add('on'); b.textContent = '⏹ J’arrête la dictée';
    ta.focus({ preventScroll: true });
  };
}

/* ------------------------------------------------------------------ fiches de révision */
function viewFiches() {
  const up = C.sets.filter(s => s.fiche && upcoming(s)).sort((a, b) => a.date.localeCompare(b.date));
  const past = C.sets.filter(s => s.fiche && !upcoming(s) && s.mat !== 'code');
  const byMat = {}; past.forEach(s => (byMat[s.mat] = byMat[s.mat] || []).push(s));
  const item = s => `<a class="qrow" href="#/fiche/${s.id}" style="text-decoration:none;color:inherit">
      <div>${chip(s.mat)}<div class="qt">${esc(s.t)}</div><div class="muted small">${esc(s.fiche.t)}</div></div><span class="btn light">Ouvrir</span></a>`;
  let h = `<h1>Mes fiches de révision</h1>`;
  h += up.length ? `<h2>Pour mes prochaines évaluations</h2><div class="card">${up.map(item).join('')}</div>` : '';
  const codeF = C.sets.filter(s => s.fiche && s.mat === 'code');
  if (codeF.length) h += `<h2 style="margin-top:1.2em">Code de la route</h2><div class="card">${codeF.map(item).join('')}</div>`;
  h += `<h2 style="margin-top:1.2em">Pour réviser plus tard</h2>` + Object.keys(byMat).sort((a, b) => matName(a).localeCompare(matName(b))).map(m =>
    `<details class="fold card"><summary><span>${chip(m)} <span class="muted small">${plural(byMat[m].length, 'fiche')}</span></span></summary>${byMat[m].map(item).join('')}</details>`).join('');
  h += `<div class="card soft small"><b>Comment réviser avec une fiche ?</b><br>1. Lis la fiche une fois, en écoutant si tu veux. 2. Ferme-la et fais la <b>feuille blanche</b> : écris tout ce dont tu te souviens. 3. Compare avec la fiche et complète ce qui manquait. 4. Termine par le quiz ou les cartes.</div>`;
  app().innerHTML = h;
}
function viewFiche(id, feuille) {
  const s = SET[id]; if (!s || !s.fiche) return go('#/fiches');
  const f = s.fiche, m = matColor(s.mat);
  S.fb = S.fb || {};
  const sheet = `<div class="papier" style="--m:${m}" id="papier"><h1>${esc(f.t)}</h1>
      <div class="muted small" style="line-height:1.4;margin-bottom:8px">${esc(matName(s.mat))} · ${esc(s.t)}${f.auto ? ' · les questions de tes quiz « Le cours », avec leur réponse' : ''}</div>${f.h}</div>`;
  const blankSheet = `<div class="papier" style="--m:${m}"><h1>Feuille blanche</h1>
      <p style="line-height:1.5">Sans regarder ta fiche, écris tout ce dont tu te souviens : les dates, les mots, les définitions, la méthode. 10 minutes, pas plus. Ensuite, compare.</p>
      <div class="ficheacts">${micBtn('fb')}</div>
      <textarea id="fb" spellcheck="true" lang="fr" aria-label="Ce dont je me souviens">${esc(S.fb[id] || '')}</textarea>
      <p class="muted small" style="line-height:1.4">En dictant, dis « virgule » ou « point à la ligne » pour la ponctuation.</p></div>`;
  app().innerHTML = `<a class="back" href="#/fiches">← Mes fiches</a>
    <div class="ficheacts">${feuille
      ? `<button class="btn" id="compare">Je compare avec la fiche</button>`
      : `<a class="btn light" href="#/fiche/${id}/feuille">Feuille blanche</a>`}
      <a class="btn light" href="#/quiz/${id}/${s.quiz[0].id}">Je me teste</a><a class="btn light" href="#/cartes/${id}">Mes cartes</a></div>
    ${feuille ? blankSheet + '<div id="cmp"></div>' : sheet}`;
  const lang = s.lang || 'fr-FR';
  const addSay = root => $$('h2', root).forEach(h2 => {
    let t = h2.textContent + '. ', n = h2.nextElementSibling;
    while (n && n.tagName !== 'H2') { t += ' ' + n.textContent; n = n.nextElementSibling; }
    h2.insertAdjacentHTML('beforeend', sayBtn(t.slice(0, 3500), s.mat === 'es' || s.mat === 'en' ? 'fr-FR' : lang, 'Écouter'));
  });
  if (!feuille) { addSay($('#papier')); logIt({ k: 'fiche', set: id }); return; }
  const ta = $('#fb');
  ta.addEventListener('input', () => { S.fb[id] = ta.value; save(); });
  bindMic(ta, 'fr-FR');
  $('#compare').onclick = () => {
    stopMic();
    $('#cmp').innerHTML = `<div class="pouce"><b>Compare</b> Ce qui est dans la fiche et pas sur ta feuille : complète-le en dessous de ta feuille blanche. C’est ça qui fait retenir.</div>` + sheet;
    addSay($('#papier')); $('#compare').disabled = true;
    logIt({ k: 'feuille', set: id, chars: ta.value.length, min: 10 });
    $('#cmp').scrollIntoView({ behavior: 'smooth' });
  };
}

/* ------------------------------------------------------------------ planning */
function viewPlanning() {
  const t = today();
  const evs = (C.evals || []).filter(e => e.date >= t).sort((a, b) => a.date.localeCompare(b.date));
  let h = `<h1>Mon planning</h1>`;
  h += `<div class="card"><h2>Mes évaluations à venir</h2>${evs.length ? evs.map(e => `<div class="qrow"><div>${chip(e.mat)}<div class="qt">${esc(e.t)}</div>
      <div class="muted small">${esc(fdate(e.date))}${e.h ? ', ' + esc(e.h) : ''}</div></div><div style="text-align:center;white-space:nowrap"><b style="font-size:1.4rem">J-${daysBetween(t, e.date)}</b></div></div>`).join('')
    : '<p class="muted">Aucune évaluation annoncée pour l’instant.</p>'}</div>`;
  const days = (C.plan || []).filter(d => d.date >= t), past = (C.plan || []).filter(d => d.date < t);
  const dayHTML = d => `<div class="card day${d.date === t ? ' today' : ''}${d.pause ? ' pause' : ''}">
      <div class="spread"><h3 style="margin:0">${d.date === t ? 'Aujourd’hui · ' : ''}${esc(fdate(d.date))}</h3>${d.blocs.length && !d.pause ? `<span class="muted small">${d.blocs.filter((b, i) => S.plan[`${d.date}|${i}`]).length}/${d.blocs.length} fait</span>` : ''}</div>
      ${d.ev ? `<p><b>📌 ${esc(d.ev)}</b></p>` : ''}
      ${d.pause ? `<p class="muted">Pause. ${esc(d.note)}</p>` : `${d.deco || d.code ? `<div class="info">${d.deco ? `<span class="chip" style="--m:#e08a00">Pause en rentrant : ${esc(d.deco)}</span>` : ''}${d.code ? `<span class="chip grey">Code : ${esc(d.code)}</span>` : ''}</div>` : ''}
        ${d.blocs.map((b, i) => blocHTML(d, b, i)).join('')}${codeBloc(d.date) ? blocHTML(d, codeBloc(d.date), 'code') : ''}${d.note ? `<p class="muted small">${esc(d.note)}</p>` : ''}`}</div>`;
  h += days.length ? days.map(dayHTML).join('') : '<p class="muted">Le planning est terminé. Un nouveau planning arrivera avec les prochaines évaluations.</p>';
  if (past.length) h += `<details class="fold"><summary>Jours passés (${past.length})</summary>${past.slice().reverse().map(dayHTML).join('')}</details>`;
  app().innerHTML = h; bindPlanChecks(app());
}

/* ------------------------------------------------------------------ résultats */
function periodLogs(per) { return S.log.filter(per.fn); }
function summary(per) {
  const L = periodLogs(per);
  const quiz = L.filter(l => l.k === 'quiz'), cartes = L.filter(l => l.k === 'cartes');
  const seenP = new Set(), plan = L.filter(l => l.k === 'plan' && S.plan[l.key] && !seenP.has(l.key) && seenP.add(l.key));
  const phr = L.filter(l => l.k === 'phrases'), red = L.filter(l => l.k === 'redac');
  const min = L.reduce((a, l) => a + (l.k !== 'pomo' && l.min || 0), 0), pomo = L.filter(l => l.k === 'pomo').length;
  const code = L.filter(l => l.k === 'code');
  const cards = cartes.reduce((a, l) => a + (l.n || 0), 0), cardsOk = cartes.reduce((a, l) => a + (l.ok || 0), 0);
  const days = new Set(L.map(l => l.d)).size;
  const tags = {}; quiz.forEach(l => (l.tags || []).forEach(t => { tags[t] = (tags[t] || 0) + 1; }));
  return { L, quiz, cartes, plan, phr, red, min, pomo, code, cards, cardsOk, days, tags: Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 4) };
}
const hm = m => m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)}` : `${m} min`;
function reportText(per) {
  const r = summary(per), from = per.from;
  const lines = [`Mes révisions : du ${fdate(from, { day: 'numeric', month: 'long' })} au ${fdate(today(), { day: 'numeric', month: 'long' })}`, ''];
  lines.push(`Jours de travail : ${r.days}`, `Temps de travail (environ) : ${hm(r.min)}`, '');
  lines.push(`Quiz : ${r.quiz.length}`);
  r.quiz.forEach(l => { const s = SET[l.set], z = getQuiz(l.set, l.quiz); lines.push(`- ${s ? matName(s.mat) : ''} · ${z ? z.t : l.quiz}${l.full ? '' : ' (erreurs refaites)'} : ${l.s}/${l.t} (${pct(l.s, l.t)} %) le ${fdate(l.d, { day: 'numeric', month: 'long' })}`); });
  lines.push('', `Cartes mémoire : ${r.cards} revues, ${r.cardsOk} sues`);
  lines.push(`Phrases à remettre dans l’ordre : ${r.phr.length} série(s)`, `Rédaction pas à pas : ${r.red.length} partie(s) rédigée(s)`);
  lines.push(`Fiches de révision ouvertes : ${r.L.filter(l => l.k === 'fiche').length} · Feuilles blanches : ${r.L.filter(l => l.k === 'feuille').length}`);
  lines.push(`Planning : ${r.plan.length} séance(s) cochée(s)`, `Minuteur : ${r.pomo} séance(s) de travail terminée(s)`);
  if (r.code.length) lines.push('', `Code de la route : ${r.code.length} série(s) notée(s) (objectif ${(C.code || {}).objectif || 35}/40)`,
    ...r.code.map(l => `- ${l.s}/${l.n} le ${fdate(l.dd || l.d, { day: 'numeric', month: 'long' })}${l.src ? ' (' + (CODE_SRC[l.src] || l.src) + ')' : ''}`));
  lines.push('', ...rewardsLines(from));
  if (r.tags.length) lines.push('', 'Points à retravailler : ' + r.tags.map(([t, n]) => `${t} (${n})`).join(', '));
  lines.push('', 'Envoyé depuis l’appli Mes révisions');
  return lines.join('\n');
}
let period = 'semaine';
function viewResults() {
  const first = S.log.length ? S.log[0].d : today();
  const since = period === 'semaine' ? { from: addDays(today(), -6), fn: l => l.d >= addDays(today(), -6) }
    : period === 'envoi' && S.envoi ? { from: S.envoi.slice(0, 10), fn: l => l.at >= S.envoi }
    : { from: first, fn: () => true };
  const r = summary(since);
  const mail = S.reglages.mail;
  const subject = `Mes révisions : mes résultats`;
  const body = reportText(since);
  let h = `<h1>Mes résultats</h1>
    <div class="seg" style="margin-bottom:12px">${[['semaine', '7 derniers jours'], ['envoi', 'Depuis mon dernier envoi'], ['tout', 'Depuis le début']].map(([k, l]) => `<button data-per="${k}" class="${period === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="grid2">
      <div class="stat"><b>${r.quiz.length}</b>quiz faits${r.quiz.length ? ` · ${pct(r.quiz.reduce((a, l) => a + l.s, 0), r.quiz.reduce((a, l) => a + l.t, 0))} % de bonnes réponses` : ''}</div>
      <div class="stat"><b>${r.cards}</b>cartes revues · ${r.cardsOk} sues</div>
      <div class="stat"><b>${r.plan.length}</b>séances du planning cochées</div>
      <div class="stat"><b>${hm(r.min)}</b>de travail sur ${plural(r.days, 'jour')}</div>
      <div class="stat"><b>★ ${starsTotal(starsByDay(), since.from)}</b>étoiles gagnées</div>
      <div class="stat"><b>${r.pomo}</b>séances de minuteur terminées</div></div>
    <div class="card" style="margin-top:14px"><h2>Envoyer mes résultats à maman</h2>${autoInfo()}
      ${mail ? `<p class="muted small">À : ${esc(mail)}</p>` : `<div class="pouce"><b>Adresse de maman :</b> ajoute-la d’abord dans les <a href="#/reglages">réglages</a>.</div>`}
      <div class="tools">${mail ? `<a class="btn" id="sendmail" href="mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Envoyer par mail</a>
        <a class="btn ghost" id="sendgmail" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(mail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}">Ouvrir dans Gmail</a>` : ''}
        ${navigator.share ? '<button class="btn ghost" id="share">Partager</button>' : ''}<button class="btn ghost" id="copy">Copier</button></div>
      <details class="fold"><summary class="small">Voir le message</summary><pre style="white-space:pre-wrap;font-family:inherit" class="small">${esc(body)}</pre></details>
      ${S.envoi ? `<p class="muted small">Dernier envoi : ${esc(fdate(S.envoi.slice(0, 10)))}</p>` : ''}</div>`;
  h += `<div class="card"><h2>Mes meilleurs scores</h2>${C.sets.map(s => {
    const done = s.quiz.filter(z => bestOf(s.id, z.id) != null); if (!done.length) return '';
    return `<div style="margin:8px 0">${chip(s.mat)} <b>${esc(s.t)}</b>${done.map(z => `<div class="qrow"><span>${esc(z.t)}</span>${scoreBadge(s.id, z)}</div>`).join('')}</div>`;
  }).join('') || '<p class="muted">Fais un premier quiz pour voir tes scores ici.</p>'}</div>`;
  h += `<div class="card"><h2>Ce que j’ai fait</h2>${r.L.slice().reverse().slice(0, 30).map(l => {
    const s = SET[l.set || l.deck];
    const what = l.k === 'quiz' ? `Quiz ${getQuiz(l.set, l.quiz)?.t || ''} : ${l.s}/${l.t}` : l.k === 'cartes' ? `Cartes : ${l.ok}/${l.n} sues` : l.k === 'plan' ? 'Séance du planning cochée'
      : l.k === 'phrases' ? 'Phrases remises dans l’ordre' : l.k === 'redac' ? `Rédaction, partie ${(l.part || 0) + 1}` : l.k === 'fichier' ? `Fichier ouvert : ${l.f}`
      : l.k === 'fiche' ? 'Fiche de révision lue' : l.k === 'feuille' ? 'Feuille blanche faite' : l.k === 'code' ? `Série de code : ${l.s}/${l.n}`
      : l.k === 'pomo' ? `Séance de minuteur (${l.min} min)` : l.k;
    return `<div class="qrow"><span>${s ? chip(s.mat) + ' ' : ''}${esc(what)}</span><span class="muted small">${esc(fdate(l.d, { day: 'numeric', month: 'short' }))}</span></div>`;
  }).join('') || '<p class="muted">Rien pour cette période.</p>'}</div>`;
  app().innerHTML = h;
  $$('[data-per]').forEach(b => b.onclick = () => { period = b.dataset.per; render(); });
  const mark = () => { S.envoi = new Date().toISOString(); save(); };
  ['#sendmail', '#sendgmail'].forEach(id => { const a = $(id); if (a) a.addEventListener('click', mark); });
  const sh = $('#share'); if (sh) sh.onclick = async () => { try { await navigator.share({ title: subject, text: body }); mark(); } catch (e) { } };
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(body); toast('Message copié. Colle-le dans un mail à maman.'); mark(); } catch (e) { toast('Copie impossible ici.'); } };
}

/* ------------------------------------------------------------------ code de la route */
const CODE_SRC = { appli: 'appli ou site', salle: 'en salle', blanc: 'examen blanc', exapp: 'examen blanc de Mes révisions' };
const CODE_SEANCE_JOURS = [2, 3];   // mardi et mercredi : séances de code à l'auto-école (après la fin du planning)
const codeCfg = () => C.code || { objectif: 35, sur: 40, themes: [] };
function codeSeries() { return ((S.code && S.code.series) || []).slice().sort((a, b) => a.d.localeCompare(b.d) || a.id - b.id); }
const codeOk = x => x.s / x.n >= codeCfg().objectif / codeCfg().sur;
function codeSessionDay(date) { const d = planDay(date); if (d) return !!d.code; return CODE_SEANCE_JOURS.includes(toDate(date).getDay()); }
function codeTheme(date) {   // le thème du jour : d'abord ceux jamais faits, puis le moins réussi
  if (S.codeJour && S.codeJour.d === date) return S.codeJour.t;
  const set = codeCfg().set || 'code', th = codeCfg().themes.filter(id => getQuiz(set, id));
  if (!th.length) return null;
  const sc = th.map(id => { const b = bestOf(set, id); return [id, b == null ? -1 : pct(b, getQuiz(set, id).q.length)]; });
  const min = Math.min(...sc.map(x => x[1])), t = sc.find(x => x[1] === min)[0];
  if (date === today()) { S.codeJour = { d: date, t }; save(); }
  return t;
}
function codeBloc(date) {
  if (!SET.code || (codeCfg().jusqu && date > codeCfg().jusqu)) return null;
  const day = planDay(date); if (day && day.pause) return null;
  if (codeSessionDay(date)) return { mat: 'code', t: 'Code : après ta séance', d: 'Note le score de ta série dans « Mes séries de code », puis 5 minutes de cartes des panneaux.', h: '5 min', a: { k: 'code' } };
  const k = ((daysBetween('2026-12-28', date) % 3) + 3) % 3;
  if (k === 0) {
    const set = codeCfg().set || 'code', t = date === today() ? codeTheme(date) : null, z = t && getQuiz(set, t);
    return { mat: 'code', t: 'Moment de code', d: z ? `Le quiz « ${z.t} ». Lis bien chaque explication.` : 'Le quiz d’un thème du code (celui où tu as le plus de mal).', h: '10–15 min', a: z ? { k: 'quiz', set, quiz: t } : { k: 'code' } };
  }
  if (k === 1) return { mat: 'code', t: 'Moment de code', d: 'Tes cartes des panneaux (et des chiffres à connaître).', h: '10 min', a: { k: 'cartes', set: 'code-pan' } };
  return { mat: 'code', t: 'Moment de code', d: 'Une série sur Codes Rousseau (appli ou site), puis note ton score ici.', h: '15 min', a: { k: 'code' } };
}
function codeHomeCard() {
  if (!SET.code) return '';
  const se = codeSeries(), last = se[se.length - 1], obj = codeCfg().objectif;
  return `<div class="card set" style="--m:${matColor('code')}"><div class="spread"><div><h2 style="margin:0">Code de la route</h2>
      <div class="muted">${last ? `Dernière série : <b>${last.s}/${last.n}</b>${codeOk(last) ? ' ✓' : ''} · objectif ${obj}/40` : `Objectif : ${obj}/40 aux séries`}</div></div>
      <a class="btn light" href="#/code">Mes séries</a></div></div>`;
}
function codeChart(se) {
  const pts = se.slice(-20); if (pts.length < 2) return '';
  const obj = codeCfg().objectif, lo = Math.max(0, Math.min(20, ...pts.map(x => x.s)) - 2), hi = 40;
  const W = 320, H = 170, L = 30, Rr = 10, T = 10, Bm = 22;
  const X = i => L + (W - L - Rr) * (pts.length === 1 ? .5 : i / (pts.length - 1)), Y = v => T + (H - T - Bm) * (1 - (v - lo) / (hi - lo));
  const grid = [lo, Math.round((lo + hi) / 2), hi].map(v => `<line x1="${L}" x2="${W - Rr}" y1="${Y(v)}" y2="${Y(v)}" class="cg"/><text x="${L - 6}" y="${Y(v) + 4}" class="ct" text-anchor="end">${v}</text>`).join('');
  const line = pts.map((x, i) => `${X(i).toFixed(1)},${Y(x.s * 40 / x.n).toFixed(1)}`).join(' ');
  return `<svg class="codechart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de mes ${pts.length} dernières séries">${grid}
    <line x1="${L}" x2="${W - Rr}" y1="${Y(obj)}" y2="${Y(obj)}" class="cobj"/><text x="${W - Rr}" y="${Y(obj) - 5}" class="ct cobjt" text-anchor="end">objectif ${obj}</text>
    <polyline points="${line}" class="cl"/>${pts.map((x, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(x.s * 40 / x.n).toFixed(1)}" r="4.5" class="${codeOk(x) ? 'cok' : 'cko'}"/>`).join('')}
    <text x="${L}" y="${H - 5}" class="ct">${esc(fdate(pts[0].d, { day: 'numeric', month: 'short' }))}</text><text x="${W - Rr}" y="${H - 5}" class="ct" text-anchor="end">${esc(fdate(pts[pts.length - 1].d, { day: 'numeric', month: 'short' }))}</text></svg>`;
}
let codeSrc = 'appli';
function viewCode() {
  if (!S.code) S.code = { series: [] };
  const se = codeSeries(), obj = codeCfg().objectif, last = se[se.length - 1];
  const best = se.length ? Math.max(...se.map(x => x.s)) : null, l5 = se.slice(-5);
  const moy = l5.length ? Math.round(10 * l5.reduce((a, x) => a + x.s, 0) / l5.length) / 10 : null;
  let suite = 0; for (let i = se.length - 1; i >= 0 && codeOk(se[i]); i--) suite++;
  let h = `<h1>Code de la route</h1>
    <div class="grid2"><div class="stat"><b>${last ? last.s + '/' + last.n : '–'}</b>dernière série</div><div class="stat"><b>${best ?? '–'}</b>meilleur score</div>
      <div class="stat"><b>${moy == null ? '–' : moy.toLocaleString('fr-FR')}</b>moyenne des 5 dernières</div><div class="stat"><b>${suite}</b>${suite > 1 ? 'séries réussies de suite' : 'série réussie de suite'}</div></div>
    <div class="card" style="margin-top:14px"><h2>Noter une série</h2>
      <div class="row"><label class="field" style="margin:0"><span>Bonnes réponses</span><input type="number" id="cs" min="0" max="40" step="1" inputmode="numeric" class="num"></label><b style="font-size:1.3rem;margin-top:24px">/ 40</b></div>
      <label class="field" style="margin-top:12px"><span>Date</span><input type="date" id="cdate" value="${today()}" max="${today()}" class="num"></label>
      <div class="field"><span>Où ?</span><div class="seg">${Object.entries(CODE_SRC).filter(([k]) => k !== 'exapp').map(([k, l]) => `<button data-src="${k}" class="${codeSrc === k ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</div></div>
      <button class="btn wide" id="csave">Enregistrer</button>
      <p class="muted small">Objectif : ${obj} bonnes réponses sur 40, comme à l’examen. Une série notée = 1 étoile.</p></div>`;
  if (se.length) h += `<div class="card"><h2>Mes progrès</h2>${codeChart(se) || '<p class="muted small">La courbe apparaît dès la 2e série.</p>'}
      ${suite >= 5 ? '<div class="pouce"><b>Bravo !</b> 5 séries réussies de suite : tu es sans doute prête. Parles-en à ton auto-école.</div>' : ''}
      <details class="fold"${se.length <= 6 ? ' open' : ''}><summary>Mes séries (${se.length})</summary>${se.slice().reverse().map(x => `<div class="qrow"><span>${esc(fdate(x.d, { day: 'numeric', month: 'long' }))} <span class="muted small">${esc(CODE_SRC[x.src] || '')}</span></span>
        <span class="row"><span class="score ${codeOk(x) ? 'g' : x.s >= 30 ? 'm' : 'b'}">${x.s}/${x.n}</span><button class="btn ghost small" data-cdel="${x.id}" aria-label="Supprimer cette série">✕</button></span></div>`).join('')}</details></div>`;
  h += `<h2 style="margin-top:1.2em">Réviser</h2>${['code-exam', 'code-pan', 'code'].filter(id => SET[id]).map(id => setCard(SET[id], true)).join('')}`;
  app().innerHTML = h; bindFiles(app());
  $$('[data-src]').forEach(b => b.onclick = () => { codeSrc = b.dataset.src; $$('[data-src]').forEach(x => x.classList.toggle('on', x === b)); });
  $('#csave').onclick = () => {
    const v = $('#cs').value.trim(), n = Number(v), d = $('#cdate').value || today();
    if (v === '' || !Number.isInteger(n) || n < 0 || n > 40) { toast('Écris un nombre entre 0 et 40.'); $('#cs').focus(); return; }
    if (d > today()) { toast('La date ne peut pas être dans le futur.'); return; }
    const x = { id: Date.now(), d, s: n, n: 40, src: codeSrc };
    S.code.series.push(x); save();
    logIt({ k: 'code', id: x.id, s: n, n: 40, src: codeSrc, dd: d });
    if (codeOk(x)) setTimeout(() => toast(`${n}/40 : objectif atteint, bravo ! 🎉`, 3500), 2700);
    render();
  };
  $$('[data-cdel]').forEach(b => b.onclick = () => {
    if (!confirm('Supprimer cette série ?')) return;
    const id = +b.dataset.cdel;
    S.code.series = S.code.series.filter(x => x.id !== id); S.log = S.log.filter(l => !(l.k === 'code' && l.id === id)); save(); render();
  });
}

/* ------------------------------------------------------------------ récompenses : étoiles, niveaux, badges, paliers
   Les étoiles récompensent l'effort et la régularité. Elles sont recalculées à partir du journal : on ne les perd jamais. */
const GAIN = { plan: 2, quiz: 1, cartes: 1, phrases: 1, redac: 1, fiche: 1, feuille: 2, code: 1, pomo: 1 };
const MAX_JOUR = 20, BONUS_JOUR = 1, BONUS_SUITE = 3;
const PALIERS_DEF = [[50, 'Choisir le repas ou le dessert du week-end'], [120, 'Une séance de cinéma'],
  [200, 'Une activité ensemble, au choix (jeu, pâtisserie, balade…)'], [300, 'Une sortie (bowling, patinoire, escape game…)'],
  [420, '20 € à dépenser comme tu veux'], [600, 'Une sortie shopping avec 50 €']];
const NIVEAUX = ['Départ', 'En route', 'Bien lancée', 'Régulière', 'Solide', 'Experte', 'Championne', 'Légende'];
const BRAVO = ['Bravo, tu t’y es mise !', 'Super effort !', 'Chaque séance compte.', 'Continue comme ça !', 'Bien joué, pas à pas.', 'Tu progresses !', 'Ton travail paie.'];
const nowISO = () => today() + new Date().toISOString().slice(10);
function R() { if (!S.recomp) S.recomp = { paliers: null, donnees: {}, modif: null, badges: {}, atteints: {}, intro: true }; return S.recomp; }
function paliers() {
  const p = (R().paliers || PALIERS_DEF).filter(x => x[0] > 0 && String(x[1] || '').trim()).slice().sort((a, b) => a[0] - b[0]);
  return p.length ? p : PALIERS_DEF;
}
function palierList(total) {   // après le dernier palier : une récompense à choisir ensemble toutes les 150 étoiles
  const p = paliers().map(([n, t]) => ({ n, t }));
  let last = p[p.length - 1].n;
  while (last <= total) { last += 150; p.push({ n: last, t: 'Une récompense à choisir ensemble', extra: true }); }
  return p;
}
function starsByDay() {
  const seen = new Set(), raw = {};
  S.log.forEach(l => {
    let n = 0;
    if (l.k === 'plan') { if (seen.has(l.key) || !S.plan[l.key]) return; seen.add(l.key); n = GAIN.plan; }
    else if (l.k === 'cartes') n = l.n >= 5 ? GAIN.cartes : 0;
    else n = GAIN[l.k] || 0;
    if (n) raw[l.d] = (raw[l.d] || 0) + n;
  });
  const out = {}; let run = 0, prev = null;
  Object.keys(raw).sort().forEach(d => {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1; prev = d;
    out[d] = { act: Math.min(MAX_JOUR, raw[d]), bonus: BONUS_JOUR + (run % 5 === 0 ? BONUS_SUITE : 0), run };
  });
  return out;
}
function starsTotal(days = starsByDay(), from) { return Object.entries(days).reduce((a, [d, x]) => a + (!from || d >= from ? x.act + x.bonus : 0), 0); }
function niveau(t) { const i = Math.floor(t / 100); return { n: i + 1, nom: NIVEAUX[Math.min(i, NIVEAUX.length - 1)], pct: t % 100, reste: 100 - t % 100 }; }
function aggregates(days) {
  const a = { acts: 0, quiz: 0, redo: 0, cards: 0, feuille: 0, pomo: 0, code: 0, fullDays: 0, bestRun: 0, themes: 0, best35: false, run35: 0 };
  S.log.forEach(l => {
    if (GAIN[l.k]) a.acts++;
    if (l.k === 'quiz') { a.quiz++; if (!l.full) a.redo++; }
    if (l.k === 'cartes') a.cards += l.n || 0;
    if (l.k === 'feuille') a.feuille++;
    if (l.k === 'pomo') a.pomo++;
  });
  Object.values(days).forEach(x => { a.bestRun = Math.max(a.bestRun, x.run); });
  (C.plan || []).forEach(d => { if (!d.pause && d.blocs.length && d.blocs.every((b, i) => S.plan[`${d.date}|${i}`])) a.fullDays++; });
  const se = codeSeries(); a.code = se.length; a.best35 = se.some(codeOk);
  let run = 0; se.forEach(x => { run = codeOk(x) ? run + 1 : 0; a.run35 = Math.max(a.run35, run); });
  a.themes = codeCfg().themes.filter(id => bestOf(codeCfg().set || 'code', id) != null).length;
  return a;
}
const BADGES = [
  ['premier', '🌱', 'Premier pas', 'Ta première activité dans l’appli', a => a.acts >= 1],
  ['jours3', '🔥', '3 jours de suite', 'Travailler 3 jours d’affilée', a => a.bestRun >= 3],
  ['jours7', '🔥', 'Une semaine de suite', '7 jours d’affilée', a => a.bestRun >= 7],
  ['jours14', '🏅', 'Deux semaines de suite', '14 jours d’affilée', a => a.bestRun >= 14],
  ['pomo1', '⏱️', 'Concentrée', 'Une séance de minuteur jusqu’au bout', a => a.pomo >= 1],
  ['pomo10', '🧘', 'Très concentrée', '10 séances de minuteur', a => a.pomo >= 10],
  ['pomo30', '🏆', 'Pro du minuteur', '30 séances de minuteur', a => a.pomo >= 30],
  ['journee', '✅', 'Journée complète', 'Toutes les séances d’une journée cochées', a => a.fullDays >= 1],
  ['journee5', '🗓️', 'Planning au top', '5 journées complètes', a => a.fullDays >= 5],
  ['erreurs', '🔁', 'Je corrige mes erreurs', 'Refaire ses erreurs 5 fois', a => a.redo >= 5],
  ['quiz10', '❓', '10 quiz', '10 quiz terminés', a => a.quiz >= 10],
  ['quiz50', '🎯', '50 quiz', '50 quiz terminés', a => a.quiz >= 50],
  ['cartes50', '🃏', '50 cartes', '50 cartes revues', a => a.cards >= 50],
  ['cartes300', '🧠', '300 cartes', '300 cartes revues', a => a.cards >= 300],
  ['feuille', '📝', 'Feuille blanche', 'Une feuille blanche faite', a => a.feuille >= 1],
  ['code1', '🚗', 'Première série de code', 'Noter une série dans l’appli', a => a.code >= 1],
  ['code10', '🚦', '10 séries de code', '10 séries notées', a => a.code >= 10],
  ['themes', '🛣️', 'Tous les thèmes', 'Les 10 quiz de thèmes du code faits', a => a.themes >= 10],
  ['code35', '⭐', '35 sur 40', 'Une série de code réussie', a => a.best35],
  ['code35x5', '🏁', 'Prête pour l’examen', '5 séries réussies de suite', a => a.run35 >= 5],
];
let celebQ = [];
function rewardsCheck(silent) {
  const r = R(), days = starsByDay(), total = starsTotal(days), a = aggregates(days), t = today();
  const newB = BADGES.filter(b => b[4](a) && !r.badges[b[0]]);
  const newP = palierList(total).filter(p => p.n <= total && !r.atteints[p.n]);
  newB.forEach(b => { r.badges[b[0]] = t; }); newP.forEach(p => { r.atteints[p.n] = t; });
  if (newB.length || newP.length) save();
  if (!silent) { newP.forEach(p => { celebQ.push({ k: 'palier', p }); autoQueuePalier(p, total); }); newB.forEach(b => celebQ.push({ k: 'badge', b })); setTimeout(showCeleb, 400); }
  updateStarsTop(total);
  return total;
}
function updateStarsTop(total) {
  const b = $('#stars-top b'); if (!b || !S || !C) return;
  b.textContent = total ?? starsTotal();
}
function confetti(n = 60) {
  try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) { }
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['#662e9b', '#e03131', '#f7c600', '#2f9e44', '#1f5aa6', '#d9480f'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.style.left = (Math.random() * 100).toFixed(1) + '%'; s.style.background = cols[i % cols.length];
    s.style.animationDelay = (Math.random() * .35).toFixed(2) + 's'; s.style.animationDuration = (1.3 + Math.random() * .9).toFixed(2) + 's';
    s.style.setProperty('--dx', (Math.random() * 160 - 80).toFixed(0) + 'px'); s.style.setProperty('--r', (Math.random() * 720).toFixed(0) + 'deg');
    box.append(s);
  }
  document.body.append(box); setTimeout(() => box.remove(), 2600);
}
function starGain(n) {
  const t = $('#stars-top'); if (t) { t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop'); }
  toast(`+${n} ★  ${BRAVO[Math.floor(Math.random() * BRAVO.length)]}`, 2600);
  confetti(n >= 2 ? 70 : 35);
}
function showCeleb() {
  if (window.__NOCELEB) { celebQ = []; return; }
  if ($('.celeb') || !celebQ.length) return;
  const c = celebQ.shift(), d = document.createElement('div');
  d.className = 'celeb'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
  d.innerHTML = c.k === 'badge'
    ? `<div class="card"><div class="celeb-ico">${c.b[1]}</div><div class="muted">Nouveau badge !</div><h2>${esc(c.b[2])}</h2><p>${esc(c.b[3])}</p><button class="btn wide" data-celok>Super !</button></div>`
    : `<div class="card"><div class="celeb-ico">🎁</div><div class="muted">Récompense débloquée : ${c.p.n} ★</div><h2>${esc(c.p.t)}</h2><p>Montre ce message à maman !</p>
       <div class="tools" style="justify-content:center"><button class="btn" data-celok>Super !</button><a class="btn ghost" href="#/etoiles" data-celok>Mes récompenses</a></div></div>`;
  document.body.append(d); confetti(90);
  $$('[data-celok]', d).forEach(b => b.addEventListener('click', () => { d.remove(); setTimeout(showCeleb, 300); }));
  $('[data-celok]', d).focus();
}
function nextPalier(total) {
  const pl = palierList(total), next = pl.find(p => p.n > total), prev = pl.filter(p => p.n <= total).pop();
  return { next, prevN: prev ? prev.n : 0, attente: pl.filter(p => p.n <= total && !R().donnees[p.n]) };
}
function starsCard() {
  const r = R(), total = starsTotal(), lv = niveau(total), { next, prevN, attente } = nextPalier(total);
  let h = '';
  if (r.intro) h += `<div class="banner spread"><span><b>Nouveau :</b> tu gagnes des étoiles quand tu travailles, et des vraies récompenses ! ${total ? `Tu en as déjà ${total}.` : 'Coche ta première séance pour gagner tes premières étoiles.'}</span><a class="btn" href="#/etoiles">Voir</a></div>`;
  h += `<a class="card starcard" href="#/etoiles"><div class="spread"><div><div class="bigstar sm">★ ${total}</div><div class="muted small">Niveau ${lv.n} · ${esc(lv.nom)}</div></div>
    <div style="flex:1;min-width:150px">${attente.length ? `<div class="small"><b>🎁 Une récompense t’attend :</b> ${esc(attente[0].t)}</div>`
      : next ? `<div class="small">Prochaine récompense : <b>${esc(next.t)}</b></div><div class="bar" style="margin-top:6px"><i style="width:${pct(total - prevN, next.n - prevN)}%"></i></div><div class="muted small">encore ${next.n - total} ★</div>` : ''}</div></div></a>`;
  return h;
}
function viewStars() {
  const r = R(), days = starsByDay(), total = starsTotal(days), lv = niveau(total), td = days[today()];
  const pl = palierList(total), { next, prevN } = nextPalier(total);
  if (r.intro) { r.intro = false; save(); }
  let h = `<a class="back" href="#/">← Accueil</a><h1>Mes récompenses</h1>
    <div class="card" style="text-align:center"><div class="bigstar">★ ${total}</div><div class="muted">étoiles gagnées${td ? ` · +${td.act + td.bonus} aujourd’hui` : ''}</div>
      <h2 style="margin:.5em 0 .3em">Niveau ${lv.n} · ${esc(lv.nom)}</h2><div class="bar"><i style="width:${lv.pct}%"></i></div>
      <div class="muted small" style="margin-top:4px">Encore ${lv.reste} ★ pour le niveau ${lv.n + 1}</div></div>`;
  if (next) h += `<div class="card"><h2>Prochaine récompense</h2><p style="font-size:1.15rem"><b>${esc(next.t)}</b></p>
      <div class="bar"><i style="width:${pct(total - prevN, next.n - prevN)}%"></i></div><div class="muted small" style="margin-top:4px">${total} / ${next.n} ★ · encore ${next.n - total}</div></div>`;
  h += `<div class="card"><h2>Mes paliers</h2>${pl.filter(p => !p.extra || p.n <= total || p === next).map(p => {
      const ok = p.n <= total, don = r.donnees[p.n];
      return `<div class="qrow pal${ok ? ' ok' : ''}"><div><b>${p.n} ★</b> · ${esc(p.t)}${ok ? `<div class="muted small">${don ? `Reçue le ${esc(fdate(don.slice(0, 10), { day: 'numeric', month: 'long' }))} ✓` : 'Débloquée ! Montre-la à maman.'}</div>` : ''}</div>
        <div>${ok ? (don ? '<span aria-label="reçue">🎁</span>' : `<button class="btn light small" data-give="${p.n}">Maman me l’a donnée</button>`) : `<span class="muted small" style="white-space:nowrap">encore ${p.n - total}</span>`}</div></div>`;
    }).join('')}<p class="muted small">La liste se règle avec maman dans les <a href="#/reglages">réglages</a>.</p></div>`;
  const got = BADGES.filter(b => r.badges[b[0]]).length;
  h += `<div class="card"><h2>Mes badges <span class="muted small">${got}/${BADGES.length}</span></h2><div class="bdgs">${BADGES.map(b => `<div class="bdg${r.badges[b[0]] ? ' on' : ''}"><span class="bi" aria-hidden="true">${b[1]}</span><b>${esc(b[2])}</b><span class="small muted">${esc(b[3])}</span></div>`).join('')}</div></div>`;
  h += `<div class="card"><h2>Comment gagner des étoiles</h2><table class="gain">${[
      ['Séance du planning cochée', GAIN.plan], ['Feuille blanche', GAIN.feuille], ['Séance de minuteur terminée', GAIN.pomo], ['Quiz terminé (ou erreurs refaites)', GAIN.quiz],
      ['Séance de cartes (5 cartes ou plus)', GAIN.cartes], ['Fiche de révision lue', GAIN.fiche], ['Phrases ou partie de rédaction', GAIN.redac], ['Série de code notée', GAIN.code],
      ['Bonus : chaque jour où tu travailles', BONUS_JOUR], ['Bonus : 5 jours de suite (puis 10, 15…)', BONUS_SUITE]].map(([l, n]) => `<tr><td>${l}</td><td><b>+${n} ★</b></td></tr>`).join('')}</table>
    <p class="muted small">Ce qui compte, c’est l’effort : même un quiz raté rapporte des étoiles. Tu ne perds jamais tes étoiles. Au maximum ${MAX_JOUR} ★ par jour, sans compter les bonus.</p></div>`;
  app().innerHTML = h;
  $$('[data-give]').forEach(b => b.onclick = () => { r.donnees[b.dataset.give] = nowISO(); save(); confetti(50); render(); });
}
function rewardsLines(from) {
  const r = R(), days = starsByDay(), total = starsTotal(days), lv = niveau(total), out = [];
  out.push(`Étoiles : +${starsTotal(days, from)} sur la période · ${total} au total · niveau ${lv.n} (${lv.nom})`);
  const pl = palierList(total).filter(p => p.n <= total && ((r.atteints[p.n] || '') >= from || !r.donnees[p.n]));
  pl.forEach(p => out.push(`- Récompense « ${p.t} » (${p.n} ★) : ${r.donnees[p.n] ? 'reçue le ' + fdate(r.donnees[p.n].slice(0, 10), { day: 'numeric', month: 'long' }) : 'à lui donner'}`));
  const nb = BADGES.filter(b => (r.badges[b[0]] || '') >= from).map(b => b[2]);
  if (nb.length) out.push(`Badges gagnés : ${nb.join(', ')}`);
  if (r.modif && r.modif.slice(0, 10) >= from) out.push(`La liste des récompenses a été modifiée le ${fdate(r.modif.slice(0, 10), { day: 'numeric', month: 'long' })}.`);
  return out;
}
let palWork = null;
function palierEditor() {
  palWork = paliers().map(x => x.slice());
  return `<div class="card"><h2>Mes récompenses</h2><p class="muted small">À régler avec maman. Tu gagnes des étoiles en travaillant ; à chaque palier, une vraie récompense.</p>
    <div id="pal">${palWork.map((p, i) => `<div class="palrow"><input type="number" min="1" step="1" value="${p[0]}" data-pn="${i}" aria-label="Nombre d’étoiles" class="num"><span>★</span>
      <input type="text" value="${esc(p[1])}" data-pt="${i}" aria-label="Récompense"><button class="btn ghost small" data-pdel="${i}" aria-label="Supprimer ce palier">✕</button></div>`).join('')}</div>
    <div class="tools"><button class="btn light" id="padd">Ajouter un palier</button><button class="btn ghost" id="pdef">Remettre la liste proposée</button></div></div>`;
}
function bindPalierEditor() {
  const r = R(), keep = () => { r.paliers = palWork.map(x => x.slice()); r.modif = nowISO(); save(); };
  $$('[data-pn]').forEach(i => i.addEventListener('change', () => { const v = Math.round(+i.value); if (v > 0) { palWork[+i.dataset.pn][0] = v; keep(); } }));
  $$('[data-pt]').forEach(i => i.addEventListener('input', () => { palWork[+i.dataset.pt][1] = i.value; keep(); }));
  $$('[data-pdel]').forEach(b => b.onclick = () => { if (palWork.length <= 1) return; palWork.splice(+b.dataset.pdel, 1); keep(); render(); });
  $('#padd').onclick = () => { palWork.push([(palWork[palWork.length - 1] || [0])[0] + 100, 'Nouvelle récompense']); keep(); render(); };
  $('#pdef').onclick = () => { r.paliers = null; r.modif = nowISO(); save(); render(); };
}

/* ------------------------------------------------------------------ envoi automatique des résultats à maman
   Réglé dans content.json (envoiAuto) : freq « jour » (chaque soir, dès que l'appli est ouverte après l'heure) ou « semaine » (le dimanche soir).
   Si un soir est manqué, le mail part le lendemain avec tout ce qui manque. */
const AUTO = () => (C && C.envoiAuto && C.envoiAuto.url) ? C.envoiAuto : null;
function appareil() { const u = navigator.userAgent; return /CrOS/.test(u) ? 'le Chromebook' : /Android/.test(u) ? 'le téléphone' : /iPhone|iPad/.test(u) ? 'l’iPhone ou l’iPad' : 'l’ordinateur'; }
function autoSt() { if (!S.auto) S.auto = { lastAt: toDate(today()).toISOString(), lastDay: addDays(today(), -1), queue: [] }; if (!S.auto.queue) S.auto.queue = []; return S.auto; }
function autoDue() {
  const a = AUTO(); if (!a) return null;
  const st = autoSt(), t = today(), h = new Date().getHours(), heure = a.heure ?? 19;
  if (a.freq === 'semaine') {
    if ((toDate(t).getDay() === 0 && h >= heure && st.lastDay < t) || daysBetween(st.lastDay, t) >= 7) return { day: t, kind: 'semaine' };
    return null;
  }
  if (h >= heure && st.lastDay < t) return { day: t, kind: 'jour' };
  if (st.lastDay < addDays(t, -1) && S.log.some(l => l.at > st.lastAt && l.d < t)) return { day: addDays(t, -1), kind: 'rattrapage' };
  return null;
}
function autoText(a, st) {
  const since = st.lastAt, from = ymd(new Date(since)), per = { from, fn: l => l.at > since };
  const r = summary(per), days = starsByDay();
  const when = a.freq === 'semaine' ? 'chaque dimanche soir' : 'chaque soir';
  const texte = `Envoi automatique (${when}), depuis ${appareil()}.\n\n` + reportText(per);
  const resume = { etoiles: starsTotal(days, from), total: starsTotal(days), quiz: r.quiz.length, plan: r.plan.length, pomo: r.pomo, code: r.code.map(l => `${l.s}/${l.n}`).join(' ') };
  return { texte, resume };
}
async function autoPost(a, sujet, texte, resume) {
  const res = await fetch(a.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ jeton: a.jeton, sujet, texte, resume, appareil: appareil() }) });
  let ok = res.ok; try { const j = await res.json(); ok = !!j.ok; } catch (e) { }
  return ok;
}
let autoBusy = false;
async function autoSend() {
  const a = AUTO(); if (!a || autoBusy || !navigator.onLine) return;
  const st = autoSt();
  if (st.fail && Date.now() - st.fail < 10 * 60000) return;   // après un échec, on réessaie 10 minutes plus tard
  autoBusy = true;
  try {
    while (st.queue.length) {
      const m = st.queue[0];
      if (!(await autoPost(a, m.sujet, m.texte, {}))) throw new Error('envoi');
      st.queue.shift(); save();
    }
    const due = autoDue();
    if (due) {
      const now = new Date().toISOString(), { texte, resume } = autoText(a, st);
      const sujet = a.freq === 'semaine' ? `Mes révisions : la semaine jusqu’au ${fdate(due.day, { day: 'numeric', month: 'long' })}`
        : `Mes révisions : ${fdate(due.day)}`;
      if (!(await autoPost(a, sujet, texte, resume))) throw new Error('envoi');
      st.lastAt = now; st.lastDay = due.day; st.sentAt = now; st.fail = 0; save();
      if (location.hash.startsWith('#/resultats') || location.hash.startsWith('#/reglages')) render();
    }
  } catch (e) { st.fail = Date.now(); save(); }
  finally { autoBusy = false; }
}
function autoQueuePalier(p, total) {
  if (!AUTO()) return;
  autoSt().queue.push({ sujet: `Mes révisions : récompense débloquée (${p.t})`,
    texte: `Récompense débloquée le ${fdate(today())} : « ${p.t} » (palier de ${p.n} étoiles).\nTotal : ${total} étoiles.\n\nEnvoyé automatiquement par l’appli Mes révisions (${appareil()}).` });
  save(); setTimeout(autoSend, 1500);
}
function autoInfo() {
  const a = AUTO(); if (!a) return '';
  const st = autoSt(), quand = a.freq === 'semaine' ? 'chaque dimanche soir' : `chaque soir (dès que tu ouvres l’appli après ${a.heure ?? 19} h)`;
  return `<div class="pouce"><b>Envoi automatique</b> Tes résultats partent tout seuls à maman ${quand}, et quand tu débloques une récompense.
    ${st.sentAt ? `<span class="muted small">Dernier envoi : ${esc(fdate(ymd(new Date(st.sentAt)), { weekday: 'long', day: 'numeric', month: 'long' }))}.</span>` : ''}</div>`;
}

/* ------------------------------------------------------------------ réglages */
function applyLook() {
  const r = document.documentElement, g = S.reglages;
  r.style.setProperty('--fs', [18, 20.5, 23][g.taille - 1 || 0] + 'px');
  const dark = g.theme === 'sombre' || (g.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  r.dataset.theme = dark ? 'dark' : 'light';
  const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#15171d' : '#662e9b';
}
function viewSettings() {
  const g = S.reglages;
  app().innerHTML = `<h1>Réglages</h1>
    <div class="card"><label class="field"><span>Mon prénom</span><input type="text" id="prenom" value="${esc(g.prenom)}" autocomplete="given-name"></label>
      <label class="field"><span>Adresse mail de maman (pour envoyer mes résultats)</span><input type="email" id="mail" value="${esc(g.mail)}" autocomplete="off" inputmode="email"></label>
      <div class="field"><span>Taille du texte</span><div class="seg">${[1, 2, 3].map(n => `<button data-taille="${n}" class="${g.taille === n ? 'on' : ''}" style="font-size:${[1, 1.15, 1.3][n - 1]}rem">A${'+'.repeat(n - 1)}</button>`).join('')}</div></div>
      <div class="field"><span>Couleurs</span><div class="seg">${[['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(([k, l]) => `<button data-th="${k}" class="${g.theme === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      ${autoInfo()}
      <div class="field"><span>Lecture à voix haute</span>${sayBtn('Bonjour ! Je lis les questions et les cartes à voix haute.', 'fr-FR', 'Tester la voix')}</div></div>
    ${palierEditor()}
    <div class="card"><h2>Installer l’appli</h2>${standalone() ? '<p>L’appli est installée. 👍</p>' : `
      ${installEvt ? '<button class="btn" id="install2">Installer maintenant</button>' : ''}
      <p><b>Sur le téléphone :</b> dans Chrome, touche le menu ⋮ puis « Installer l’application » (ou « Ajouter à l’écran d’accueil »).</p>
      <p><b>Sur le Chromebook :</b> dans Chrome, clique sur l’icône d’installation à droite de la barre d’adresse, ou menu ⋮ → « Installer Mes révisions ».</p>`}
      <p class="muted small">Une fois ouverte une première fois avec internet, l’appli marche aussi sans connexion. Les nouveaux quiz arrivent dès qu’internet revient.</p></div>
    <div class="card"><h2>Mes données</h2><p class="muted small">Ta progression est enregistrée seulement sur cet appareil. Contenu du ${esc(C.maj)}.</p>
      <button class="btn kob" id="reset">Effacer ma progression</button></div>`;
  $('#prenom').addEventListener('input', e => { g.prenom = e.target.value.trim(); save(); });
  $('#mail').addEventListener('input', e => { g.mail = e.target.value.trim(); save(); });
  $$('[data-taille]').forEach(b => b.onclick = () => { g.taille = +b.dataset.taille; save(); applyLook(); render(); });
  $$('[data-th]').forEach(b => b.onclick = () => { g.theme = b.dataset.th; g.themeChoisi = true; save(); applyLook(); render(); });
  bindPalierEditor();
  const i2 = $('#install2'); if (i2) i2.onclick = async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); };
  $('#reset').onclick = () => { if (confirm('Effacer tous tes scores, tes cartes et ton planning coché ? Ce n’est pas réversible.')) { const keep = S.reglages, pal = S.recomp && S.recomp.paliers; S = blank(); S.reglages = keep; R().paliers = pal; R().intro = false; save(); toast('Progression effacée.'); go('#/'); } };
}

/* ------------------------------------------------------------------ démarrage */
async function start() {
  S = load(); applyLook();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyLook);
  try { await loadContent(); }
  catch (e) { app().innerHTML = `<div class="card"><h2>Pas de connexion</h2><p>Ouvre l’appli une première fois avec internet. Ensuite, elle marchera aussi sans connexion.</p><button class="btn" onclick="location.reload()">Réessayer</button></div>`; return; }
  if (!S.recomp) { R(); rewardsCheck(true); save(); }
  else { const tot = starsTotal(), r = R(); Object.keys(r.atteints).forEach(n => { if (+n > tot && !r.donnees[n]) delete r.atteints[n]; }); }
  if (S.timer && S.timer.run) { tCheck(); if (T().run) { startTLoop(); tWakeOn(); } }
  render();
  setTimeout(autoSend, 3000); setInterval(autoSend, 10 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') autoSend(); });
  window.addEventListener('online', () => autoSend());
  if ('serviceWorker' in navigator && window.isSecureContext) {
    try {
      const hadController = !!navigator.serviceWorker.controller;
      await navigator.serviceWorker.register('sw.js');
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !current) location.reload(); });
    } catch (e) { }
  }
}
start();
