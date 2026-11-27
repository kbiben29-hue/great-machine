// Game data for City of the Great Machine (base game, One-vs-Many rules).
// All rules text here is our own summary of the official Game Rules and Reference Guide.

// gs = guard squares (smaller squares on the left of the tile), cs = Famous Citizen squares,
// setup = Citizens placed at the start.
export const DISTRICTS = {
  citadel:    { name: 'Grand Citadel',   short: 'Citadel',    kind: 'major', gs: 4, cs: 2, setup: 1 },
  tower:      { name: 'Tower of L.A.W.', short: 'Tower',      kind: 'major', gs: 4, cs: 3, setup: 1 },
  nexus:      { name: 'Control Nexus',   short: 'Nexus',      kind: 'major', gs: 4, cs: 3, setup: 1 },
  central:    { name: 'Central Square',  short: 'Square',     kind: 'major', gs: 4, cs: 5, setup: 4 },
  art:        { name: 'Art District',        short: 'Art',        kind: 'minor', gs: 5, cs: 6, setup: 4 },
  science:    { name: 'Science District',    short: 'Science',    kind: 'minor', gs: 5, cs: 6, setup: 4 },
  commerce:   { name: 'Commerce District',   short: 'Commerce',   kind: 'minor', gs: 5, cs: 6, setup: 4 },
  industrial: { name: 'Industrial District', short: 'Industrial', kind: 'minor', gs: 5, cs: 6, setup: 4 },
  velvet:     { name: 'Velvet District',     short: 'Velvet',     kind: 'minor', gs: 5, cs: 6, setup: 4 },
};
export const DIDS = Object.keys(DISTRICTS);
export const MINORS = DIDS.filter(d => DISTRICTS[d].kind === 'minor');
export const MAJORS = DIDS.filter(d => DISTRICTS[d].kind === 'major');

// City layouts from the Reference Guide (p. 10). Tiles are 2×1 units; v = placed vertically.
// Two Districts are connected when their tiles share part of an edge.
export const PRESETS = {
  1: { name: 'Normal Preset 1', tiles: {
    nexus: { x: 1, y: 0, v: 1 }, tower: { x: 2, y: 0 }, art: { x: 2, y: 1, v: 1 }, science: { x: 3, y: 1 },
    citadel: { x: 0, y: 2 }, central: { x: 3, y: 2 }, velvet: { x: 1, y: 3, v: 1 }, industrial: { x: 2, y: 3 },
    commerce: { x: 2, y: 4 } } },
};

export const HEROES = {
  veteran:   { name: 'Mateusz Orzeszko', role: 'Veteran',   init: 1, max: 8, start: 'industrial',
    ability: 'Attacks a Guard by rolling first, then decides whether to pay the Trust shown.' },
  fowler:    { name: 'Coolum McDouglas', role: 'Fowler',    init: 2, max: 7, start: 'commerce',
    ability: 'Takes 2 different Actions instead of 1. Not with a Riot, and the first can\'t be Gain Trust.' },
  actress:   { name: 'Veiga Vazquez',    role: 'Actress',   init: 3, max: 8, start: 'art',
    ability: 'Caught in a Raid: if her turn is finished, Discontent rises by 2; if the Master Plan advances instead, she gets 2 Trust.' },
  vagabond:  { name: 'Olga de Troyes',   role: 'Vagabond',  init: 4, max: 7, start: 'central',
    ability: 'Pays nothing for Guards when leaving her first District each round.' },
  artificer: { name: 'Sylvia Wu',        role: 'Artificer', init: 5, max: 8, start: 'science',
    ability: 'Gets 3 extra Trust in the Opening Phase in the Grand Citadel, Tower of L.A.W. or Control Nexus.' },
  physician: { name: 'Mustafa Azikiwe',  role: 'Physician', init: 9, max: 6, start: 'velvet',
    ability: 'Action (free): pull 1 unknown Citizen from a neighbouring District into his and identify it.' },
};
export const HIDS = Object.keys(HEROES);

export const SERVANTS = {
  lex: { name: 'Lex Hecate' }, judgementor: { name: 'Judgementor' }, phantasmer: { name: 'Phantasmer' },
};

