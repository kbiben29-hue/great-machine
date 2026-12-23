// Solo & Cooperative Mode (S&C). The Great Machine is run by the Servant Movement deck and each Servant's
// Action order instead of the js/ai.js player. Rules text here is our own summary of the Reference Guide
// (S&C section), the S&C Reference cards and the S&C City Event / Directive cards.
import { DISTRICTS, DIDS, MINORS, MAJORS, HEROES, SERVANTS, CLASSES } from './data.js?v=33';
import { msClosing, msServantMoved, msImmune } from './missions.js?v=33';

// Difficulty levels. Benefit 1: the Master Plan goes back 1 after each successful Riot.
// Benefit 2: the 3 Maintenance cards are in the Movement deck. Benefit 3: Guard Patrol counts as Patrol.
export const LEVELS = {
  novice:     { name: 'Novice',     b: [1, 2, 3], plan: 1, note: 'Recommended for your first solo game.' },
  easy:       { name: 'Easy',       b: [1, 2],    plan: 1 },
  normal:     { name: 'Normal',     b: [1, 2],    plan: 3 },
  hard:       { name: 'Hard',       b: [1],       plan: 1 },
  ultra:      { name: 'Ultra-Hard', b: [],        plan: 1 },
  insane:     { name: 'Insane',     b: [],        plan: 2 },
};

// The three S&C Hero Reference cards carry an emblem; Tracking cards send a Servant to that Hero.
export const EMBLEMS = ['goggles', 'rose', 'bird'];
export const EMBLEM_NAMES = { goggles: 'Goggles', rose: 'Rose', bird: 'Bird' };

// Servant Movement cards (13 with the 3 Maintenance cards).
export const MOVES = [
  { id: 'up', t: 'dir', dir: 0, name: 'Direction ↑' }, { id: 'right', t: 'dir', dir: 1, name: 'Direction →' },
  { id: 'down', t: 'dir', dir: 2, name: 'Direction ↓' }, { id: 'left', t: 'dir', dir: 3, name: 'Direction ←' },
  { id: 'goggles', t: 'track', e: 'goggles', name: 'Tracking' }, { id: 'rose', t: 'track', e: 'rose', name: 'Tracking' },
  { id: 'bird', t: 'track', e: 'bird', name: 'Tracking' },
  { id: 'heart', t: 'heart', name: 'Heart of the City' }, { id: 'patrol', t: 'patrol', name: 'Patrol' },
  { id: 'gpatrol', t: 'gpatrol', name: 'Guard Patrol' },
  { id: 'maint1', t: 'maint', name: 'Maintenance' }, { id: 'maint2', t: 'maint', name: 'Maintenance' }, { id: 'maint3', t: 'maint', name: 'Maintenance' },
];
export const MOVE_TEXT = {
  dir: 'moves through the exit the arrow points to (or the next exit clockwise).',
  track: 'moves to the District of the Hero with this emblem.',
  heart: 'moves to the Central Square.',
  patrol: 'stays where it is.',
  gpatrol: 'stays where it is and places a special Guard instead of taking an Action.',
  maint: 'stays where it is and does nothing: no Action, no Directives, no detaining.',
};

// Each Servant's Action order (top to bottom), from their cards.
export const ORDER = ['phantasmer', 'judgementor', 'lex']; // turn order, top to bottom of the column
export const PRIORITY = {
  phantasmer: ['repair', 'district', 'arrest'],
  judgementor: ['arrest', 'repair', 'district'],
  lex: ['district', 'arrest', 'repair'],
};
export const DETAIN_TEXT = {
  phantasmer: 'Progress marker +3, then the Hero carries on.',
  judgementor: 'The Hero discards all their Trust and their turn ends.',
  lex: 'The Hero forfeits their Access card and their turn ends.',
};
export const ACTION_NAME = { repair: 'Repair all Guards', district: 'District Action', arrest: 'Arrest a Citizen' };

