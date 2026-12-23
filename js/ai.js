// The computer players.
// 1. The Great Machine (gm*). It plays fair: it only looks at what a real Great Machine player could see —
//    the board, revealed Citizens, which Citizens are identified (the green dot, not who they are), Trust,
//    and the Access cards it has seen being forfeited. Never a Hero's chosen card or a hidden Citizen.
// 2. heroBot / suggest: a simple Revolutionary used by the tests and by the tutorial's "Suggest" button.
import { msAccess } from './missions.js?v=33';
import { soloSuggest } from './solohint.js?v=33';
import { DISTRICTS, DIDS, MINORS, MAJORS, HEROES, DIRECTIVES } from './data.js?v=33';

let BOND = 0.32;        // how much one Bond is worth (a Master Plan step is worth 3); cheaper when Bonds pile up
const STEP = 3;         // value of advancing the Master Plan by 1
const DISC = 1.0;       // cost of Discontent rising by 1
const DIR_VALUE = { shadow: 3, levy: 2.7, mechanize: 2.4, reinforce: 2.4, confiscate: 2.1, provoke: 2.2, optimize: 1.8, pacify: 1.5, resettle: 1.4 };

// ── what the Great Machine may know ──
const known = (t) => (t.rev ? t.k : null);
function publicCits(g, d) { return g.citsIn(d).map(t => ({ id: t.id, ident: t.ident, rev: t.rev, k: known(t) })); }
function activeKnown(g, c) { return c.rev && c.k !== 'T' && (g.riotStage() || +c.k <= g.stage()); }

// Where is each Hero likely to go? Returns {heroId: {district: probability}}.
export function predict(g) {
  const s = g.s, P = {};
  for (const h of s.heroes) {
    const w = {};
    for (const d of DIDS) {
      if (s.gmSeen[h.id].includes(d)) continue;
      const cits = publicCits(g, d), D = s.D[d];
      let a;
      if (DISTRICTS[d].kind === 'minor') a = 1 + 0.2 * cits.filter(c => !c.ident && !c.rev).length + 0.35 * cits.filter(c => c.ident || activeKnown(g, c)).length * (g.stage() >= 2 ? 1.4 : 0.8);
      else if (d === 'central') a = 0.8 + 0.55 * Math.max(0, cits.length - D.g);
      else if (d === 'tower') a = 0.45 + 0.75 * s.dirPub.length + (s.heroes.some(x => x.lost.length > 1) ? 0.3 : 0);
      else if (d === 'citadel') a = 0.45 + 0.6 * s.dirHand.length;
      else a = 0.55 + (s.heroes.some(x => x.trust < 2) ? 0.4 : 0);
      a += 0.15 * cits.length;
      const c = g.route(h, d).cost;
      if (c > h.trust) a *= 0.3;
      a /= Math.exp(0.32 * c);
      if (d === h.at) a *= s.event === 'security' ? 0.5 : 1.8;
      if (s.event === 'nonesafe' && MAJORS.includes(d)) a *= 0.4;
      if ((s.event === 'oppression' || s.event === 'sneaking') && MAJORS.includes(d)) a *= 1.5;
      if (s.event === 'liberty' && MINORS.includes(d)) a *= 1.25;
      if (s.event === 'downbylaw' && MAJORS.includes(d)) a *= 1.3;
      if (s.riotTok.includes(d)) a *= 0.8;
      w[d] = Math.max(0.01, a);
    }
    const sum = Object.values(w).reduce((x, y) => x + y, 0);
    P[h.id] = {}; for (const d in w) P[h.id][d] = w[d] / sum;
  }
  return P;
}

function riotRisk(g, d) { // public guess at how close a District is to a successful Riot (0 = no danger)
  const cits = publicCits(g, d); if (g.s.riotTok.includes(d) || !cits.length) return 0;
  const p = g.riotStage() ? 5 / 6 : Math.min(5, g.stage() + 1) / 6; // a step ahead: the Heroes can raise Discontent first
  const act = cits.filter(c => activeKnown(g, c)).length, unk = cits.filter(c => !c.rev).length;
  const opp = g.s.D[d].g + cits.filter(c => c.rev && c.k === 'T').length + (g.pub('reinforce') ? 1 : 0);
  const margin = act + unk * p - unk / 6 - opp; // expected active Citizens minus Guards and Traitors
  return Math.max(0, margin + 1);
}

