import { Game, roman, pct } from './engine.js?v=32';
import { DISTRICTS, DIDS, HEROES, HIDS, EVENTS, DIRECTIVES, CLASSES, SERVANTS, TILE_GEOM } from './data.js?v=32';
import { COACH } from './coach.js?v=32';
import { RULES } from './rules.js?v=32';
import { suggest } from './ai.js?v=32';
import { MISSIONS, MISSION_SETS, msTokens } from './missions.js?v=32';
import { LEVELS, SOLO_DIRECTIVES, SOLO_EVENTS, PROGRESS_STEPS, ORDER, MOVE_TEXT, DETAIN_TEXT, PRIORITY, ACTION_NAME, EMBLEM_NAMES } from './solo.js?v=32';
import { askGemini } from './gemini.js?v=32';
import { systemPrompt, describeGame, md } from './ask.js?v=32';
import { FIRST_GAME, INTRO, STEPS, OUTRO } from './guide.js?v=32';
const GUIDE_STEPS = Math.max(...Object.keys(STEPS).map(Number)) + 1;

const $ = (s) => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone) document.documentElement.classList.add('ios-safari');

let game = null, cur = null, replay = [];
const ui = { zoom: store.get('gm:zoom', 1), tutorial: true, note: null, seen: new Set(), save: null, hint: null, showHint: false,
  guide: false, step: -1, pages: [], coachMin: false, coachPos: null, coachKey: '' };
// The Guards are yellow wooden figures in the box.
const GUARD = '<svg viewBox="0 0 20 24"><path d="M10 1.5a3.6 3.6 0 0 1 3.6 3.6c0 1.2-.5 2.1-1.3 2.8l4.6 2.2c.9.4 1.4 1.3 1.1 2.2l-.5 1.4c-.3.8-1.2 1.2-2 .9l-1.4-.5.9 7.6c.1.8-.5 1.6-1.4 1.6H6.4c-.9 0-1.5-.8-1.4-1.6l.9-7.6-1.4.5c-.8.3-1.7-.1-2-.9l-.5-1.4c-.3-.9.2-1.8 1.1-2.2l4.6-2.2A3.6 3.6 0 0 1 10 1.5z" fill="#e8b830" stroke="#7a5a10" stroke-width="1"/></svg>';
// Pictures are always plain <img> elements: an iPhone showed CSS background pictures as blank.
const tileImg = (d, cls = '') => `<img class="${cls}" src="img/board/${d}.png" alt="" draggable="false">`;
const portrait = (id, cls) => `<img class="${cls}" src="img/hero/${id}.jpg" alt="" draggable="false">`;
// Directives: art for the small icons, the real card for sheets. Solo ones have their own cards.
const dirInfo = (d) => DIRECTIVES[d] || SOLO_DIRECTIVES[d];
const dirArt = (d) => `img/dir/${SOLO_DIRECTIVES[d]?.img || d}.jpg`;
const V = '?v=32'; // cache-buster for card pictures (bumped by tools/bump-version.py)
const dirCard = (d) => `img/dirc/${d}.jpg${V}`;
const evCard = (id) => `img/event/${evInfo(id)?.none ? 'sback' : id}.jpg${V}`;
// A real card in your hand: the scan fills the card and a short line sits over its foot.
// Landscape cards (Hero, Servant, Mission) lie sideways in a hand of upright cards, or upright in a hand of their own.
function realCard(o, sug, src, { foot = '', warn = '', land = 0, cost = '' } = {}) {
  return `<div class="card acc hcard ${land ? 'land' : ''} ${sug}" data-opt="${o.id}"${land ? ` style="--r:${land}"` : ''}>${cost}<img class="real" src="${src}" alt="" draggable="false">
    ${foot || warn ? `<div class="foot">${foot ? `<small>${esc(foot)}</small>` : ''}${warn ? `<small class="warn">${esc(warn)}</small>` : ''}</div>` : ''}</div>`;
}
const evInfo = (e) => EVENTS[e] || SOLO_EVENTS[e];
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ───────────── title & setup ─────────────
function title() {
  const save = store.get('gm:save');
  app.innerHTML = `<div class="title">
    <h1>The Great Machine</h1><div class="sub">Learn to play <i>City of the Great Machine</i></div>
    <img class="dial" src="img/ui/progress.jpg" alt="">
    <div style="margin-top:18px">
      <button class="btn" data-a="first">Your first game · step by step</button><br>
      ${save ? '<button class="btn alt" data-a="resume">Resume game</button>' : ''}
      <button class="btn alt" data-a="setup">New game</button>
      <button class="btn alt" data-a="setupsolo">Solo mode (Servant cards)</button>
      <button class="btn alt" data-a="rules">Rules</button>
      <button class="btn alt" data-a="ask">Ask Gemini</button>
    </div>
    <p class="sub" style="margin-top:22px;font-size:13px">You play the three Heroes. The computer plays the Great Machine with the One-vs-Many rules, or with the Solo &amp; Co-op deck in Solo mode.<br>Unofficial fan project · art © CrowD Games</p>
  </div>`;
}
let pick = { heroes: ['fowler', 'actress', 'artificer'], plan: 2, tutorial: true, mode: 'ovm', level: 'novice', missions: 0 };
function setup() {
  app.innerHTML = `<div class="title" style="text-align:center">
    <h2 class="cz" style="color:var(--gold)">Choose 3 Heroes</h2>
    <div class="heropick">${HIDS.map(h => `<div class="hc ${pick.heroes.includes(h) ? 'on' : ''}" data-hero="${h}">
      <img src="img/hero/${h}.jpg" alt=""><b>${HEROES[h].role}</b><small>${HEROES[h].name}</small>
      <small>Init ${HEROES[h].init} · max ${HEROES[h].max} Trust</small></div>`).join('')}</div>
    <div class="sub" style="font-size:13px;max-width:520px;margin:0 auto">${pick.heroes.map(h => `<b>${HEROES[h].role}:</b> ${HEROES[h].ability}`).join('<br>')}</div>
    <div class="setrow"><label>The Great Machine plays by</label><div class="seg">
      <button class="${pick.mode === 'ovm' ? 'on' : ''}" data-mode="ovm">One-vs-Many rules</button><button class="${pick.mode === 'solo' ? 'on' : ''}" data-mode="solo">Solo &amp; Co-op cards</button></div></div>
    ${pick.mode === 'solo' ? `<div class="setrow"><label>Difficulty</label>
      <div class="seg wrap">${Object.entries(LEVELS).map(([k, L]) => `<button class="${pick.level === k ? 'on' : ''}" data-level="${k}">${L.name}</button>`).join('')}</div>
      <div class="sub" style="font-size:12.5px;margin-top:4px">${levelText(pick.level)}</div></div>
      <div class="setrow"><label>Missions</label><div class="seg wrap">
        <button class="${!pick.missions ? 'on' : ''}" data-mis="0">None</button>${Object.entries(MISSION_SETS).map(([k, M]) => `<button class="${pick.missions === +k ? 'on' : ''}" data-mis="${k}">${M.name}</button>`).join('')}</div>
      <div class="sub" style="font-size:12.5px;margin-top:4px">${pick.missions ? `Missions ${MISSION_SETS[pick.missions].m.map(m => MISSIONS[m].name).join(', ')}. Each one you complete gives a Riot token, and you need a Riot token to start a Riot. The first two are in play from the start, the third once both are done.` : 'Without Missions you can start Riots from the beginning.'}</div></div>`
    : `<div class="setrow"><label>Master Plan starts at (lower = more time for you)</label>
      <div class="seg">${[1, 2, 3].map(n => `<button class="${pick.plan === n ? 'on' : ''}" data-plan="${n}">${roman(n)}</button>`).join('')}</div></div>`}
    <div class="setrow"><label>Coaching</label><div class="seg">
      <button class="${pick.tutorial ? 'on' : ''}" data-tut="1">Tutorial: notes + hints</button><button class="${!pick.tutorial ? 'on' : ''}" data-tut="0">Just play</button></div></div>
    <button class="btn" data-a="go" ${pick.heroes.length === 3 ? '' : 'disabled'}>Begin</button>
    <button class="btn alt" data-a="title">Back</button>
  </div>`;
}