// S&C Directives (the cards with the round emblem). Ids start with s_ so the One-vs-Many ones stay separate.
export const SOLO_DIRECTIVES = {
  s_confiscate: { name: 'Confiscate', img: 'confiscate', text: 'Once per round, when a Servant moves into a District with Heroes, the Hero with the lowest Initiative there discards 2 Trust.' },
  s_levy:       { name: 'Levy',       img: 'levy',       text: 'At the end of each round, the Progress marker moves 1.' },
  s_mechanize:  { name: 'Mechanize',  img: 'mechanize',  text: 'If the Guard Patrol card was drawn, the whole Movement deck is reshuffled at the end of the Great Machine Phase.' },
  s_optimize:   { name: 'Optimize',   img: 'optimize',   text: 'Once per round, a Servant takes 2 different Actions instead of 1, if it can.' },
  s_pacify:     { name: 'Pacify',     img: 'pacify',     text: 'At the end of each round, if at least 2 Servants are in Minor Districts, Discontent drops by 1 (not at the Riot Stage).' },
  s_provoke:    { name: 'Provoke',    img: 'provoke',    text: 'Each time Discontent rises to Stage 2, 3, 4 or 5, the Master Plan advances by 1.' },
  s_reinforce:  { name: 'Reinforce',  img: 'reinforce',  text: 'Every District counts 1 extra Guard when a Riot is resolved.' },
  s_resettle:   { name: 'Resettle',   img: 'resettle',   text: 'Once per round, a revealed active Citizen where a Servant just acted is shuffled with an unknown Citizen from a random District; both end up unknown.' },
  s_shadow:     { name: 'Shadow',     img: 'shadow',     text: 'Servants count as Guards for the Trust Heroes pay to move and take Actions.' },
};