export function gmPhase(g) {
  const s = g.s, P = predict(g), H = s.heroes;
  BOND = 0.32 * Math.min(1.2, 10 / (s.bonds + 4));
  const E = {}; for (const d of DIDS) E[d] = H.reduce((a, h) => a + (P[h.id][d] || 0), 0);
  const pAny = (d) => 1 - H.reduce((a, h) => a * (1 - (P[h.id][d] || 0)), 1);
  let reserve = 0;
  if (s.event === 'openmind') reserve = Math.min(5, g.stage()) + 2;
  if (s.event === 'order') reserve = 4;
  if (s.event === 'trustbonds') reserve = Math.max(0, H.reduce((a, h) => a + h.trust, 0) + 3 - s.bonds) > 6 ? 0 : 4;
  const late = s.plan >= 9 ? 1.25 : 1;

  // Concentration of Force: gather all three Servants if it's affordable.
  if (s.event === 'concentration') {
    let best = null;
    for (const d of DIDS) { const c = s.servants.reduce((a, v) => a + g.servantMoveCost(v, d), 0); if (!best || c < best.c) best = { d, c }; }
    if (best.c <= s.bonds - reserve && best.c <= 8) {
      for (const v of s.servants) g.moveServant(v, best.d);
      for (const v of s.servants) actHere(g, v, P, E, pAny, reserve, late, true);
      guardMoves(g, reserve); resettle(g); return;
    }
  }

  const valueAt = (v, d) => { // best action for Servant v standing in d → {kind, arg, value}
    const D = s.D[d], opts = [];
    if (!s.raids.includes(d)) {
      let val = E[d] * STEP * late - (1 - pAny(d)) * DISC;
      if (s.event === 'stalkers') val += pAny(d) * STEP * 0.6;
      if (s.event === 'househouse') val += E[d] * 1.2;
      if (s.event === 'downbylaw') val -= STEP * 0.5;
      if (s.event === 'nonesafe') val -= (1 - pAny(d)) * DISC;
      opts.push({ kind: 'raid', value: val });
    }
    for (const c of publicCits(g, d)) if (activeKnown(g, c)) { opts.push({ kind: 'arrest', arg: c.id, value: 2.4 }); break; }
    if (D.b) opts.push({ kind: 'repair', value: 0.7 + 0.5 * riotRisk(g, d) + 0.6 * E[d] + (s.event === 'emergency' ? 1.5 : 0) });
    if (d === 'citadel' && s.dirDeck.length) opts.push({ kind: 'draw', value: s.dirHand.length >= 2 ? 0.1 : s.dirHand.length ? 0.7 : 1.6 });
    if (s.event === 'concentration' && s.dirDeck.length) opts.push({ kind: 'cdraw', value: s.dirHand.length >= 2 ? 0.1 : 1.0 });
    if (d === 'tower' && s.dirHand.length) { const best = s.dirHand.reduce((a, x) => DIR_VALUE[x] > DIR_VALUE[a] ? x : a);
      opts.push({ kind: 'publish', arg: best, value: DIR_VALUE[best] - (s.dirPub.length >= 3 ? Math.min(...s.dirPub.map(x => DIR_VALUE[x])) : 0) }); }
    if (d === 'central') { const n = g.citsIn(d).length - D.g; if (n > 0) opts.push({ kind: 'central', value: n * BOND + 0.01 }); }
    if (g.pub('confiscate')) for (const h of g.heroesIn(d)) if (h.trust) { opts.push({ kind: 'confiscate', arg: h.id, value: 0.9 * Math.min(2, h.trust) }); break; }
    if (g.pub('pacify') && !s.rf.pacUsed && DISTRICTS[d].kind === 'minor' && s.disc % 3 !== 0 && s.disc < 18) opts.push({ kind: 'pacify', value: DISC * 0.9 });
    for (const o of opts) o.value -= g.actionCost(o.kind) * BOND;
    return opts.sort((a, b) => b.value - a.value)[0];
  };

  for (let round = 0; round < 3; round++) {
    let best = null;
    for (const v of s.servants) {
      if (v.acted) continue;
      for (const d of DIDS) {
        const mc = g.servantMoveCost(v, d); if (mc > s.bonds - reserve) continue;
        const a = valueAt(v, d); if (!a) continue;
        if (g.actionCost(a.kind) + mc > s.bonds - reserve) continue;
        let val = a.value - mc * BOND;
        if (s.event === 'oppression' && MINORS.includes(d)) val += BOND;
        if (!best || val > best.val) best = { v, d, a, val };
      }
    }
    if (!best || best.val <= 0.05) break;
    g.moveServant(best.v, best.d);
    if (!g.servantAct(best.v, best.a.kind, best.a.arg)) { best.v.acted = 1; continue; }
    if (g.canSecond(best.v)) { const a2 = valueAt(best.v, best.d); if (a2 && a2.value > 0.3 && a2.kind !== best.a.kind) g.servantAct(best.v, a2.kind, a2.arg); }
  }
  for (const v of s.servants) if (!v.acted && v.at === 'central') g.servantAct(v, 'central'); // free Bonds
  guardMoves(g, reserve);
  resettle(g);
}
function actHere(g, v, P, E, pAny, reserve, late, raidOK) {
  const s = g.s, d = v.at;
  if (d === 'central' && g.servantAct(v, 'central')) return;
  if (s.dirDeck.length && s.bonds - reserve >= 2 && g.servantAct(v, d === 'citadel' ? 'draw' : 'cdraw')) return;
  if (raidOK && pAny(d) > 0.5 && s.bonds - reserve >= 2) g.servantAct(v, 'raid');
}

