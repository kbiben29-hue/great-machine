// Solo & Cooperative Mode: bot Heroes against the Servant Movement deck. Checks that nothing goes missing.
//   node test/solo.mjs 300
import { Game } from '../js/engine.js';
import { heroBot, suggest } from '../js/ai.js';
import { LEVELS, SOLO_EVENTS, SOLO_DIRECTIVES } from '../js/solo.js';
import { DIDS, HIDS, DISTRICTS } from '../js/data.js';
const SMART = process.env.SMART;
const N = +(process.argv[2] || 200);
const res = {}; let fails = 0;
const evSeen = new Set(), dirSeen = new Set();

function check(g, where) {
  const s = g.s;
  const all = [...DIDS.flatMap(d => s.D[d].cits.filter(c => c !== null)), ...s.arrested];
  if (all.length !== 30 || new Set(all).size !== 30) throw new Error(`${where}: Citizens ${all.length}`);
  const normal = DIDS.reduce((a, d) => a + s.D[d].g - s.D[d].s + s.D[d].b, 0), special = DIDS.reduce((a, d) => a + s.D[d].s, 0);
  if (normal !== 18) throw new Error(`${where}: ${normal} Guards`);
  if (special + s.sgRes !== 9) throw new Error(`${where}: special Guards ${special}+${s.sgRes}`);
  for (const d of DIDS) if (s.D[d].g + s.D[d].b > DISTRICTS[d].gs || s.D[d].s > s.D[d].g || s.D[d].b < 0) throw new Error(`${where}: guard squares in ${d}`);
  for (const h of s.heroes) {
    if (h.trust < 0 || h.trust > 8) throw new Error(`${where}: ${h.id} trust ${h.trust}`);
    if (h.hand.length + h.lost.length !== 9) throw new Error(`${where}: ${h.id} cards`);
  }
  if (s.riotCards < 0) throw new Error(`${where}: riot tokens`);
  if (s.bonds !== 0) throw new Error(`${where}: bonds`);
  if (s.dirPub.length > 3 || s.dirHand.length > 1) throw new Error(`${where}: Directive hand/published`);
  if (s.dirDeck.length + s.dirHand.length + s.dirPub.length + s.dirGone.length !== 9) throw new Error(`${where}: Directives`);
  if (s.mvDeck.length + s.mvUsed.length !== (g.opts.benefits.includes(2) ? 13 : 10)) throw new Error(`${where}: Movement deck`);
  if (s.prog < 0 || s.prog > 6) throw new Error(`${where}: progress ${s.prog}`);
  if (!g.layoutValid(s.layout)) throw new Error(`${where}: City layout broken`);
}

const RUNS = [...Object.keys(LEVELS).map(l => [l, 0]), ...[1, 2, 3, 4].map(m => ['novice', m])];
for (const [level, mis] of RUNS) {
  const key = mis ? `missions ${mis}` : level;
  res[key] = { heroes: 0, machine: 0, rounds: 0, done: 0 };
  for (let i = 0; i < N; i++) {
    const heroes = [...HIDS].sort(() => Math.random() - 0.5).slice(0, 3);
    let g;
    const io = { ask: async (p) => {
      check(g, `round ${g.s.round} ${p.kind}`);
      if (!p.options?.length) throw new Error(`empty options: ${p.text}`);
      const a = SMART ? suggest(g, p).id : heroBot(p, g);
      if (!p.options.some(o => o.id === a)) throw new Error(`bot answered ${a}`);
      return a;
    } };
    g = new Game({ seed: 5000 + i, heroes, io, mode: 'solo', level, missions: mis });
    try {
      const w = await Promise.race([g.run(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 5000))]);
      if (!w) throw new Error('no winner');
      check(g, 'end');
      res[key][w]++; res[key].rounds += g.s.round; res[key].done += g.s.ms?.done.length || 0;
      g.s.evPast.forEach(e => evSeen.add(e)); [...g.s.dirPub, ...g.s.dirGone, ...g.s.dirHand].forEach(d => dirSeen.add(d));
    } catch (e) {
      fails++; console.log(`${key} game ${i} (seed ${5000 + i}) FAILED: ${e.stack.split('\n').slice(0, 3).join(' | ')}`);
      console.log(g.lines.slice(-10).map(l => '   ' + l.text).join('\n'));
      if (fails > 4) process.exit(1);
    }
  }
}
for (const [l, r] of Object.entries(res)) console.log(`Solo ${LEVELS[l]?.name || 'Novice, ' + l}: Heroes ${r.heroes}, Great Machine ${r.machine}, avg ${(r.rounds / N).toFixed(1)} rounds${l.startsWith('missions') ? `, ${(r.done / N).toFixed(1)} Missions done` : ''}`);
console.log(`Solo City Events seen: ${evSeen.size}/${Object.keys(SOLO_EVENTS).length - 1}, Directives seen: ${dirSeen.size}/${Object.keys(SOLO_DIRECTIVES).length}, ${fails} failures`);
if (fails) process.exit(1);