// S&C City Events. prot = Security Protocol (Districts where a Hero must be at round's end, or 'trust2').
// bt = Breakthrough text, safe = when the Master Plan does NOT advance, sup = extra rule this round.
export const SOLO_EVENTS = {
  s_elections: { name: 'City Council Elections', prot: ['tower'],
    bt: 'The Tower of L.A.W. Special Action was taken → Discontent +1.',
    safe: 'at round\'s end the Heroes together have at least 2 Trust more than the Stage of Discontent (Riot Stage counts as 5).' },
  s_fakeinn: { name: 'Fake Innocence', prot: ['commerce'],
    bt: 'Each Hero in a District with no revealed Citizens gets 1 Trust.',
    safe: 'this round the Heroes returned an arrested Citizen to the City, or nobody is arrested at round\'s end.',
    sup: 'The Grand Citadel Action B (free an arrested Citizen) can also be taken in the Tower of L.A.W. and the Control Nexus.' },
  s_clandestine: { name: 'Clandestine Preparations', prot: ['science', 'art'],
    bt: 'No Hero was detained in the Science or Art District → Discontent +1.',
    safe: 'a Hero took a Special Action of a Major District this round.' },
  s_blend: { name: 'Blend in with the Crowd', prot: 'trust2',
    bt: 'No Hero was detained in a Minor District → Discontent +1.',
    safe: 'no Hero chose an Access card to a Major District.' },
  s_sacrifice: { name: 'Necessary Sacrifice', prot: ['central'],
    bt: 'No Hero was detained → break 1 Guard in a random District.',
    safe: 'a Servant detained a Hero or a Citizen was arrested this round.' },
  s_distract: { name: 'Distracting the Police', prot: ['central'],
    bt: 'No Heroes are in Minor Districts → a Citizen in a random District is identified, and the Hero on the Central Square gets 2 Trust.',
    safe: 'at round\'s end some District with no Servant and no Riot token has a broken Guard.' },
  s_reported: { name: 'Reported by a Traitor', prot: 'trust2',
    bt: 'The Heroes discard 2 more Trust → Discontent +1.',
    safe: 'no Hero chose the Access card of the District they started the round in.' },
  s_deceive: { name: 'Deceive the Pursuers', prot: 'trust2',
    bt: 'The Heroes discard 2 more Trust → a Citizen in a random District is identified.',
    safe: 'at least 2 Heroes chose an Access card to a District where a different Hero started the round.' },
  s_crowd: { name: 'Crowd Control', prot: ['nexus', 'tower'],
    bt: 'There are Heroes in both the Control Nexus and the Tower of L.A.W. → break 1 Guard in a random District.',
    safe: 'at round\'s end some District has 6 Citizens.' },
  s_laylow: { name: 'Lay Low', prot: ['industrial'],
    bt: 'The Hero in the Industrial District started the round somewhere else → Discontent +1.',
    safe: 'at least 2 Heroes chose the Access card of the District they started the round in.' },
  s_foment: { name: 'Fomenting Tension', prot: ['citadel', 'tower'],
    bt: 'There are Heroes in both the Grand Citadel and the Tower of L.A.W. → one of them takes their District\'s Action B for free.',
    safe: 'at round\'s end Discontent is higher than at the start of the round.' },
  s_coordinated: { name: 'Coordinated Actions', prot: 'trust2',
    bt: 'A Special Action of a Major District was taken → Discontent +1.',
    safe: 'at round\'s end at least 2 Heroes are in the same District.' },
  s_retrials: { name: 'Retrials & Bribes', prot: ['velvet'],
    bt: 'All Heroes are in Minor Districts → each Hero gets 2 Trust.',
    safe: 'at round\'s end at least 1 Hero has all 9 Access cards.',
    sup: 'The Tower of L.A.W. Action B (get back an Access card) can also be taken in the Grand Citadel and the Control Nexus.' },
  s_tug: { name: 'Tug of Law & Tug of War', prot: 'trust2',
    bt: 'All Heroes are in Minor Districts → break 1 Guard in a random District and Discontent +1.',
    safe: 'the Heroes discarded or cancelled a Directive this round, or the Great Machine has no Directives at round\'s end.',
    sup: 'The Tower of L.A.W. and Grand Citadel Actions A (cancel / discard a Directive) can be taken in either District and in the Control Nexus.' },
  s_avoid: { name: 'Avoid the Authorities', prot: ['citadel'],
    bt: 'The Grand Citadel Special Action was taken → Discontent +1.',
    safe: 'at round\'s end the Heroes discard 5 Trust together, or each Hero discards 1 Trust.' },
  s_network: { name: 'Establish the Network', prot: ['nexus', 'central'],
    bt: 'The Heroes discard 2 Trust → Discontent +1.',
    safe: 'at round\'s end each Hero is in a District next to a District with another Hero.',
    sup: 'The Heroes may take their turns in any order this round.' },
  s_none: { name: 'No City Event', prot: null, none: true, bt: '', safe: 'always — Forgery of Decrees: no City Event is active this round.',
    sup: 'A Hero who ends their move in a District with an active Citizen gets 2 Trust.' },
  s_countdown: { name: 'The Countdown', prot: null, countdown: true,
    bt: '', safe: 'never — the Master Plan advances every round from now on.',
    sup: 'No Security Protocol, and no more City Events are drawn.' },
};
// Image file for each event in img/event/ (the photographed S&C cards).
export const PROGRESS_STEPS = ['Zero', 'Riot', '5', '4', '3', '2', '1']; // counter-clockwise from Zero

// ───────────── helpers on the Game ─────────────
// The Progress marker moves counter-clockwise: Zero → Riot → 5 → 4 → 3 → 2 → 1 → Zero.
// Reaching the current Stage of Discontent sends it back to Zero and advances the Master Plan.
export function progressTarget(g) { const st = g.stage(); return st === 6 ? 1 : st === 0 ? 0 : 7 - st; }
export function progress(g, n, why) {
  const s = g.s; if (n <= 0) return;
  g.log(`The Progress marker moves ${n} (${why}).`, 'gm');
  for (let i = 0; i < n; i++) {
    s.prog = (s.prog + 1) % 7;
    if (s.prog === progressTarget(g)) { s.prog = 0; g.advance(1, 'the Progress marker reached Discontent'); }
  }
}

// Flip District tokens until one fits (a random District that satisfies ok()).
export function randomDistrict(g, ok = () => true) {
  const c = g.shuffle([...DIDS]).filter(ok); if (c[0]) g.io?.flip?.(c[0]); return c[0] || null;
}