function levelText(k) {
  const L = LEVELS[k], b = { 1: 'the Master Plan goes back 1 after each successful Riot', 2: 'the 3 Maintenance cards are in the Servant deck', 3: 'Guard Patrol counts as Patrol' };
  return `Master Plan starts at ${roman(L.plan)}. ${L.b.length ? 'Help: ' + L.b.map(x => b[x]).join('; ') + '.' : 'No help.'}${L.note ? ' ' + L.note : ''}`;
}
// ───────────── game start / io ─────────────
function start(opts, answers = []) {
  replay = [...answers];
  ui.save = { opts, answers: [...answers] }; ui.tutorial = opts.tutorial; ui.note = null; ui.seen = new Set(answers.length ? Object.keys(COACH) : []);
  ui.guide = !!opts.guided; ui.step = -1; ui.pages = []; ui.coachMin = false;
  const io = {
    ask: (p) => new Promise(res => {
      ui.step++;
      if (replay.length) { const a = replay.shift(); if (p.options.some(o => o.id === a)) return res(a); replay = []; }
      cur = { p, res }; ui.raised = null;
      if (ui.guide) { // the guided first game: the move to make, why, and any pages to read first
        const sg = suggest(game, p), st = STEPS[ui.step] || {};
        ui.hint = { id: sg.id, why: st.x || sg.why || 'Tap the glowing choice.' }; ui.showHint = true;
        ui.pages = [...(ui.step === 0 ? INTRO : []), ...(st.before || [])];
        if (ui.pages.length) ui.coachMin = false;
      } else { ui.showHint = false; ui.hint = ui.tutorial ? suggest(game, p) : null; }
      if (ui.showHint && ui.hint) ui.raised = ui.hint.id;
      render();
    }),
    log: (text, cls) => { if (!replay.length) { scheduleRender(); callout(text, cls); } },
    coach: (id) => { if (opts.mode === 'solo' && COACH['solo_' + id]) id = 'solo_' + id;
      if (ui.guide || !ui.tutorial || ui.seen.has(id) || !COACH[id]) return; ui.seen.add(id); ui.note = id; ui.coachMin = false; },
    update: () => { if (!replay.length) scheduleRender(); },
    roll: (kind, face) => { if (replay.length) return; showDie(kind, face); },
    flip: (d) => { if (!replay.length) flipToken(d); },
    riot: (d, ok) => { if (!replay.length) banner(ok ? `Riot in ${DISTRICTS[d].short}!<br>Success!` : `Riot in ${DISTRICTS[d].short}…<br>it fails`); },
  };
  game = new Game({ ...opts, io });
  store.set('gm:save', ui.save);
  layout();
  game.run().then(() => { store.set('gm:save', null); cur = null; if (ui.guide && game.s.winner === 'heroes') { ui.pages = [OUTRO]; ui.coachMin = false; } render(); });
}
function answer(id) {
  if (!cur) return;
  if (ui.guide && ui.hint && id !== ui.hint.id) return toast('In the guided game, tap the glowing choice. (☰ → “Play on my own” to leave the guide.)');
  const { res } = cur; cur = null; ui.pages = [];
  ui.save.answers.push(id); store.set('gm:save', ui.save);
  ui.showHint = false; res(id);
}
// Undo: the game is seeded, so replaying every choice but the last rebuilds the exact same position
// (same dice, same moves by the Machine) one choice earlier.
function undo() {
  if (!game || !ui.save?.answers.length) return;
  const answers = ui.save.answers.slice(0, -1), opts = { ...ui.save.opts, guided: ui.guide }, keepZoom = $('#board')?.scrollTop;
  game.io = null; game = null; cur = null; // the old game's script is abandoned mid-question
  start(opts, answers);
  if (keepZoom) $('#board').scrollTop = keepZoom;
  toast('Undone: back one choice');
}
let raf = 0; function scheduleRender() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }

// ───────────── layout ─────────────
function layout() {
  app.innerHTML = `<div id="top"></div><div id="ev"></div>
    <div id="bwrap"><div id="board"><div class="zoom"><button data-z="1">+</button><button data-z="-1">−</button></div><div id="city"></div></div><div id="coach"></div></div>
    <div id="heroes"></div><div id="panel"></div>`;
  render();
}
const set = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } };

function render() {
  if (!game || !$('#top')) return;
  const s = game.s;
  renderTop(s); renderEvent(s); renderCity(s); renderHeroes(s); renderPanel(s); renderCoach(s); markLook(); placeCoach();
  revealEvent(s);
}
// Each round the new City Event card is turned over big, then shrinks into the gold ribbon.
function revealEvent(s) {
  const key = `${s.round}:${s.event}`;
  if (!s.event || s.winner || ui.evShown === key) return;
  ui.evShown = key; document.querySelector('.evreveal')?.remove();
  const e = evInfo(s.event), d = document.createElement('div'); d.className = 'evreveal';
  d.innerHTML = `<div class="evr-in"><small>Round ${s.round} · City Event</small><img src="${evCard(s.event)}" alt="${esc(e.name)}"><small>Tap to continue</small></div>`;
  let gone = false;
  const away = () => { if (gone) return; gone = true; clearTimeout(t);
    const img = d.querySelector('img'), a = img.getBoundingClientRect(), b = $('#ev')?.getBoundingClientRect();
    if (b) img.style.transform = `translate(${b.left + 24 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(.08)`;
    d.classList.add('out'); setTimeout(() => d.remove(), 450); };
  const t = setTimeout(away, 8000);
  d.addEventListener('click', (ev) => { ev.stopPropagation(); away(); });
  document.body.appendChild(d);
}
// The floating coach box over the board (like Holodeck's): guide pages and steps, first-time notes, hint reasons.
// “hide” shrinks it to a pill in the corner.
function renderCoach(s) {
  const box = $('#coach'); let body = '', title = '', btns = '';
  const page = ui.pages[0];
  if (ui.guide) {
    const n = Math.min(ui.step + 1, GUIDE_STEPS);
    if (page) { title = page.t; body = page.x; btns = `<button class="btn small" data-a="next">${ui.pages.length > 1 ? 'Next' : cur ? 'OK, show me' : 'OK'}</button>`; }
    else if (cur && ui.hint) { title = `Step ${n} of ${GUIDE_STEPS}`; body = ui.hint.why; btns = '<button class="btn small alt" data-a="doit">Do it for me</button>'; }
  } else if (ui.note) { const c = COACH[ui.note]; title = c.title; body = c.text; btns = '<button class="btn small" data-a="gotit">Got it</button>'; }
  else if (cur && ui.showHint && ui.hint?.why) { title = 'Hint'; body = ui.hint.why; btns = '<button class="btn small" data-a="doit">Do it for me</button>'; }
  if (!body) { box.className = ''; set(box, ''); return; }
  if (ui.coachKey !== title + body) { ui.coachKey = title + body; ui.coachPos = null; } // new text: back to automatic placing
  if (ui.coachMin) { box.className = 'pill'; set(box, `<button class="cpill" data-a="cshow">${ui.guide ? 'Guide' : 'Coach'} ▸</button>`); return; }
  const top = ui.coachPos ? ui.coachPos === 'top' : box.classList.contains('top');
  box.className = 'open' + (top ? ' top' : '');
  set(box, `<div class="cbox"><div class="chead"><b>${esc(title)}</b><span class="cctl"><button class="x mv" data-a="cmove" title="${top ? 'Move this box down' : 'Move this box up'}">${top ? '▼ down' : '▲ up'}</button><button class="x" data-a="chide">hide</button></span></div><div class="ctext">${esc(body)}</div><div class="cbtns">${btns}</div></div>`);
}
const LOOKS = { plan: '#top .plan', disc: '#top .disc', riots: '[data-a=riotinfo]', bonds: '[data-a=bondinfo]', ev: '#ev', heroes: '#heroes', city: '#city' };
function markLook() {
  document.querySelectorAll('.look').forEach(e => e.classList.remove('look'));
  const l = !ui.coachMin && ui.pages[0]?.look; if (!l) return;
  const el = l.startsWith('d:') ? document.querySelector(`.tile[data-d="${l.slice(2)}"]`) : document.querySelector(LOOKS[l]);
  el?.classList.add('look');
}
function placeCoach() { // keep the box off whatever it's pointing at
  const box = $('#coach'); if (!box.classList.contains('open') || ui.coachPos) return; // you moved it yourself: leave it there
  const tgt = [...document.querySelectorAll('#city .sug, #city .look, #city.look')].map(e => e.getBoundingClientRect());
  const b = $('#bwrap').getBoundingClientRect(), h = box.getBoundingClientRect().height;
  const covers = (top) => tgt.some(r => top ? r.top < b.top + h + 8 : r.bottom > b.bottom - h - 8);
  const top = box.classList.contains('top');
  if (!top && covers(false) && !covers(true)) box.classList.add('top');
  else if (top && covers(true) && !covers(false)) box.classList.remove('top');
  const mv = box.querySelector('.mv'), nowTop = box.classList.contains('top');
  if (mv) { mv.textContent = nowTop ? '▼ down' : '▲ up'; mv.title = nowTop ? 'Move this box down' : 'Move this box up'; }
}
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function renderTop(s) {
  const st = game.stage();
  let bar = ''; for (let i = 0; i < 19; i++) bar += `<i class="${i < 18 ? (i % 3 === 0 && i ? 'sep ' : '') : 'riot '}${i < s.disc ? 'on' : i === s.disc ? 'ptr' : ''}"></i>`;
  // Under each group of 3 slots: its Stage number and the Citizen class that wakes up there (R = Riot Stage: everyone).
  let marks = ''; for (let k = 0; k <= 6; k++) marks += `<span class="${k === st ? 'now' : k < st ? 'past' : ''} ${k === 6 ? 'r' : ''}" style="grid-column:${k === 6 ? 19 : `${k * 3 + 1} / span 3`}">${k === 6 ? 'R' : k}${k >= 1 && k <= 5 ? `<img src="img/cit/${k}.png" alt="">` : ''}</span>`;
  set($('#top'), `
    <div class="stat" data-a="log"><b>${s.round || '–'}</b><small>Round</small></div>
    <div class="stat plan" data-a="planinfo"><b>${roman(s.plan)}</b><small>Plan/XII</small></div>
    <div class="disc" data-a="discinfo"><div class="bar">${bar}</div><div class="marks">${marks}</div>
      <div class="lbl"><span>Discontent ${s.disc}/18</span><span>${st === 6 ? 'Riot Stage!' : `+${3 - s.disc % 3} → ${st === 5 ? 'Riot Stage' : 'Stage ' + (st + 1)}`}</span></div></div>
    <div class="stat" data-a="riotinfo"><b>${game.riotCount()}/3</b><small>Riots${s.ms ? ` · <img class="coin" src="img/ui/riot.png" alt="">${s.riotCards}` : ''}</small></div>
    ${game.solo ? `<div class="stat" data-a="proginfo"><b>${PROGRESS_STEPS[s.prog]}</b><small>Progress</small></div>`
      : `<div class="stat" data-a="bondinfo"><b><img class="coin" src="img/ui/bond1.png" alt="">${s.bonds}</b><small>Bonds</small></div>`}
    <button class="menu" data-a="menu">☰</button>`);
}
function renderEvent(s) {
  const e = s.event && evInfo(s.event);
  const prot = game.solo && e && !e.countdown ? `<span class="pl prot">🛡 ${Array.isArray(e.prot) ? e.prot.map(d => DISTRICTS[d].short).join(' or ') : 'pay 2 Trust'}</span>` : '';
  set($('#ev'), e ? `<span class="nm">${esc(e.name)}</span>${prot}<span class="pl">${game.solo ? 'Plan holds if ' + esc(e.safe) : 'Plan advances if ' + esc(e.plan)}</span>
    <span class="dirs">${s.dirPub.map(d => `<img src="${dirArt(d)}" alt="${dirInfo(d).name}">`).join('')}${s.dirHand.length ? `<small style="color:var(--dim)">+${s.dirHand.length}✋</small>` : ''}</span>`
    : '<span class="pl">Setting up the City…</span>');
}
function targets() {
  const t = { d: new Set(), c: new Set(), h: new Set(), place: [] };
  if (!cur) return t;
  for (const o of cur.p.options) {
    if (o.id.startsWith('d:') && cur.p.kind !== 'access') t.d.add(o.id.slice(2));
    if (cur.p.kind === 'access' && o.d && o.hero === cur.p.hero && o.id === 'd:' + o.d) t.d.add(o.d);
    if (o.id.startsWith('c:')) t.c.add(+o.id.slice(2));
    if (o.id.startsWith('h:')) t.h.add(o.id.slice(2));
    if (o.place) t.place.push(o);
  }
  return t;
}
function citHTML(t, hl, sug) { // long press on a Citizen shows its token (the face only if you know it)
  // Tokens fill their printed square and turn like the real ones, so the right corner of the square shows through:
  // face-down = token outline (top-left), identified = green dot (bottom-left), face-up = portrait outline (bottom-right).
  // An identified token shows its face (the other side of the same token, same size), turned so its notch sits over the
  // green dot; a revealed one lies face-up the normal way round.
  const opt = hl ? `data-opt="c:${t.id}"` : '';
  const cls = `tok ${hl ? 'hl' : ''} ${sug ? 'sug' : ''}`;
  if (t.rev) return `<div class="${cls} rev ${game.isActive(t) ? '' : 'off'}" ${opt}><img src="img/cit/${t.k}.png" alt=""></div>`;
  if (t.ident) return `<div class="${cls} idn" ${opt}><img class="turned" src="img/cit/${t.k}.png" alt=""></div>`;
  return `<div class="${cls} back" ${opt}><img src="img/cit/back.png" alt=""></div>`;
}
function renderCity(s) {
  const board = $('#board'), w = board.clientWidth || 360, bh = board.clientHeight || 400;
  const L = s.layout, maxX = Math.max(...DIDS.map(d => L[d].x + (L[d].v ? 1 : 2))), maxY = Math.max(...DIDS.map(d => L[d].y + (L[d].v ? 2 : 1)));
  const T = targets(), sugId = ui.showHint && ui.hint ? ui.hint.id : null;
  const extra = T.place.length ? 2 : 0; // room for outlines outside the City
  const U = Math.max(48, Math.floor(Math.min((w - 16) / (maxX + extra * 2), (bh - 16) / (maxY + extra * 2))) * ui.zoom);
  const ox = extra, oy = extra;
  const city = $('#city'); city.style.setProperty('--u', U + 'px');
  city.style.width = (maxX + 2 * extra) * U + 'px'; city.style.height = (maxY + 2 * extra) * U + 'px';
  const gap = 3;
  let html = '';
  for (const d of DIDS) {
    const t = L[d], D = s.D[d], k = DISTRICTS[d].kind, R = game.rect(d), G = TILE_GEOM[k];
    const hl = T.d.has(d), sug = sugId === 'd:' + d;
    const W = 2 * U - gap, H = U - gap; // the face is always drawn horizontally, then turned for vertical tiles
    const pct = ([x, y, w, h]) => `left:${x / G.w * 100}%;top:${y / G.h * 100}%;width:${w / G.w * 100}%;height:${h / G.h * 100}%`;
    let gs = ''; G.g.forEach((r, i) => { if (i < D.g) gs += `<div class="g ${i >= D.g - (D.s || 0) ? 'sp' : ''}" style="${pct(r)}">${GUARD}</div>`; else if (i < D.g + D.b) gs += `<div class="g br" style="${pct(r)}">${GUARD}</div>`; });
    const cr = typeof G.c === 'function' ? G.c(DISTRICTS[d].cs) : G.c;
    const cs = D.cits.map((c, i) => c === null ? '' : `<div class="cq" style="${pct(cr[i])}">${citHTML(s.tok[c], T.c.has(c), sugId === 'c:' + c)}</div>`).join('');
    const pcs = s.heroes.filter(h => h.at === d).map(h => portrait(h.id, `pc ${s.active === h.id ? 'act' : ''}`)).join('')
      + s.servants.filter(v => v.at === d).map(v => portrait(v.id, `pc sv ${(v.card?.t === 'maint' && s.phase !== 'opening') || v.off ? 'maint' : ''}`).replace('<img', `<img data-big="img/servant/${v.id}.jpg${V}"`)).join('');
    const tal = tally(s, d);
    html += `<div class="tile ${k} ${t.v ? 'v' : 'h'} ${(s.gmMarks || []).includes(d) ? 'gmm' : ''} ${hl ? 'hl' : ''} ${sug ? 'sug' : ''} ${T.d.size && !hl ? 'dim' : ''}" data-d="${d}" ${hl ? `data-opt="${cur.p.kind === 'access' ? cur.p.options.find(o => o.d === d).id : 'd:' + d}"` : ''}
      style="left:${(R.x + ox) * U + gap / 2}px;top:${(R.y + oy) * U + gap / 2}px;width:${R.w * U - gap}px;height:${R.h * U - gap}px">
      <div class="face" style="width:${W}px;height:${H}px">${tileImg(d, 'fimg')}
        ${gs}${cs}<div class="pcs" style="${pct(G.window)}">${pcs}</div>
        ${game.solo && Array.isArray(evInfo(s.event)?.prot) && evInfo(s.event).prot.includes(d) ? `<span class="shield ${s.heroes.some(h => (s.phase === 'heroes' || s.phase === 'closing' ? h.at : h.choice || h.at) === d) ? 'ok' : ''}" title="Security Protocol: end the round with a Hero here">🛡</span>` : ''}
        ${s.ms ? `<div class="mtoks">${msTokens(game, d).map(x => `<span title="${esc(x.title)}"><img src="${x.img}" alt="">${x.n ? `<b>${x.n}</b>` : ''}</span>`).join('')}</div>` : ''}
        ${s.raids.includes(d) ? '<img class="badge raid" src="img/ui/raid.png" alt="Raid">' : ''}${s.riotTok.includes(d) ? '<img class="badge riot" src="img/ui/riot.png" alt="Riot">' : ''}
      </div>${tal}</div>`;
  }
  for (const o of T.place) { const p = o.place, w2 = p.v ? 1 : 2, h2 = p.v ? 2 : 1;
    html += `<div class="ghost" data-opt="${o.id}" style="left:${(p.x + ox) * U + 2}px;top:${(p.y + oy) * U + 2}px;width:${w2 * U - 4}px;height:${h2 * U - 4}px"></div>`; }
  set(city, html);
}
// The Riot sum for a District, from what the Heroes know: active Citizens (✊) and face-down ones (?) against
// working Guards plus known Traitors (🛡). Green when the known active Citizens already win.
function tally(s, d) {
  if (s.riotTok.includes(d)) return '<div class="tally done" title="Riot done here">✓ Riot</div>';
  const D = s.D[d]; let act = 0, unk = 0, tr = 0;
  for (const c of D.cits) { if (c === null) continue; const t = s.tok[c];
    if (!t.rev && !t.ident) unk++; else if (t.k === 'T') tr++; else if (game.isActive(t)) act++; }
  if (!act && !unk && !D.g && !tr) return '';
  const def = D.g + tr, cls = act > def ? 'win' : act + unk > def ? 'maybe' : '';
  return `<div class="tally ${cls}" title="Riot check: ${act} active Citizens${unk ? `, ${unk} face-down` : ''} vs ${D.g} Guards${tr ? ` + ${tr} Traitors` : ''}">✊${act}${unk ? `<i>+${unk}?</i>` : ''}<span>vs</span>🛡${def}</div>`;
}
function goingTo(s, h) { // show “→ destination” only until the Hero has actually moved
  if (!h.choice || h.choice === h.at || !['access', 'gm', 'heroes'].includes(s.phase)) return false;
  if (s.phase !== 'heroes') return true;
  const ids = s.heroes.map(x => x.id); return ids.indexOf(h.id) > ids.indexOf(s.active);
}
function renderHeroes(s) {
  const T = targets();
  set($('#heroes'), s.heroes.map(h => {
    const ch = h.choice && (s.phase === 'access' || s.phase === 'gm' || (s.phase === 'heroes' && s.active !== h.id && !h.moved));
    return `<div class="hchip ${s.active === h.id || cur?.p.hero === h.id ? 'act' : ''} ${T.h.has(h.id) ? 'hl' : ''}" data-hero="${h.id}" ${T.h.has(h.id) ? `data-opt="h:${h.id}"` : ''}>
      <img src="img/hero/${h.id}.jpg" alt="">${h.emblem ? `<img class="emb" src="img/emblem/${h.emblem}.png" alt="">` : ''}<div><b>${HEROES[h.id].role}</b>
      <small><img class="coin" src="img/ui/trust1.png" alt=""><span class="tr">${h.trust}</span>/${HEROES[h.id].max}</small>
      <small class="loc">${DISTRICTS[h.at].short}${goingTo(s, h) ? ' → ' + DISTRICTS[h.choice].short : ''}</small></div></div>`;
  }).join(''));
}
// Every choice is a card in your hand. Action cards use the game's own pictures.
const ACTION_ART = {
  incite: ['img/ui/progress.jpg', 'cover'], attack: ['img/ui/die-a3.png', 'contain'], identify: ['img/cit/back.png', 'contain'],
  movecit: ['img/cit/3.png', 'contain'], riot: ['img/ui/riot.png', 'contain'], gain: ['img/ui/trust1.png', 'contain'],
  physician: ['img/hero/physician.jpg', 'contain'], 'ms:control': ['img/mtok/control.png', 'contain'], 'ms:lead5': ['img/ui/trust1.png', 'contain'],
};
const ACTION_TILE = { 'sp:central': 'central', 'sp:repos': 'nexus', 'sp:trust3': 'nexus', 'sp:cancel': 'tower', 'sp:retrieve': 'tower',
  'sp:discard': 'citadel', 'sp:free': 'citadel', 'ev:amnesty': 'citadel', 'ev:execution': 'tower' };
