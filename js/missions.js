// Solo & Co-op Missions (optional). Four sets of three; A and B are in play from the start, C once A and B are done.
// Each completed Objective gives the Heroes a Riot token, and in a Mission game a Riot needs one (the Riot Stage doesn't).
// Rules text is our own summary of the Mission cards.
import { DISTRICTS, DIDS, MINORS, HEROES, SERVANTS, CLASSES, ASSAULT } from './data.js?v=30';

const M3 = ['citadel', 'tower', 'nexus'];
export const MISSION_SETS = {
  1: { name: 'I. Know Thy Enemy', m: ['deact', 'weak', 'class'] },
  2: { name: 'II. Breach in the System', m: ['forge', 'selfd', 'leader'] },
  3: { name: 'III. Bugs in the Gears', m: ['unauth', 'falsif', 'guardc'] },
  4: { name: 'IV. Resist the Inevitable', m: ['tweak', 'disclose', 'rise'] },
};
export const MISSIONS = {
  deact: { name: 'Deactivation Trap', obj: 'All 3 Hero tokens are in the same Minor District.', how: 'Interaction: put your Hero token in your Minor District.',
    adv: 'The Ambush token goes there. The first Servant to move in is switched off until the end of the next round.' },
  weak: { name: 'Learn Their Weaknesses', obj: 'Collect all 3 Servant Order tokens.', how: 'At round\'s end each uncollected token goes where its Servant is. Interaction: collect a token in your District.',
    adv: 'Each Hero keeps one Servant\'s token and can\'t be detained by that Servant.' },
  class: { name: 'Class Consciousness', obj: 'The 3 Hero tokens are on 3 different revealed Citizens of the same type.', how: 'Interaction: put your Hero token on a revealed Citizen in your District.',
    adv: 'That type of Citizen is always active (or, for Traitors, ignored in Riots).' },
  forge: { name: 'Forgery of Decrees', obj: 'A Hero token in each of the Grand Citadel, Tower of L.A.W. and Control Nexus.', how: 'Interaction (not detained): put your Hero token in your District.',
    adv: 'Next round has no City Event at all, and a Hero ending their move with an active Citizen gets 2 Trust.' },
  selfd: { name: 'Self-Destruct Command', obj: '7 Trust placed at the Command Post.', how: 'Interaction at the Command Post, if you started the round elsewhere: roll the Assault die and add that many Trust there (shield = 0).',
    adv: 'Break 2 Guards in different random Districts.' },
  leader: { name: 'Rebellion Leader', obj: 'One Hero holds all 3 Hero tokens.', how: 'Interaction: take a Hero token from another Hero, or give one away.',
    adv: 'That Hero may spend a token (each option once a round) for 5 Trust, to take their turn out of order, or to break a Guard in their Riot.' },
  unauth: { name: 'Unauthorized Access', obj: 'All 3 Hero tokens in one of the Grand Citadel, Tower of L.A.W. or Control Nexus.', how: 'Interaction: put your Hero token in your District.',
    adv: 'The Remote Control token goes there: that District\'s Special Actions can be taken from any District.' },
  falsif: { name: 'Falsification', obj: 'The Citizen with the Intel token ends a round in the Grand Citadel.', how: 'Interaction: put the Intel token on an active Citizen in your District. Then walk it there with Move Citizens (from the next Hero\'s turn).',
    adv: 'Bring back up to 2 arrested Citizens to any Districts, revealed.' },
  guardc: { name: 'Guard Control', obj: 'Collect the 3 Core tokens.', how: 'Three Guards carry a Core token. Break one (by attack or Riot) to collect it.',
    adv: 'Each Hero gets a Control token: as an Action (free), move a Guard from your District to a connected one.' },
  tweak: { name: 'Tweak in the Program', obj: 'Every Drone has a Hero token.', how: 'Entering a Drone\'s District costs 1 Trust. Interaction (not detained): put your Hero token on the Drone in your District.',
    adv: 'Attacking a Guard where a Drone is, you roll twice and keep the better roll.' },
  disclose: { name: 'Disclosure of Plans', obj: '3 Bonds placed in the Control Nexus.', how: 'End your turn in the Citadel, Tower or Central Square for 1 Bond. Interaction in the Control Nexus: put your Bonds there.',
    adv: 'Leftover Bonds become Trust, and from now on a Hero ending their turn in a Major District gets 1 Trust.' },
  rise: { name: 'The Rise of Resistance', obj: 'Each of the 3 Intel tokens has a Hero token.', how: 'Interaction (not detained): pay 1 Trust to put your Hero token on the Intel token in your District.',
    adv: 'Pick one of those Districts for the Underground Resistance: a Hero ending their move there gets 3 Trust.' },
};