export function placeSpecial(g, d, why) {
  const s = g.s;
  if (s.sgRes <= 0) { g.log('All 9 special Guards are already in the City.', 'gm'); progress(g, 1, why); return; }
  if (!d || g.guardRoom(d) < 1) d = randomDistrict(g, x => g.guardRoom(x) > 0);
  if (!d) { progress(g, 1, why); return; }
  s.D[d].g++; s.D[d].s++; s.sgRes--; g.mark(d);
  g.log(`A special Guard is placed in ${g.dname(d)} (${why}).`, 'gm');
}
export function securityProtocol(g, why) { placeSpecial(g, null, why); }

export function breakGuardAt(g, d) {
  const D = g.s.D[d]; if (!D.g) return false;
  if (D.g > D.s) { D.g--; D.b++; } else { D.g--; D.s--; g.s.sgRes++; }
  return true;
}
export function breakRandomGuard(g, why) {
  const d = randomDistrict(g, x => g.s.D[x].g > 0); if (!d) return;
  breakGuardAt(g, d); g.log(`A Guard in ${g.dname(d)} is broken (${why}).`, 'good');
}

export function identifyRandom(g, why) {
  const d = randomDistrict(g, x => g.citsIn(x).some(t => !t.rev)); if (!d) return;
  const t = g.citsIn(d).filter(t => !t.rev)[0]; t.ident = true; t.rev = true;
  g.log(`${why}: a Citizen in ${g.dname(d)} is identified — ${t.k === 'T' ? 'a Traitor!' : 'a ' + g.citLabel(t)}.`, 'good');
}

// Which District a Direction card sends a Servant to. Sides clockwise: 0 up, 1 right, 2 down, 3 left.
export function exitTo(g, d, dir) {
  const r = g.rect(d);
  for (let k = 0; k < 4; k++) {
    const side = (dir + k) % 4, c = [];
    for (const e of g.nbrs(d)) {
      const o = g.rect(e);
      const ovx = Math.min(r.x + r.w, o.x + o.w) - Math.max(r.x, o.x), ovy = Math.min(r.y + r.h, o.y + o.h) - Math.max(r.y, o.y);
      if (side === 0 && o.y + o.h === r.y && ovx > 0) c.push([e, ovx, o.x]);
      if (side === 2 && r.y + r.h === o.y && ovx > 0) c.push([e, ovx, -o.x]);
      if (side === 1 && r.x + r.w === o.x && ovy > 0) c.push([e, ovy, o.y]);
      if (side === 3 && o.x + o.w === r.x && ovy > 0) c.push([e, ovy, -o.y]);
    }
    if (c.length) return c.sort((a, b) => b[1] - a[1] || a[2] - b[2])[0][0];
  }
  return d;
}

export function moveTarget(g, v, card) {
  const s = g.s;
  switch (card.t) {
    case 'dir': return exitTo(g, v.at, card.dir);
    case 'track': { const h = s.heroes.find(x => x.emblem === card.e); return h ? h.at : v.at; }
    case 'heart': return 'central';
    default: return v.at;
  }
}

