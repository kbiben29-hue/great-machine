// Hints for Solo & Co-op mode. The Solo Machine has no Bonds and doesn't guess where you go; it draws cards. So the
// questions are different from js/ai.js: which Districts can a Servant reach this round, does somebody stand where the
// Security Protocol wants them, does the Master Plan hold, and where can a Riot win?
// It only uses what the Heroes know: revealed Citizens, which Movement cards are still in the deck (never their order),
// and the pool of Citizens nobody has seen yet. Values are in Master Plan steps (1 = one step on the dial).
import { DISTRICTS, DIDS, MINORS, MAJORS, HEROES, ASSAULT } from './data.js?v=33';
import { SOLO_EVENTS, moveTarget, progressTarget } from './solo.js?v=33';
import { msAccess, msCanRiot } from './missions.js?v=33';

const M3 = ['citadel', 'tower', 'nexus'];
const DIR = { s_levy: 1.2, s_reinforce: 1.1, s_shadow: 1.0, s_provoke: 1.0, s_pacify: 0.7, s_optimize: 0.6, s_confiscate: 0.5, s_resettle: 0.6, s_mechanize: 0.2 };
const NAME = (d) => DISTRICTS[d].name;
// Weights, tuned over thousands of bot games (test/hints.mjs checks they still play well).
export const K = { trust: 0.08, low: 0.54, mid: 0.88, high: 0.47, two: 1.5, now: 1.44, soon: 1.33, later: 0.3, riot: 3.53, fail: 0.64, ident: 0.42, hold: 0.51, prot: 0.97, ph: 2.75, team: 0.95, phys: 0.29, move: 1.05, judge: 0.47, lex: 0.06 };
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ── Riots ──
// Chance that a Riot in d wins. o.g = Guards there, o.add = extra revealed active Citizens, o.disc = Discontent.
function pool(g, stage) { // Citizens nobody has seen: how many are active, Traitors, or neither
  const c = { a: 0, t: 0, o: 0 };
  for (const t of g.s.tok) if (!t.rev) { if (t.k === 'T') c.t++; else if (stage >= 6 || +t.k <= stage || t.k === g.s.ms?.cls) c.a++; else c.o++; }
  return c;
}
const comb = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
export function winChance(g, d, { guards = g.s.D[d].g, add = 0, less = 0, unk = null, disc = g.s.disc } = {}) {
  const stage = disc >= 18 ? 6 : Math.floor(disc / 3), cits = g.citsIn(d), cls = g.s.ms?.cls;
  const on = (t) => t.k !== 'T' && (stage >= 6 || +t.k <= stage || t.k === cls);
  const act = cits.filter(t => t.rev && on(t)).length + add, tr = cls === 'T' ? 0 : cits.filter(t => t.rev && t.k === 'T').length - less;
  const n = unk ?? cits.filter(t => !t.rev).length, need = guards + tr + (g.pub('reinforce') ? 1 : 0) - act; // X − traitors > need
  const P = pool(g, stage), all = comb(P.a + P.t + P.o, n); let p = 0;
  for (let x = 0; x <= n; x++) for (let y = 0; x + y <= n; y++) if (x - (cls === 'T' ? 0 : y) > need) p += comb(P.a, x) * comb(P.t, y) * comb(P.o, n - x - y);
  return all ? p / all : 0;
}
// How promising d is for a Riot soon: the chance now, plus credit for getting closer.
function promise(g, d, o = {}) {
  if (g.s.riotTok.includes(d) || !g.citsIn(d).length && !o.add) return 0;
  const soon = Math.min(17, (o.disc ?? g.s.disc) + 2);
  return (msCanRiot(g) ? K.now : K.now / 2) * winChance(g, d, o) + K.soon * winChance(g, d, { ...o, disc: soon }) + K.later * winChance(g, d, { ...o, disc: soon, guards: Math.max(0, (o.guards ?? g.s.D[d].g) - 1) });
}

