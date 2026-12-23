// The Solo hints must keep playing well, and must not peek: shuffling what the Heroes can't see may not change a hint.
//   node test/hints.mjs 100
import { Game } from '../js/engine.js';
import { suggest } from '../js/ai.js';
import { HIDS } from '../js/data.js';
const N = +(process.argv[2] || 100), key = (r) => `${r.id} ${r.why}`;
function peeks(g, p) { // same question with the hidden Citizens and the Movement deck in another order
  const s = g.s, tok = s.tok, deck = s.mvDeck, ev = s.evDeck;
  if (/^You free a /.test(p.text) || p.kind === 'directive') return false; // the question itself tells the player something new
  const a = key(suggest(g, p)), hid = tok.filter(t => !t.rev), ks = hid.map(t => t.k);
  hid.forEach((t, i) => { t.k = ks[(i + 7) % ks.length]; }); s.mvDeck = [...deck].reverse(); s.evDeck = [...ev].reverse();
  const b = key(suggest(g, p));
  hid.forEach((t, i) => { t.k = ks[i]; }); s.mvDeck = deck; s.evDeck = ev;
  if (a !== b) console.log(`Hint changed with hidden information (${p.kind}, ${p.text}):\n  ${a}\n  ${b}`);
  return a !== b;
}
let bad = 0, asked = 0; const wins = {};
for (const [level, missions, min] of [['novice', 0, 0.5], ['normal', 0, 0.3], ['novice', 1, 0]]) {
  let w = 0;
  for (let i = 0; i < N; i++) {
    const heroes = HIDS.filter((_, j) => j !== i % 6 && j !== (i * 5 + 1 + i % 5) % 6).slice(0, 3); let g;
    g = new Game({ seed: 3000 + i, heroes, mode: 'solo', level, missions, io: { ask: async (p) => { if (i < 15) { asked++; if (peeks(g, p)) bad++; } return suggest(g, p).id; } } });
    if (await g.run() === 'heroes') w++;
  }
  wins[level + (missions ? ` missions ${missions}` : '')] = `${Math.round(100 * w / N)}%`;
  if (w / N < min) { bad++; console.log(`Solo hints on ${level} win only ${w} of ${N} (should be ${min * 100}% or more).`); }
}
console.log(`Solo hints win: ${JSON.stringify(wins)}; ${asked} hints checked for peeking, ${bad} problems`);
if (bad) process.exit(1);
