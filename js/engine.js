// The rules engine. One Game object holds the whole state and runs the game as one async script.
// Hero decisions go through `this.ask(prompt)` (answered by the player, or a bot in tests);
// the Great Machine is played by js/ai.js, which only reads public information.
import { DISTRICTS, DIDS, MINORS, MAJORS, PRESETS, HEROES, SERVANTS, EVENTS, DIRECTIVES, CLASSES,
  BONDS_BY_STAGE, ASSAULT, ESCAPE } from './data.js?v=29';
import { gmPhase, gmDetain, gmBread, gmProvoke, gmRiotArrest, gmClosingPay, gmOpenMind, gmLiberty } from './ai.js?v=29';
import { LEVELS, SOLO_EVENTS, SOLO_DIRECTIVES, soloSetup, soloGM, soloDetain, soloClosing, breakGuardAt } from './solo.js?v=29';
import { msSetup, msRoundStart, msMoved, msEndMove, msEndTurn, msInteract, msActions, msDoAction, msRiotBreak, msLeaderCanJump, msLeaderJump, msGuardBroken, msHasCore, msDroneRoll, msArrested, msCanRiot } from './missions.js?v=29';

export function makeRng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
class GameOver extends Error { constructor(w) { super('game over'); this.winner = w; } }

export class Game {
  constructor(opts = {}) {
    this.opts = { heroes: ['fowler', 'actress', 'artificer'], plan: 3, disc: 0, preset: 1, ...opts };
    this.solo = this.opts.mode === 'solo';
    if (this.solo) { const L = LEVELS[this.opts.level || 'novice']; this.opts.benefits = L.b; if (opts.plan === undefined) this.opts.plan = L.plan;
      if (opts.disc === undefined) this.opts.disc = 2; } // S&C: Discontent starts on the 3-player mark, the last Zero-Stage slot
    this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.rand = makeRng(this.seed);
    this.io = opts.io;
    this.lines = [];
    this.setup();
  }