const isSmall = (o) => o.small || ['done', 'end', 'no'].includes(o.id);
function actionCard(o, p, sug) {
  const left = o.cost !== undefined && p.hero && o.id !== 'attack' ? game.hero(p.hero).trust - o.cost : null;
  const art = ACTION_TILE[o.id] ? `<div class="pic">${tileImg(ACTION_TILE[o.id])}</div>`
    : ACTION_ART[o.id] ? `<div class="pic art ${ACTION_ART[o.id][1]}"><img src="${ACTION_ART[o.id][0]}" alt=""></div>` : '<div class="pic"></div>';
  const cost = o.cost === undefined ? '' : `<span class="ccost">${o.cost || 'free'}${o.cost ? '<img class="coin" src="img/ui/trust1.png" alt="">' : ''}</span>`;
  const foot = o.label + (left !== null && o.cost ? ` · ${left} left` : '');
  // Special Actions belong to the Major District you stand in: its Access card. Event Actions: the City Event card.
  if (o.id.startsWith('sp:') && p.hero && ACTION_TILE[o.id]) return realCard(o, sug, `img/access/${p.hero}-${ACTION_TILE[o.id]}.jpg${V}`, { foot, cost });
  if (o.id.startsWith('ev:') && game.s.event) return realCard(o, sug, evCard(game.s.event), { foot, cost });
  if (HEROES[o.id]) return realCard(o, sug, `img/herocard/${o.id}.jpg${V}`, { foot, cost, land: 1.72 });
  return `<div class="card act hcard ${sug}" data-opt="${o.id}">${cost}${art}<b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}${left !== null && o.cost ? ` · ${left} left` : ''}</small>` : ''}</div>`;
}
// A yes/no question the City Event asks ("Win over the Judges: …"): the yes answers are the Event card itself.
const evYes = (o, p) => p.kind === 'yes' && !isSmall(o) && game.s.event && p.text.startsWith(evInfo(game.s.event)?.name + ':');
function optionHTML(o, p) {
  const sug = ui.showHint && ui.hint && ui.hint.id === o.id ? 'sug' : '';
  if (o.card === 'access') {
    const d = o.d, k = DISTRICTS[d].kind, D = game.s.D[d];
    const h = p.kind === 'access' && p.hero ? game.hero(p.hero) : null, cost = h ? game.route(h, d).cost : null;
    const pic = `<div class="pic">${tileImg(d)}</div>`;
    let line = '', warn = '';
    if (h) {
      line = d === h.at ? 'Stay · free' : `${cost} Trust to get there`;
      if (cost > h.trust) warn = `Short ${cost - h.trust}: Escape die!`;
      else if (game.solo && game.servantsIn(d).length) warn = 'A Servant is here now (they move before you)';
      else if (game.solo && game.s.servants.some(v => game.nbrs(v.at).includes(d))) line += ' · Servant next door';
      else if (game.servantsIn(d).length) warn = 'A Servant is there';
      else if (game.s.riotTok.includes(d)) warn = 'Riot already done';
    }
    // The real Access card (photographed from the game), with the cost line over its foot.
    const owner = o.hero || p.hero;
    if (owner) return `<div class="card acc hcard ${sug}" data-opt="${o.id}"><img class="real" src="img/access/${owner}-${d}.jpg${V}" alt="${DISTRICTS[d].name}" draggable="false">
      ${line || warn ? `<div class="foot">${line ? `<small>${line}</small>` : ''}${warn ? `<small class="warn">${warn}</small>` : ''}</div>` : ''}</div>`;
    return `<div class="card hcard ${sug}" data-opt="${o.id}">${pic}<b>${DISTRICTS[d].short}</b>
      <small>${line}</small>${warn ? `<small class="warn">${warn}</small>` : ''}</div>`;
  }
  if (o.id.startsWith('v:')) { const v = o.id.slice(2);
    return realCard(o, sug, `img/servant/${v}.jpg${V}`, { foot: `${o.label}: can't detain you`, land: 1.72 }); }
  if (o.id.startsWith('i:') && o.cit === undefined) {
    const [, k, a] = o.id.split(':'), h = p.hero && game.hero(p.hero);
    if (o.ms) return realCard(o, sug, `img/mission/${o.ms}.jpg${V}`, { foot: o.label + (o.sub ? ` · ${o.sub}` : ''), land: 1.35 });
    // only work out the picture for this kind of choice (some need a Hero that other kinds don't have)
    const emb = (x) => x?.emblem ? `img/emblem/${x.emblem}.png` : 'img/ui/trust1.png';
    const art = k === 'ht' || k === 'give' ? emb(h) : k === 'take' ? emb(game.hero(a)) : k === 'ord' ? `img/hero/${a}.jpg`
      : { roll: 'img/ui/die-a3.png', rise: 'img/mtok/intel.png', bond: 'img/ui/bond1.png' }[k] || 'img/ui/trust1.png';
    return `<div class="card act hcard ${sug}" data-opt="${o.id}"><div class="pic art contain"><img src="${art}" alt=""></div><b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</div>`;
  }
  if (o.dir) return realCard(o, sug, dirCard(o.dir), { foot: dirInfo(o.dir).name });
  if (o.heroCard) { const h = game.hero(o.heroCard);
    return realCard(o, sug, `img/herocard/${o.heroCard}.jpg${V}`, { foot: `${HEROES[o.heroCard].role} · ${h.trust}/${HEROES[o.heroCard].max} Trust`, land: 1.72 }); }
  if (evYes(o, p)) return realCard(o, sug, evCard(game.s.event), { foot: o.label });
  if (o.cit !== undefined) { const t = game.s.tok[o.cit];
    return `<div class="card cit hcard ${sug}" data-opt="${o.id}">${t.ident || t.rev ? `<img src="img/cit/${t.k}.png">` : '<img src="img/cit/back.png">'}<b>${t.ident || t.rev ? CLASSES[t.k] : 'Unknown'}</b><small>${esc(o.label.replace('Citizen', '').trim() || DISTRICTS[game.citAt(o.cit)]?.short || '')}</small></div>`; }
  if (o.id.startsWith('d:') && DISTRICTS[o.id.slice(2)]) { const d = o.id.slice(2); // a District to pick (not a trip): the District's mini card
    const who = p.hero || game.s.active || game.s.heroes[0].id, sub = o.label.replace(DISTRICTS[d].name, '').replace(/[()]/g, '').trim();
    return `<div class="card acc hcard ${sug}" data-opt="${o.id}"><img class="real" src="img/access/${who}-${d}.jpg${V}" alt="${DISTRICTS[d].name}" draggable="false">
      ${sub ? `<div class="foot"><small>${esc(sub)}</small></div>` : ''}</div>`; }
  if (p.kind === 'action' && !isSmall(o)) return actionCard(o, p, sug);
  if (o.id.startsWith('n:')) return `<button class="coinbtn ${sug}" data-opt="${o.id}"><img src="img/ui/trust1.png" alt=""><b>${o.id.slice(2)}</b>${o.sub ? `<small>${esc(o.sub.replace(' to break it', ''))}</small>` : ''}</button>`;
  const left = o.cost !== undefined && p.hero && o.id !== 'attack' ? game.hero(p.hero).trust - o.cost : null;
  return `<button class="opt ${o.small ? 'small' : ''} ${sug}" data-opt="${o.id}">${o.cost !== undefined ? `<span class="cost">${o.cost ? o.cost : 'free'}<img class="coin" src="img/ui/trust1.png" alt=""></span>` : ''}<b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}${left !== null && o.cost ? ` · ${left} left` : ''}</small>` : ''}</button>`;
}
// Lay the cards out as a fanned hand. Tap a card to lift it; tap it again to play it.
function handHTML(items) {
  const wide = items.every(i => i.html.includes('class="card acc hcard land'));
  const n = items.length, W = Math.max(280, ($('#panel')?.clientWidth || 360) - 20), cw = wide ? Math.min(150, W - 20) : n > 6 ? 80 : 88;
  const step = n > 1 ? Math.min(cw + 8, (W - cw) / (n - 1)) : 0, x0 = (W - (step * (n - 1) + cw)) / 2;
  return `<div class="hand ${wide ? 'wide' : ''}" style="--cw:${cw}px;width:${W}px">${items.map(({ o, html }, i) => {
    const off = i - (n - 1) / 2, up = ui.raised === o.id;
    const tf = up ? 'translateY(-20px) scale(1.05)' : `rotate(${(off * (step < cw ? 2 : 1)).toFixed(1)}deg) translateY(${(off * off * (step < cw ? 1 : .4)).toFixed(1)}px)`;
    return html.replace('class="card', `style="left:${(x0 + i * step).toFixed(1)}px;transform:${tf};z-index:${up ? 99 : i + 1}" class="card ${up ? 'up' : ''}`);
  }).join('')}</div>`;
}
function renderPanel(s) {
  const panel = $('#panel');
  let html = '';
  const recent = game.lines.filter(l => l.round === s.round && l.cls !== 'round').slice(cur && !s.winner ? -2 : -4);
  if (recent.length) html += `<div class="feed">${recent.map(l => `<div class="${l.cls}">${esc(l.text)}</div>`).join('')}</div>`;
  if (s.winner) {
    html += `<div class="over"><h2 class="cz" style="color:${s.winner === 'heroes' ? 'var(--green)' : 'var(--red)'}">${s.winner === 'heroes' ? 'Revolution! You win.' : 'The Great Machine wins.'}</h2>
      <p>${s.winner === 'heroes' ? `${game.riotCount()} successful Riots in ${s.round} rounds.` : `The Master Plan reached XII in round ${s.round}.`}</p>
      <button class="btn" data-a="setup">${ui.guide ? 'New game' : 'Play again'}</button><button class="btn alt" data-a="undo">↶ Undo last move</button><button class="btn alt" data-a="log">Read the log</button></div>`;
  } else if (cur) {
    const p = cur.p;
    const isCard = (o) => !isSmall(o) && (/^(i|v):/.test(o.id) || o.card || o.dir || o.heroCard || o.cit !== undefined || (o.id.startsWith('d:') && DISTRICTS[o.id.slice(2)]) || p.kind === 'action' || evYes(o, p));
    const cards = p.options.filter(isCard), coins = p.options.filter(o => o.id.startsWith('n:')), place = p.options.filter(o => o.place);
    const rest = p.options.filter(o => !cards.includes(o) && !coins.includes(o) && !place.includes(o));
    html += `${ui.save.answers.length ? '<button class="undo" data-a="undo">↶ Undo</button>' : ''}<button class="undo" data-a="ask">💬 Ask</button><div class="prompt">${p.hero ? `<img src="img/hero/${p.hero}.jpg" style="width:24px;height:24px;border-radius:50%;vertical-align:-6px;margin-right:6px">` : ''}${esc(p.text)}</div>`;
    if (cards.length) html += handHTML(cards.map(o => ({ o, html: optionHTML(o, p) })));
    if (coins.length) html += `<div class="coins">${coins.map(o => optionHTML(o, p)).join('')}</div>`;
    if (place.length) html += '<p class="dim" style="margin:4px 0">Tap a glowing outline on the board.</p>';
    if (rest.length) html += `<div class="opts">${rest.map(o => optionHTML(o, p)).join('')}</div>`;
    if (ui.hint && !ui.guide) html += `<div class="hintbar"><button class="btn small alt" data-a="hint">${ui.showHint ? 'Hide hint' : '💡 Hint'}</button></div>`;
  } else html += '<div class="prompt" style="color:var(--dim)">…</div>';
  set(panel, html);
  const sg = panel.querySelector('.cards .sug'); // bring the glowing card into view
  if (sg && cur && ui.scrolledFor !== cur) { ui.scrolledFor = cur; sg.scrollIntoView({ block: 'nearest', inline: 'center' }); }
}

// ───────────── sheets ─────────────
function openSheet(title, body) { sheet.innerHTML = `<div class="box"><h2>${title}<button class="btn small alt" data-a="close">Close</button></h2>${body}</div>`; sheet.classList.remove('hidden'); }
function closeSheet() { sheet.classList.add('hidden'); sheet.innerHTML = ''; }
function districtSheet(d) {
  const s = game.s, D = s.D[d], cits = game.citsIn(d);
  const acts = { central: 'Rouse the Square: Discontent + (Citizens − Guards).', nexus: 'Reposition a District, or give any Hero 3 free Trust.',
    tower: 'Cancel a published Directive, or give back a forfeited Access card.', citadel: 'Discard a Directive from the Machine\'s hand, or free an arrested Citizen.' };
  openSheet(`<img class="dtok" src="img/dtok/${d}.png" alt="">${DISTRICTS[d].name}`, `<div style="max-width:520px;margin:0 auto 8px">${tileImg(d, 'sheetimg')}</div>
    <p>${DISTRICTS[d].kind === 'minor' ? 'Minor District — Heroes can take the <b>Incitement</b> Action here (Discontent +1).' : 'Major District — Hero Special Action: ' + acts[d]}</p>
    <p><b>Guards:</b> ${D.g} working${D.s ? ` (${D.s} special — 1 Trust cheaper to break)` : ''}${D.b ? `, ${D.b} broken` : ''} (room for ${DISTRICTS[d].gs}). Leaving costs <b>${game.costGuards(d)} Trust</b>.</p>
    <p><b>Connected to:</b> ${game.nbrs(d).map(n => DISTRICTS[n].name).join(', ')}.</p>
    <h3>Famous Citizens (${cits.length}/${DISTRICTS[d].cs})</h3>
    <div class="dist-cits">${cits.map(t => `<div class="card cit">${t.ident || t.rev ? `<img src="img/cit/${t.k}.png">` : '<img src="img/cit/back.png">'}<b>${t.ident || t.rev ? CLASSES[t.k] : 'Unknown'}</b><small>${t.rev ? (game.isActive(t) ? 'revealed · active' : 'revealed') : t.ident ? (game.isActive(t) ? 'identified · active' : 'identified') : 'face-down'}</small></div>`).join('') || '<i>none</i>'}</div>
    ${(s.gmMarks || []).includes(d) ? `<h3>The Machine here this round</h3><ul>${game.lines.filter(l => l.round === s.round && l.cls === 'gm' && l.text.includes(DISTRICTS[d].name)).map(l => `<li>${esc(l.text)}</li>`).join('')}</ul>` : ''}
    ${s.riotTok.includes(d) ? '<p>✊ A Riot already succeeded here.</p>' : ''}${s.raids.includes(d) ? `<p style="color:#ff8a70">⚠ Raid token: ${game.solo ? 'Servants here take 2 Actions (it leaves when no active Citizens remain).' : 'any Hero who ends their move here is detained.'}</p>` : ''}`);
}
function eventSheet() {
  const s = game.s, e = evInfo(s.event);
  const card = `<img class="realcard ev" src="${evCard(s.event)}" alt="${esc(e.name)}">`;
  const text = game.solo
    ? `<h3>${e.name}</h3>${e.countdown ? '' : `<span class="k">🛡 Security Protocol</span>${Array.isArray(e.prot) ? `Stopped if a Hero ends the round in ${e.prot.map(d => DISTRICTS[d].name).join(' or ')}.` : 'Stopped if the Heroes discard 2 Trust together at round\'s end.'} Otherwise a special Guard joins the City.
      <span class="k">Breakthrough (only if the Protocol was stopped)</span>${e.bt}`}
      <span class="k">The Master Plan does not advance if…</span>${e.safe}${e.sup ? `<span class="k">This round</span>${e.sup}` : ''}`
    : `<h3>${e.name}</h3><span class="k">This round:</span>${e.now}<span class="k">The Master Plan advances if…</span>${e.plan}`;
  const servants = game.solo ? `<h3>The Servants this round</h3><div class="srow">${ORDER.map(id => { const v = s.servants.find(x => x.id === id), mv = s.mvShown?.[id];
      return `<div class="sv"><img class="realcard" src="img/servant/${id}.jpg${V}" alt="${SERVANTS[id].name}">${mv ? `<img class="realcard mv" src="img/move/${mv.startsWith('maint') ? 'maint' : mv}.jpg${V}" alt="">` : ''}
        <small><b>${SERVANTS[id].name}</b> · in ${DISTRICTS[v.at].short}<br>${PRIORITY[id].map(a => ACTION_NAME[a]).join(' → ')}<br>Detains: ${DETAIN_TEXT[id]}</small></div>`; }).join('')}</div>
      <p>Servant Movement deck: ${s.mvDeck.length} left. ${s.sgRes} special Guards in reserve. Progress marker at <b>${PROGRESS_STEPS[s.prog]}</b>.</p>` : '';
  const ms = s.ms, mission = ms ? `<h3>Missions · ${MISSION_SETS[ms.set].name} · Riot tokens: ${s.riotCards}</h3><div class="srow">${MISSION_SETS[ms.set].m.map(id => {
      const st = ms.done.includes(id) ? '✅ Complete' : ms.live.includes(id) ? '▶ In play' : '⏳ After the first two';
      return `<div class="sv"><img class="realcard mcard" src="img/mission/${id}.jpg${V}" alt="${MISSIONS[id].name}"><small><b>${MISSIONS[id].name}</b> · ${st}<br><b>Objective:</b> ${MISSIONS[id].obj}<br>${MISSIONS[id].how}<br><b>Reward:</b> ${MISSIONS[id].adv}</small></div>`; }).join('')}</div>` : '';
  openSheet('City Event', `<div class="evwrap">${card}<div class="evcard">${text}</div></div>${mission}${servants}
    <h3>Published Directives (${s.dirPub.length}/3)</h3>
    <div class="cards">${s.dirPub.map(d => `<div class="dcard"><img class="realcard" src="${dirCard(d)}" alt="${dirInfo(d).name}"><small>${dirInfo(d).text}</small></div>`).join('') || '<i>None yet.</i>'}</div>
    <p>The Machine holds <b>${s.dirHand.length}</b> unpublished Directive${s.dirHand.length === 1 ? '' : 's'}; ${s.dirDeck.length} left in the deck.</p>
    <p>City Events left: ${s.evDeck.length} (then <i>The Countdown</i>).</p>`);
}
function progressSheet() {
  const s = game.s;
  openSheet('Progress marker', `<p>In Solo mode the Great Machine has no Bonds. Instead a <b>Progress marker</b> walks backwards round the Discontent track: Zero → Riot → 5 → 4 → 3 → 2 → 1.</p>
    <p>When it reaches the current Stage of Discontent (now <b>${game.stage() === 6 ? 'the Riot Stage' : 'Stage ' + game.stage()}</b>), it goes back to Zero and the <b>Master Plan advances by 1</b>. So the higher Discontent climbs, the sooner that happens.</p>
    <p>It moves when a Servant takes the District Action in a Minor District (+1) or on the Central Square (+Citizens − Guards), when Phantasmer detains a Hero (+3), and when a special Guard can't be placed (+1).</p>
    <p>It's at <b>${PROGRESS_STEPS[s.prog]}</b> now.</p>`);
}
function heroSheet(id) {
  const h = game.hero(id), H = HEROES[id];
  openSheet(`${H.name} · ${H.role}`, `<p><img class="realcard hcardimg" src="img/herocard/${id}.jpg${V}" alt="">${H.ability}</p>
    ${h.emblem ? `<p><img class="emb big" src="img/emblem/${h.emblem}.png" alt=""> Tracking cards with the ${EMBLEM_NAMES[h.emblem]} send a Servant to wherever the ${H.role} is.</p>` : ''}
    <p>Initiative ${H.init} · Trust <b>${h.trust}</b>/${H.max} · in ${DISTRICTS[h.at].name}</p><div style="clear:both"></div>
    <h3>Access cards in hand (${h.hand.length})</h3><p>${h.hand.map(d => DISTRICTS[d].short).join(', ')}</p>
    <h3>Forfeited (${h.lost.length})</h3><p>${h.lost.map(d => DISTRICTS[d].short).join(', ') || '—'}</p>
    ${game.solo ? '' : `<p style="color:var(--dim);font-size:13px">The Machine has only seen these forfeited: ${game.s.gmSeen[id].map(d => DISTRICTS[d].short).join(', ') || 'none'}.</p>`}`);
}
function logSheet() { openSheet('Log', `<div class="log">${game.lines.map(l => `<div class="${l.cls}">${esc(l.text)}</div>`).join('')}</div>`);
  sheet.querySelector('.box').scrollTop = 1e6; }
