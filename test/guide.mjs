// The guided first game must still play out the way js/guide.js describes it.
import { Game } from '../js/engine.js';
import { suggest } from '../js/ai.js';
import { FIRST_GAME, STEPS } from '../js/guide.js';
let g, n = 0;
g = new Game({ ...FIRST_GAME, io: { ask: async (p) => { n++; return suggest(g, p).id; } } });
const w = await g.run();
const last = Math.max(...Object.keys(STEPS).map(Number));
if (w !== 'heroes' || n !== last + 1 || g.s.round !== 7) {
  console.log(`Guided game changed: winner ${w}, ${n} steps (guide has ${last + 1}), round ${g.s.round}. Re-check js/guide.js.`);
  process.exit(1);
}
console.log(`Guided first game OK: ${n} steps, Heroes win in round ${g.s.round}.`);