// ── Discontent: useful up to a point. The higher it is, the sooner the Progress marker comes round. ──
export function discValue(g, n) {
  const s = g.s; let v = 0;
  for (let x = s.disc + 1; x <= s.disc + n && x <= 18; x++) {
    if (x === 18) v += s.riotTok.length >= 2 ? 50 : s.riotTok.length === 1 ? 1.6 : -2.5;
    else if (s.riotTok.length >= 2) v += K.two;
    else v += x <= 9 ? K.low : x <= 12 ? K.mid : K.high;
    if (g.pub('s_provoke') && x % 3 === 0 && x >= 6 && x <= 15) v -= 1;
  }
  return v;
}

// ── Servants: where each may be after its Movement card ──
export function servantOdds(g) {
  const s = g.s, out = {};
  for (const v of s.servants) {
    const o = out[v.id] = {}; if (v.off) continue;
    for (const c of s.mvDeck) if (c.t !== 'maint') { const d = moveTarget(g, v, c); o[d] = (o[d] || 0) + 1 / s.mvDeck.length; }
  }
  return out;
}

// ── moving Citizens: the best single move for a Hero standing in d ──
function bestMove(g, h) {
  const s = g.s, d = h.at, dist = g.dist(d); let best = null;
  if (!s.D[d]) return null;
  for (const t of g.citsIn(d)) {
    if (!t.rev || t.id === s.ms?.intel) continue;
    const traitor = t.k === 'T', act = g.isActive(t);
    if (!traitor && !act) continue;
    const here = traitor ? promise(g, d, { less: 1 }) - promise(g, d) : promise(g, d, { add: -1 }) - promise(g, d);
    for (const to of DIDS) {
      if (to === d || !g.freeSq(to) || dist[to] > h.trust) continue;
      let v = here - K.trust * dist[to];
      if (traitor) v += s.riotTok.includes(to) || MAJORS.includes(to) ? 0 : promise(g, to, { less: -1 }) - promise(g, to);
      else v += promise(g, to, { add: 1 }) - promise(g, to);
      if (!best || v > best.v) best = { id: t.id, to, v, traitor };
    }
  }
  return best && best.v > 0.08 ? best : null;
}