// ───────────── the Great Machine Phase ─────────────
function canDo(g, v, a) {
  const s = g.s, d = v.at, D = s.D[d];
  if (a === 'repair') return D.b > 0;
  if (a === 'arrest') return g.citsIn(d).some(t => t.rev && g.isActive(t));
  if (a === 'district') {
    if (d === 'central') return g.citsIn(d).length - D.g > 0;
    if (d === 'tower' || d === 'citadel') return s.dirHand.length > 0 || s.dirDeck.length > 0;
    if (d === 'nexus') return DIDS.filter(x => g.hasFreeSide(x)).length >= 2;
    return true; // any Minor District
  }
  return false;
}
function doAction(g, v, a) {
  const s = g.s, d = v.at, D = s.D[d], name = SERVANTS[v.id].name;
  g.mark(d);
  if (a === 'repair') { const n = D.b; D.g += n; D.b = 0; g.log(`${name} repairs ${n} Guard${n > 1 ? 's' : ''} in ${g.dname(d)}.`, 'gm'); return; }
  if (a === 'arrest') {
    const t = g.citsIn(d).filter(t => t.rev && g.isActive(t)).sort((a, b) => +a.k - +b.k)[0];
    g.arrest(t.id); g.log(`${name} arrests the ${CLASSES[t.k]} (${t.k}) in ${g.dname(d)}.`, 'gm'); return;
  }
  // District Action
  if (d === 'central') { progress(g, g.citsIn(d).length - D.g, `${name} on the Central Square`); return; }
  if (d === 'tower' || d === 'citadel') {
    if (s.dirHand.length) {
      const x = s.dirHand.shift();
      if (s.dirPub.length >= 3) { const old = s.dirPub.shift(); s.dirDeck.push(old); g.log(`“${g.dirName(old)}” goes to the bottom of the Directive deck.`, 'gm'); }
      s.dirPub.push(x); g.log(`${name} publishes the Directive “${g.dirName(x)}”: ${g.dirText(x)}`, 'gm'); g.note('directive');
    } else { s.dirHand.push(s.dirDeck.shift()); g.log(`${name} draws a Directive face-down for the Great Machine.`, 'gm'); }
    return;
  }
  if (d === 'nexus') {
    const a1 = randomDistrict(g, x => g.hasFreeSide(x)), a2 = randomDistrict(g, x => x !== a1 && g.hasFreeSide(x));
    const L = s.layout, t = L[a1]; L[a1] = L[a2]; L[a2] = t;
    g.log(`${name} swaps ${g.dname(a1)} and ${g.dname(a2)} in the Control Nexus.`, 'gm'); return;
  }
  progress(g, 1, `${name} in ${g.dname(d)}`);
}
function cleanRaids(g) { const s = g.s; s.raids = s.raids.filter(d => g.citsIn(d).some(t => g.isActive(t))); }

export function soloGM(g) {
  const s = g.s, b = g.opts.benefits;
  s.phase = 'gm'; s.gmMarks = []; s.mvShown = {};
  g.note('soloGM');
  let gp = false;
  for (const id of ORDER) {
    const v = s.servants.find(x => x.id === id), name = SERVANTS[id].name;
    const card = s.mvDeck.shift(); s.mvUsed.push(card); s.mvShown[id] = card.id; v.card = card;
    const from = v.at, to = moveTarget(g, v, card);
    if (card.t === 'gpatrol') gp = true;
    v.at = to; g.mark(to);
    g.log(`${name} draws ${card.name}${card.t === 'track' ? ` (${card.e})` : ''} — ${to !== from ? `moves to ${g.dname(to)}` : `stays in ${g.dname(to)}`}.`, 'gm');
    if (to !== from) msServantMoved(g, v, to);
    if (card.t === 'maint') { g.log(`${name} is under Maintenance this round.`, 'gm'); continue; }
    if (v.off) { g.log(`${name} is switched off (Ambush).`, 'good'); continue; }
    if (g.pub('s_confiscate') && !s.rf.confUsed && to !== from && g.heroesIn(to).length) {
      const h = [...g.heroesIn(to)].sort((a, c) => HEROES[a.id].init - HEROES[c.id].init)[0];
      if (h.trust) { const n = Math.min(2, h.trust); h.trust -= n; s.rf.confUsed = true; g.log(`Confiscate: the ${g.hname(h)} discards ${n} Trust.`, 'gm'); }
    }
    if (card.t === 'gpatrol' && !b.includes(3)) { placeSpecial(g, to, `${name}'s Guard Patrol`); continue; }
    let n = s.raids.includes(to) ? 2 : 1, distinct = false;
    if (n === 1 && g.pub('s_optimize') && !s.rf.optUsed && PRIORITY[id].filter(a => canDo(g, v, a)).length >= 2) { n = 2; distinct = true; s.rf.optUsed = true; g.log(`Optimize: ${name} takes 2 Actions.`, 'gm'); }
    else if (n === 2) g.log(`${name} takes 2 Actions (Raid token).`, 'gm');
    const done = [];
    for (let k = 0; k < n; k++) {
      const a = PRIORITY[id].find(x => canDo(g, v, x) && !(distinct && done.includes(x)));
      if (!a) { if (!done.length) { g.log(`${name} has no Action to take — the Security Protocol runs.`, 'gm'); securityProtocol(g, 'Security Protocol'); } break; }
      done.push(a); doAction(g, v, a);
    }
    if (g.pub('s_resettle') && !s.rf.resUsed) {
      const t = g.citsIn(to).find(x => x.rev && g.isActive(x));
      const d2 = t && randomDistrict(g, x => g.citsIn(x).some(c => !c.rev && c.id !== t.id));
      if (t && d2) {
        const u = g.citsIn(d2).find(c => !c.rev), A = s.D[to].cits, B = s.D[d2].cits, i = A.indexOf(t.id), j = B.indexOf(u.id);
        if (g.rand() < 0.5) { A[i] = u.id; B[j] = t.id; }
        t.rev = t.ident = false; u.rev = u.ident = false; s.rf.resUsed = true;
        g.log(`Resettle: a revealed Citizen in ${g.dname(to)} is shuffled with one from ${g.dname(d2)} — both are unknown again.`, 'gm');
      }
    }
    cleanRaids(g);
  }
  // Discard the 3 cards; reshuffle when fewer than 3 are left (or Mechanize after a Guard Patrol).
  if (s.mvDeck.length < 3 || (gp && g.pub('s_mechanize'))) {
    s.mvDeck = g.shuffle([...s.mvDeck, ...s.mvUsed]); s.mvUsed = [];
    g.log('The Servant Movement deck is reshuffled.', 'gm');
  }
  g.io?.update?.(g);
}

