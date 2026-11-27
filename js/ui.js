import { Game, roman, pct } from './engine.js?v=4';
import { DISTRICTS, DIDS, HEROES, HIDS, EVENTS, DIRECTIVES, CLASSES, SERVANTS, TILE_GEOM } from './data.js?v=4';
import { COACH } from './coach.js?v=4';
import { RULES } from './rules.js?v=4';
import { suggest } from './ai.js?v=4';

const $ = (s) => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone) document.documentElement.classList.add('ios-safari');

let game = null, cur = null, replay = [];
const ui = { zoom: store.get('gm:zoom', 1), tutorial: true, note: null, seen: new Set(), save: null, hint: null, showHint: false };
// The Guards are yellow wooden figures in the box.
const GUARD = '<svg viewBox="0 0 20 24"><path d="M10 1.5a3.6 3.6 0 0 1 3.6 3.6c0 1.2-.5 2.1-1.3 2.8l4.6 2.2c.9.4 1.4 1.3 1.1 2.2l-.5 1.4c-.3.8-1.2 1.2-2 .9l-1.4-.5.9 7.6c.1.8-.5 1.6-1.4 1.6H6.4c-.9 0-1.5-.8-1.4-1.6l.9-7.6-1.4.5c-.8.3-1.7-.1-2-.9l-.5-1.4c-.3-.9.2-1.8 1.1-2.2l4.6-2.2A3.6 3.6 0 0 1 10 1.5z" fill="#e8b830" stroke="#7a5a10" stroke-width="1"/></svg>';
// Pictures are always plain <img> elements: an iPhone showed CSS background pictures as blank.
const tileImg = (d, cls = '') => `<img class="${cls}" src="img/board/${d}.png" alt="" draggable="false">`;
const portrait = (id, cls) => `<img class="${cls}" src="img/hero/${id}.jpg" alt="" draggable="false">`;
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ───────────── title & setup ─────────────
function title() {
  const save = store.get('gm:save');
  app.innerHTML = `<div class="title">
    <h1>The Great Machine</h1><div class="sub">Learn to play <i>City of the Great Machine</i></div>
    <img class="dial" src="img/ui/progress.jpg" alt="">
    <div style="margin-top:18px">
      ${save ? '<button class="btn" data-a="resume">Resume game</button>' : ''}
      <button class="btn" data-a="setup">${save ? 'New game' : 'Start'}</button>
      <button class="btn alt" data-a="rules">Rules</button>
    </div>
    <p class="sub" style="margin-top:22px;font-size:13px">You play the three Heroes. The computer plays the Great Machine using the standard One-vs-Many rules.<br>Unofficial fan project · art © CrowD Games</p>
  </div>`;
}
let pick = { heroes: ['fowler', 'actress', 'artificer'], plan: 2, tutorial: true };
function setup() {
  app.innerHTML = `<div class="title" style="text-align:center">
    <h2 class="cz" style="color:var(--gold)">Choose 3 Heroes</h2>
    <div class="heropick">${HIDS.map(h => `<div class="hc ${pick.heroes.includes(h) ? 'on' : ''}" data-hero="${h}">
      <img src="img/hero/${h}.jpg" alt=""><b>${HEROES[h].role}</b><small>${HEROES[h].name}</small>
      <small>Init ${HEROES[h].init} · max ${HEROES[h].max} Trust</small></div>`).join('')}</div>
    <div class="sub" style="font-size:13px;max-width:520px;margin:0 auto">${pick.heroes.map(h => `<b>${HEROES[h].role}:</b> ${HEROES[h].ability}`).join('<br>')}</div>
    <div class="setrow"><label>Master Plan starts at (lower = more time for you)</label>
      <div class="seg">${[1, 2, 3].map(n => `<button class="${pick.plan === n ? 'on' : ''}" data-plan="${n}">${roman(n)}</button>`).join('')}</div></div>
    <div class="setrow"><label>Coaching</label><div class="seg">
      <button class="${pick.tutorial ? 'on' : ''}" data-tut="1">Tutorial: notes + hints</button><button class="${!pick.tutorial ? 'on' : ''}" data-tut="0">Just play</button></div></div>
    <button class="btn" data-a="go" ${pick.heroes.length === 3 ? '' : 'disabled'}>Begin</button>
    <button class="btn alt" data-a="title">Back</button>
  </div>`;
}