// ── Actions ──
const freeAct = { s_fakeinn: ['sp:free'], s_retrials: ['sp:retrieve'], s_tug: ['sp:cancel', 'sp:discard'] };
// Scores every Action open to h (who may be a “what if” copy standing somewhere else). → [{id, v, why}]
function scoreActions(g, h, opts, ctx = {}) {
  const s = g.s, d = h.at, u = g.costGuards(d), guards = ctx.guards ?? s.D[d].g, ev = s.event, E = SOLO_EVENTS[ev];
  const cits = g.citsIn(d), unk = cits.filter(t => !t.rev).length, late = s.plan >= 9 ? 1.4 : 1, rf = s.rf;
  const needTrust = ev === 's_elections' || ev === 's_avoid' || E?.prot === 'trust2' ? 0.12 : 0, tc = K.trust + needTrust;
  const out = [];
  for (const o of opts) {
    let v = 0, why = '';
    const pay = (o.cost || 0) * tc;
    switch (o.id) {
      case 'incite': v = discValue(g, 1) - pay; why = s.riotTok.length >= 2 ? 'Reaching the end of the Discontent track is your third Riot, so push it.' : 'More Discontent makes more Citizens active, ready for a Riot.'; break;
      case 'sp:central': { const n = Math.max(0, cits.filter(t => !(t.rev && t.k === 'T')).length - s.D[d].g); v = discValue(g, n) - pay; why = `The Square raises Discontent by ${n} in one go.`; break; }
      case 'gain': v = h.trust < HEROES[h.id].max ? tc * (h.trust < 3 ? 1.3 : 1) : 0; why = 'Nothing better to do here, so save up for next round.'; break;
      case 'sp:trust3': { const room = Math.max(...s.heroes.map(x => HEROES[x.id].max - x.trust)); v = tc * Math.min(3, room); why = 'Free Trust: give it to whoever is lowest.'; break; }
      case 'riot': {
        const p = winChance(g, d, { guards }), act = cits.filter(t => t.rev && g.isActive(t)).length;
        v = p * ((g.riotCount() >= 2 ? 50 : K.riot) + (g.opts.benefits.includes(1) ? 1 : 0)) - (1 - p) * (K.fail * late + 0.3 * act) - (o.cost || 0) * K.trust;
        if (p < 0.5 && g.riotCount() < 2) v -= 1;
        why = `This Riot wins about ${Math.round(p * 100)}% of the time.`; break; }
      case 'identify': {
        const can = u ? Math.min(unk, Math.floor(h.trust / u)) : unk, p = winChance(g, d);
        v = can * (s.riotTok.includes(d) ? 0.05 : K.ident) + (p > 0.1 && p < 0.95 && !s.riotTok.includes(d) ? 0.4 : 0) - can * u * tc;
        why = u ? 'Find out who is here before you risk a Riot.' : 'No Guards here, so finding out who everyone is costs nothing.'; break; }
      case 'attack': {
        const sp = s.D[d].s > 0, mod = sp ? -1 : 0, n = Math.min(h.trust, 3 + mod), hit = h.id === 'veteran' ? ASSAULT.filter(f => f && f + mod <= h.trust).length / 6 : ASSAULT.filter(f => f && n >= f + mod).length / 6;
        const base = promise(g, d, { guards }), after = guards > 0 ? promise(g, d, { guards: guards - 1 }) : base;
        v = hit * (after - base + 0.15) - (h.id === 'veteran' ? hit * 2.7 : n) * tc;
        if (ev === 's_distract' && !DIDS.some(x => s.D[x].b > 0 && !g.servantsIn(x).length && !s.riotTok.includes(x)) && !sp) { v += hit * late; why = 'A broken Guard stops the Master Plan this round.'; }
        if (s.ms?.live.includes('guardc') && s.ms.cores.includes(d)) { v += 1.5 * hit; why = 'This Guard carries a Core token.'; }
        why ||= after - base > 0.3 ? 'One Guard fewer makes a Riot here much more likely.' : 'Fewer Guards here makes every future Action cheaper.'; break; }
      case 'movecit': {
        if (s.ms?.intel != null && g.citAt(s.ms.intel) === d && d !== 'citadel') { v = 1.6; why = 'Walk the Citizen with the Intel token towards the Grand Citadel.'; break; }
        const m = bestMove(g, h); v = m ? m.v * (h.trust > 2 ? K.move : 1) : -1;
        why = m ? (m.traitor ? 'Get the Traitor out of here before you Riot.' : `Send an active Citizen to ${NAME(m.to)}, where a Riot is taking shape.`) : ''; break; }
      case 'physician': v = K.phys + (s.riotTok.includes(d) ? 0 : 0.25); why = 'Free identify, the Physician\'s speciality.'; break;
      case 'sp:cancel': v = Math.max(0, ...s.dirPub.map(x => DIR[x])) - pay; why = 'Published Directives hurt every round; cancel the worst one.'; break;
      case 'sp:discard': v = 0.8 * Math.max(0, ...s.dirHand.map(x => DIR[x])) - pay; why = 'Throw the Directive away before it\'s ever published.'; break;
      case 'sp:free': v = 0.45 - pay; why = 'A freed Citizen comes back revealed: put them where you want to Riot.'; break;
      case 'sp:retrieve': v = 0.3 + (s.heroes.some(x => x.lost.length > 2) ? 0.3 : 0) - pay; why = 'More Access cards means more places to go.'; break;
      case 'sp:repos': v = -0.5; break;
      case 'ms:lead5': v = h.trust < 3 ? 1.5 : 0.1; why = 'Your Leader token buys 5 Trust.'; break;
      case 'ms:control': v = 0.7 * (promise(g, d, { guards: guards - 1 }) - promise(g, d)); why = 'One Guard fewer here.'; break;
      case 'end': v = -0.05; break;
      default: v = o.score || 0;
    }
    // Does this Action hold the Master Plan, or win the Breakthrough?
    const special = o.id.startsWith('sp:') && MAJORS.includes(d);
    let hold = false;
    if (special && ev === 's_clandestine' && !rf.spIn?.some(x => MAJORS.includes(x))) hold = true;
    if (o.id === 'sp:free' && ev === 's_fakeinn' && !rf.returned) hold = true;
    if (o.id === 'sp:retrieve' && ev === 's_retrials' && !s.heroes.some(x => !x.lost.length) && s.heroes.some(x => x.lost.length === 1)) hold = true;
    if ((o.id === 'sp:cancel' || o.id === 'sp:discard') && ev === 's_tug' && !rf.dirKilled) hold = true;
    if (['incite', 'sp:central'].includes(o.id) && ev === 's_foment' && s.disc <= (rf.discStart ?? s.disc)) hold = true;
    if (hold) { v += K.hold * late; why = `This stops the Master Plan advancing this round (${E.name}).`; }
    if (special && ((ev === 's_elections' && d === 'tower') || (ev === 's_avoid' && d === 'citadel') || ev === 's_coordinated')) v += 0.4 * Math.max(0, discValue(g, 1));
    out.push({ id: o.id, v, why, cost: o.cost || 0 });
  }
  return out.sort((a, b) => b.v - a.v);
}
function turnValue(g, h, d, trust, ctx) { // the best this Hero could do in d with that much Trust
  const x = { ...h, at: d, trust }, sc = scoreActions(g, x, g.actionOptions(x), ctx).filter(a => a.id !== 'riot' || !ctx?.noRiot);
  if (!sc.length) return { v: 0, why: '' };
  const second = h.id === 'fowler' ? sc.slice(1).find(a => a.id !== 'riot' && a.cost + sc[0].cost <= trust) : null;
  return { v: Math.max(0, sc[0].v) + (second && sc[0].id !== 'riot' ? Math.max(0, second.v) : 0), id: sc[0].id, why: sc[0].why, acts: sc };
}