const rnd = (g, ok) => g.shuffle([...DIDS]).filter(ok);
export const msOn = (g) => !!g.s.ms;
const live = (g, id) => g.s.ms?.live.includes(id);

export function msSetup(g) {
  const set = g.opts.missions; if (!set) return;
  const s = g.s; s.riotCards = 0;
  s.ms = { set, live: [], done: [], ht: {}, imm: {}, ctrl: [], used: [], cores: [], drones: [], intels: [] };
  for (const h of s.heroes) h.bonds = 0;
  s.msPending = [MISSION_SETS[set].m[0], MISSION_SETS[set].m[1]]; // their setup runs at the start of round 1
}
async function enter(g, id) {
  const s = g.s, ms = s.ms; ms.live.push(id); ms.ht = {};
  g.log(`Mission in play: ${MISSIONS[id].name}. Objective: ${MISSIONS[id].obj}`, 'event');
  if (id === 'weak') ms.orders = { phantasmer: null, judgementor: null, lex: null };
  if (id === 'selfd') { ms.cp = rnd(g, d => MINORS.includes(d))[0]; ms.cpT = 0; g.log(`The Command Post token goes to ${g.dname(ms.cp)}.`, 'event'); }
  if (id === 'leader') { ms.lt = {}; for (const h of s.heroes) ms.lt[h.id] = 1; }
  if (id === 'guardc') { ms.cores = rnd(g, d => s.D[d].g - s.D[d].s > 0).slice(0, 3); ms.coreGot = 0;
    g.log(`Core tokens go on Guards in ${ms.cores.map(d => g.dname(d)).join(', ')}.`, 'event'); }
  if (id === 'tweak') { ms.drones = rnd(g, () => true).slice(0, 3); g.log(`Drones fly over ${ms.drones.map(d => g.dname(d)).join(', ')}.`, 'event'); }
  if (id === 'disclose') ms.nexB = 0;
  if (id === 'rise') {
    ms.intels = [];
    while (ms.intels.length < 3) {
      const r = await g.ask({ kind: 'district', text: `The Rise of Resistance: place Intel token ${ms.intels.length + 1} of 3 in a Minor District.`,
        options: MINORS.filter(d => !ms.intels.includes(d)).map(d => ({ id: 'd:' + d, label: DISTRICTS[d].name, score: -g.servantsIn(d).length })) });
      ms.intels.push(r.slice(2));
    }
    g.log(`Intel tokens: ${ms.intels.map(d => g.dname(d)).join(', ')}.`, 'event');
  }
}
export async function msRoundStart(g) {
  const s = g.s; if (!s.ms) return;
  s.ms.used = [];
  if (s.round === 1) g.note('missions');
  while (s.msPending?.length) await enter(g, s.msPending.shift());
}