export const CLASSES = { 1: 'Artist', 2: 'Scientist', 3: 'Merchant', 4: 'Industrialist', 5: 'Noble', T: 'Traitor' };

// Bonds the Great Machine gets in the Opening Phase by Stage of Discontent (0–5, 6 = Riot Stage).
export const BONDS_BY_STAGE = [6, 7, 8, 9, 10, 12, 12];

// Assault die: 2, 2, 3, 3, 4, shield. Escape die: running man or handcuffs.
export const ASSAULT = [2, 2, 3, 3, 4, 0];
// The rulebook doesn't print how many faces of the Escape die are handcuffs. We use 4 running / 2 handcuffs.
export const ESCAPE = ['run', 'run', 'run', 'run', 'cuffs', 'cuffs'];

// City Events (One-vs-Many). `now` = during this round only / at the end of this round only,
// `plan` = when the Master Plan advances at the end of the round.
export const EVENTS = {
  // ── City Event I ──
  concentration: { set: 1, name: 'Concentration of Force',
    now: 'Each Servant may spend its Action (2 Bonds) to let the Great Machine draw 1 Directive.',
    plan: 'all 3 Servants end the round in the same District.' },
  carpets: { set: 1, name: 'Flying Carpets',
    now: 'At the start of the Access Phase the Heroes may reposition 1 District for free.',
    plan: 'all 4 Major Districts are connected to each other (you can walk between them without entering a Minor District).' },
  joinus: { set: 1, name: 'Join Our Side!',
    now: 'At the end of the round, each undetained Hero in a Minor District may identify 1 Citizen there for free.',
    plan: 'a detained Hero was made to forfeit their Access card (No Access!).' },
  nonesafe: { set: 1, name: 'No One Is Safe',
    now: 'If at least 1 Raid failed this round, Discontent rises by 1 more at the end of the round.',
    plan: 'at least 1 Hero chose an Access card to a Major District.' },
  oppression: { set: 1, name: 'Oppression and Opposition',
    now: 'At the end of the round the Great Machine gets 1 Bond for each Servant in a Minor District.',
    plan: 'no Hero took a Special Action in a Major District.' },
  amnesty: { set: 1, name: 'Ostentatious Amnesty',
    now: 'A Hero in a Major District may, as their Action (1 Trust per Guard), return a random arrested Citizen to any District as identified.',
    plan: 'the Great Machine chooses to return 2 arrested Citizens (unidentified) to the City at the end of the round.' },
  emergency: { set: 1, name: 'Ready for Emergency',
    now: 'Breaking a Guard costs 1 Trust more (as if the die showed one more coin).',
    plan: 'there are no broken Guards, except in Districts with a Servant or a Riot token.' },
  security: { set: 1, name: 'Security Checks',
    now: 'Leaving the District you start in costs 1 extra Trust (Heroes) or 1 extra Bond (Guards).',
    plan: 'at least 1 Hero chose the Access card of the District they started the round in.' },
  stalkers: { set: 1, name: 'Stalkers vs. Sentinels',
    now: 'In Minor Districts with no broken Guards, breaking a Guard costs 1 Trust less.',
    plan: 'at least 1 Hero ends the round in a District with a Servant.' },
  judges: { set: 1, name: 'Win over the Judges',
    now: 'At the end of the round each Hero may get back 1 forfeited Access card by paying 1 Trust per Guard in their District.',
    plan: 'the Heroes don\'t discard 5 Trust between them at the end of the round.' },
  // ── City Event II ──
  bread: { set: 2, name: 'Bread and Circuses',
    now: 'Each time a Hero ends their movement in a District with a Servant, the Great Machine may pay 2 Bonds to lower Discontent by 1.',
    plan: 'Discontent is not higher than at the start of the round (always, once the Riot Stage is reached).' },
  maintenance: { set: 2, name: 'Citywide Maintenance',
    now: 'Repairing costs 1 Bond, and each Servant may Repair twice as one Action.',
    plan: 'at the start of the Closing Phase some District has no Guards, no Raid token and no Riot token.' },
  downbylaw: { set: 2, name: 'Down by Law',
    now: 'Incitement can only be done in Major Districts this round, not in Minor ones.',
    plan: 'there were no Raids and no Citizen was arrested.' },
  househouse: { set: 2, name: 'House-to-House Searches',
    now: 'A Hero who ends their movement in a District with a Servant forfeits the Access card they used.',
    plan: 'the Heroes don\'t reveal 1 active Citizen they had identified.' },
  liberty: { set: 2, name: 'Liberty of Trade',
    now: 'A Hero who ends their movement in a Minor District (undetained) gets 1 Trust.',
    plan: 'the Great Machine discards 2 Directives from its hand or 1 published Directive.' },
  openmind: { set: 2, name: 'Open Your Mind',
    now: 'At the end of the round, each Servant in a District with no Heroes may reveal 1 Citizen there.',
    plan: 'the Great Machine pays 2 Bonds more than the Stage of Discontent.' },
  order: { set: 2, name: 'Order vs. Disorder',
    now: 'Whenever a Hero identifies a Citizen, that Citizen is revealed.',
    plan: 'the Great Machine pays 1 Bond for each identified or revealed Citizen (not Traitors) in Districts with undetained Heroes.' },
  execution: { set: 2, name: 'Public Execution',
    now: 'A Hero in a Major District may, as their Action (1 Trust per Guard), cancel a published Directive.',
    plan: 'the Great Machine finished a detained Hero\'s turn (option B) this round.' },
  sneaking: { set: 2, name: 'Sneaking through Security',
    now: 'A Hero who ends their movement in a Major District (undetained) gets 2 Trust.',
    plan: 'some District has more Guards than Citizens (not counting revealed Traitors or broken Guards).' },
  trustbonds: { set: 2, name: 'Trust vs. Bonds',
    now: 'In the Opening Phase each Hero gets 1 extra Trust and the Great Machine 2 extra Bonds.',
    plan: 'the Great Machine has more Bonds than all Heroes\' Trust together.' },
  countdown: { set: 3, name: 'The Countdown',
    now: 'No more City Events are drawn. This card stays until the end of the game.',
    plan: 'always — every round from now on.' },
};