// ── Access cards: score every combination of destinations for the Heroes still to choose ──
export function planAccess(g, first) {
  const s = g.s, ev = s.event, E = SOLO_EVENTS[ev], H = s.heroes, odds = servantOdds(g), stage = g.stage(), late = s.plan >= 9 ? 1.5 : 1;
  const steps = ((progressTarget(g) - s.prog + 7) % 7) || 7; // Progress steps left before the Master Plan moves
  const phCost = stage === 6 ? 3 : Math.min(K.ph, 3 / steps);
  const info = {}; // per Hero and District
  for (const h of H) {
    info[h.id] = {};
    for (const d of h.choice ? [h.choice] : h.hand) {
      const r = g.route(h, d), left = h.trust - r.cost, roll = left < 0, trust = Math.max(0, left);
      const pj = s.ms?.imm[h.id] === 'judgementor' ? 0 : odds.judgementor[d] || 0, pl = s.ms?.imm[h.id] === 'lex' ? 0 : odds.lex[d] || 0, pp = s.ms?.imm[h.id] === 'phantasmer' ? 0 : odds.phantasmer[d] || 0;
      const caught = roll ? 1 / 3 : 0, stop = 1 - (1 - pj) * (1 - pl) * (1 - caught);
      const turn = turnValue(g, h, d, trust);
      const income = sum(g.citsIn(d).map(t => g.trustOf(t))) + (h.id === 'artificer' && M3.includes(d) ? 3 : 0);
      let v = (1 - stop) * turn.v - pp * phCost - pj * trust * K.trust * K.judge - pl * K.lex - caught * 0.35 - Math.min(r.cost, h.trust) * K.trust;
      if (h.id === 'actress') v += Math.min(0.8, pj + pl) * Math.max(0, discValue(g, 2)) + pp * 2 * K.trust;
      if (s.ms) { const [mv, mwhy] = msAccess(g, h, d); v += (1 - pl * 0.3) * mv * 0.55; if (mv > 1.5 && mwhy) turn.why = mwhy; }
      const special = turn.acts?.find(a => a.id.startsWith('sp:') && MAJORS.includes(d) && a.id !== 'sp:repos');
      const has = (id) => turn.acts?.some(a => a.id === id);
      const up = has('incite') || (has('sp:central') && turn.acts.find(a => a.id === 'sp:central').v > -2);
      info[h.id][d] = { v, stop, trust, cost: r.cost, roll, income, turn, special: !!special, has, up, risk: 1 - (1 - pj) * (1 - pl) * (1 - pp) };
    }
  }
  const any = (ps) => 1 - ps.reduce((a, p) => a * (1 - p), 1);
  const brokenNow = DIDS.some(d => s.D[d].b > 0 && !s.riotTok.includes(d));
  const combos = (i) => i === H.length ? [[]] : combos(i + 1).flatMap(rest => Object.keys(info[H[i].id]).map(d => [d, ...rest]));
  let best = null;
  for (const c of combos(0)) {
    const I = c.map((d, i) => info[H[i].id][d]), go = I.map(x => 1 - x.stop), trust = sum(I.map((x) => x.trust * (1 - x.stop)));
    let v = sum(I.map(x => x.v)); const why = [];
    // Citizens' Trust is shared between Heroes in the same District
    c.forEach((d, i) => { const k = c.filter(x => x === d).length, room = HEROES[H[i].id].max - I[i].trust; v += K.trust * Math.min(room, I[i].income / k); });
    // Two or three Heroes together can break Guards and then Riot
    let team = 0, teamAt = null;
    for (const d of new Set(c)) {
      const at = c.map((x, i) => i).filter(i => c[i] === d); if (at.length < 2 || s.riotTok.includes(d)) continue;
      if (!at.some(i => I[i].turn.id === 'riot')) {
        const last = at[at.length - 1], before = at.slice(0, -1), hit = before.filter(i => s.D[d].g > 0 && I[i].trust >= 3).length;
        const left = Math.max(0, s.D[d].g - hit), x = { ...H[last], at: d, trust: I[last].trust };
        if (msCanRiot(g) && x.trust >= left * g.citsIn(d).filter(t => !t.rev).length) {
          const p = winChance(g, d, { guards: left }) * 0.67 ** hit * go[last] * before.reduce((a, i) => a * go[i], 1);
          const gain = p * (g.riotCount() >= 2 ? 50 : K.team) - 0.5; if (gain > team) { team = gain; teamAt = d; }
        }
      } else v -= 0.8 * (at.length - 1) * Math.max(0, I[at[0]].turn.v - 1); // only one Riot per District
    }
    v += team;
    if (['central', 'nexus'].some(d => c.filter(x => x === d).length > 1)) v -= 0.4;
    // Security Protocol and Breakthrough
    let prot = 0;
    if (Array.isArray(E.prot)) prot = E.prot.some(d => c.includes(d)) ? 1 : 0; else if (E.prot === 'trust2') prot = trust >= 3 ? 0.9 : trust >= 2 ? 0.5 : 0;
    v += prot * K.prot;
    const up1 = Math.max(0, discValue(g, 1)); let bt = 0;
    if (prot) {
      const det = (f) => any(I.filter((x, i) => f(c[i])).map(x => x.risk)), minor = c.every(d => MINORS.includes(d));
      if (ev === 's_elections') bt = Math.max(0, ...c.map((d, i) => d === 'tower' && I[i].special ? go[i] : 0)) * up1;
      if (ev === 's_avoid') bt = Math.max(0, ...c.map((d, i) => d === 'citadel' && I[i].special ? go[i] : 0)) * up1;
      if (ev === 's_clandestine') bt = (1 - det(d => d === 'science' || d === 'art')) * up1;
      if (ev === 's_blend') bt = (1 - det(d => MINORS.includes(d))) * up1;
      if (ev === 's_crowd' && c.includes('nexus') && c.includes('tower') || ev === 's_sacrifice') bt = 0.4;
      if (ev === 's_laylow' && c.some((d, i) => d === 'industrial' && H[i].at !== d)) bt = up1;
      if (ev === 's_coordinated') bt = any(I.map((x, i) => x.special ? go[i] : 0)) * up1;
      if (ev === 's_retrials' && minor) bt = 6 * K.trust; if (ev === 's_tug' && minor) bt = up1 + 0.4;
      if (ev === 's_foment' && c.includes('citadel') && c.includes('tower')) bt = 0.4;
    }
    v += prot * bt;
    // Will the Master Plan hold?
    let hold = 0;
    switch (ev) {
      case 's_none': hold = 1; break;
      case 's_elections': hold = trust >= Math.min(5, stage) + 3 ? 1 : trust >= Math.min(5, stage) + 2 ? 0.7 : 0; break;
      case 's_fakeinn': hold = !s.arrested.length ? 0.8 : any(I.map((x, i) => x.has('sp:free') ? go[i] : 0)); break;
      case 's_clandestine': hold = any(I.map((x, i) => x.special ? go[i] : 0)); break;
      case 's_blend': hold = c.some(d => MAJORS.includes(d)) ? 0 : 1; break;
      case 's_sacrifice': hold = Math.min(1, any(I.map(x => x.risk)) + (DIDS.some(d => g.citsIn(d).some(t => t.rev && g.isActive(t))) ? 0.3 : 0)); break;
      case 's_distract': hold = brokenNow ? 0.75 : any(I.map((x, i) => x.has('attack') && x.trust >= 3 ? go[i] * 0.6 : 0)); break;
      case 's_reported': hold = c.some((d, i) => d === H[i].at) ? 0 : 1; break;
      case 's_deceive': hold = c.filter((d, i) => H.some((x, j) => j !== i && x.at === d)).length >= 2 ? 1 : 0; break;
      case 's_crowd': hold = DIDS.some(d => g.citsIn(d).length >= 6) ? 0.9 : any(I.map((x, i) => DIDS.some(d => g.citsIn(d).length === 5 && MINORS.includes(d) && d !== c[i] && (g.dist(c[i])[d] ?? 9) <= x.trust) && g.citsIn(c[i]).length ? go[i] : 0)); break;
      case 's_laylow': hold = c.filter((d, i) => d === H[i].at).length >= 2 ? 1 : 0; break;
      case 's_foment': hold = any(I.map((x, i) => x.up ? go[i] : 0)); break;
      case 's_coordinated': hold = new Set(c).size < 3 ? 1 : 0; break;
      case 's_retrials': hold = H.some(h => !h.lost.length) ? 0.95 : H.some(h => h.lost.length === 1) ? any(I.map((x, i) => x.has('sp:retrieve') ? go[i] : 0)) : 0; break;
      case 's_tug': hold = !(s.dirHand.length + s.dirPub.length) ? 0.6 : any(I.map((x, i) => x.has('sp:cancel') || x.has('sp:discard') ? go[i] : 0)); break;
      case 's_avoid': hold = I.every(x => x.trust >= 1) ? any([I.reduce((a, x) => a * (1 - x.stop), 1)]) : trust >= 5 ? 0.6 : 0; break;
      case 's_network': hold = c.every((d, i) => c.some((e, j) => j !== i && g.nbrs(d).includes(e))) ? 1 : 0; break;
    }
    v += K.hold * hold * late * (s.plan >= 11 ? 6 : 1);
    if (!best || v > best.v + 1e-9) best = { v, c, I, hold, prot, team, teamAt };
  }
  const i = H.indexOf(first), d = best.c[i], x = best.I[i];
  let why;
  const others = H.filter((h, j) => j !== i && !h.choice).map(h => `${HEROES[h.id].role} to ${DISTRICTS[best.c[H.indexOf(h)]].short}`);
  if (best.team > 0.5 && best.teamAt === d) why = 'meet here: one Hero breaks a Guard, the next starts the Riot';
  else if (x.turn.id === 'riot' && x.turn.v > 1) why = `start a Riot here. ${x.turn.why}`;
  else if (Array.isArray(E.prot) && E.prot.includes(d)) why = `a Hero must end the round here to stop the Security Protocol (${E.name})`;
  else if (best.hold > 0.6 && ['s_reported', 's_deceive', 's_laylow', 's_coordinated', 's_network', 's_blend'].includes(ev)) why = `this helps stop the Master Plan this round (${E.name}: ${E.safe.replace(/\.$/, '')})`;
  else if (x.turn.id === 'gain' || x.turn.id === 'end' || !x.turn.why) why = 'a quiet place to end the round and save up Trust';
  else why = x.turn.why.replace(/\.$/, '').replace(/^[A-Z](?=[a-z ])/, m => m.toLowerCase());
  const risk = x.risk < 0.005 ? 'No Servant can reach it this round.' : `A Servant ends up there about ${Math.max(1, Math.round(x.risk * 100))}% of the time.`;
  return { d, why: `${NAME(d)}: ${why.replace(/\.$/, '')}. ${x.roll ? 'You can\'t afford the Guards on the way, so you\'d roll the Escape die.' : `Getting there costs ${x.cost} Trust.`} ${risk}${others.length ? ` The plan: ${others.join(', ')}.` : ''}` };
}