// ── during the Heroes Phase ──
export function msMoved(g, h, entered) {
  const s = g.s, ms = s.ms; if (!ms) return;
  if (live(g, 'tweak')) for (const d of entered) if (ms.drones.includes(d) && h.trust) { h.trust--; g.log(`A Drone over ${g.dname(d)} costs the ${g.hname(h)} 1 Trust.`, 'bad'); }
}
export function msEndMove(g, h) {
  const s = g.s, ms = s.ms; if (!ms) return;
  if (s.event === 's_none' && !h.detained && g.citsIn(h.at).some(t => g.isActive(t))) g.gainTrust(h, 2, 'Forgery of Decrees');
  if (ms.under === h.at) g.gainTrust(h, 3, 'Underground Resistance');
}
export function msEndTurn(g, h) {
  const s = g.s, ms = s.ms; if (!ms) return;
  if (live(g, 'disclose') && ['citadel', 'tower', 'central'].includes(h.at)) { h.bonds++; g.log(`The ${g.hname(h)} gets 1 Bond (${h.bonds}).`, 'hero'); }
  if (ms.majTrust && DISTRICTS[h.at].kind === 'major') g.gainTrust(h, 1, 'Disclosure of Plans');
}
export async function msInteract(g, h) {
  const s = g.s, ms = s.ms; if (!ms) return;
  let m; // which Mission this Interaction belongs to (the hand shows that Mission card)
  const d = h.at, o = [], add = (id, label, sub, score = 2, x = {}) => o.push({ id, label, sub, score, ms: m, ...x });
  for (const id of ms.live) { m = id;
    if (id === 'deact' && MINORS.includes(d) && ms.ht[h.id] !== d) add('i:ht', 'Place your Hero token', `in ${DISTRICTS[d].short}`, s.heroes.some(x => x !== h && ms.ht[x.id] === d) ? 3 : 1.5);
    if (id === 'weak') for (const v of Object.keys(ms.orders)) if (ms.orders[v] === d) add('i:ord:' + v, `Take ${SERVANTS[v].name}'s Order token`, '', 3);
    if (id === 'class') for (const t of g.citsIn(d)) if (t.rev && !Object.values(ms.ht).includes(t.id)) {
      const same = s.heroes.filter(x => x !== h && ms.ht[x.id] != null && s.tok[ms.ht[x.id]]?.k === t.k).length;
      add('i:cit:' + t.id, `Hero token on this ${CLASSES[t.k]}`, '', 1 + same, { cit: t.id });
    }
    if (id === 'forge' && !h.detained && M3.includes(d) && ms.ht[h.id] !== d && !Object.values(ms.ht).includes(d)) add('i:ht', 'Place your Hero token', `in ${DISTRICTS[d].short}`, 3);
    if (id === 'unauth' && M3.includes(d) && ms.ht[h.id] !== d) add('i:ht', 'Place your Hero token', `in ${DISTRICTS[d].short}`, s.heroes.some(x => x !== h && ms.ht[x.id] === d) ? 3 : 1.5);
    if (id === 'selfd' && d === ms.cp && h.startAt !== d) add('i:roll', 'Roll for the Command Post', `${ms.cpT}/7 Trust placed`, 3);
    if (id === 'leader') for (const x of s.heroes) if (x !== h) {
      if (ms.lt[x.id] > 0) add('i:take:' + x.id, `Take a Hero token from the ${g.hname(x)}`, `you have ${ms.lt[h.id]}`, ms.lt[h.id] >= ms.lt[x.id] ? 3 : 1);
      if (ms.lt[h.id] > 0) add('i:give:' + x.id, `Give a Hero token to the ${g.hname(x)}`, '', ms.lt[x.id] > ms.lt[h.id] ? 2.5 : 0.2);
    }
    if (id === 'falsif' && ms.intel == null) for (const t of g.citsIn(d)) if (g.isActive(t) && (t.rev || t.ident)) add('i:int:' + t.id, `Intel token on this ${CLASSES[t.k]}`, '', 2.5, { cit: t.id });
    if (id === 'tweak' && !h.detained && ms.drones.includes(d) && ms.ht[h.id] !== d && !Object.values(ms.ht).includes(d)) add('i:ht', 'Hero token on the Drone', `in ${DISTRICTS[d].short}`, 3);
    if (id === 'rise' && !h.detained && ms.intels.includes(d) && ms.ht[h.id] !== d && !Object.values(ms.ht).includes(d) && h.trust >= 1) add('i:rise', 'Hero token on the Intel token', '1 Trust', 3);
    if (id === 'disclose' && d === 'nexus' && h.bonds > 0) add('i:bond', `Place your ${h.bonds} Bond${h.bonds > 1 ? 's' : ''} here`, `${ms.nexB}/3 placed`, 3);
  }
  if (!o.length) return;
  o.push({ id: 'done', label: 'No Interaction', small: true, score: 0 });
  const r = await g.ask({ kind: 'mission', hero: h.id, text: `${g.hname(h)}: Mission Interaction (once per turn)?`, options: o });
  if (r === 'done') return;
  const [, k, a] = r.split(':');
  const id = ms.live.find(m => ({ ht: ['deact', 'forge', 'unauth', 'tweak'], ord: ['weak'], cit: ['class'], roll: ['selfd'], take: ['leader'], give: ['leader'], int: ['falsif'], rise: ['rise'], bond: ['disclose'] }[k] || []).includes(m));
  if (k === 'ht') { ms.ht[h.id] = d; g.log(`The ${g.hname(h)} places their Hero token in ${g.dname(d)} (${MISSIONS[id].name}).`, 'hero'); }
  if (k === 'ord') { ms.orders[a] = 'got'; g.log(`The ${g.hname(h)} collects ${SERVANTS[a].name}'s Order token.`, 'good'); }
  if (k === 'cit') { ms.ht[h.id] = +a; g.log(`The ${g.hname(h)} puts their Hero token on a ${CLASSES[s.tok[+a].k]}.`, 'hero'); }
  if (k === 'roll') { const f = ASSAULT[g.r(6)]; g.io?.roll?.('assault', f); ms.cpT += f; g.log(`Command Post: rolled ${f || 'the shield'} — ${ms.cpT}/7 Trust placed.`, f ? 'good' : 'bad'); }
  if (k === 'take') { ms.lt[a]--; ms.lt[h.id]++; g.log(`The ${g.hname(h)} takes a Hero token (${ms.lt[h.id]} now).`, 'hero'); }
  if (k === 'give') { ms.lt[h.id]--; ms.lt[a]++; g.log(`The ${g.hname(h)} gives a Hero token away.`, 'hero'); }
  if (k === 'int') { ms.intel = +a; ms.intelSet = `${s.round}:${h.id}`; g.log(`The Intel token goes on a ${CLASSES[s.tok[+a].k]} in ${g.dname(d)}.`, 'hero'); }
  if (k === 'rise') { h.trust--; ms.ht[h.id] = d; g.log(`The ${g.hname(h)} joins the Intel cell in ${g.dname(d)}.`, 'hero'); }
  if (k === 'bond') { ms.nexB += h.bonds; g.log(`The ${g.hname(h)} places ${h.bonds} Bond${h.bonds > 1 ? 's' : ''} in the Control Nexus (${ms.nexB}/3).`, 'good'); h.bonds = 0; }
  g.io?.update?.(g);
}