function guardMoves(g, reserve) {
  const s = g.s, gained = new Set(), lost = new Set(); // never undo a move made this phase
  const exposed = (d, guards) => { // value of the Guards standing in d
    const save = s.D[d].g; s.D[d].g = guards; const r = riotRisk(g, d); s.D[d].g = save; return r; };
  for (let k = 0; k < 10; k++) {
    let best = null;
    for (const to of DIDS) {
      if (g.guardRoom(to) < 1 || lost.has(to)) continue;
      let want = 0.35 * g.heroesIn(to).length + 0.6 * (exposed(to, s.D[to].g) - exposed(to, s.D[to].g + 1));
      if (to === 'central') want += 0.35 * Math.max(0, g.citsIn(to).length - s.D[to].g);
      if (s.event === 'sneaking' && MINORS.includes(to)) want += s.D[to].g + 1 > g.citsIn(to).length ? 0.6 : 0;
      for (const from of DIDS) {
        if (from === to || s.D[from].g < 1 || gained.has(from)) continue;
        const lose = 0.35 * g.heroesIn(from).length + 0.6 * (exposed(from, s.D[from].g - 1) - exposed(from, s.D[from].g))
          + (from === 'central' ? 0.35 : 0) + (s.D[from].g === 1 && s.event === 'maintenance' ? 2 : 0);
        const c = g.guardMoveCost(from, to); if (c > s.bonds - reserve) continue;
        const val = want - lose - c * BOND * 0.8;
        if (!best || val > best.val) best = { from, to, val };
      }
    }
    if (!best || best.val < 0.05 || !g.moveGuard(best.from, best.to)) break;
    gained.add(best.to); lost.add(best.from);
  }
}
function resettle(g) {
  if (!g.pub('resettle') || g.s.rf.resUsed) return;
  let best = null;
  for (const d of DIDS) { const r = riotRisk(g, d); if (r > 0.5 && (!best || r > best.r)) best = { d, r }; }
  if (!best) return;
  const c = publicCits(g, best.d).find(c => activeKnown(g, c)) || publicCits(g, best.d).find(c => c.ident);
  const to = ['citadel', 'nexus', 'tower'].find(x => g.freeSq(x) && !g.heroesIn(x).length);
  if (c && to) g.resettle(c.id, to);
}