// A Hero ended their movement in a District with Servants.
export async function soloDetain(g, h) {
  const s = g.s;
  for (const id of ORDER) {
    const v = s.servants.find(x => x.id === id);
    if (v.at !== h.at || v.card?.t === 'maint' || v.off) continue;
    if (msImmune(g, h, id)) { g.log(`The ${g.hname(h)} knows ${SERVANTS[id].name}'s weakness and slips past.`, 'good'); continue; }
    s.rf.detained.push({ h: h.id, d: h.at, by: id }); s.rf.servantDetain = true; h.detained = true;
    g.note('detain');
    g.log(`${SERVANTS[id].name} detains the ${g.hname(h)} in ${g.dname(h.at)}!`, 'bad');
    if (id === 'phantasmer') {
      if (h.id === 'actress') g.gainTrust(h, 2, 'Actress');
      progress(g, 3, 'Phantasmer\'s detainment');
    } else {
      if (id === 'judgementor') { if (h.trust) g.log(`The ${g.hname(h)} discards ${h.trust} Trust.`, 'bad'); h.trust = 0; }
      if (id === 'lex' && h.hand.includes(h.choice)) g.forfeit(h, h.choice, 'Lex Hecate');
      h.finished = true;
      if (h.id === 'actress') { if (g.riotStage()) await g.freeIdentify(h, 'Actress'); else g.raise(2, 'Actress — the crowd is outraged'); }
    }
  }
}

// ───────────── Closing Phase ─────────────
async function discardTrust(g, n, text, score = 1) {
  const s = g.s, total = s.heroes.reduce((a, h) => a + h.trust, 0);
  if (total < n) return false;
  const r = await g.ask({ kind: 'yes', text: `${text} (You have ${total} Trust together.)`, options: [{ id: 'yes', label: `Discard ${n} Trust`, score }, { id: 'no', label: 'No', score: 0 }] });
  if (r !== 'yes') return false;
  let left = n; for (const h of [...s.heroes].sort((a, b) => b.trust - a.trust)) { const k = Math.min(left, h.trust); h.trust -= k; left -= k; }
  g.log(`The Heroes discard ${n} Trust.`, 'hero'); return true;
}
const inMinor = (g) => g.s.heroes.every(h => DISTRICTS[h.at].kind === 'minor');
const heroIn = (g, d) => g.heroesIn(d).length > 0;

