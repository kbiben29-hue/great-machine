// What Gemini is told: our rules summary, every Hero / City Event / Directive, and (if a game is on) the position
// exactly as the Heroes' side knows it, including Citizens they identified, but never anything the Heroes couldn't see.
import { DISTRICTS, DIDS, HEROES, EVENTS, DIRECTIVES, CLASSES } from './data.js?v=20';
import { MISSIONS, MISSION_SETS } from './missions.js?v=20';
import { SOLO_EVENTS, SOLO_DIRECTIVES, PROGRESS_STEPS } from './solo.js?v=20';
import { RULES } from './rules.js?v=20';
import { roman } from './engine.js?v=20';

const plain = (html) => html.replace(/<h3>/g, '\n## ').replace(/<li>/g, '\n- ').replace(/<\/p>|<\/h3>|<br>/g, '\n')
  .replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

export function systemPrompt() {
  return `You are a friendly, precise rules expert and coach for the board game "City of the Great Machine" (CrowD Games, designer German Tikhomirov), base game, One-vs-Many rules.
The user is learning the game in a phone app where they play the three Heroes (Revolutionaries) and the app plays the Great Machine.
Answer the user's question directly and briefly: usually 2–6 short sentences or a few bullet points. Use the game's terms (Trust, Bonds, Discontent, Stage, Access card, Raid, Riot, Master Plan, Directive, City Event).
Base rules answers on the rules below. If the rules below don't settle it, say so and give the most likely reading from the official rulebook, clearly marked as your best understanding. Never invent card text.
When asked what to do, use the current game position below and explain the reasoning (costs in Trust, what the Machine might do, the City Event's Master Plan condition). Remember the Great Machine can't see the Heroes' Access cards or which Citizens they identified.
This app's own conventions: the Escape die is treated as 4 running-man faces and 2 handcuff faces (the rulebook doesn't say). The Assault die faces are 2, 2, 3, 3, 4 and a shield.

# Rules summary
${plain(RULES)}

# Heroes
${Object.values(HEROES).map(h => `- ${h.role} (${h.name}), Initiative ${h.init}, max Trust ${h.max}, starts in ${DISTRICTS[h.start].name}: ${h.ability}`).join('\n')}

# City Events (top half = this round's rule; "Master Plan advances if…" is checked at the end of the round)
${Object.values(EVENTS).map(e => `- ${e.name}: ${e.now} Master Plan advances if ${e.plan}`).join('\n')}

# Directives (the Great Machine publishes up to 3)
${Object.values(DIRECTIVES).map(d => `- ${d.name}: ${d.text}`).join('\n')}

# Districts
${DIDS.map(d => `- ${DISTRICTS[d].name}: ${DISTRICTS[d].kind === 'minor' ? 'Minor District (Incitement allowed)' : 'Major District'}, room for ${DISTRICTS[d].gs} Guards and ${DISTRICTS[d].cs} Citizens`).join('\n')}`;
}