function menuSheet() {
  openSheet('Menu', `<button class="btn alt" data-a="rules">Rules</button><button class="btn alt" data-a="log">Log</button>
    <button class="btn alt" data-a="evsheet">City Event & Directives</button>
    ${ui.guide ? '<button class="btn alt" data-a="leaveguide">Play on my own (leave the guide)</button>' : `<button class="btn alt" data-a="tut">${ui.tutorial ? 'Turn hints off' : 'Turn hints on'}</button>`}
    <button class="btn alt" data-a="replaynotes">Show coach notes again</button>
    <button class="btn alt" data-a="ask">💬 Ask Gemini a question</button>
    ${ui.save?.answers.length ? '<button class="btn alt" data-a="undo">↶ Undo last choice</button>' : ''}
    <button class="btn" data-a="quit">Quit to title</button>`);
}
// ───────────── Ask Gemini (like Deck Checkup) ─────────────
// The key lives in this browser only. Deck Checkup (arkham-deck-helper) is on the same github.io site, so a key saved
// there is picked up here too.
const KEY = 'gm:geminiKey';
function geminiKey() { try { return localStorage.getItem(KEY) || (localStorage.getItem('gm:noShared') ? '' : localStorage.getItem('deckcheckup.geminiKey')) || ''; } catch { return ''; } }
const ask = { turns: [], busy: false, abort: null, live: '', msg: '', keyEdit: false, withGame: true };
function askSheet() {
  const key = geminiKey(), inGame = !!(game && !game.s.winner);
  let body;
  if (!key || ask.keyEdit) {
    body = `<p>Ask anything about the rules, the card you're looking at, or what to do next. The answers come from Google's <b>Gemini</b> and need a free key, set up once on each device.</p>
      <ol><li>Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and sign in with Google.</li>
      <li>Tap <b>Create API key</b>, then copy it.</li><li>Paste it here and tap Save.</li></ol>
      <p class="dim">The key is kept only in this browser and is sent only to Google. If you already added one in Deck Checkup on this device, it's used automatically.</p>
      <div class="askrow"><input id="gkey" type="password" autocomplete="off" placeholder="AIza…" value="${esc(ask.keyEdit ? key : '')}"><button class="btn small" data-a="keysave">Save</button></div>
      ${ask.keyEdit ? '<button class="btn small alt" data-a="keycancel">Cancel</button>' : ''}`;
  } else {
    const chips = inGame ? ['What should I do now, and why?', 'Explain this round\'s City Event', 'Why did the Machine do that?', 'Where could I start a Riot?']
      : ['How does a Riot work?', 'What are the most common beginner mistakes?', 'How do Raids and detainment work?'];
    body = `<div class="chat">${ask.turns.map(t => t.role === 'user' ? `<div class="q">${esc(t.show || t.text)}</div>` : `<div class="a">${md(t.text)}</div>`).join('')}
        ${ask.busy ? `<div class="a" id="askLive">${ask.live ? md(ask.live) : '<i class="dim">Gemini is thinking…</i>'}</div>` : ''}</div>
      ${ask.msg ? `<p class="askmsg">${esc(ask.msg)}</p>` : ''}
      ${ask.busy ? '<button class="btn small alt" data-a="askcancel">Cancel</button>' : `
      <div class="chips">${chips.map(c => `<button class="chip" data-a="askchip" data-q="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="askrow"><textarea id="askq" rows="2" placeholder="Ask about a rule, a card, or your next move…"></textarea><button class="btn small" data-a="askgo">Ask</button></div>
      ${inGame ? `<label class="dim"><input type="checkbox" id="askgame" ${ask.withGame ? 'checked' : ''}> Let Gemini see my current game (only what the Heroes know)</label>` : ''}`}
      <p class="dim" style="font-size:12px;margin-top:10px">Gemini can be wrong: the Rules page and the rulebook have the final word.
        ${ask.turns.length ? '<a href="#" data-a="askclear">Clear chat</a> · ' : ''}<a href="#" data-a="keyedit">Change key</a> · <a href="#" data-a="keyforget">Remove key</a></p>`;
  }
  openSheet('💬 Ask Gemini', body);
  const box = sheet.querySelector('.box'); box.scrollTop = box.scrollHeight;
  const q = $('#askq'); if (q) { q.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askRun(q.value); } }; }
}
async function askRun(question) {
  question = (question || '').trim(); if (!question || ask.busy) return;
  const key = geminiKey(); if (!key) return askSheet();
  ask.withGame = $('#askgame') ? $('#askgame').checked : ask.withGame;
  const inGame = !!(game && !game.s.winner) && ask.withGame;
  // Each question carries a fresh snapshot of the game, so follow-ups stay up to date.
  const text = inGame ? `Current game position (Heroes' view):\n${describeGame(game, cur?.p)}\n\nMy question: ${question}` : question;
  ask.turns.push({ role: 'user', text, show: question }); ask.busy = true; ask.live = ''; ask.msg = ''; ask.abort = new AbortController();
  askSheet();
  try {
    const { text: answer } = await askGemini(key, { system: systemPrompt(), turns: ask.turns.map(t => ({ role: t.role, text: t.text })) }, ask.abort.signal,
      (sofar) => { ask.live = sofar; const el = $('#askLive'); if (el) { el.innerHTML = md(sofar); const b = sheet.querySelector('.box'); b.scrollTop = b.scrollHeight; } });
    ask.turns.push({ role: 'model', text: answer });
  } catch (err) {
    ask.turns.pop();
    ask.msg = err.code === 'bad-key' ? 'Google didn\'t accept that key. Tap “Change key” and paste it again.'
      : err.code === 'limit' ? 'Gemini\'s free limit is used up for the moment. Try again in a minute.'
      : err.code === 'cancelled' ? 'Cancelled.' : err.code === 'slow' ? 'Gemini didn\'t answer in time. Try again.'
      : `Couldn't reach Gemini (${err.code || err.message}). Check your connection and try again.`;
  }
  ask.busy = false; ask.live = '';
  if (!sheet.classList.contains('hidden')) askSheet();
}

function showDie(kind, face) {
  const src = kind === 'escape' ? `img/ui/escape-${face}.png` : `img/ui/die-${face ? 'a' + face : 'shield'}.png`;
  let el = $('#dice'); if (!el) { el = document.createElement('div'); el.id = 'dice'; document.body.appendChild(el); }
  el.innerHTML = `<img src="${src}" alt="">`; clearTimeout(showDie.t); showDie.t = setTimeout(() => { el.innerHTML = ''; }, 2800);
}
// A District token flipped face up (Solo mode picks random Districts this way).
function flipToken(d) {
  let box = $('#flips'); if (!box) { box = document.createElement('div'); box.id = 'flips'; document.body.appendChild(box); }
  const t = document.createElement('div'); t.className = 'flip';
  t.innerHTML = `<img src="img/dtok/${d}.png" alt=""><span>${DISTRICTS[d].name}</span>`;
  box.appendChild(t); setTimeout(() => t.remove(), 4800);
}
// Big moments get a callout over the board: who did what, with their picture, and the District it happened in glows.
const callQ = [];
function calloutPic(text) {
  const H = Object.entries(HEROES).find(([, h]) => text.includes(h.role) || text.includes(h.name));
  if (H) return `img/hero/${H[0]}.jpg`;
  const V = Object.entries(SERVANTS).find(([, v]) => text.includes(v.name)); if (V) return `img/hero/${V[0]}.jpg`;
  if (/^RIOT|Riot succeeds|Riot fails/.test(text)) return 'img/ui/riot.png';
  if (/Rolled|die|Guard is broken|breaks a/.test(text)) return 'img/ui/die-a3.png';
  if (/Bond/.test(text)) return 'img/ui/bond1.png';
  if (/Trust/.test(text)) return 'img/ui/trust1.png';
  if (/Discontent/.test(text)) return 'img/ui/progress.jpg';
  return null;
}
function callout(text, cls) {
  if (!['hero', 'good', 'bad', 'event', 'gm'].includes(cls) || !$('#city')) return;
  if (/^(Fowler|Vagabond|Actress|Physician|Veteran|Artificer) stays in/.test(text)) return;
  if (callQ.length > 3) { const i = callQ.findIndex((c, k) => k > 0 && c.cls === 'gm'); callQ.splice(i > 0 ? i : 1, 1); } // never let them pile up
  callQ.push({ text, cls }); if (callQ.length === 1) nextCallout();
}
function nextCallout() {
  const c = callQ[0]; if (!c) return;
  const pic = calloutPic(c.text), big = c.cls === 'good' || c.cls === 'event' || c.cls === 'bad';
  const el = document.createElement('div'); el.className = `callout ${c.cls} ${big ? 'big' : ''}`;
  el.innerHTML = `${pic ? `<img src="${pic}" alt="">` : ''}<span>${esc(c.text.replace(/ \([^)]*→[^)]*\)/, ''))}</span>`;
  const b = $('#board')?.getBoundingClientRect(); if (b) el.style.top = `${b.top + 14}px`;
  document.body.appendChild(el);
  // light up the District it happened in (the last one named, e.g. where someone moved to)
  const ds = Object.entries(DISTRICTS).filter(([, x]) => c.text.includes(x.name)).sort((x, y) => c.text.lastIndexOf(y[1].name) - c.text.lastIndexOf(x[1].name));
  const tile = ds[0] && document.querySelector(`.tile[data-d="${ds[0][0]}"]`);
  if (tile) { const r = tile.getBoundingClientRect(), g = document.createElement('div'); g.className = `tileglow ${c.cls}`;
    Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.appendChild(g); setTimeout(() => g.remove(), 2800); }
  const ms = c.cls === 'gm' ? 2200 : big ? 3800 : 3000;
  setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.remove(); callQ.shift(); nextCallout(); }, 250); }, ms);
}
function banner(html) { const b = document.createElement('div'); b.className = 'banner'; b.innerHTML = html; document.body.appendChild(b); setTimeout(() => b.remove(), 4600); }