// ───────────── game start / io ─────────────
function start(opts, answers = []) {
  replay = [...answers];
  ui.save = { opts, answers: [...answers] }; ui.tutorial = opts.tutorial; ui.note = null; ui.seen = new Set(answers.length ? Object.keys(COACH) : []);
  const io = {
    ask: (p) => new Promise(res => {
      if (replay.length) { const a = replay.shift(); if (p.options.some(o => o.id === a)) return res(a); replay = []; }
      cur = { p, res }; ui.showHint = false; ui.hint = ui.tutorial ? suggest(game, p) : null; render();
    }),
    log: () => { if (!replay.length) scheduleRender(); },
    coach: (id) => { if (!ui.tutorial || ui.seen.has(id) || !COACH[id]) return; ui.seen.add(id); ui.note = id; },
    update: () => { if (!replay.length) scheduleRender(); },
    roll: (kind, face) => { if (replay.length) return; showDie(kind, face); },
    riot: (d, ok) => { if (!replay.length) banner(ok ? `Riot in ${DISTRICTS[d].short}!<br>Success!` : `Riot in ${DISTRICTS[d].short}…<br>it fails`); },
  };
  game = new Game({ ...opts, io });
  store.set('gm:save', ui.save);
  layout();
  game.run().then(() => { store.set('gm:save', null); cur = null; render(); });
}
function answer(id) {
  if (!cur) return; const { res } = cur; cur = null;
  ui.save.answers.push(id); store.set('gm:save', ui.save);
  ui.showHint = false; res(id);
}
let raf = 0; function scheduleRender() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }

// ───────────── layout ─────────────
function layout() {
  app.innerHTML = `<div id="top"></div><div id="ev"></div>
    <div id="board"><div class="zoom"><button data-z="1">+</button><button data-z="-1">−</button></div><div id="city"></div></div>
    <div id="heroes"></div><div id="panel"></div>`;
  render();
}
const set = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; } };

