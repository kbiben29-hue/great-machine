// Bot-vs-Great-Machine games. Checks that nothing goes missing and every game ends.
//   node test/sim.mjs 300
import { Game } from '../js/engine.js';
import { heroBot, suggest } from '../js/ai.js';
const SMART = process.env.SMART;
import { DIDS, HIDS, DISTRICTS } from '../js/data.js';

const N = +(process.argv[2] || 200);
let wins = { heroes: 0, machine: 0 }, rounds = 0, fails = 0;
const evSeen = new Set(), dirSeen = new Set(), actSeen = new Set();

function check(g, where) {
  const s = g.s;
  const onBoard = DIDS.flatMap(d => s.D[d].cits.filter(c => c !== null));
  const all = [...onBoard, ...s.arrested];
  if (all.length !== 30 || new Set(all).size !== 30) throw new Error(`${where}: Citizens ${all.length}/${new Set(all).size}`);
  const guards = DIDS.reduce((a, d) => a + s.D[d].g + s.D[d].b, 0);
  if (guards !== 18) throw new Error(`${where}: ${guards} Guards`);
  for (const d of DIDS) if (s.D[d].g + s.D[d].b > DISTRICTS[d].gs || s.D[d].g < 0 || s.D[d].b < 0) throw new Error(`${where}: guard squares in ${d}`);
  for (const h of s.heroes) {
    if (h.trust < 0 || h.trust > 8) throw new Error(`${where}: ${h.id} trust ${h.trust}`);
    if (h.hand.length + h.lost.length !== 9) throw new Error(`${where}: ${h.id} cards ${h.hand.length}+${h.lost.length}`);
  }
  if (s.bonds < 0) throw new Error(`${where}: bonds ${s.bonds}`);
  if (s.dirPub.length > 3) throw new Error(`${where}: ${s.dirPub.length} published`);
  if (s.dirDeck.length + s.dirHand.length + s.dirPub.length + s.dirGone.length !== 9) throw new Error(`${where}: Directives`);
  if (!g.layoutValid(s.layout)) throw new Error(`${where}: City layout broken`);
}

for (let i = 0; i < N; i++) {
  const heroes = [...HIDS].sort(() => Math.random() - 0.5).slice(0, 3);
  let g;
  const io = {
    ask: async (p) => {
      check(g, `round ${g.s.round} ${p.kind}`);
      if (!p.options?.length) throw new Error(`empty options: ${p.text}`);
      if (p.kind === 'action') p.options.forEach(o => actSeen.add(o.id));
      const a = SMART ? suggest(g, p).id : heroBot(p, g);
      if (!p.options.some(o => o.id === a)) throw new Error(`bot answered ${a}`);
      return a;
    },
  };
  g = new Game({ seed: 1000 + i, heroes, io });
  try {
    if (!g.layoutValid(g.s.layout)) throw new Error('preset is not a legal City');
    const w = await Promise.race([g.run(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 5000))]);
    if (!w) throw new Error('no winner');
    if (g.s.round > 40) throw new Error('too long');
    check(g, 'end');
    wins[w]++; rounds += g.s.round;
    g.s.evPast.forEach(e => evSeen.add(e)); [...g.s.dirPub, ...g.s.dirGone, ...g.s.dirHand].forEach(d => dirSeen.add(d));
  } catch (e) {
    fails++; console.log(`game ${i} (seed ${1000 + i}, ${heroes}) FAILED: ${e.message}`);
    console.log(g.lines.slice(-12).map(l => '   ' + l.text).join('\n'));
    if (fails > 5) break;
  }
}
console.log(`${N} games: Heroes ${wins.heroes}, Great Machine ${wins.machine}, avg ${(rounds / Math.max(1, N - fails)).toFixed(1)} rounds, ${fails} failures`);
console.log(`City Events seen: ${evSeen.size}/21, Directives seen: ${dirSeen.size}/9, action types offered: ${actSeen.size}`);
if (fails) process.exit(1);