// ── Actions ──
export function msActions(g, h, add, u) {
  const s = g.s, ms = s.ms; if (!ms) return;
  if (ms.remote && h.at !== ms.remote) {
    const R = ms.remote;
    if (R === 'nexus') { add('sp:repos', 'Reposition a District', u, 'Remote Control (Control Nexus)', 0.3); add('sp:trust3', 'Operators\' help', 0, 'Remote Control: any Hero gets 3 Trust', 2.6); }
    if (R === 'tower') { add('sp:cancel', 'Cancel a Directive', u, 'Remote Control (Tower of L.A.W.)', s.dirPub.length * 1.6, s.dirPub.length > 0); add('sp:retrieve', 'Retrieve an Access card', u, 'Remote Control', 1.2, s.heroes.some(x => x.lost.length)); }
    if (R === 'citadel') { add('sp:discard', 'Discard from its hand', u, 'Remote Control (Grand Citadel)', s.dirHand.length * 1.4, s.dirHand.length > 0); add('sp:free', 'Free an arrested Citizen', u, 'Remote Control', 1.1, s.arrested.length > 0); }
  }
  if (ms.ctrl.includes(h.id) && s.D[h.at].g > 0 && g.nbrs(h.at).some(n => g.guardRoom(n) > 0)) add('ms:control', 'Control token', 0, 'Move a Guard from here to a connected District (free)', 1.4);
  if (ms.leader === h.id && ms.leadTok > 0 && !ms.used.includes('trust') && h.trust < HEROES[h.id].max - 2) add('ms:lead5', 'Leader: +5 Trust', 0, 'Spend a Hero token (doesn\'t use your Action)', h.trust < 3 ? 2.5 : 0.4);
}
export async function msDoAction(g, h, a) {
  const s = g.s, ms = s.ms;
  if (a === 'ms:lead5') { ms.leadTok--; ms.used.push('trust'); g.gainTrust(h, 5, 'Rebellion Leader'); return; }
  if (a === 'ms:control') {
    const r = await g.ask({ kind: 'district', hero: h.id, text: 'Move a Guard to which connected District?', options: g.nbrs(h.at).filter(n => g.guardRoom(n) > 0).map(n => ({ id: 'd:' + n, label: DISTRICTS[n].name, score: -s.D[n].g })) });
    const to = r.slice(2), D = s.D[h.at];
    if (D.g - D.s > 0) { D.g--; s.D[to].g++; } else { D.g--; D.s--; s.D[to].g++; s.D[to].s++; }
    ms.ctrl.splice(ms.ctrl.indexOf(h.id), 1);
    g.log(`The ${g.hname(h)} uses a Control token: a Guard walks from ${g.dname(h.at)} to ${g.dname(to)}.`, 'good');
  }
}
// The Leader may spend a token to break a Guard in their Riot.
export async function msRiotBreak(g, h, d) {
  const s = g.s, ms = s.ms;
  if (!ms || ms.leader !== h.id || !ms.leadTok || ms.used.includes('guard') || !s.D[d].g) return;
  const r = await g.ask({ kind: 'yes', hero: h.id, text: 'Rebellion Leader: spend a Hero token to break a Guard before the Riot is counted?', options: [{ id: 'yes', label: 'Break a Guard', score: 1 }, { id: 'no', label: 'No', score: 0 }] });
  if (r !== 'yes') return;
  ms.leadTok--; ms.used.push('guard'); const D = s.D[d];
  if (D.g - D.s > 0) { D.g--; D.b++; } else { D.g--; D.s--; s.sgRes++; }
  msGuardBroken(g, d, false); g.log('The Leader breaks a Guard!', 'good');
}
export function msLeaderCanJump(g, h) { const ms = g.s.ms; return ms && ms.leader === h.id && ms.leadTok > 0 && !ms.used.includes('turn'); }
export function msLeaderJump(g) { const ms = g.s.ms; ms.leadTok--; ms.used.push('turn'); }