export function gmDetain(g, h, how) {
  const s = g.s;
  if (s.plan >= 11) return { opt: 'A' };
  const d = h.at, cits = publicCits(g, d);
  let threat = 0;
  if (d === 'central') threat = Math.max(0, cits.length - s.D[d].g) * DISC;
  else if (DISTRICTS[d].kind === 'minor') threat = DISC * 0.8 + riotRisk(g, d) * 1.5;
  else threat = 1.2;
  if (h.id === 'fowler') threat *= 1.5;
  if (h.trust >= 4) threat += 0.6;
  let A = STEP, B = threat;
  if (s.event === 'execution') B += STEP;
  if (h.id === 'actress' && how === 'raid') { A -= 0.6; B -= g.riotStage() ? 0.5 : 2 * DISC; }
  const trustVal = h.trust * (BOND + 0.3);
  const accVal = MAJORS.includes(h.choice) ? 1.3 : 0.8;
  const accTotal = accVal + (s.event === 'joinus' ? STEP : 0);
  const measure = trustVal >= accTotal ? 'trust' : 'access';
  B += Math.max(trustVal, accTotal);
  return B > A ? { opt: 'B', measure } : { opt: 'A' };
}
export const gmBread = (g) => g.s.bonds >= 3 && g.s.disc < 18 && g.s.disc > 0;
export const gmProvoke = (g) => g.s.bonds >= 3;
export function gmRiotArrest(g, d) { return g.citsIn(d).filter(t => g.isActive(t)).map(t => t.id); }
export function gmClosingPay(g, kind, n) {
  if (kind === 'amnesty') {
    const ds = DIDS.filter(d => g.freeSq(d) && !g.heroesIn(d).length).sort((a, b) => g.s.D[b].g - g.s.D[a].g);
    if (!ds.length) return null;
    return [ds[0], g.freeSq(ds[0]) > 1 ? ds[0] : (ds[1] || ds[0])];
  }
  return g.s.bonds >= n; // a Master Plan step is worth more than a handful of Bonds
}
export function gmOpenMind(g) {
  const s = g.s;
  for (const v of s.servants) {
    if (g.heroesIn(v.at).length) continue;
    const c = g.citsIn(v.at).filter(t => !t.rev).sort((a, b) => b.ident - a.ident)[0];
    if (c) { c.rev = true; c.ident = true; g.log(`Open Your Mind: ${v.id === 'lex' ? 'Lex Hecate' : v.id === 'judgementor' ? 'Judgementor' : 'Phantasmer'} reveals a Citizen in ${g.dname(v.at)}.`, 'gm'); }
  }
}
export function gmLiberty(g) {
  const s = g.s;
  if (s.dirHand.length >= 2) {
    const drop = [...s.dirHand].sort((a, b) => DIR_VALUE[a] - DIR_VALUE[b]).slice(0, 2);
    for (const x of drop) { s.dirHand.splice(s.dirHand.indexOf(x), 1); s.dirGone.push(x); }
    g.log('Liberty of Trade: the Great Machine discards 2 Directives from its hand.', 'gm'); return true;
  }
  if (s.dirPub.length) {
    const x = [...s.dirPub].sort((a, b) => DIR_VALUE[a] - DIR_VALUE[b])[0];
    if (DIR_VALUE[x] < STEP) { s.dirPub.splice(s.dirPub.indexOf(x), 1); s.dirGone.push(x); g.log(`Liberty of Trade: the Great Machine withdraws “${DIRECTIVES[x].name}”.`, 'gm'); return true; }
  }
  return false;
}