export function describeGame(g, prompt) {
  if (!g) return 'No game is in progress right now.';
  const s = g.s, st = g.stage();
  const cit = (t) => t.rev ? `${CLASSES[t.k]}${t.k === 'T' ? '' : ' ' + t.k} (revealed${t.k !== 'T' ? (g.isActive(t) ? ', active' : ', inactive') : ''})`
    : t.ident ? `${CLASSES[t.k]}${t.k === 'T' ? '' : ' ' + t.k} (identified by the Heroes; the Machine doesn't know${t.k !== 'T' ? (g.isActive(t) ? ', active' : ', inactive') : ''})` : 'unknown face-down Citizen';
  const lines = [
    `Round ${s.round}, phase: ${s.phase}. Master Plan at ${roman(s.plan)} of XII. Discontent ${s.disc}/18 (${st === 6 ? 'Riot Stage' : 'Stage ' + st}). Successful Riots: ${g.riotCount()} of 3${s.riotTok.length ? ' (in ' + s.riotTok.map(d => DISTRICTS[d].name).join(', ') + ')' : ''}.`,
    s.ms ? `Missions (${MISSION_SETS[s.ms.set].name}). Riot tokens available: ${s.riotCards} (a Riot needs one). In play: ${s.ms.live.map(id => `${MISSIONS[id].name} — Objective: ${MISSIONS[id].obj} How: ${MISSIONS[id].how} Reward: ${MISSIONS[id].adv}`).join(' | ') || 'none'}. Completed: ${s.ms.done.map(id => MISSIONS[id].name).join(', ') || 'none'}.` : '',
    g.solo ? 'Mode: SOLO & CO-OP (the Great Machine is run by the Servant Movement deck and each Servant\'s Action order; it has no Bonds).' : '',
    s.event ? (g.solo ? `City Event: ${SOLO_EVENTS[s.event].name}. Security Protocol: ${Array.isArray(SOLO_EVENTS[s.event].prot) ? 'a Hero in ' + SOLO_EVENTS[s.event].prot.map(d => DISTRICTS[d].name).join(' or ') : 'discard 2 Trust'}. Breakthrough: ${SOLO_EVENTS[s.event].bt} The Master Plan does NOT advance if ${SOLO_EVENTS[s.event].safe}${SOLO_EVENTS[s.event].sup ? ' ' + SOLO_EVENTS[s.event].sup : ''}`
      : `City Event: ${EVENTS[s.event].name}. ${EVENTS[s.event].now} Master Plan advances if ${EVENTS[s.event].plan}`) : '',
    `Published Directives: ${s.dirPub.map(d => (DIRECTIVES[d] || SOLO_DIRECTIVES[d]).name + (g.solo ? ' (' + SOLO_DIRECTIVES[d].text + ')' : '')).join(', ') || 'none'}. The Machine holds ${s.dirHand.length} unpublished Directive(s)${g.solo ? `. Progress marker at ${PROGRESS_STEPS[s.prog]}` : ` and has ${s.bonds} Bonds`}.`,
    'Heroes (in turn order):',
    ...s.heroes.map(h => `- ${HEROES[h.id].role}: ${h.trust}/${HEROES[h.id].max} Trust, in ${DISTRICTS[h.at].name}${h.choice && ['access', 'gm', 'heroes'].includes(s.phase) && h.choice !== h.at ? `, heading to ${DISTRICTS[h.choice].name}` : ''}. Access cards in hand: ${h.hand.map(d => DISTRICTS[d].short).join(', ')}. Forfeited: ${h.lost.map(d => DISTRICTS[d].short).join(', ') || 'none'}.`),
    `Servants: ${s.servants.map(v => `${v.id === 'lex' ? 'Lex Hecate' : v.id === 'judgementor' ? 'Judgementor' : 'Phantasmer'} in ${DISTRICTS[v.at].name}`).join('; ')}.`,
    'Districts:',
    ...DIDS.map(d => { const D = s.D[d], n = g.nbrs(d);
      return `- ${DISTRICTS[d].name}: ${D.g} working Guard(s)${D.b ? `, ${D.b} broken` : ''}${s.raids.includes(d) ? ', RAID token' : ''}${s.riotTok.includes(d) ? ', Riot already succeeded here' : ''}. Citizens: ${g.citsIn(d).map(cit).join('; ') || 'none'}. Connected to: ${n.map(x => DISTRICTS[x].short).join(', ')}.`; }),
    `Arrested Citizens: ${s.arrested.length}.`,
  ];
  const recent = g.lines.filter(l => l.round >= s.round - 1 && l.cls !== 'round').slice(-25).map(l => '- ' + l.text);
  if (recent.length) lines.push('Recent log:', ...recent);
  if (prompt) lines.push(`The app is asking the player right now: "${prompt.text}" Choices: ${prompt.options.map(o => o.label + (o.cost !== undefined ? ` (${o.cost} Trust)` : '')).join(' | ')}.`);
  return lines.filter(Boolean).join('\n');
}

// Tiny, safe markdown: **bold**, bullet lists, paragraphs.
export function md(text) {
  const esc = (t) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  let html = '', list = false;
  for (const raw of text.split('\n')) {
    const line = raw.trim(), li = line.match(/^[-*•]\s+(.*)/) || line.match(/^\d+[.)]\s+(.*)/);
    if (li) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (list) { html += '</ul>'; list = false; }
    if (!line) continue;
    const h = line.match(/^#+\s*(.*)/);
    html += h ? `<p><b>${inline(h[1])}</b></p>` : `<p>${inline(line)}</p>`;
  }
  return html + (list ? '</ul>' : '');
}