export const DIRECTIVES = {
  confiscate: { name: 'Confiscate', text: 'A Servant may spend its Action (2 Bonds) to make a Hero in its District discard 2 Trust.' },
  levy:       { name: 'Levy',       text: 'The Great Machine gets 3 extra Bonds in every Opening Phase.' },
  mechanize:  { name: 'Mechanize',  text: 'Moving a Servant costs 1 Bond per District instead of 2.' },
  optimize:   { name: 'Optimize',   text: 'Once per round, 1 Servant may take 2 Actions (paying 1 extra Bond for the second).' },
  pacify:     { name: 'Pacify',     text: 'Once per round, a Servant in a Minor District may spend its Action to lower Discontent by 1 (never to a lower Stage).' },
  provoke:    { name: 'Provoke',    text: 'When Discontent rises to Stage 2, 3, 4 or 5 in the Heroes Phase, the Great Machine may pay 3 Bonds to advance the Master Plan by 1.' },
  reinforce:  { name: 'Reinforce',  text: 'Every District counts 1 extra Guard when a Riot is resolved.' },
  resettle:   { name: 'Resettle',   text: 'Once per round the Great Machine may move 1 Citizen from any District to any other, for free.' },
  shadow:     { name: 'Shadow',     text: 'Servants count as Guards for the Trust Heroes pay to move and take Actions.' },
};

// Where the printed squares are on the tile pictures in img/board/ (pixels of that picture, x/y/w/h).
// Minor tiles are 1080×533 (built by tools/build-board.py); Major tiles are the rulebook's 536×277 pictures.
// Major Citizen squares are right-aligned, so Districts with fewer squares just use the rightmost ones.
export const TILE_GEOM = {
  minor: { w: 1080, h: 533, g: [0, 1, 2, 3, 4].map(k => [5, 108 + 67 * k, 70, 58]), c: [0, 1, 2, 3, 4, 5].map(k => [96 + 144 * k, 362, 136, 132]),
    window: [110, 40, 870, 300] },
  major: { w: 536, h: 277, g: [0, 1, 2, 3].map(k => [13, 23 + 37 * k, 27, 27]), c: (n) => Array.from({ length: n }, (_, i) => [450 - 70 * (n - 1 - i), 183, 68, 63]),
    window: [60, 40, 330, 170] },
};