// A regular Guard with a Core token was broken.
export function msGuardBroken(g, d, all) {
  const ms = g.s.ms; if (!ms || !live(g, 'guardc')) return;
  const n = ms.cores.filter(x => x === d).length; if (!n) return;
  ms.cores = ms.cores.filter(x => x !== d); ms.coreGot += n;
  g.log(`Core token collected in ${g.dname(d)} (${ms.coreGot}/3).`, 'good'); void all;
}
export const msHasCore = (g, d) => !!g.s.ms && live(g, 'guardc') && g.s.ms.cores.includes(d);
export const msDroneRoll = (g, d) => !!g.s.ms?.droneAdv && g.s.ms.drones.includes(d);
export function msArrested(g, id) {
  const ms = g.s.ms; if (!ms) return;
  if (ms.intel === id) ms.intel = null;
  if (live(g, 'class')) for (const k of Object.keys(ms.ht)) if (ms.ht[k] === id) delete ms.ht[k];
}
export const msImmune = (g, h, v) => g.s.ms?.imm[h.id] === v;
export const msCanRiot = (g) => !g.s.ms || g.s.riotCards > 0;

// ── Closing Phase Step 4: Objectives ──
async function complete(g, id) {
  const s = g.s, ms = s.ms;
  ms.live.splice(ms.live.indexOf(id), 1); ms.done.push(id); s.riotCards++;
  g.log(`MISSION COMPLETE: ${MISSIONS[id].name}! You get a Riot token (${s.riotCards} to use).`, 'good');
  g.note('missionDone');
  switch (id) {
    case 'deact': ms.ambush = ms.ht[s.heroes[0].id]; g.log(`The Ambush token waits in ${g.dname(ms.ambush)}.`, 'good'); break;
    case 'weak': {
      const left = ['phantasmer', 'judgementor', 'lex'];
      for (const h of s.heroes) {
        const r = await g.ask({ kind: 'hero', hero: h.id, text: `Learn Their Weaknesses: which Servant can never detain the ${g.hname(h)}?`, options: left.map(v => ({ id: 'v:' + v, label: SERVANTS[v].name, score: v === 'judgementor' ? 2 : v === 'lex' ? 1.5 : 1 })) });
        const v = r.slice(2); left.splice(left.indexOf(v), 1); ms.imm[h.id] = v;
      }
      break; }
    case 'class': { const k = s.tok[Object.values(ms.ht)[0]].k; ms.cls = k; g.log(k === 'T' ? 'Traitors are now ignored in Riots.' : `Every ${CLASSES[k]} is now always active.`, 'good'); break; }
    case 'forge': ms.forgery = s.round + 1; g.log('Next round, no City Event will be active.', 'good'); break;
    case 'selfd': { const a = g.shuffle(DIDS.filter(d => s.D[d].g > 0)).slice(0, 2);
      for (const d of a) { const D = s.D[d]; if (D.g - D.s > 0) { D.g--; D.b++; } else { D.g--; D.s--; s.sgRes++; } g.log(`A Guard in ${g.dname(d)} explodes.`, 'good'); } break; }
    case 'leader': { const h = s.heroes.find(x => ms.lt[x.id] === 3); ms.leader = h.id; ms.leadTok = 3; g.log(`The ${g.hname(h)} leads the rebellion with 3 Hero tokens.`, 'good'); break; }
    case 'unauth': ms.remote = ms.ht[s.heroes[0].id]; g.log(`Remote Control: the ${g.dname(ms.remote)} Special Actions now work from anywhere.`, 'good'); break;
    case 'falsif': {
      for (let i = 0; i < 2 && s.arrested.length; i++) {
        const r = await g.ask({ kind: 'citizen', text: `Falsification: bring back an arrested Citizen (${i + 1} of 2)?`, options: [...s.arrested.map(c => ({ id: 'c:' + c, label: CLASSES[s.tok[c].k], cit: c, score: s.tok[c].k === 'T' ? -1 : 6 - +s.tok[c].k })), { id: 'done', label: 'Done', small: true, score: 0 }] });
        if (r === 'done') break;
        const c = +r.slice(2), dests = DIDS.filter(d => g.freeSq(d));
        const r2 = await g.ask({ kind: 'district', text: 'Where does this Citizen go?', options: dests.map(d => ({ id: 'd:' + d, label: DISTRICTS[d].name, score: g.citsIn(d).length - s.D[d].g })) });
        s.arrested.splice(s.arrested.indexOf(c), 1); g.placeCit(r2.slice(2), c); s.tok[c].ident = s.tok[c].rev = true;
        g.log(`A ${CLASSES[s.tok[c].k]} is freed into ${g.dname(r2.slice(2))}.`, 'good');
      }
      break; }
    case 'guardc': ms.ctrl = s.heroes.map(h => h.id); g.log('Each Hero gets a Control token.', 'good'); break;
    case 'tweak': ms.droneAdv = true; g.log('The Drones now help: attack a Guard under a Drone and roll twice.', 'good'); break;
    case 'disclose': for (const h of s.heroes) if (h.bonds) { g.gainTrust(h, h.bonds, 'Bonds turned into Trust'); h.bonds = 0; } ms.majTrust = true; break;
    case 'rise': {
      const r = await g.ask({ kind: 'district', text: 'Where does the Underground Resistance set up?', options: ms.intels.map(d => ({ id: 'd:' + d, label: DISTRICTS[d].name, score: -g.servantsIn(d).length })) });
      ms.under = r.slice(2); g.log(`The Underground Resistance hides in ${g.dname(ms.under)}.`, 'good'); break; }
  }
  ms.ht = {};
}
function met(g, id) {
  const s = g.s, ms = s.ms, H = s.heroes, v = H.map(h => ms.ht[h.id]);
  switch (id) {
    case 'deact': return v.every(x => x && x === v[0] && MINORS.includes(x));
    case 'weak': return Object.values(ms.orders).every(x => x === 'got');
    case 'class': { if (v.some(x => x == null) || new Set(v).size !== 3) return false;
      const t = v.map(c => s.tok[c]); return t.every(x => g.citAt(x.id)) && t.every(x => x.k === t[0].k); }
    case 'forge': return M3.every(d => v.includes(d));
    case 'selfd': return ms.cpT >= 7;
    case 'leader': return H.some(h => ms.lt[h.id] === 3);
    case 'unauth': return v.every(x => x && x === v[0] && M3.includes(x));
    case 'falsif': return ms.intel != null && g.citAt(ms.intel) === 'citadel';
    case 'guardc': return ms.coreGot >= 3;
    case 'tweak': return ms.drones.every(d => v.includes(d));
    case 'disclose': return ms.nexB >= 3;
    case 'rise': return ms.intels.every(d => v.includes(d));
  }
  return false;
}
export async function msClosing(g) {
  const s = g.s, ms = s.ms; if (!ms) return;
  for (const id of [...ms.live]) if (met(g, id)) await complete(g, id);
  const [A, B, C] = MISSION_SETS[ms.set].m;
  if (ms.done.includes(A) && ms.done.includes(B) && !ms.live.includes(C) && !ms.done.includes(C)) s.msPending.push(C);
  if (live(g, 'weak')) for (const v of s.servants) if (ms.orders[v.id] !== 'got') ms.orders[v.id] = v.at;
  if (ms.off) for (const v of s.servants) if (v.off && v.off < s.round + 1) v.off = 0;
}
// A Servant moved: the Ambush.
export function msServantMoved(g, v, to) {
  const ms = g.s.ms; if (!ms?.ambush || ms.ambush !== to) return;
  v.off = g.s.round + 1; ms.ambush = null; ms.off = true;
  g.log(`AMBUSH! ${SERVANTS[v.id].name} is switched off until the end of next round.`, 'good');
}