  // ───────────── helpers ─────────────
  r(n) { return Math.floor(this.rand() * n); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = this.r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  log(text, cls = '') { this.lines.push({ text, cls, round: this.s?.round || 0 }); this.io?.log?.(text, cls); }
  note(id, extra) { this.io?.coach?.(id, extra); }
  async ask(p) { return this.io.ask(p, this); }
  hero(id) { return this.s.heroes.find(h => h.id === id); }
  dname(d) { return DISTRICTS[d].name; }
  hname(h) { return HEROES[h.id].role; }
  get ev() { return this.s.event; }
  pub(id) { return this.s.dirPub.includes(id) || (this.solo && this.s.dirPub.includes('s_' + id)); }
  dirName(x) { return (DIRECTIVES[x] || SOLO_DIRECTIVES[x]).name; }
  dirText(x) { return (DIRECTIVES[x] || SOLO_DIRECTIVES[x]).text; }
  evInfo(x = this.s.event) { return EVENTS[x] || SOLO_EVENTS[x]; }

  setup() {
    const s = this.s = { round: 0, phase: 'setup', winner: null };
    s.layout = structuredClone(PRESETS[this.opts.preset].tiles);
    s.D = {}; for (const d of DIDS) s.D[d] = { g: 2, b: 0, s: 0, cits: Array(DISTRICTS[d].cs).fill(null) };
    // 30 Famous Citizens: five of each class and five Traitors.
    s.tok = []; for (const k of ['1', '2', '3', '4', '5', 'T']) for (let i = 0; i < 5; i++) s.tok.push({ id: s.tok.length, k, ident: false, rev: false });
    const order = this.shuffle(s.tok.map(t => t.id));
    for (const d of DIDS) for (let i = 0; i < DISTRICTS[d].setup; i++) s.D[d].cits[i] = order.pop();
    s.arrested = order; // the 3 left over start in the Great Machine's jails
    s.heroes = this.opts.heroes.map(id => ({ id, at: HEROES[id].start, trust: 0, hand: [...DIDS], lost: [], choice: null }))
      .sort((a, b) => HEROES[a.id].init - HEROES[b.id].init);
    for (const h of s.heroes) { const i = this.r(9); h.lost.push(h.hand.splice(i, 1)[0]); }
    s.servants = Object.keys(SERVANTS).map(id => ({ id, at: 'citadel', acted: 0 }));
    s.gmSeen = {}; for (const h of s.heroes) s.gmSeen[h.id] = []; // Access cards the Great Machine saw being forfeited
    s.raids = []; s.riotTok = []; s.disc = this.opts.disc; s.plan = this.opts.plan; s.bonds = 0;
    s.dirDeck = this.shuffle(Object.keys(DIRECTIVES)); s.dirHand = []; s.dirPub = []; s.dirGone = [];
    const I = this.shuffle(Object.keys(EVENTS).filter(e => EVENTS[e].set === 1)).slice(0, 6);
    const II = this.shuffle(Object.keys(EVENTS).filter(e => EVENTS[e].set === 2)).slice(0, 6);
    s.evDeck = [...I, ...II, 'countdown']; s.event = null; s.evPast = [];
    s.rf = {}; s.gmMarks = [];
    if (this.solo) { soloSetup(this); msSetup(this); }
  }

  // ───────────── the City ─────────────
  rect(d, L = this.s.layout) { const t = L[d]; return { x: t.x, y: t.y, w: t.v ? 1 : 2, h: t.v ? 2 : 1 }; }
  touch(a, b) {
    const ov = (a1, a2, b1, b2) => Math.min(a2, b2) - Math.max(a1, b1);
    if (a.x + a.w === b.x || b.x + b.w === a.x) return ov(a.y, a.y + a.h, b.y, b.y + b.h) > 0;
    if (a.y + a.h === b.y || b.y + b.h === a.y) return ov(a.x, a.x + a.w, b.x, b.x + b.w) > 0;
    return false;
  }
  nbrs(d, L = this.s.layout) { const r = this.rect(d, L); return DIDS.filter(e => e !== d && this.touch(r, this.rect(e, L))); }
  dist(a) { // BFS distances (Districts exited) from a
    const out = { [a]: 0 }, q = [a];
    while (q.length) { const x = q.shift(); for (const n of this.nbrs(x)) if (!(n in out)) { out[n] = out[x] + 1; q.push(n); } }
    return out;
  }
  pathBFS(a, b) {
    const prev = { [a]: null }, q = [a];
    while (q.length) { const x = q.shift(); if (x === b) break; for (const n of this.nbrs(x)) if (!(n in prev)) { prev[n] = x; q.push(n); } }
    const p = []; for (let x = b; x; x = prev[x]) p.unshift(x); return p;
  }
  layoutValid(L) {
    for (const d of DIDS) if (this.nbrs(d, L).length < 2) return false;
    const conn = (skip) => { const start = DIDS.find(d => d !== skip), seen = new Set([start]), q = [start];
      while (q.length) { const x = q.shift(); for (const n of this.nbrs(x, L)) if (n !== skip && !seen.has(n)) { seen.add(n); q.push(n); } }
      return seen.size === DIDS.length - (skip ? 1 : 0); };
    if (!conn(null)) return false;
    for (const d of DIDS) if (!conn(d)) return false; // the Two Route Principle
    return true;
  }
  hasFreeSide(d) {
    const r = this.rect(d), others = DIDS.filter(e => e !== d).map(e => this.rect(e));
    const sides = [{ x: r.x - 1, y: r.y, w: 1, h: r.h }, { x: r.x + r.w, y: r.y, w: 1, h: r.h },
      { x: r.x, y: r.y - 1, w: r.w, h: 1 }, { x: r.x, y: r.y + r.h, w: r.w, h: 1 }];
    const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    return sides.some(sd => !others.some(o => over(sd, o)));
  }
  placements(d) { // every legal new spot for District d
    if (!this.hasFreeSide(d)) return [];
    const L = this.s.layout, out = [];
    const xs = DIDS.map(e => L[e].x), ys = DIDS.map(e => L[e].y);
    const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    for (let v = 0; v < 2; v++) for (let x = Math.min(...xs) - 2; x <= Math.max(...xs) + 2; x++) for (let y = Math.min(...ys) - 2; y <= Math.max(...ys) + 2; y++) {
      if (x === L[d].x && y === L[d].y && !!v === !!L[d].v) continue;
      const t = { x, y, v }, nr = { x, y, w: v ? 1 : 2, h: v ? 2 : 1 };
      if (DIDS.some(e => e !== d && over(nr, this.rect(e)))) continue;
      const L2 = { ...L, [d]: t };
      if (this.layoutValid(L2)) out.push(t);
    }
    return out;
  }
  reposition(d, t) { this.s.layout[d] = { x: t.x, y: t.y, v: t.v ? 1 : 0 }; this.normalize(); this.log(`${this.dname(d)} was repositioned.`); }
  normalize() { const L = this.s.layout, mx = Math.min(...DIDS.map(d => L[d].x)), my = Math.min(...DIDS.map(d => L[d].y));
    for (const d of DIDS) { L[d].x -= mx; L[d].y -= my; } }

  // ───────────── Citizens ─────────────
  stage() { return this.s.disc >= 18 ? 6 : Math.floor(this.s.disc / 3); }
  riotStage() { return this.s.disc >= 18; }
  isActive(t) { if (this.s.ms?.cls && t.k === this.s.ms.cls && t.k !== 'T') return true; return t.k !== 'T' && (this.riotStage() || +t.k <= this.stage()); }
  citsIn(d) { return this.s.D[d].cits.filter(c => c !== null).map(c => this.s.tok[c]); }
  freeSq(d) { return this.s.D[d].cits.filter(c => c === null).length; }
  placeCit(d, id) { const a = this.s.D[d].cits, i = a.indexOf(null); if (i < 0) return false; a[i] = id; return true; }
  removeCit(id) { for (const d of DIDS) { const a = this.s.D[d].cits, i = a.indexOf(id); if (i >= 0) { a[i] = null; return d; } } }
  citAt(id) { return DIDS.find(d => this.s.D[d].cits.includes(id)); }
  trustOf(t) { if (!t.rev) return 1; if (t.k === 'T') return 0; return this.isActive(t) ? 2 : 1; }
  citLabel(t) { return t.rev || t.ident ? `${CLASSES[t.k]}${t.k === 'T' ? '' : ' (' + t.k + ')'}` : 'unknown Citizen'; }
  identify(t, free = false) {
    if (this.solo) { t.ident = true; t.rev = true; return; } // S&C: identified Citizens are revealed at once
    if (this.ev === 'order' && !t.rev) { t.ident = true; t.rev = true; this.log(`Order vs. Disorder: the ${this.citLabel(t)} is revealed!`, 'gm'); return; }
    t.ident = true;
  }
  arrest(id) { if (this.s.ms) msArrested(this, id); const t = this.s.tok[id]; this.removeCit(id); t.ident = false; t.rev = false; this.s.arrested.push(id); this.s.rf.arrested = true; }
  returnArrested(d, asIdentified) {
    const s = this.s; if (!s.arrested.length) return null;
    const id = s.arrested.splice(this.r(s.arrested.length), 1)[0];
    this.placeCit(d, id); const t = s.tok[id]; t.ident = !!asIdentified; t.rev = false; return t;
  }

  // ───────────── Guards, Servants, Discontent, Master Plan ─────────────
  guards(d) { return this.s.D[d].g; }
  mark(d) { if (this.s.phase === 'gm' && !this.s.gmMarks.includes(d)) this.s.gmMarks.push(d); }
  servantsIn(d) { return this.s.servants.filter(v => v.at === d); }
  costGuards(d) { return this.s.D[d].g + (this.pub('shadow') ? this.servantsIn(d).length : 0); } // what Heroes pay per Guard
  heroesIn(d) { return this.s.heroes.filter(h => h.at === d); }

  raise(n, why = '') {
    const s = this.s;
    for (let i = 0; i < n; i++) {
      if (s.disc >= 18) return;
      const before = this.stage(); s.disc++;
      const st = this.stage();
      if (this.solo && st !== before && st >= 2 && st <= 5 && this.pub('s_provoke')) { this.log(`Provoke: Discontent reached Stage ${st}.`, 'gm'); this.advance(1, 'Provoke'); }
      else if (!this.solo && st !== before && st >= 2 && st <= 5 && s.phase === 'heroes' && this.pub('provoke') && gmProvoke(this)) {
        s.bonds -= 3; this.log(`Provoke: the Great Machine pays 3 Bonds as Discontent reaches Stage ${st}.`, 'gm'); this.advance(1, 'Provoke');
      }
      if (s.disc >= 18) { this.log('Discontent reaches the Riot Stage! That counts as a successful Riot.', 'good'); this.checkRiots(); }
    }
    if (why) this.log(`Discontent +${n}${why ? ' (' + why + ')' : ''}.`, 'good');
  }
  drop(n, why = '', keepStage = false) {
    const s = this.s; if (s.disc >= 18) return 0; let k = 0;
    for (let i = 0; i < n; i++) { if (s.disc <= 0) break; if (keepStage && Math.floor((s.disc - 1) / 3) !== this.stage()) break; s.disc--; k++; }
    if (k) this.log(`Discontent −${k}${why ? ' (' + why + ')' : ''}.`, 'gm');
    return k;
  }
  advance(n, why) {
    const s = this.s; s.plan = Math.min(12, s.plan + n);
    this.log(`The Master Plan advances to ${roman(s.plan)}${why ? ' — ' + why : ''}.`, 'bad');
    if (s.plan >= 12) throw new GameOver('machine');
  }
  riotCount() { return this.s.riotTok.length + (this.riotStage() ? 1 : 0); }
  checkRiots() { if (this.riotCount() >= 3) throw new GameOver('heroes'); }

  // ───────────── main loop ─────────────
  async run() {
    try {
      this.log(`The City of the Great Machine — ${this.solo ? `Solo mode, ${LEVELS[this.opts.level || 'novice'].name}. ` : ''}${PRESETS[this.opts.preset].name}. Master Plan starts at ${roman(this.s.plan)}.`);
      this.note('welcome');
      for (;;) {
        this.s.round++;
        this.s.rf = { discStart: this.s.disc, raidedOK: [], detained: [], spIn: [] };
        await this.opening(); await this.access();
        if (this.solo) soloGM(this); else this.gm();
        await this.heroesPhase();
        if (this.solo) await soloClosing(this); else await this.closing();
      }
    } catch (e) {
      if (!(e instanceof GameOver)) throw e;
      this.s.winner = e.winner; this.s.phase = 'over';
      this.log(e.winner === 'heroes' ? 'REVOLUTION! The Heroes win.' : 'The Master Plan is complete. The Great Machine wins.', e.winner === 'heroes' ? 'good' : 'bad');
      this.io?.update?.(this);
      return e.winner;
    }
  }

  async opening() {
    const s = this.s; s.phase = 'opening';
    s.gmMarks = [];
    if (this.solo && s.ms?.forgery === s.round) { s.savedEv = s.event; s.event = 's_none'; }
    else if (s.event === 's_none') { s.event = s.savedEv === 's_countdown' ? 's_countdown' : s.evDeck.shift(); if (s.event !== 's_countdown') s.evPast.push(s.event); }
    else if (s.event !== 'countdown' && s.event !== 's_countdown') { s.event = s.evDeck.shift(); s.evPast.push(s.event); }
    this.log(`— Round ${s.round} —`, 'round');
    const E = this.evInfo();
    this.log(this.solo ? `City Event: ${E.name}.${E.sup ? ' ' + E.sup : ''}` : `City Event: ${E.name}. ${E.now}`, 'event');
    this.note('opening');
    if (this.solo) await msRoundStart(this);
    if (!this.solo) {
      const gain = BONDS_BY_STAGE[this.stage()] + (this.pub('levy') ? 3 : 0) + (s.event === 'trustbonds' ? 2 : 0);
      s.bonds += gain; this.log(`The Great Machine receives ${gain} Bonds (${s.bonds} in total).`, 'gm');
    }
    // Trust from Famous Citizens, shared by Heroes in the same District.
    const done = new Set();
    for (const h of s.heroes) {
      if (done.has(h.at)) continue; done.add(h.at);
      const here = this.heroesIn(h.at), total = this.citsIn(h.at).reduce((a, t) => a + this.trustOf(t), 0);
      if (!total) continue;
      if (here.length === 1) this.gainTrust(h, total, 'from the Citizens');
      else await this.splitTrust(here, total);
    }
    for (const h of s.heroes) {
      if (h.id === 'artificer' && ['citadel', 'tower', 'nexus'].includes(h.at)) this.gainTrust(h, 3, 'Artificer');
      if (s.event === 'trustbonds') this.gainTrust(h, 1, 'Trust vs. Bonds');
    }
    this.io?.update?.(this);
  }
  gainTrust(h, n, why) {
    const before = h.trust; h.trust = Math.min(HEROES[h.id].max, h.trust + n);
    this.log(`${this.hname(h)} gets ${h.trust - before} Trust${why ? ' (' + why + ')' : ''}${h.trust - before < n ? ' — the rest is over the limit' : ''}.`, 'hero');
  }
  async splitTrust(here, total) {
    const opts = [], rec = (i, left, acc) => {
      if (i === here.length - 1) { opts.push([...acc, left]); return; }
      for (let k = left; k >= 0; k--) rec(i + 1, left - k, [...acc, k]);
    }; rec(0, total, []);
    const room = here.map(h => HEROES[h.id].max - h.trust);
    const options = opts.map(o => ({ id: 'split:' + o.join(','), label: here.map((h, i) => `${this.hname(h)} ${o[i]}`).join(' · '),
      score: -o.reduce((a, v, i) => a + Math.max(0, v - room[i]) * 3, 0) - Math.abs(o[0] - o[o.length - 1]) * 0.2 }));
    const a = await this.ask({ kind: 'split', text: `${this.dname(here[0].at)}: share ${total} Trust from the Citizens between your Heroes.`, options });
    a.split(':')[1].split(',').map(Number).forEach((v, i) => v && this.gainTrust(here[i], v, 'from the Citizens'));
  }

  async access() {
    const s = this.s; s.phase = 'access';
    this.note('access');
    for (const h of s.heroes) { h.startAt = h.at; h.detained = false; h.finished = false; h.choice = null; }
    if (s.event === 'carpets') await this.repositionFlow(s.heroes[0], true);
    for (const h of s.heroes) {
      const options = h.hand.map(d => ({ id: 'd:' + d, label: DISTRICTS[d].name, card: 'access', d, hero: h.id }));
      h.choice = (await this.ask({ kind: 'access', hero: h.id, text: `${this.hname(h)}: choose an Access card — where will ${HEROES[h.id].name.split(' ')[0]} go?`, options })).slice(2);
      this.io?.update?.(this);
    }
  }

  // ───────────── Great Machine primitives (used by ai.js) ─────────────
  servantMoveCost(v, to) { const d = this.dist(v.at)[to] ?? 99; return d * (this.pub('mechanize') ? 1 : 2); }
  moveServant(v, to) {
    const c = this.servantMoveCost(v, to); if (c > this.s.bonds || v.acted) return false;
    if (to === v.at) return true;
    this.s.bonds -= c; this.log(`${SERVANTS[v.id].name} moves to ${this.dname(to)} (${c} Bond${c === 1 ? '' : 's'}).`, 'gm'); v.at = to; this.mark(to); return true;
  }
  guardMoveCost(from, to) { const d = this.dist(from)[to] ?? 99; return d + (this.ev === 'security' && d > 0 ? 1 : 0); }
  guardRoom(d) { const D = this.s.D[d]; return DISTRICTS[d].gs - D.g - D.b; }
  moveGuard(from, to) {
    const c = this.guardMoveCost(from, to);
    if (from === to || c > this.s.bonds || this.s.D[from].g < 1 || this.guardRoom(to) < 1) return false;
    this.s.bonds -= c; this.s.D[from].g--; this.s.D[to].g++; this.mark(from); this.mark(to);
    this.log(`A Guard moves from ${this.dname(from)} to ${this.dname(to)} (${c} Bond${c > 1 ? 's' : ''}).`, 'gm'); return true;
  }
  actionCost(kind, extra) {
    // Optimize: the second Action costs 1 Bond more, even the free Central Square one
    if (kind === 'central') return extra ? 1 : 0;
    if (kind === 'repair' && this.ev === 'maintenance') return 1 + (extra ? 1 : 0);
    return 2 + (extra ? 1 : 0);
  }
  canSecond(v) { return this.pub('optimize') && !this.s.rf.optUsed && v.acted === 1; }
  // kind: arrest | repair | raid | draw | publish | central | confiscate | pacify | cdraw
  servantAct(v, kind, arg) {
    const s = this.s, d = v.at, second = v.acted === 1;
    if (v.acted >= 2 || (v.acted === 1 && !this.canSecond(v))) return false;
    const cost = this.actionCost(kind, second);
    if (cost > s.bonds) return false;
    const name = SERVANTS[v.id].name;
    switch (kind) {
      case 'arrest': { const t = s.tok[arg]; if (!t || this.citAt(arg) !== d || !t.rev || !this.isActive(t)) return false;
        this.arrest(arg); this.log(`${name} arrests the ${CLASSES[t.k]} in ${this.dname(d)}.`, 'gm'); break; }
      case 'repair': { const D = s.D[d]; if (!D.b) return false;
        // Citywide Maintenance: 1 Bond per repair, and a Servant may repair twice
        const n = this.ev === 'maintenance' ? Math.min(2, D.b, 1 + Math.max(0, s.bonds - cost)) : 1;
        s.bonds -= n - 1; D.b -= n; D.g += n; this.log(`${name} repairs ${n} Guard${n > 1 ? 's' : ''} in ${this.dname(d)}.`, 'gm'); break; }
      case 'raid': if (s.raids.includes(d)) return false; s.raids.push(d); s.rf.raided = true;
        this.log(`${name} organizes a Raid in ${this.dname(d)}.`, 'gm'); break;
      case 'draw': case 'cdraw': if (kind === 'draw' && d !== 'citadel') return false; if (kind === 'cdraw' && this.ev !== 'concentration') return false;
        if (!s.dirDeck.length) return false; s.dirHand.push(s.dirDeck.shift()); this.log(`${name} draws a Directive for the Great Machine (${s.dirHand.length} in hand).`, 'gm'); break;
      case 'publish': { if (d !== 'tower' || !s.dirHand.includes(arg)) return false;
        if (s.dirPub.length >= 3) { const back = s.dirPub.shift(); s.dirHand.push(back); this.log(`${DIRECTIVES[back].name} goes back to the Great Machine's hand.`, 'gm'); }
        s.dirHand.splice(s.dirHand.indexOf(arg), 1); s.dirPub.push(arg);
        this.log(`${name} publishes the Directive “${DIRECTIVES[arg].name}”: ${DIRECTIVES[arg].text}`, 'gm'); this.note('directive'); break; }
      case 'central': { if (d !== 'central') return false; const n = this.citsIn(d).length - s.D[d].g; if (n <= 0) return false;
        s.bonds += n; this.log(`${name} collects ${n} Bonds on the Central Square.`, 'gm'); break; }
      case 'confiscate': { const h = this.hero(arg); if (!this.pub('confiscate') || !h || h.at !== d || !h.trust) return false;
        const n = Math.min(2, h.trust); h.trust -= n; this.log(`Confiscate: ${name} takes ${n} Trust from the ${this.hname(h)}.`, 'gm'); break; }
      case 'pacify': if (!this.pub('pacify') || s.rf.pacUsed || DISTRICTS[d].kind !== 'minor') return false;
        if (!this.drop(1, 'Pacify', true)) return false; s.rf.pacUsed = true; break;
      default: return false;
    }
    s.bonds -= cost; if (second) s.rf.optUsed = true; v.acted++; this.mark(d);
    return true;
  }
  resettle(id, to) {
    const s = this.s; if (!this.pub('resettle') || s.rf.resUsed || !this.freeSq(to)) return false;
    const from = this.removeCit(id); this.placeCit(to, id); s.rf.resUsed = true;
    this.log(`Resettle: the Great Machine moves a Citizen from ${this.dname(from)} to ${this.dname(to)}.`, 'gm'); return true;
  }

  gm() {
    const s = this.s; s.phase = 'gm'; for (const v of s.servants) v.acted = 0;
    this.note('gm');
    gmPhase(this);
    this.io?.update?.(this);
  }

  // ───────────── Heroes Phase ─────────────
  route(h, to) { // cheapest path in Trust; ties → fewer Districts
    const from = h.at; if (from === to) return { path: [from], cost: 0 };
    const exit = (d) => (d === from && h.id === 'vagabond' ? 0 : this.costGuards(d)) + (d === from && this.ev === 'security' ? 1 : 0);
    const best = { [from]: [0, 0] }, prev = {}, todo = new Set([from]);
    while (todo.size) {
      let x = null; for (const t of todo) if (!x || best[t][0] < best[x][0] || (best[t][0] === best[x][0] && best[t][1] < best[x][1])) x = t;
      todo.delete(x); if (x === to) break;
      for (const n of this.nbrs(x)) { const c = [best[x][0] + exit(x), best[x][1] + 1];
        if (!best[n] || c[0] < best[n][0] || (c[0] === best[n][0] && c[1] < best[n][1])) { best[n] = c; prev[n] = x; todo.add(n); } }
    }
    const path = []; for (let x = to; x; x = prev[x]) path.unshift(x);
    return { path, cost: best[to][0], exit };
  }
  async heroesPhase() {
    const s = this.s; s.phase = 'heroes';
    this.note('heroes');
    const left = [...s.heroes];
    while (left.length) {
      let h = left[0];
      const jumper = left.slice(1).find(x => msLeaderCanJump(this, x));
      if ((s.event === 's_network' || jumper) && left.length > 1) {
        const free = s.event === 's_network', opts = free ? left : [left[0], jumper];
        const r = await this.ask({ kind: 'hero', text: free ? 'Establish the Network: which Hero takes their turn next?' : `Rebellion Leader: the ${this.hname(jumper)} may spend a Hero token to go now. Who goes next?`, options: opts.map(x => ({ id: 'h:' + x.id, label: this.hname(x), heroCard: x.id, score: x === left[0] ? 1 : 0 })) });
        h = this.hero(r.slice(2));
        if (!free && h === jumper) { msLeaderJump(this); this.log(`The ${this.hname(h)} spends a Hero token to act out of turn.`, 'hero'); }
      }
      left.splice(left.indexOf(h), 1);
      s.active = h.id;
      await this.moveHero(h);
      if (!h.finished) await this.heroActions(h);
      if (this.solo) msEndTurn(this, h);
      this.io?.update?.(this);
    }
    s.active = null;
  }
  async moveHero(h) {
    const s = this.s, to = h.choice, { path, exit } = this.route(h, to);
    if (MAJORS.includes(to)) s.rf.choseMajor = true;
    if (to === h.startAt) s.rf.stayed = true;
    let caught = false;
    for (let i = 0; i < path.length - 1; i++) {
      const c = exit(path[i]); if (!c) continue;
      if (h.trust >= c) { h.trust -= c; continue; }
      this.log(`${this.hname(h)} can't pay ${c} Trust to leave ${this.dname(path[i])} — ${h.trust ? `discards ${h.trust} Trust and rolls` : 'rolls'} the Escape die…`, 'hero');
      h.trust = 0; const face = ESCAPE[this.r(6)];
      this.io?.roll?.('escape', face);
      if (face === 'cuffs') { this.log('Handcuffs! Detained on the way.', 'bad'); caught = true; break; }
      this.log('The running man — slipped past the Guards!', 'good');
    }
    h.at = to;
    if (this.solo) msMoved(this, h, path.slice(1));
    this.log(path.length > 1 ? `${this.hname(h)} moves to ${this.dname(to)} (${path.map(d => DISTRICTS[d].short).join(' → ')}).` : `${this.hname(h)} stays in ${this.dname(to)}.`, 'hero');
    this.io?.update?.(this);
    if (this.solo) {
      if (caught) { h.detained = true; h.finished = true; s.rf.detained.push({ h: h.id, d: to, by: 'move' }); this.forfeit(h, h.choice, 'No Access!'); }
      if (this.servantsIn(to).length) await soloDetain(this, h);
      msEndMove(this, h); await msInteract(this, h);
      return;
    }
    if (s.raids.includes(to)) s.rf.raidedOK.push(to);
    if (caught) await this.detain(h, 'move');
    else if (s.raids.includes(to)) { this.log(`Raid in ${this.dname(to)}! The ${this.hname(h)} is detained.`, 'bad'); await this.detain(h, 'raid'); }
    // City Events that trigger at the end of movement
    const sv = this.servantsIn(to).length;
    if (s.event === 'bread' && sv && gmBread(this)) { s.bonds -= 2; this.drop(1, 'Bread and Circuses'); }
    if (s.event === 'househouse' && sv && !h.lost.includes(to) && h.hand.includes(to)) this.forfeit(h, to, 'House-to-House Searches');
    if (s.event === 'liberty' && !h.detained && DISTRICTS[to].kind === 'minor') this.gainTrust(h, 1, 'Liberty of Trade');
    if (s.event === 'sneaking' && !h.detained && DISTRICTS[to].kind === 'major') this.gainTrust(h, 2, 'Sneaking through Security');
  }
  forfeit(h, d, why) {
    const i = h.hand.indexOf(d); if (i < 0) return;
    h.hand.splice(i, 1); h.lost.push(d); this.s.gmSeen[h.id].push(d);
    this.log(`${this.hname(h)} forfeits the ${this.dname(d)} Access card (${why}).`, 'bad');
    if (!h.hand.length) throw new GameOver('machine');
  }
  async detain(h, how) {
    if (h.detained) return; h.detained = true;
    this.note('detain');
    const { opt, measure } = gmDetain(this, h, how);
    if (opt === 'A') {
      this.log('The Great Machine chooses to advance the Master Plan; the Hero carries on.', 'gm');
      if (h.id === 'actress' && how === 'raid') this.gainTrust(h, 2, 'Actress');
      this.advance(1, 'a Hero was detained');
      return;
    }
    h.finished = true; this.s.rf.optionB = true;
    if (measure === 'trust') { this.s.bonds += h.trust; this.log(`No Trust! The ${this.hname(h)} hands ${h.trust} Trust to the Great Machine as Bonds. Their turn is over.`, 'bad'); h.trust = 0; }
    else { this.s.rf.noAccess = true; this.log(`No Access! The ${this.hname(h)}'s turn is over.`, 'bad'); this.forfeit(h, h.choice, 'No Access!'); }
    if (h.id === 'actress' && how === 'raid') {
      if (this.riotStage()) await this.freeIdentify(h, 'Actress');
      else this.raise(2, 'Actress — the crowd is outraged');
    }
  }

  // Hero action menu
  actionOptions(h, done = []) {
    const s = this.s, d = h.at, D = s.D[d], u = this.costGuards(d), T = h.trust, maj = DISTRICTS[d].kind === 'major';
    const o = [], add = (id, label, cost, sub, score = 0, ok = true) => o.push({ id, label, cost, sub, score, ok: ok && cost <= T && !done.includes(id) });
    const cits = this.citsIn(d), unk = cits.filter(t => !t.ident && !t.rev);
    const inciteOK = s.event === 'downbylaw' ? maj : !maj;
    if (inciteOK && !this.riotStage()) add('incite', 'Incitement', u, 'Discontent +1', 3 - u * 0.4);
    if (D.g > 0) add('attack', 'Attack a Guard', h.id === 'veteran' ? 0 : 1, 'Pay Trust, roll the Assault die', 1.2 + (cits.length >= 3 ? 0.6 : 0) - (T < 3 ? 2 : 0), true);
    if (unk.length) add('identify', 'Identify Citizens', u, `${u} Trust each — peek at who they are`, 1.5 + unk.length * 0.2 - u * 0.3);
    if (cits.length && T >= 1) add('movecit', 'Move Citizens', 1, '1 Trust per District each Citizen leaves', 0.1);
    if (cits.length && !s.riotTok.includes(d) && !done.length && msCanRiot(this)) {
      const c = u * unk.length, act = cits.filter(t => t.rev || t.ident).length;
      add('riot', 'Start a Riot', c, `Reveal all Citizens here — need more active Citizens than Guards and Traitors`, this.riotHint(h, d), true);
    }
    if (d === 'central') { const n = cits.filter(t => !(t.rev && t.k === 'T')).length - D.g;
      add('sp:central', 'Rouse the Square', u, `Discontent +${Math.max(0, n)} (Citizens − Guards)`, n * 1.6 - u * 0.4, n > 0 && !this.riotStage()); }
    if (d === 'nexus') {
      add('sp:repos', 'Reposition a District', u, 'Move a District tile somewhere else', 0.3);
      add('sp:trust3', 'Operators\' help', 0, 'Any Hero gets 3 Trust (free)', 2.6);
    }
    if (d === 'tower') {
      add('sp:cancel', 'Cancel a Directive', u, 'Discard a published Directive', s.dirPub.length * 1.6, s.dirPub.length > 0);
      add('sp:retrieve', 'Retrieve an Access card', u, 'Any Hero takes back a forfeited card', 1.2, s.heroes.some(x => x.lost.length));
    }
    if (d === 'citadel') {
      add('sp:discard', 'Discard from its hand', u, `Look at the Great Machine's ${s.dirHand.length} Directive${s.dirHand.length === 1 ? '' : 's'} and discard one`, s.dirHand.length * 1.4, s.dirHand.length > 0);
      add('sp:free', 'Free an arrested Citizen', u, 'Return 1 arrested Citizen to the City as identified', 1.1, s.arrested.length > 0);
    }
    if (this.solo) msActions(this, h, add, u);
    if (this.solo) {
      const has = (id) => o.some(x => x.id === id), mid = ['tower', 'citadel', 'nexus'].includes(d);
      if (s.event === 's_fakeinn' && (d === 'tower' || d === 'nexus') && !has('sp:free')) add('sp:free', 'Free an arrested Citizen', u, 'Return 1 arrested Citizen to the City, revealed', 1.1, s.arrested.length > 0);
      if (s.event === 's_retrials' && (d === 'citadel' || d === 'nexus') && !has('sp:retrieve')) add('sp:retrieve', 'Retrieve an Access card', u, 'Any Hero takes back a forfeited card', 1.2, s.heroes.some(x => x.lost.length));
      if (s.event === 's_tug' && mid) {
        if (!has('sp:cancel')) add('sp:cancel', 'Cancel a Directive', u, 'Discard a published Directive', s.dirPub.length * 1.6, s.dirPub.length > 0);
        if (!has('sp:discard')) add('sp:discard', 'Discard from its hand', u, 'Throw away the Great Machine\'s face-down Directive', s.dirHand.length * 1.4, s.dirHand.length > 0);
      }
    }
    if (s.event === 'amnesty' && maj) add('ev:amnesty', 'Amnesty', u, 'Return 1 arrested Citizen, identified', 1, s.arrested.length > 0);
    if (s.event === 'execution' && maj) add('ev:execution', 'Public Execution', u, 'Cancel a published Directive', s.dirPub.length * 1.6, s.dirPub.length > 0);
    if (h.id === 'physician' && this.freeSq(d) && this.nbrs(d).some(n => this.citsIn(n).some(t => !t.ident && !t.rev)))
      add('physician', 'Bring a Citizen', 0, 'Pull an unknown Citizen from next door and identify it (free)', 1.8);
    add('gain', 'Gain Trust', 0, '+1 Trust', T < 2 ? 1 : 0.3, !(h.id === 'fowler' && done.length === 0 && false));
    return o.filter(x => x.ok);
  }
  riotHint(h, d) { // only uses what the Heroes know
    if (this.s.riotTok.includes(d)) return -9; // only one Riot per District
    const cits = this.citsIn(d), known = cits.filter(t => t.ident || t.rev), unk = cits.length - known.length;
    const act = known.filter(t => this.isActive(t)).length, tr = known.filter(t => t.k === 'T').length;
    const opp = this.s.D[d].g + tr + (this.pub('reinforce') ? 1 : 0);
    const exp = act + unk * (this.riotStage() ? 0.8 : Math.min(5, this.stage()) / 6) - unk / 6;
    return exp > opp + 0.5 ? 6 + (exp - opp) : exp > opp ? 1 : -3;
  }
  async heroActions(h) {
    const s = this.s, done = [], max = h.id === 'fowler' ? 2 : 1;
    while (done.length < max) {
      let opts = this.actionOptions(h, done);
      if (h.id === 'fowler' && done.length === 0) opts = opts.filter(x => x.id !== 'gain');
      if (h.id === 'fowler' && done.length === 1) opts = opts.filter(x => x.id !== 'riot');
      const options = opts.map(x => ({ id: x.id, label: x.label, sub: x.sub, cost: x.cost, score: x.score }));
      options.push({ id: 'end', label: done.length ? 'End turn' : 'Skip the Action', small: true, score: -0.5 });
      const a = await this.ask({ kind: 'action', hero: h.id, text: `${this.hname(h)} in ${this.dname(h.at)} — ${done.length ? 'second Action' : 'choose an Action'} (${h.trust} Trust).`, options });
      if (a === 'end') break;
      if (a !== 'ms:lead5') done.push(a);
      await this.doAction(h, a);
      this.io?.update?.(this);
      if (a === 'riot') break;
    }
  }
  pay(h, n) { if (!this.freeAct) h.trust -= n; }
  async doAction(h, a) {
    const s = this.s, d = h.at, u = this.costGuards(d), D = s.D[d];
    const maj = DISTRICTS[d].kind === 'major';
    if (a.startsWith('sp:') && maj) { s.rf.special = true; s.rf.spIn.push(d); }
    if (['sp:cancel', 'sp:discard', 'ev:execution'].includes(a)) s.rf.dirKilled = true;
    if (['sp:free', 'ev:amnesty'].includes(a)) s.rf.returned = true;
    if (a.startsWith('ms:')) return msDoAction(this, h, a);
    switch (a) {
      case 'incite': this.pay(h, u); this.raise(1, `Incitement by the ${this.hname(h)}`); this.note('incite'); break;
      case 'gain': this.gainTrust(h, 1, 'Gain Trust'); break;
      case 'attack': await this.attack(h); break;
      case 'identify': {
        this.note('identify');
        for (;;) {
          const unk = this.citsIn(d).filter(t => !t.ident && !t.rev);
          if (!unk.length || h.trust < u) break;
          const options = unk.map(t => ({ id: 'c:' + t.id, label: 'Citizen', cit: t.id, score: 1 }));
          options.push({ id: 'done', label: 'Done', small: true, score: -1 });
          const r = await this.ask({ kind: 'citizen', hero: h.id, text: `Identify which Citizen? (${u} Trust each, you have ${h.trust})`, options, min: 1 });
          if (r === 'done') break;
          const t = s.tok[+r.slice(2)]; this.pay(h, u); this.identify(t);
          this.log(`The ${this.hname(h)} identifies a Citizen: it's ${t.k === 'T' ? 'a Traitor!' : 'a ' + this.citLabel(t)}.`, 'secret');
          this.io?.update?.(this);
          if (u === 0 && !unk.length) break;
        }
        break;
      }
      case 'movecit': {
        for (;;) {
          const cits = this.citsIn(d).filter(t => !(s.ms?.intel === t.id && s.ms.intelSet === `${s.round}:${h.id}`)); if (!cits.length || h.trust < 1) break;
          const options = cits.map(t => ({ id: 'c:' + t.id, label: 'Citizen', cit: t.id, score: s.ms?.intel === t.id ? 3 : 0 }));
          options.push({ id: 'done', label: 'Done', small: true });
          const r = await this.ask({ kind: 'citizen', hero: h.id, text: 'Move which Citizen? (1 Trust per District it leaves)', options });
          if (r === 'done') break;
          const id = +r.slice(2), dist = this.dist(d);
          const dests = DIDS.filter(x => x !== d && this.freeSq(x) && dist[x] <= h.trust);
          if (!dests.length) break;
          const r2 = await this.ask({ kind: 'district', hero: h.id, text: 'Move it to which District?', options: [...dests.map(x => ({ id: 'd:' + x, label: `${DISTRICTS[x].name} (${dist[x]} Trust)`, score: s.ms?.intel === id ? -(this.dist(x).citadel ?? 9) : 0 })), { id: 'done', label: 'Cancel', small: true }] });
          if (r2 === 'done') continue;
          const to = r2.slice(2); this.pay(h, dist[to]); this.removeCit(id); this.placeCit(to, id);
          this.log(`The ${this.hname(h)} moves a Citizen from ${this.dname(d)} to ${this.dname(to)} (${dist[to]} Trust).`, 'hero');
          this.io?.update?.(this);
        }
        break;
      }
      case 'riot': await this.riot(h, d); break;
      case 'sp:central': { const n = this.citsIn(d).filter(t => !(t.rev && t.k === 'T')).length - D.g; this.pay(h, u); this.raise(n, 'the Central Square rises'); break; }
      case 'sp:repos': this.pay(h, u); await this.repositionFlow(h, false); break;
      case 'sp:trust3': { const r = await this.pickHero(h, 'Which Hero gets 3 Trust?'); this.gainTrust(this.hero(r), 3, `Control Nexus, from the ${this.hname(h)}`); break; }
      case 'sp:cancel': case 'ev:execution': { this.pay(h, u);
        const r = await this.ask({ kind: 'directive', hero: h.id, text: 'Cancel which published Directive?', options: s.dirPub.map(x => ({ id: 'dir:' + x, label: this.dirName(x), dir: x })) });
        const x = r.slice(4); s.dirPub.splice(s.dirPub.indexOf(x), 1); s.dirGone.push(x); this.log(`The Directive “${this.dirName(x)}” is cancelled.`, 'good'); break; }
      case 'sp:retrieve': { this.pay(h, u);
        const who = s.heroes.filter(x => x.lost.length);
        const r = await this.ask({ kind: 'access', hero: h.id, text: 'Which forfeited Access card goes back to its Hero?', options: who.flatMap(x => x.lost.map(c => ({ id: `ret:${x.id}:${c}`, label: `${this.hname(x)}: ${DISTRICTS[c].name}`, card: 'access', d: c, hero: x.id }))) });
        const [, hid, c] = r.split(':'), x = this.hero(hid); x.lost.splice(x.lost.indexOf(c), 1); x.hand.push(c);
        this.log(`The ${this.hname(x)} gets back an Access card.`, 'good'); break; }
      case 'sp:discard': { this.pay(h, u);
        const r = await this.ask({ kind: 'directive', hero: h.id, text: 'The Great Machine\'s hand — discard one Directive.', options: s.dirHand.map(x => ({ id: 'dir:' + x, label: this.dirName(x), dir: x })) });
        const x = r.slice(4); s.dirHand.splice(s.dirHand.indexOf(x), 1); s.dirGone.push(x); this.log(`The ${this.hname(h)} destroys the Directive “${this.dirName(x)}” before it's published.`, 'good'); break; }
      case 'sp:free': case 'ev:amnesty': { this.pay(h, u);
        const id = s.arrested[this.r(s.arrested.length)], t = s.tok[id];
        const dests = DIDS.filter(x => this.freeSq(x));
        const r = await this.ask({ kind: 'district', hero: h.id, text: `You free a ${CLASSES[t.k]}${t.k === 'T' ? '' : ' (' + t.k + ')'} — where should they go?`, options: dests.map(x => ({ id: 'd:' + x, label: DISTRICTS[x].name })) });
        s.arrested.splice(s.arrested.indexOf(id), 1); this.placeCit(r.slice(2), id); t.ident = true; t.rev = false;
        if (s.event === 'order' || this.solo) t.rev = true;
        this.log(`An arrested Citizen is freed and goes to ${this.dname(r.slice(2))}.`, 'good'); break; }
      case 'physician': {
        const cands = this.nbrs(d).flatMap(n => this.citsIn(n).filter(t => !t.ident && !t.rev).map(t => ({ id: 'c:' + t.id, label: 'Citizen in ' + DISTRICTS[n].short, cit: t.id })));
        const r = await this.ask({ kind: 'citizen', hero: h.id, text: 'Bring which Citizen to your District?', options: cands });
        const id = +r.slice(2), t = s.tok[id]; this.removeCit(id); this.placeCit(d, id); this.identify(t);
        this.log(`The Physician brings over a Citizen: ${t.k === 'T' ? 'a Traitor!' : 'a ' + this.citLabel(t)}.`, 'secret'); break; }
    }
  }
  async pickHero(h, text) {
    const r = await this.ask({ kind: 'hero', hero: h.id, text, options: this.s.heroes.map(x => ({ id: 'h:' + x.id, label: this.hname(x), heroCard: x.id, score: HEROES[x.id].max - x.trust })) });
    return r.slice(2);
  }
  async attack(h) {
    const s = this.s, d = h.at, D = s.D[d];
    const core = msHasCore(this, d), sp = !core && D.s > 0; // a special Guard is attacked first (unless one carries a Core token)
    const twice = msDroneRoll(this, d), roll = () => { const a = ASSAULT[this.r(6)]; if (!twice) return a; const b = ASSAULT[this.r(6)];
      const pick = (!a ? b : !b ? a : Math.min(a, b)); this.log(`The Drone helps: rolled ${a || 'shield'} and ${b || 'shield'}, keeping ${pick || 'shield'}.`, 'good'); return pick; };
    const mod = (s.event === 'emergency' ? 1 : 0) - (s.event === 'stalkers' && DISTRICTS[d].kind === 'minor' && D.b === 0 ? 1 : 0) - (sp ? 1 : 0);
    const brk = () => { if (sp) { D.g--; D.s--; s.sgRes++; } else { D.g--; D.b++; if (core) msGuardBroken(this, d); } };
    this.note('attack');
    if (h.id === 'veteran') {
      const face = roll(); this.io?.roll?.('assault', face);
      if (!face) { this.log('The Veteran rolls the shield — the attack fails.', 'bad'); return; }
      const need = Math.max(0, face + mod);
      if (need <= h.trust) {
        const r = await this.ask({ kind: 'yes', hero: h.id, text: `The die shows ${face}. Pay ${need} Trust to break the Guard?`, options: [{ id: 'yes', label: `Pay ${need}`, score: 1 }, { id: 'no', label: 'Don\'t pay', score: 0 }] });
        if (r === 'yes') { this.pay(h, need); brk(); this.log(`The Veteran breaks a ${sp ? 'special ' : ''}Guard!`, 'good'); return; }
      }
      this.log('The Veteran holds back — no Guard broken.', 'hero'); return;
    }
    const options = []; for (let n = Math.max(1, 1); n <= h.trust; n++) options.push({ id: 'n:' + n, label: `${n} Trust`, sub: `${pct(n - mod)}% to break it`, score: n === Math.max(1, Math.min(h.trust, 3 + mod)) ? 1 : 0 });
    const r = await this.ask({ kind: 'number', hero: h.id, text: `How much Trust do you pay to attack the Guard? (die: 2, 2, 3, 3, 4 or shield${mod ? `; ${mod > 0 ? '+1' : '−1'} this round` : ''})`, options });
    const n = +r.slice(2); this.pay(h, n);
    this.log(`The ${this.hname(h)} attacks a Guard in ${this.dname(d)}, paying ${n} Trust…`, 'hero');
    const face = roll(); this.io?.roll?.('assault', face);
    if (face && n >= face + mod) { brk(); this.log(`Rolled ${face} — the ${sp ? 'special ' : ''}Guard is broken!`, 'good'); }
    else this.log(face ? `Rolled ${face} — the attack fails.` : 'Rolled the shield — the attack fails.', 'bad');
  }
  async riot(h, d) {
    const s = this.s, cits = this.citsIn(d), unk = cits.filter(t => !t.ident && !t.rev);
    this.pay(h, this.costGuards(d) * unk.length);
    for (const t of cits) { t.ident = true; t.rev = true; }
    if (this.solo) await msRiotBreak(this, h, d);
    const act = cits.filter(t => this.isActive(t)), tr = s.ms?.cls === 'T' ? [] : cits.filter(t => t.k === 'T');
    const opp = s.D[d].g + tr.length + (this.pub('reinforce') ? 1 : 0);
    this.log(`RIOT in ${this.dname(d)}! Revealed: ${cits.map(t => CLASSES[t.k] + (t.k === 'T' ? '' : ' ' + t.k)).join(', ')}.`, 'event');
    this.log(`${act.length} active Citizen${act.length === 1 ? '' : 's'} vs ${opp} for the Great Machine (Guards ${s.D[d].g}, Traitors ${tr.length}${this.pub('reinforce') ? ', Reinforce 1' : ''}).`, 'event');
    this.io?.riot?.(d, act.length > opp);
    if (act.length > opp) {
      if (s.ms) { s.riotCards--; if (msHasCore(this, d) && s.D[d].g - s.D[d].s > 0) msGuardBroken(this, d); }
      s.riotTok.push(d); s.D[d].b += s.D[d].g - s.D[d].s; s.sgRes = (s.sgRes || 0) + s.D[d].s; s.D[d].s = 0; s.D[d].g = 0;
      this.log(`The Riot succeeds! (${this.riotCount()} of 3)`, 'good'); this.note('riotWin');
      this.checkRiots();
      if (this.solo) {
        if (!s.raids.includes(d)) { s.raids.push(d); this.log(`A Raid token goes to ${this.dname(d)}: Servants there take 2 Actions.`, 'gm'); }
        if (this.opts.benefits.includes(1) && s.plan > 0) { s.plan--; this.log(`The Master Plan goes back to ${roman(s.plan)} (difficulty benefit).`, 'good'); }
      }
    } else {
      this.log('The Riot fails.', 'bad'); this.note('riotFail');
      const arrest = gmRiotArrest(this, d);
      for (const id of arrest) this.arrest(id);
      if (arrest.length) this.log(`The Great Machine arrests ${arrest.length} active Citizen${arrest.length > 1 ? 's' : ''} for free.`, 'gm');
      this.advance(1, 'the Riot failed');
    }
  }
  closestHero(d) {
    const dist = this.dist(d); return [...this.s.heroes].sort((a, b) => (dist[a.at] - dist[b.at]) || (HEROES[a.id].init - HEROES[b.id].init))[0];
  }
  async freeIdentify(h, why) {
    const cands = DIDS.flatMap(d => this.citsIn(d).filter(t => !t.ident && !t.rev).map(t => ({ id: 'c:' + t.id, label: 'Citizen in ' + DISTRICTS[d].short, cit: t.id })));
    if (!cands.length) return;
    const r = await this.ask({ kind: 'citizen', hero: h.id, text: `${why}: identify any 1 Citizen for free.`, options: cands });
    const t = this.s.tok[+r.slice(2)]; this.identify(t);
    this.log(`${why}: a Citizen is identified — ${t.k === 'T' ? 'a Traitor!' : 'a ' + this.citLabel(t)}.`, 'secret');
  }
  async repositionFlow(h, optional) {
    const movable = DIDS.filter(d => this.placements(d).length);
    const options = movable.map(d => ({ id: 'd:' + d, label: DISTRICTS[d].name }));
    if (optional || !movable.length) options.push({ id: 'done', label: optional ? 'Don\'t reposition' : 'Nothing can move', small: true, score: 1 });
    const r = await this.ask({ kind: 'district', hero: h.id, text: 'Reposition which District? (it must have a free side)', options });
    if (r === 'done') return;
    const d = r.slice(2), ps = this.placements(d);
    const r2 = await this.ask({ kind: 'place', hero: h.id, d, text: `Where does ${this.dname(d)} go? Tap a glowing outline.`, options: ps.map(t => ({ id: `pos:${t.x}:${t.y}:${t.v}`, label: `${t.v ? 'Vertical' : 'Horizontal'} at ${t.x},${t.y}`, place: t })) });
    const [, x, y, v] = r2.split(':').map(Number); this.reposition(d, { x, y, v });
  }

  // ───────────── Closing Phase ─────────────
  async closing() {
    const s = this.s, ev = s.event; s.phase = 'closing';
    this.note('closing');
    // Step 1: failed Raids
    const failed = s.raids.filter(d => !s.rf.raidedOK.includes(d));
    const extra = ev === 'nonesafe' && failed.length ? 1 : 0;
    if (failed.length) this.log(`${failed.length} Raid${failed.length > 1 ? 's' : ''} failed.`, 'good');
    for (let i = 0; i < failed.length + extra; i++) {
      if (this.riotStage()) await this.freeIdentify(this.closestHero(failed[Math.min(i, failed.length - 1)]), 'Failed Raid');
      else this.raise(1, i < failed.length ? 'a failed Raid' : 'No One Is Safe');
    }
    s.rf.raidsAtClose = s.raids; s.prevRaids = s.raids; s.raids = [];
    // Step 2: “at the end of this round only…”
    if (ev === 'joinus') for (const h of s.heroes) if (!h.detained && DISTRICTS[h.at].kind === 'minor') {
      const c = this.citsIn(h.at).filter(t => !t.ident && !t.rev); if (!c.length) continue;
      const r = await this.ask({ kind: 'citizen', hero: h.id, text: `Join Our Side! The ${this.hname(h)} may identify 1 Citizen here for free.`, options: [...c.map(t => ({ id: 'c:' + t.id, label: 'Citizen', cit: t.id, score: 1 })), { id: 'done', label: 'Skip', small: true }] });
      if (r !== 'done') { const t = s.tok[+r.slice(2)]; this.identify(t); this.log(`Join Our Side!: the ${this.hname(h)} finds ${t.k === 'T' ? 'a Traitor' : 'a ' + this.citLabel(t)}.`, 'secret'); }
    }
    if (ev === 'oppression') { const n = s.servants.filter(v => DISTRICTS[v.at].kind === 'minor').length; if (n) { s.bonds += n; this.log(`Oppression: the Great Machine gets ${n} Bonds.`, 'gm'); } }
    if (ev === 'judges') for (const h of s.heroes) {
      const u = this.costGuards(h.at); if (!h.lost.length || h.trust < u) continue;
      const r = await this.ask({ kind: 'access', hero: h.id, text: `Win over the Judges: the ${this.hname(h)} may take back a forfeited card for ${u} Trust.`, options: [...h.lost.map(c => ({ id: 'd:' + c, label: DISTRICTS[c].name, card: 'access', d: c, hero: h.id })), { id: 'done', label: 'Skip', small: true, score: 1 }] });
      if (r !== 'done') { const c = r.slice(2); this.pay(h, u); h.lost.splice(h.lost.indexOf(c), 1); h.hand.push(c); this.log(`The ${this.hname(h)} gets back the ${this.dname(c)} card.`, 'good'); }
    }
    if (ev === 'openmind') gmOpenMind(this);
    // Step 3: does the Master Plan advance?
    if (await this.planCondition(ev)) this.advance(1, `City Event: ${EVENTS[ev].name}`);
    else if (ev !== 'countdown') this.log(`The Master Plan holds at ${roman(s.plan)} this round.`, 'good');
    this.io?.update?.(this);
  }
  async planCondition(ev) {
    const s = this.s, rf = s.rf;
    switch (ev) {
      case 'concentration': return new Set(s.servants.map(v => v.at)).size === 1;
      case 'carpets': { // can you walk between all Major Districts without entering a Minor one?
        const seen = new Set(['citadel']), q = ['citadel'];
        while (q.length) { const x = q.shift(); for (const n of this.nbrs(x)) if (MAJORS.includes(n) && !seen.has(n)) { seen.add(n); q.push(n); } }
        return seen.size === 4; }
      case 'joinus': return !!rf.noAccess;
      case 'nonesafe': return !!rf.choseMajor;
      case 'oppression': return !rf.special;
      case 'amnesty': { if (s.arrested.length < 2) return false; const r = gmClosingPay(this, 'amnesty'); if (!r) return false;
        for (const d of r) this.returnArrested(d, false); this.log('The Great Machine releases 2 arrested Citizens in a show of mercy.', 'gm'); return true; }
      case 'emergency': return !DIDS.some(d => s.D[d].b > 0 && !this.servantsIn(d).length && !s.riotTok.includes(d));
      case 'security': return !!rf.stayed;
      case 'stalkers': return s.heroes.some(h => this.servantsIn(h.at).length);
      case 'judges': {
        const total = s.heroes.reduce((a, h) => a + h.trust, 0); if (total < 5) return true;
        const r = await this.ask({ kind: 'yes', text: `Win over the Judges: discard 5 Trust between your Heroes to stop the Master Plan advancing? (You have ${total}.)`, options: [{ id: 'yes', label: 'Discard 5 Trust', score: s.plan >= 9 ? 2 : 0.5 }, { id: 'no', label: 'Let it advance', score: 0 }] });
        if (r === 'no') return true;
        let left = 5; for (const h of [...s.heroes].sort((a, b) => b.trust - a.trust)) { const n = Math.min(left, h.trust); h.trust -= n; left -= n; }
        this.log('The Heroes bribe the judges with 5 Trust.', 'good'); return false; }
      case 'bread': return this.riotStage() || s.disc <= rf.discStart;
      case 'maintenance': return DIDS.some(d => s.D[d].g === 0 && !(rf.raidsAtClose || []).includes(d) && !s.riotTok.includes(d));
      case 'downbylaw': return !rf.raided && !rf.arrested;
      case 'househouse': {
        const c = DIDS.flatMap(d => this.citsIn(d).filter(t => t.ident && !t.rev && this.isActive(t)));
        if (!c.length) return true;
        const r = await this.ask({ kind: 'citizen', text: 'House-to-House Searches: reveal 1 active Citizen you identified to stop the Master Plan?', options: [...c.map(t => ({ id: 'c:' + t.id, label: this.citLabel(t), cit: t.id, score: 1 })), { id: 'done', label: 'Let it advance', small: true }] });
        if (r === 'done') return true; s.tok[+r.slice(2)].rev = true; this.log('The Heroes reveal an active Citizen to the public.', 'good'); return false; }
      case 'liberty': return gmLiberty(this);
      case 'openmind': { const n = Math.min(5, this.stage()) + 2; if (s.bonds < n || !gmClosingPay(this, 'openmind', n)) return false; s.bonds -= n; this.log(`The Great Machine pays ${n} Bonds.`, 'gm'); return true; }
      case 'order': { const n = s.heroes.filter(h => !h.detained).map(h => h.at).filter((d, i, a) => a.indexOf(d) === i)
          .reduce((a, d) => a + this.citsIn(d).filter(t => (t.ident || t.rev) && !(t.rev && t.k === 'T')).length, 0);
        if (s.bonds < n || !gmClosingPay(this, 'order', n)) return false; s.bonds -= n; if (n) this.log(`The Great Machine pays ${n} Bonds.`, 'gm'); return true; }
      case 'execution': return !!rf.optionB;
      case 'sneaking': return MINORS.some(d => s.D[d].g > this.citsIn(d).filter(t => !(t.rev && t.k === 'T')).length);
      case 'trustbonds': return s.bonds > s.heroes.reduce((a, h) => a + h.trust, 0);
      case 'countdown': return true;
    }
    return false;
  }
}

export function roman(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n] || n; }
// chance (out of 100) that paying n Trust beats the Assault die (2,2,3,3,4,shield)
export function pct(n) { return Math.round(100 * ASSAULT.filter(f => f && n >= f).length / 6); }