// ── the Revolutionary bot / tutorial suggestions ──
export function accessScores(g, h) {
  const s = g.s, out = {};
  for (const d of h.hand) {
    const cits = g.citsIn(d), unk = cits.filter(t => !t.ident && !t.rev).length;
    const act = cits.filter(t => (t.ident || t.rev) && g.isActive(t)).length;
    const r = g.route(h, d), left = h.trust - r.cost;
    let v = 0, why = '';
    if (DISTRICTS[d].kind === 'minor') { v = 2 + 0.3 * unk + 0.6 * act - 0.5 * s.D[d].g;
      why = g.costGuards(d) === 0 ? 'no working Guards there, so Incitement and Identifying cost nothing' : 'a Minor District, where you can raise Discontent (Incitement) or find out who the Citizens are'; }
    if (d === 'central') { const n = cits.length - s.D[d].g; v = 1 + 1.4 * n - 0.4 * s.D[d].g; why = `the Square could raise Discontent by ${Math.max(0, n)}`; }
    if (d === 'tower') { v = 0.5 + 1.6 * s.dirPub.length + (s.heroes.some(x => x.lost.length > 1) ? 0.8 : 0); why = s.dirPub.length ? 'cancel a published Directive' : 'get back a lost Access card'; }
    if (d === 'citadel') { v = 0.4 + 1.3 * s.dirHand.length; why = 'throw away a Directive before it\'s published'; }
    if (d === 'nexus') { v = 1.2 + (s.heroes.some(x => x.trust < 3) ? 0.8 : 0); why = 'hand someone 3 free Trust'; }
    if (g.riotHint(h, d) > 3 && left >= g.costGuards(d) * unk) { v += 5; why = 'a Riot there looks winnable: the active Citizens should outnumber the Guards and Traitors'; }
    if (h.id === 'artificer' && ['citadel', 'tower', 'nexus'].includes(d)) v += 1;
    v -= r.cost * 0.45; if (left < 0) v -= 3;
    const near = g.s.servants.filter(x => (g.dist(x.at)[d] ?? 9) <= 1).length;
    v -= 1.3 * g.servantsIn(d).length + 0.4 * near; // Servants tend to raid where they stand, or one step away
    if ((g.s.prevRaids || []).includes(d) && g.servantsIn(d).length) v -= 4; // it raided here last round and hasn't left
    if (left < 0) v -= 2; // you'd be rolling the Escape die
    if (d === h.at) v -= s.event === 'security' ? 3 : 0.6;
    if (s.event === 'nonesafe' && MAJORS.includes(d)) v -= 2;
    if (s.event === 'oppression' && MAJORS.includes(d)) v += 1;
    if (s.heroes.some(x => x !== h && x.choice === d) && !(g.solo && s.event === 's_coordinated')) v -= 2.5; // you'd have to share the Citizens' Trust
    if (g.solo) { const [dv, dwhy] = soloAccess(g, h, d); v += dv; if (dwhy) why = dwhy; const [mv, mwhy] = msAccess(g, h, d); v += mv; if (mwhy && mv > 1) why = mwhy; }
    if (s.event === 'stalkers' || s.event === 'househouse' || s.event === 'bread') v -= 1.2 * g.servantsIn(d).length;
    if (s.event === 'sneaking' && MAJORS.includes(d)) v += 1.5;
    if (s.event === 'liberty' && MINORS.includes(d)) v += 0.8;
    out[d] = { v, why, cost: r.cost };
  }
  return out;
}
// Solo mode: the City Event says where Heroes should end up (Security Protocol) and what stops the Master Plan.
function soloAccess(g, h, d) {
  const s = g.s, ev = s.event, E = g.evInfo(), others = s.heroes.filter(x => x !== h);
  const taken = (x) => others.some(o => o.choice === x);
  let v = 0, why = '';
  if (Array.isArray(E.prot) && E.prot.includes(d) && !E.prot.some(taken)) { v += 3; why = `a Hero must end the round here to stop the Security Protocol (${E.name})`; }
  if (ev === 's_blend' && MAJORS.includes(d)) v -= 4;
  if ((ev === 's_clandestine' || ev === 's_coordinated') && ['tower', 'citadel', 'nexus', 'central'].includes(d) && !others.some(o => MAJORS.includes(o.choice || ''))) v += 1.5;
  if (ev === 's_reported' && d === h.at) v -= 4;
  if (ev === 's_laylow' && d === h.at) v += 2;
  if (ev === 's_deceive' && others.some(o => o.at === d)) v += 1.5;
  if (ev === 's_coordinated' && taken(d)) { v += 2.5; why = 'two Heroes in the same District stop the Master Plan this round'; }
  if (ev === 's_network' && others.some(o => o.choice && g.nbrs(d).includes(o.choice))) v += 1.5;
  if (ev === 's_crowd' && g.citsIn(d).length >= 5) v += 1;
  if (ev === 's_tug' && ['tower', 'citadel', 'nexus'].includes(d) && s.dirPub.length + s.dirHand.length) { v += 2.5; why = 'getting rid of a Directive stops the Master Plan this round'; }
  if (ev === 's_fakeinn' && ['tower', 'citadel', 'nexus'].includes(d) && s.arrested.length) { v += 2.5; why = 'freeing an arrested Citizen stops the Master Plan this round'; }
  if (ev === 's_retrials' && ['tower', 'citadel', 'nexus'].includes(d) && h.lost.length === 1) { v += 2.5; why = 'getting back your last lost Access card stops the Master Plan'; }
  if (ev === 's_distract' && MINORS.includes(d) && s.D[d].g > 0) v += 0.5;
  // Servants: Tracking cards go where Heroes stand now, Direction cards one step from each Servant.
  for (const x of s.servants) { if (x.at === d) v -= 1.2; else if (g.nbrs(x.at).includes(d)) v -= 0.4; }
  if (d === h.at) v -= 0.8;
  return [v, why];
}
export function suggest(g, p) {
  const k = p.kind;
  if (g.solo) { const r = soloSuggest(g, p); if (r && p.options.some(o => o.id === r.id)) return r; }
  if (k === 'access') {
    const h = g.hero(p.hero), sc = accessScores(g, h);
    const best = p.options.filter(o => o.d && sc[o.d]).sort((a, b) => sc[b.d].v - sc[a.d].v)[0];
    if (!best) return { id: p.options[0].id };
    const x = sc[best.d];
    return { id: best.id, why: `${DISTRICTS[best.d].name}: ${x.why}. Getting there costs ${x.cost} Trust.` };
  }
  if (g.solo && k === 'action') soloActionScores(g, p);
  const scored = p.options.filter(o => typeof o.score === 'number');
  const best = (scored.length ? scored : p.options).reduce((a, o) => ((o.score ?? 0) > (a.score ?? 0) ? o : a), (scored.length ? scored : p.options)[0]);
  let why = '';
  if (k === 'action') {
    const map = { incite: 'Incitement is the steady way to push Discontent up — more Citizens become ready to riot.',
      riot: 'The Citizens you know about should outnumber the Guards and Traitors here.', 'sp:central': 'The Square turns every Citizen above the Guard count into Discontent.',
      identify: 'Knowing who\'s here tells you where a Riot can succeed (and where the Traitors hide).', 'sp:trust3': 'Free Trust — give it to whoever is lowest.',
      'sp:cancel': 'Published Directives hurt every round; cancel the worst one.', 'sp:discard': 'Kill a Directive before it\'s ever published.',
      gain: 'Nothing better is affordable — save up for next round.', attack: 'Fewer Guards here makes every future Action cheaper.',
      physician: 'Free identify — the Physician\'s speciality.' };
    why = map[best.id] || '';
  }
  return { id: best.id, why };
}
function soloActionScores(g, p) {
  const ev = g.s.event, bump = (id, n) => { const o = p.options.find(x => x.id === id); if (o) o.score = (o.score || 0) + n; };
  if (ev === 's_tug') { bump('sp:cancel', 4); bump('sp:discard', 4); }
  if (ev === 's_fakeinn') bump('sp:free', 4);
  if (ev === 's_retrials' && g.hero(p.hero).lost.length === 1) bump('sp:retrieve', 4);
  if (ev === 's_clandestine') for (const o of p.options) if (o.id.startsWith('sp:')) o.score += 3;
  if (ev === 's_foment' && g.s.disc <= g.s.rf.discStart) { bump('incite', 2); bump('sp:central', 2); }
  if (ev === 's_elections') bump('gain', 1.5);
  const ms = g.s.ms, h = g.hero(p.hero);
  if (ms && h) {
    if (ms.live.includes('guardc') && ms.cores.includes(h.at)) bump('attack', 3);
    if (ms.live.includes('class') && ms.ht[h.id] == null) bump('identify', 1.5);
    if (ms.live.includes('falsif') && ms.intel != null && g.citAt(ms.intel) === h.at && h.at !== 'citadel') bump('movecit', 4);
  }
}
export function heroBot(p, g) {
  if (g.solo && p.kind === 'action') soloActionScores(g, p);
  if (p.kind === 'access') {
    const h = g.hero(p.hero), sc = accessScores(g, h);
    const opts = p.options.map(o => ({ o, v: (sc[o.d]?.v ?? 0) + g.rand() * 2.2 }));
    return opts.sort((a, b) => b.v - a.v)[0].o.id;
  }
  if (p.kind === 'citizen' || p.kind === 'district' || p.kind === 'place' || p.kind === 'directive' || p.kind === 'hero') {
    const scored = p.options.filter(o => !o.small);
    if (p.kind === 'citizen' && p.options.some(o => o.id === 'done') && g.rand() < 0.15) return 'done';
    if (!scored.length) return p.options[0].id;
    return scored[Math.floor(g.rand() * scored.length)].id;
  }
  const opts = p.options.map(o => ({ o, v: (o.score ?? 0) + g.rand() * 1.5 }));
  return opts.sort((a, b) => b.v - a.v)[0].o.id;
}