// Small token pictures on a District tile.
export function msTokens(g, d) {
  const s = g.s, ms = s.ms; if (!ms) return [];
  const out = [], t = (img, title, n) => out.push({ img, title, n });
  for (const h of s.heroes) if (ms.ht[h.id] === d) t(`img/emblem/${h.emblem}.png`, `${HEROES[h.id].role}'s Hero token`);
  if (live(g, 'class')) for (const h of s.heroes) { const c = ms.ht[h.id]; if (c != null && g.citAt(c) === d) t(`img/emblem/${h.emblem}.png`, `${HEROES[h.id].role}'s Hero token (on a ${CLASSES[s.tok[c].k]})`); }
  if (live(g, 'weak')) for (const v of Object.keys(ms.orders)) if (ms.orders[v] === d) t(`img/hero/${v}.jpg`, `${SERVANTS[v].name}'s Order token`);
  if (live(g, 'selfd') && ms.cp === d) t('img/mtok/cpost.png', `Command Post: ${ms.cpT}/7 Trust`, ms.cpT);
  for (const c of ms.cores) if (c === d && live(g, 'guardc')) t('img/mtok/core.png', 'Core token on a Guard');
  for (const x of ms.drones) if (x === d) t('img/mtok/drone.png', 'Drone');
  if (live(g, 'rise') || ms.done.includes('rise')) for (const x of ms.intels) if (x === d && !ms.under) t('img/mtok/intel.png', 'Intel token');
  if (ms.intel != null && g.citAt(ms.intel) === d) t('img/mtok/intel.png', 'Intel token (on a Citizen)');
  if (ms.ambush === d) t('img/mtok/ambush.png', 'Ambush');
  if (ms.remote === d) t('img/mtok/remote.png', 'Remote Control');
  if (ms.under === d) t('img/mtok/under.png', 'Underground Resistance: +3 Trust for ending your move here');
  if (d === 'nexus' && live(g, 'disclose') && ms.nexB) t('img/ui/bond1.png', `${ms.nexB}/3 Bonds`, ms.nexB);
  return out;
}
// Hints: where the Missions want Heroes to go.
export function msAccess(g, h, d) {
  const s = g.s, ms = s.ms; if (!ms) return [0, ''];
  let v = 0, why = '';
  const others = s.heroes.filter(x => x !== h), mine = ms.ht[h.id];
  for (const id of ms.live) {
    const name = MISSIONS[id].name;
    if (id === 'deact' && MINORS.includes(d)) { const n = others.filter(x => ms.ht[x.id] === d || x.choice === d).length; if (mine !== d && n) { v += 1 + n; why = `gather your Hero tokens here (${name})`; } else if (!mine && !Object.keys(ms.ht).length && d === h.at) v += 0.5; }
    if (id === 'weak' && Object.values(ms.orders).includes(d)) { v += 2.5; why = `collect a Servant Order token (${name}) — but the Servant may still be there`; }
    if ((id === 'forge' || id === 'unauth') && M3.includes(d) && mine !== d) {
      const taken = others.some(x => ms.ht[x.id] === d || x.choice === d);
      if (id === 'forge' && !taken && !Object.values(ms.ht).includes(d)) { v += 2.5; why = `put your Hero token here (${name})`; }
      if (id === 'unauth' && (taken || !Object.keys(ms.ht).length)) { v += 2; why = `gather your Hero tokens here (${name})`; }
    }
    if (id === 'selfd' && d === ms.cp && h.at !== d) { v += 2.5; why = `roll for the Command Post (${name})`; }
    if (id === 'tweak') { if (ms.drones.includes(d) && !Object.values(ms.ht).includes(d) && mine !== d) { v += 2.5; why = `claim this Drone (${name})`; } else if (ms.drones.includes(d)) v -= 0.5; }
    if (id === 'rise' && ms.intels.includes(d) && !Object.values(ms.ht).includes(d) && mine !== d) { v += 2.5; why = `join the Intel cell here (${name})`; }
    if (id === 'disclose') { if (d === 'nexus' && h.bonds) { v += 3; why = `place your Bonds (${name})`; } else if (['citadel', 'tower', 'central'].includes(d)) v += 0.8; }
    if (id === 'falsif' && ms.intel == null && g.citsIn(d).some(t => g.isActive(t) && (t.rev || t.ident))) { v += 1.2; why = `put the Intel token on an active Citizen (${name})`; }
    if (id === 'falsif' && ms.intel != null && g.citAt(ms.intel) === d) { v += 2; why = `walk the Intel Citizen towards the Grand Citadel (${name})`; }
    if (id === 'class' && mine == null) { const att = Object.values(ms.ht).map(c => s.tok[c]?.k);
      const c = g.citsIn(d).filter(t => t.rev && !Object.values(ms.ht).includes(t.id));
      if (c.length) { v += 1.5 + (c.some(t => att.includes(t.k)) ? 2 : 0); why = `put your Hero token on a revealed Citizen here (${name})`; } }
    if (id === 'guardc' && ms.cores.includes(d)) { v += 1.5; why = `break the Guard with the Core token (${name})`; }
  }
  if (ms.under === d) v += 1.5;
  if (!msCanRiot(g) && g.riotHint(h, d) > 3) v -= 5;
  return [v, why];
}