// ───────────── events ─────────────
// ───────────── long press: show a card big ─────────────
// What picture to blow up: an explicit data-big, else the best picture inside the pressed thing.
function bigSrc(el) {
  if (el.dataset.big) return el.dataset.big;
  if (el.id === 'ev' && game?.s.event) return evCard(game.s.event);
  const hid = el.dataset.hero; if (hid) return `img/herocard/${hid}.jpg`;
  const o = el.dataset.opt;
  if (o?.startsWith('dir:')) return dirCard(o.slice(4));
  if (o?.startsWith('h:')) return `img/herocard/${o.slice(2)}.jpg${V}`;
  const img = el.matches('img') ? el : el.querySelector('img.real, img.realcard, .pic img, img');
  return img?.getAttribute('src') || null;
}
const press = { t: 0, x: 0, y: 0, swallow: false };
function showBig(src) {
  const d = document.createElement('div'); d.className = 'bigcard';
  d.innerHTML = `<img src="${src}" alt=""><small>Tap anywhere to close</small>`;
  d.addEventListener('click', (e) => { e.stopPropagation(); d.remove(); });
  document.body.appendChild(d);
}
document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.card, .realcard, .hchip, #ev, .cq, [data-big]'); if (!el) return;
  clearTimeout(press.t); press.x = e.clientX; press.y = e.clientY;
  press.t = setTimeout(() => { const src = bigSrc(el); if (!src) return; press.swallow = true; navigator.vibrate?.(15); showBig(src); }, 450);
});
const cancelPress = () => clearTimeout(press.t);
// iPhone: never start a text selection in the game (the Ask box can still be typed in).
document.addEventListener('selectstart', (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });
document.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress(); });
document.addEventListener('pointerup', cancelPress); document.addEventListener('pointercancel', cancelPress);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.card, .realcard, .hchip, #ev, .cq, [data-big]')) e.preventDefault(); });
document.addEventListener('click', (e) => {
  if (press.swallow) { press.swallow = false; e.preventDefault(); e.stopPropagation(); return; } // the long press already did its job
  const t = e.target.closest('[data-opt],[data-a],[data-hero],[data-plan],[data-tut],[data-mode],[data-level],[data-mis],[data-z],[data-d]');
  if (!t) { if (e.target === sheet) closeSheet(); return; }
  if (t.dataset.opt && cur && !sheet.contains(t)) {
    if (t.classList.contains('hcard') && ui.raised !== t.dataset.opt) { ui.raised = t.dataset.opt; return render(); } // first tap lifts it
    return answer(t.dataset.opt);
  }
  const a = t.dataset.a;
  if (t.dataset.z) { ui.zoom = Math.max(0.7, Math.min(2.2, ui.zoom * (t.dataset.z === '1' ? 1.25 : 0.8))); store.set('gm:zoom', ui.zoom); $('#city')._h = null; return render(); }
  if (t.dataset.plan) { pick.plan = +t.dataset.plan; return setup(); }
  if (t.dataset.mode) { pick.mode = t.dataset.mode; return setup(); }
  if (t.dataset.level) { pick.level = t.dataset.level; return setup(); }
  if (t.dataset.mis) { pick.missions = +t.dataset.mis; return setup(); }
  if (t.dataset.tut) { pick.tutorial = t.dataset.tut === '1'; return setup(); }
  if (t.dataset.hero && !game) { const h = t.dataset.hero; pick.heroes = pick.heroes.includes(h) ? pick.heroes.filter(x => x !== h) : [...pick.heroes, h].slice(-3); return setup(); }
  if (t.dataset.hero && game) return heroSheet(t.dataset.hero);
  if (t.dataset.d && game && !a) return districtSheet(t.dataset.d);
  switch (a) {
    case 'setup': pick.mode = 'ovm'; game = null; cur = null; closeSheet(); return setup();
    case 'title': return title();
    case 'go': return start({ heroes: pick.heroes, ...(pick.mode === 'solo' ? { mode: 'solo', level: pick.level, missions: pick.missions } : { plan: pick.plan }), tutorial: pick.tutorial, seed: Math.floor(Math.random() * 2 ** 31) });
    case 'resume': { const sv = store.get('gm:save'); if (sv) start(sv.opts, sv.answers); return; }
    case 'first': return start({ ...FIRST_GAME });
    case 'next': ui.pages.shift(); return render();
    case 'chide': ui.coachMin = true; return render();
    case 'cmove': ui.coachPos = $('#coach').classList.contains('top') ? 'bottom' : 'top'; $('#coach')._h = null; return render();
    case 'cshow': ui.coachMin = false; return render();
    case 'leaveguide': ui.guide = false; ui.save.opts.guided = false; store.set('gm:save', ui.save); ui.pages = []; ui.tutorial = true;
      if (cur) { ui.hint = suggest(game, cur.p); ui.showHint = false; } closeSheet(); return render();
    case 'rules': return openSheet('Rules', RULES);
    case 'close': return closeSheet();
    case 'gotit': ui.note = null; return render();
    case 'hint': ui.showHint = !ui.showHint; if (ui.showHint && ui.hint) ui.raised = ui.hint.id; $('#city')._h = null; return render();
    case 'doit': if (ui.hint && cur) answer(ui.hint.id); return;
    case 'log': return logSheet();
    case 'menu': return menuSheet();
    case 'evsheet': case 'planinfo': case 'bondinfo': return game?.s.event ? eventSheet() : null;
    case 'proginfo': return game ? progressSheet() : null;
    case 'setupsolo': pick.mode = 'solo'; game = null; cur = null; closeSheet(); return setup();
    case 'discinfo': return openSheet('Discontent', `<p>Discontent is at slot ${game.s.disc} of 18 — <b>${game.stage() === 6 ? 'the Riot Stage' : 'Stage ' + game.stage()}</b>.</p>
      <p>Active Citizens (they join Riots): ${[1, 2, 3, 4, 5].filter(k => game.stage() >= k).map(k => CLASSES[k] + ' (' + k + ')').join(', ') || 'none yet — raise Discontent!'}.</p>
      <p>Each Stage is 3 slots. Reaching the red circle at the end counts as one successful Riot and makes every Citizen except Traitors active.</p>
      <p>On the Discontent track, the numbers under the bar are the Stages: at Stage 1 the Artists (1) wake up, at Stage 2 the Scientists (2), and so on up to the Nobles (5). <b>R</b> is the Riot Stage: every Citizen except Traitors is active.</p>`);
    case 'riotinfo': return openSheet('Riots', `<p>You need <b>3</b>: ${game.s.riotTok.map(d => DISTRICTS[d].name).join(', ') || 'no Riot yet'}${game.riotStage() ? ' + the Riot Stage' : ''}.</p><p>A Riot succeeds when the active Citizens outnumber the working Guards plus Traitors in that District.</p>
      <p>Each District shows its Riot check in the corner: <b>✊</b> = Citizens you know are active, <b>+N?</b> = face-down Citizens (could be anything), <b>🛡</b> = working Guards plus known Traitors. The badge turns <b style="color:var(--green)">green</b> when the active Citizens you know of already win, and gold when the face-down ones could tip it.</p>`);
    case 'tut': ui.tutorial = !ui.tutorial; if (cur) ui.hint = ui.tutorial ? suggest(game, cur.p) : null; closeSheet(); return render();
    case 'replaynotes': ui.seen = new Set(); ui.tutorial = true; closeSheet(); return render();
    case 'quit': closeSheet(); game = null; cur = null; return title();
    case 'undo': closeSheet(); return undo();
    case 'ask': return askSheet();
    case 'askgo': return askRun($('#askq')?.value);
    case 'askchip': return askRun(t.dataset.q);
    case 'askcancel': ask.abort?.abort('user'); return;
    case 'askclear': e.preventDefault(); ask.turns = []; ask.msg = ''; return askSheet();
    case 'keysave': { const v = ($('#gkey')?.value || '').trim(); try { localStorage.setItem(KEY, v); localStorage.removeItem('gm:noShared'); } catch {} ask.keyEdit = false; ask.msg = v ? 'Key saved on this device.' : ''; return askSheet(); }
    case 'keyedit': e.preventDefault(); ask.keyEdit = true; return askSheet();
    case 'keycancel': ask.keyEdit = false; return askSheet();
    case 'keyforget': e.preventDefault(); try { localStorage.removeItem(KEY); localStorage.setItem('gm:noShared', '1'); } catch {} ask.msg = 'Key removed from this app on this device (Deck Checkup keeps its own).'; return askSheet();
  }
});
window.addEventListener('resize', () => { if ($('#city')) $('#city')._h = null; scheduleRender(); });
title();