export async function soloClosing(g) {
  const s = g.s, ev = SOLO_EVENTS[s.event], rf = s.rf, b = g.opts.benefits;
  s.phase = 'closing'; g.note('closing');
  // Step 1: Security Protocol
  let ok = true;
  if (!ev.countdown && !ev.none) {
    if (ev.prot === 'trust2') ok = await discardTrust(g, 2, `Security Protocol: discard 2 Trust between your Heroes to stop it? Otherwise a special Guard is added to the City.`, 1.2);
    else ok = ev.prot.some(d => heroIn(g, d));
    if (ok) g.log('The Security Protocol is prevented.', 'good');
    else securityProtocol(g, 'Security Protocol');
  }
  // Step 2: Breakthrough
  if (ok && !ev.countdown && !ev.none) await breakthrough(g, s.event);
  // Step 3: the Master Plan
  if (ev.none) g.log('No City Event this round — the Master Plan holds.', 'good');
  else if (ev.countdown) g.advance(1, 'The Countdown');
  else if (await safe(g, s.event)) g.log(`The Master Plan holds at this round (${ev.name}).`, 'good');
  else g.advance(1, `City Event: ${ev.name}`);
  // Step 4: Mission Objectives
  await msClosing(g);
  // End-of-round Directives
  if (g.pub('s_levy')) progress(g, 1, 'Levy');
  if (g.pub('s_pacify') && s.servants.filter(v => DISTRICTS[v.at].kind === 'minor').length >= 2 && !g.riotStage()) g.drop(1, 'Pacify');
  cleanRaids(g);
  void b; g.io?.update?.(g);
}

async function breakthrough(g, ev) {
  const s = g.s, rf = s.rf, det = rf.detained;
  const disc = (why) => g.raise(1, why);
  switch (ev) {
    case 's_elections': if (rf.spIn.includes('tower')) disc('Breakthrough'); break;
    case 's_fakeinn': for (const h of s.heroes) if (!g.citsIn(h.at).some(t => t.rev)) g.gainTrust(h, 1, 'Breakthrough'); break;
    case 's_clandestine': if (!det.some(x => x.d === 'science' || x.d === 'art')) disc('Breakthrough'); break;
    case 's_blend': if (!det.some(x => DISTRICTS[x.d].kind === 'minor')) disc('Breakthrough'); break;
    case 's_sacrifice': if (!det.length) breakRandomGuard(g, 'Breakthrough'); break;
    case 's_distract': if (!s.heroes.some(h => DISTRICTS[h.at].kind === 'minor')) { identifyRandom(g, 'Breakthrough'); const h = g.heroesIn('central')[0]; if (h) g.gainTrust(h, 2, 'Breakthrough'); } break;
    case 's_reported': if (await discardTrust(g, 2, 'Breakthrough: discard 2 more Trust to raise Discontent by 1?', 1)) disc('Breakthrough'); break;
    case 's_deceive': if (await discardTrust(g, 2, 'Breakthrough: discard 2 more Trust to identify a Citizen in a random District?', 0.6)) identifyRandom(g, 'Breakthrough'); break;
    case 's_crowd': if (heroIn(g, 'nexus') && heroIn(g, 'tower')) breakRandomGuard(g, 'Breakthrough'); break;
    case 's_laylow': if (s.heroes.some(h => h.at === 'industrial' && h.startAt !== 'industrial')) disc('Breakthrough'); break;
    case 's_foment': if (heroIn(g, 'citadel') && heroIn(g, 'tower')) {
      const c = s.heroes.filter(h => h.at === 'citadel' || h.at === 'tower');
      const opts = c.filter(h => h.at === 'citadel' ? s.arrested.length : s.heroes.some(x => x.lost.length));
      if (!opts.length) break;
      const r = await g.ask({ kind: 'hero', text: 'Breakthrough: which Hero takes their District\'s Action B for free?', options: opts.map(h => ({ id: 'h:' + h.id, label: g.hname(h), heroCard: h.id, score: 1 })) });
      const h = g.hero(r.slice(2)); g.freeAct = true;
      try { await g.doAction(h, h.at === 'citadel' ? 'sp:free' : 'sp:retrieve'); } finally { g.freeAct = false; }
      break; }
    case 's_coordinated': if (rf.spIn.some(d => MAJORS.includes(d))) disc('Breakthrough'); break;
    case 's_retrials': if (inMinor(g)) for (const h of s.heroes) g.gainTrust(h, 2, 'Breakthrough'); break;
    case 's_tug': if (inMinor(g)) { breakRandomGuard(g, 'Breakthrough'); disc('Breakthrough'); } break;
    case 's_avoid': if (rf.spIn.includes('citadel')) disc('Breakthrough'); break;
    case 's_network': if (await discardTrust(g, 2, 'Breakthrough: discard 2 Trust to raise Discontent by 1?', 1)) disc('Breakthrough'); break;
  }
}