function render() {
  if (!game || !$('#top')) return;
  const s = game.s;
  renderTop(s); renderEvent(s); renderCity(s); renderHeroes(s); renderPanel(s);
}
function renderTop(s) {
  const st = game.stage();
  let bar = ''; for (let i = 0; i < 19; i++) bar += `<i class="${i < 18 ? (i % 3 === 0 && i ? 'sep ' : '') : 'riot '}${s.disc >= i + 1 || (i === 18 && s.disc >= 18) ? 'on' : ''}"></i>`;
  set($('#top'), `
    <div class="stat" data-a="log"><b>${s.round || '–'}</b><small>Round</small></div>
    <div class="stat plan" data-a="planinfo"><b>${roman(s.plan)}</b><small>Plan/XII</small></div>
    <div class="disc" data-a="discinfo"><div class="bar">${bar}</div>
      <div class="lbl"><span>Discontent · ${st === 6 ? 'Riot Stage' : 'Stage ' + st}</span><span>active ≤ ${st === 6 ? 5 : st}</span></div></div>
    <div class="stat" data-a="riotinfo"><b>${game.riotCount()}/3</b><small>Riots</small></div>
    <div class="stat" data-a="planinfo"><b>${s.bonds}</b><small>Bonds</small></div>
    <button class="menu" data-a="menu">☰</button>`);
}
function renderEvent(s) {
  const e = s.event && EVENTS[s.event];
  set($('#ev'), e ? `<span class="nm">${esc(e.name)}</span><span class="pl">Plan advances if ${esc(e.plan)}</span>
    <span class="dirs">${s.dirPub.map(d => `<img src="img/dir/${d}.jpg" alt="${DIRECTIVES[d].name}">`).join('')}${s.dirHand.length ? `<small style="color:var(--dim)">+${s.dirHand.length}✋</small>` : ''}</span>`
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
function citHTML(t, hl, sug) {
  const opt = hl ? `data-opt="c:${t.id}"` : '';
  const cls = `tok ${hl ? 'hl' : ''} ${sug ? 'sug' : ''}`;
  if (t.rev) return `<div class="${cls} rev ${game.isActive(t) ? '' : 'off'}" ${opt}><img src="img/cit/${t.k}.jpg" alt=""></div>`;
  if (t.ident) return `<div class="${cls} idn" ${opt}><img src="img/cit/${t.k}.jpg" alt=""></div>`;
  return `<div class="${cls} back" ${opt}><img src="img/board/citizen-back.png" alt=""></div>`;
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
    let gs = ''; G.g.forEach((r, i) => { if (i < D.g) gs += `<div class="g" style="${pct(r)}">${GUARD}</div>`; else if (i < D.g + D.b) gs += `<div class="g br" style="${pct(r)}">${GUARD}</div>`; });
    const cr = typeof G.c === 'function' ? G.c(DISTRICTS[d].cs) : G.c;
    const cs = D.cits.map((c, i) => c === null ? '' : `<div class="cq" style="${pct(cr[i])}">${citHTML(s.tok[c], T.c.has(c), sugId === 'c:' + c)}</div>`).join('');
    const pcs = s.heroes.filter(h => h.at === d).map(h => portrait(h.id, `pc ${s.active === h.id ? 'act' : ''}`)).join('')
      + s.servants.filter(v => v.at === d).map(v => portrait(v.id, 'pc sv')).join('');
    html += `<div class="tile ${k} ${t.v ? 'v' : 'h'} ${hl ? 'hl' : ''} ${sug ? 'sug' : ''} ${T.d.size && !hl ? 'dim' : ''}" data-d="${d}" ${hl ? `data-opt="${cur.p.kind === 'access' ? cur.p.options.find(o => o.d === d).id : 'd:' + d}"` : ''}
      style="left:${(R.x + ox) * U + gap / 2}px;top:${(R.y + oy) * U + gap / 2}px;width:${R.w * U - gap}px;height:${R.h * U - gap}px">
      <div class="face" style="width:${W}px;height:${H}px">${tileImg(d, 'fimg')}
        ${gs}${cs}<div class="pcs" style="${pct(G.window)}">${pcs}</div>
        ${s.raids.includes(d) ? '<div class="badge raid">RAID</div>' : ''}${s.riotTok.includes(d) ? '<img class="badge riot" src="img/ui/riot.png" alt="Riot">' : ''}
      </div></div>`;
  }
  for (const o of T.place) { const p = o.place, w2 = p.v ? 1 : 2, h2 = p.v ? 2 : 1;
    html += `<div class="ghost" data-opt="${o.id}" style="left:${(p.x + ox) * U + 2}px;top:${(p.y + oy) * U + 2}px;width:${w2 * U - 4}px;height:${h2 * U - 4}px"></div>`; }
  set(city, html);
}
function renderHeroes(s) {
  const T = targets();
  set($('#heroes'), s.heroes.map(h => {
    const ch = h.choice && (s.phase === 'access' || s.phase === 'gm' || (s.phase === 'heroes' && s.active !== h.id && !h.moved));
    return `<div class="hchip ${s.active === h.id || cur?.p.hero === h.id ? 'act' : ''} ${T.h.has(h.id) ? 'hl' : ''}" data-hero="${h.id}" ${T.h.has(h.id) ? `data-opt="h:${h.id}"` : ''}>
      <img src="img/hero/${h.id}.jpg" alt=""><div><b>${HEROES[h.id].role}</b>
      <small><span class="tr">${h.trust}</span>/${HEROES[h.id].max} Trust</small>
      <small>${DISTRICTS[h.at].short}${h.choice && s.phase !== 'closing' && s.phase !== 'opening' ? ' → ' + DISTRICTS[h.choice].short : ''}</small></div></div>`;
  }).join(''));
}
function optionHTML(o, p) {
  const sug = ui.showHint && ui.hint && ui.hint.id === o.id ? 'sug' : '';
  if (o.card === 'access') {
    const d = o.d, k = DISTRICTS[d].kind, D = game.s.D[d];
    const cost = p.kind === 'access' && p.hero ? game.route(game.hero(p.hero), d).cost : null;
    const pic = `<div class="pic">${tileImg(d)}</div>`;
    return `<div class="card ${sug}" data-opt="${o.id}">${o.hero && o.hero !== p.hero ? `<img class="hp" src="img/hero/${o.hero}.jpg">` : ''}${pic}<b>${DISTRICTS[d].short}</b>
      <small>${cost !== null ? `${cost} Trust to go` : ''}${D.g ? ` · ${D.g}🛡` : ''}</small></div>`;
  }
  if (o.dir) return `<div class="card dir ${sug}" data-opt="${o.id}"><img src="img/dir/${o.dir}.jpg" alt=""><b>${DIRECTIVES[o.dir].name}</b><small>${DIRECTIVES[o.dir].text}</small></div>`;
  if (o.heroCard) { const h = game.hero(o.heroCard);
    return `<div class="card ${sug}" data-opt="${o.id}"><img src="img/hero/${o.heroCard}.jpg" alt="" style="width:76px;height:76px;margin:6px auto 0;display:block;border-radius:50%"><b>${HEROES[o.heroCard].role}</b><small>${h.trust}/${HEROES[o.heroCard].max} Trust</small></div>`; }
  if (o.cit !== undefined) { const t = game.s.tok[o.cit];
    return `<div class="card cit ${sug}" data-opt="${o.id}">${t.ident || t.rev ? `<img src="img/cit/${t.k}.jpg">` : '<img src="img/board/citizen-back.png">'}<b>${t.ident || t.rev ? CLASSES[t.k] : 'Unknown'}</b><small>${esc(o.label.replace('Citizen', '').trim() || DISTRICTS[game.citAt(o.cit)]?.short || '')}</small></div>`; }
  return `<button class="opt ${o.small ? 'small' : ''} ${sug}" data-opt="${o.id}">${o.cost !== undefined ? `<span class="cost">${o.cost}✦</span>` : ''}<b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`;
}
function renderPanel(s) {
  const panel = $('#panel');
  let html = '';
  if (ui.note) { const n = COACH[ui.note]; html += `<div class="note"><h3>${n.title}<button class="x" data-a="gotit">Got it</button></h3>${n.text}</div>`; }
  const recent = game.lines.filter(l => l.round === s.round && l.cls !== 'round').slice(-6);
  if (recent.length) html += `<div class="feed">${recent.map(l => `<div class="${l.cls}">${esc(l.text)}</div>`).join('')}</div>`;
  if (s.winner) {
    html += `<div class="over"><h2 class="cz" style="color:${s.winner === 'heroes' ? 'var(--green)' : 'var(--red)'}">${s.winner === 'heroes' ? 'Revolution! You win.' : 'The Great Machine wins.'}</h2>
      <p>${s.winner === 'heroes' ? `${game.riotCount()} successful Riots in ${s.round} rounds.` : `The Master Plan reached XII in round ${s.round}.`}</p>
      <button class="btn" data-a="setup">Play again</button><button class="btn alt" data-a="log">Read the log</button></div>`;
  } else if (cur) {
    const p = cur.p, cards = p.options.filter(o => o.card || o.dir || o.heroCard || o.cit !== undefined), rest = p.options.filter(o => !cards.includes(o));
    html += `<div class="prompt">${p.hero ? `<img src="img/hero/${p.hero}.jpg" style="width:24px;height:24px;border-radius:50%;vertical-align:-6px;margin-right:6px">` : ''}${esc(p.text)}</div>`;
    if (cards.length) html += `<div class="cards">${cards.map(o => optionHTML(o, p)).join('')}</div>`;
    if (rest.length) html += `<div class="opts">${rest.map(o => optionHTML(o, p)).join('')}</div>`;
    if (ui.hint) {
      html += `<div class="hintbar"><button class="btn small alt" data-a="hint">${ui.showHint ? 'Hide hint' : '💡 Hint'}</button>${ui.showHint ? '<button class="btn small" data-a="doit">Do it for me</button>' : ''}</div>`;
      if (ui.showHint && ui.hint.why) html += `<div class="why">${esc(ui.hint.why)}</div>`;
    }
  } else html += '<div class="prompt" style="color:var(--dim)">…</div>';
  set(panel, html);
}

// ───────────── sheets ─────────────
function openSheet(title, body) { sheet.innerHTML = `<div class="box"><h2>${title}<button class="btn small alt" data-a="close">Close</button></h2>${body}</div>`; sheet.classList.remove('hidden'); }
function closeSheet() { sheet.classList.add('hidden'); sheet.innerHTML = ''; }
function districtSheet(d) {
  const s = game.s, D = s.D[d], cits = game.citsIn(d);
  const acts = { central: 'Rouse the Square: Discontent + (Citizens − Guards).', nexus: 'Reposition a District, or give any Hero 3 free Trust.',
    tower: 'Cancel a published Directive, or give back a forfeited Access card.', citadel: 'Discard a Directive from the Machine\'s hand, or free an arrested Citizen.' };
  openSheet(DISTRICTS[d].name, `<div style="max-width:520px;margin:0 auto 8px">${tileImg(d, 'sheetimg')}</div>
    <p>${DISTRICTS[d].kind === 'minor' ? 'Minor District — Heroes can take the <b>Incitement</b> Action here (Discontent +1).' : 'Major District — Hero Special Action: ' + acts[d]}</p>
    <p><b>Guards:</b> ${D.g} working${D.b ? `, ${D.b} broken` : ''} (room for ${DISTRICTS[d].gs}). Leaving costs <b>${game.costGuards(d)} Trust</b>.</p>
    <p><b>Connected to:</b> ${game.nbrs(d).map(n => DISTRICTS[n].name).join(', ')}.</p>
    <h3>Famous Citizens (${cits.length}/${DISTRICTS[d].cs})</h3>
    <div class="dist-cits">${cits.map(t => `<div class="card cit">${t.ident || t.rev ? `<img src="img/cit/${t.k}.jpg">` : '<img src="img/board/citizen-back.png">'}<b>${t.ident || t.rev ? CLASSES[t.k] : 'Unknown'}</b><small>${t.rev ? (game.isActive(t) ? 'revealed · active' : 'revealed') : t.ident ? (game.isActive(t) ? 'identified · active' : 'identified') : 'face-down'}</small></div>`).join('') || '<i>none</i>'}</div>
    ${s.riotTok.includes(d) ? '<p>✊ A Riot already succeeded here.</p>' : ''}${s.raids.includes(d) ? '<p style="color:#ff8a70">⚠ Raid token: any Hero who ends their move here is detained.</p>' : ''}`);
}
function eventSheet() {
  const s = game.s, e = EVENTS[s.event];
  openSheet('City Event', `<div class="evcard"><h3>${e.name}</h3><span class="k">This round:</span>${e.now}<span class="k">The Master Plan advances if…</span>${e.plan}</div>
    <h3>Published Directives (${s.dirPub.length}/3)</h3>
    <div class="cards">${s.dirPub.map(d => `<div class="card dir"><img src="img/dir/${d}.jpg"><b>${DIRECTIVES[d].name}</b><small>${DIRECTIVES[d].text}</small></div>`).join('') || '<i>None yet.</i>'}</div>
    <p>The Machine holds <b>${s.dirHand.length}</b> unpublished Directive${s.dirHand.length === 1 ? '' : 's'}; ${s.dirDeck.length} left in the deck.</p>
    <p>City Events left: ${s.evDeck.length} (then <i>The Countdown</i>).</p>`);
}
function heroSheet(id) {
  const h = game.hero(id), H = HEROES[id];
  openSheet(`${H.name} · ${H.role}`, `<p><img src="img/hero/${id}.jpg" style="width:70px;float:left;margin:0 10px 6px 0;border-radius:50%">${H.ability}</p>
    <p>Initiative ${H.init} · Trust <b>${h.trust}</b>/${H.max} · in ${DISTRICTS[h.at].name}</p><div style="clear:both"></div>
    <h3>Access cards in hand (${h.hand.length})</h3><p>${h.hand.map(d => DISTRICTS[d].short).join(', ')}</p>
    <h3>Forfeited (${h.lost.length})</h3><p>${h.lost.map(d => DISTRICTS[d].short).join(', ') || '—'}</p>
    <p style="color:var(--dim);font-size:13px">The Machine has only seen these forfeited: ${game.s.gmSeen[id].map(d => DISTRICTS[d].short).join(', ') || 'none'}.</p>`);
}
function logSheet() { openSheet('Log', `<div class="log">${game.lines.map(l => `<div class="${l.cls}">${esc(l.text)}</div>`).join('')}</div>`);
  sheet.querySelector('.box').scrollTop = 1e6; }
function menuSheet() {
  openSheet('Menu', `<button class="btn alt" data-a="rules">Rules</button><button class="btn alt" data-a="log">Log</button>
    <button class="btn alt" data-a="evsheet">City Event & Directives</button>
    <button class="btn alt" data-a="tut">${ui.tutorial ? 'Turn hints off' : 'Turn hints on'}</button>
    <button class="btn alt" data-a="replaynotes">Show coach notes again</button>
    <button class="btn" data-a="quit">Quit to title</button>`);
}
function showDie(kind, face) {
  const src = kind === 'escape' ? `img/ui/escape-${face}.png` : `img/ui/die-${face ? 'a' + face : 'shield'}.png`;
  let el = $('#dice'); if (!el) { el = document.createElement('div'); el.id = 'dice'; document.body.appendChild(el); }
  el.innerHTML = `<img src="${src}" alt="">`; clearTimeout(showDie.t); showDie.t = setTimeout(() => { el.innerHTML = ''; }, 1400);
}
function banner(html) { const b = document.createElement('div'); b.className = 'banner'; b.innerHTML = html; document.body.appendChild(b); setTimeout(() => b.remove(), 2300); }

// ───────────── events ─────────────
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-opt],[data-a],[data-hero],[data-plan],[data-tut],[data-z],[data-d]');
  if (!t) { if (e.target === sheet) closeSheet(); return; }
  if (t.dataset.opt && cur && !sheet.contains(t)) return answer(t.dataset.opt);
  const a = t.dataset.a;
  if (t.dataset.z) { ui.zoom = Math.max(0.7, Math.min(2.2, ui.zoom * (t.dataset.z === '1' ? 1.25 : 0.8))); store.set('gm:zoom', ui.zoom); $('#city')._h = null; return render(); }
  if (t.dataset.plan) { pick.plan = +t.dataset.plan; return setup(); }
  if (t.dataset.tut) { pick.tutorial = t.dataset.tut === '1'; return setup(); }
  if (t.dataset.hero && !game) { const h = t.dataset.hero; pick.heroes = pick.heroes.includes(h) ? pick.heroes.filter(x => x !== h) : [...pick.heroes, h].slice(-3); return setup(); }
  if (t.dataset.hero && game) return heroSheet(t.dataset.hero);
  if (t.dataset.d && game && !a) return districtSheet(t.dataset.d);
  switch (a) {
    case 'setup': game = null; cur = null; closeSheet(); return setup();
    case 'title': return title();
    case 'go': return start({ heroes: pick.heroes, plan: pick.plan, tutorial: pick.tutorial, seed: Math.floor(Math.random() * 2 ** 31) });
    case 'resume': { const sv = store.get('gm:save'); if (sv) start(sv.opts, sv.answers); return; }
    case 'rules': return openSheet('Rules', RULES);
    case 'close': return closeSheet();
    case 'gotit': ui.note = null; return render();
    case 'hint': ui.showHint = !ui.showHint; $('#city')._h = null; return render();
    case 'doit': if (ui.hint) answer(ui.hint.id); return;
    case 'log': return logSheet();
    case 'menu': return menuSheet();
    case 'evsheet': case 'planinfo': return game?.s.event ? eventSheet() : null;
    case 'discinfo': return openSheet('Discontent', `<p>Discontent is at slot ${game.s.disc} of 18 — <b>${game.stage() === 6 ? 'the Riot Stage' : 'Stage ' + game.stage()}</b>.</p>
      <p>Active Citizens (they join Riots): ${[1, 2, 3, 4, 5].filter(k => game.stage() >= k).map(k => CLASSES[k] + ' (' + k + ')').join(', ') || 'none yet — raise Discontent!'}.</p>
      <p>Each Stage is 3 slots. Reaching the red circle at the end counts as one successful Riot and makes every Citizen except Traitors active.</p>`);
    case 'riotinfo': return openSheet('Riots', `<p>You need <b>3</b>: ${game.s.riotTok.map(d => DISTRICTS[d].name).join(', ') || 'no Riot yet'}${game.riotStage() ? ' + the Riot Stage' : ''}.</p><p>A Riot succeeds when the active Citizens outnumber the working Guards plus Traitors in that District.</p>`);
    case 'tut': ui.tutorial = !ui.tutorial; if (cur) ui.hint = ui.tutorial ? suggest(game, cur.p) : null; closeSheet(); return render();
    case 'replaynotes': ui.seen = new Set(); ui.tutorial = true; closeSheet(); return render();
    case 'quit': closeSheet(); game = null; cur = null; return title();
  }
});
window.addEventListener('resize', () => { if ($('#city')) $('#city')._h = null; scheduleRender(); });
title();