const FREED = / a (Traitor|[A-Z][a-z]+(?: \((\d)\))?) —/; // “You free a Merchant (3) — where should they go?”
export function soloSuggest(g, p) { // → {id, why}, or null to use the option scores
  const s = g.s, h = p.hero && g.hero(p.hero), ids = new Set(p.options.map(o => o.id)), pickBest = (f) => p.options.filter(o => o.id !== 'done').map(o => [f(o), o]).sort((a, b) => b[0] - a[0])[0];
  if (p.kind === 'access' && h && s.phase === 'access') { const r = planAccess(g, h); return { id: 'd:' + r.d, why: r.why }; }
  if (p.kind === 'access' && p.options[0].id.startsWith('ret:')) {
    const [, o] = pickBest(o => { const x = g.hero(o.hero); return (s.event === 's_retrials' && x.lost.length === 1 ? 5 : 0) + x.lost.length * 0.3 + promise(g, o.d) + (M3.includes(o.d) ? 0.4 : 0); });
    return { id: o.id, why: 'The card that opens up the most.' };
  }
  if (p.kind === 'action' && h) { const b = scoreActions(g, h, p.options)[0]; return { id: b.id, why: b.why }; }
  if (p.kind === 'directive') { const [, o] = pickBest(o => DIR[o.dir] || 0); return { id: o.id, why: 'The one that hurts you most.' }; }
  if (p.kind === 'citizen' && p.text.startsWith('Move which')) {
    if (s.ms?.intel != null && ids.has('c:' + s.ms.intel) && h.at !== 'citadel') return null;
    const m = bestMove(g, h); return m ? { id: 'c:' + m.id, why: m.traitor ? 'Move the Traitor away.' : `This one is active: send them to ${NAME(m.to)}.` } : { id: 'done', why: 'No other move is worth the Trust.' };
  }
  if (p.kind === 'district' && p.text.startsWith('Move it to')) {
    const m = bestMove(g, h); if (s.ms?.intel != null && g.citAt(s.ms.intel) === h.at && h.at !== 'citadel') return null;
    return m && ids.has('d:' + m.to) ? { id: 'd:' + m.to, why: m.traitor ? 'They can\'t spoil a Riot there.' : 'That\'s where a Riot is most likely to win.' } : null;
  }
  if (p.kind === 'district' && FREED.test(p.text)) {
    const [, who, n] = p.text.match(FREED), bad = who === 'Traitor';
    const [, o] = pickBest(o => { const d = o.id.slice(2); return bad ? (s.riotTok.includes(d) || MAJORS.includes(d) ? 1 : 0) - promise(g, d) : promise(g, d, { add: 1 }) - promise(g, d); });
    void n; return { id: o.id, why: bad ? 'A Traitor does the least harm there.' : 'That\'s where they help a Riot most.' };
  }
  if (p.kind === 'citizen' && p.options[0].cit != null && !p.text.startsWith('Identify which') && !p.text.startsWith('Falsification')) {
    const [, o] = pickBest(o => promise(g, g.citAt(o.cit) || 'central')); return { id: o.id, why: 'Look where a Riot is most likely.' };
  }
  if (p.kind === 'yes' && /raise Discontent/.test(p.text)) return { id: discValue(g, 1) > 2 * K.trust ? 'yes' : 'no', why: discValue(g, 1) > 2 * K.trust ? 'Worth 2 Trust.' : 'Discontent is high enough for now: more of it only speeds up the Progress marker.' };
  return null;
}