async function safe(g, ev) {
  const s = g.s, rf = s.rf, H = s.heroes, total = H.reduce((a, h) => a + h.trust, 0);
  switch (ev) {
    case 's_elections': return total >= Math.min(5, g.stage()) + 2;
    case 's_fakeinn': return rf.returned || !s.arrested.length;
    case 's_clandestine': return rf.spIn.some(d => MAJORS.includes(d));
    case 's_blend': return !rf.choseMajor;
    case 's_sacrifice': return rf.servantDetain || rf.arrested;
    case 's_distract': return DIDS.some(d => s.D[d].b > 0 && !g.servantsIn(d).length && !s.riotTok.includes(d));
    case 's_reported': return !H.some(h => h.choice === h.startAt);
    case 's_deceive': return H.filter(h => H.some(x => x !== h && x.startAt === h.choice)).length >= 2;
    case 's_crowd': return DIDS.some(d => g.citsIn(d).length >= 6);
    case 's_laylow': return H.filter(h => h.choice === h.startAt).length >= 2;
    case 's_foment': return s.disc > rf.discStart;
    case 's_coordinated': return H.some(h => H.some(x => x !== h && x.at === h.at));
    case 's_retrials': return H.some(h => h.hand.length === 9);
    case 's_tug': return rf.dirKilled || !(s.dirHand.length + s.dirPub.length);
    case 's_avoid': {
      const each = H.every(h => h.trust >= 1), five = total >= 5;
      if (!each && !five) return false;
      const options = [];
      if (each) options.push({ id: 'each', label: 'Each Hero discards 1', score: 2 });
      if (five) options.push({ id: 'five', label: 'Discard 5 together', score: 1 });
      options.push({ id: 'no', label: 'Let it advance', score: 0 });
      const r = await g.ask({ kind: 'yes', text: `Avoid the Authorities: discard Trust to stop the Master Plan? (You have ${total} together.)`, options });
      if (r === 'no') return false;
      if (r === 'each') for (const h of H) h.trust--;
      else { let left = 5; for (const h of [...H].sort((a, b) => b.trust - a.trust)) { const k = Math.min(left, h.trust); h.trust -= k; left -= k; } }
      g.log('The Heroes discard Trust to avoid the authorities.', 'good'); return true;
    }
    case 's_network': return H.every(h => H.some(x => x !== h && g.nbrs(h.at).includes(x.at)));
  }
  return false;
}

export function soloSetup(g) {
  const s = g.s, o = g.opts;
  s.prog = 0; s.sgRes = 9;
  for (const d of DIDS) s.D[d].s = 0;
  s.mvDeck = g.shuffle(MOVES.filter(m => m.t !== 'maint' || o.benefits.includes(2)).map(m => ({ ...m }))); s.mvUsed = []; s.mvShown = {};
  for (const v of s.servants) v.card = null;
  s.heroes.forEach((h, i) => { h.emblem = EMBLEMS[i]; });
  s.dirDeck = g.shuffle(Object.keys(SOLO_DIRECTIVES));
  const ev = g.shuffle(Object.keys(SOLO_EVENTS).filter(e => e !== 's_countdown' && e !== 's_none')).slice(0, 12);
  s.evDeck = [...ev, 's_countdown'];
}
export { MINORS };
