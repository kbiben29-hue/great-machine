// One-page rules overview, in our own words (from the official Game Rules).
export const RULES = `
<h3>Goal</h3>
<p><b>Heroes:</b> start 3 successful Riots, each in a different District. Pushing Discontent to the red circle at the end of its track counts as one Riot.
<b>Great Machine:</b> move the Master Plan dial up to XII.</p>
<h3>1 · Opening Phase</h3>
<ul><li>Reveal a City Event. Its top half changes this round's rules. Its bottom half says when the Master Plan advances at the end of the round.</li>
<li>Each Citizen gives 1 Trust to the Hero(es) in its District. A revealed active Citizen gives 2, a revealed Traitor gives 0. Heroes can't go over their Trust limit.</li>
<li>The Great Machine gets Bonds: 6 at Stage 0, plus 1 per Stage, up to 12.</li></ul>
<h3>2 · Access Phase</h3>
<p>Each Hero secretly picks one Access card for their destination. Staying put is allowed, but you still need that District's card. Cards come back to your hand after use, unless they're forfeited.</p>
<h3>3 · Great Machine Phase</h3>
<ul><li>Moving a Guard costs 1 Bond per District it leaves. Moving a Servant costs 2.</li>
<li>Each Servant may then take 1 Action in its District for 2 Bonds: <b>Raid</b>, <b>Repair</b> a broken Guard, <b>Arrest</b> a revealed active Citizen, or the District's Special Action. The Grand Citadel draws a Directive, the Tower of L.A.W. publishes one, the Control Nexus repositions a District, and the Central Square collects free Bonds (Citizens − Guards).</li></ul>
<h3>4 · Heroes Phase (lowest Initiative first)</h3>
<ul><li><b>Move:</b> pay 1 Trust per working Guard in every District you leave. If you can't pay, discard all your Trust and roll the Escape die: the running man means you get through, handcuffs mean you're detained.</li>
<li>If you end in a District with a Raid token, you're <b>detained</b>. The Machine either advances the Master Plan by 1, or ends your turn and takes your Trust or the card you used.</li>
<li><b>One Action</b> (costs "1 Trust per Guard" are free where there are no working Guards):
 <ul><li><b>Incitement</b> (Minor Districts): Discontent +1.</li>
 <li><b>Identify Citizens:</b> peek at Citizens here, 1 Trust per Guard each.</li>
 <li><b>Move Citizens:</b> 1 Trust per District each Citizen leaves.</li>
 <li><b>Attack a Guard:</b> pay Trust and roll the Assault die (2, 2, 3, 3, 4 or shield). Paying at least the roll breaks the Guard.</li>
 <li><b>Gain Trust:</b> +1.</li>
 <li><b>Start a Riot:</b> pay 1 Trust per Guard for each Citizen you haven't identified, then reveal everyone. It succeeds if active Citizens outnumber Guards + Traitors. A failed Riot advances the Master Plan.</li>
 <li><b>Special Actions:</b> Central Square: Discontent + (Citizens − Guards). Control Nexus: reposition a District, or give any Hero 3 free Trust. Tower of L.A.W.: cancel a published Directive, or return a forfeited Access card. Grand Citadel: discard a Directive from the Machine's hand, or free an arrested Citizen.</li></ul></li></ul>
<h3>5 · Closing Phase</h3>
<p>Each failed Raid raises Discontent by 1. Then the City Event's end-of-round effect happens, and its Master Plan condition is checked. From round 13, <i>The Countdown</i> advances the Plan every round.</p>
<h3>Discontent & Citizens</h3>
<p>Every 3 slots is a Stage. At Stage N, Citizens numbered ≤ N (1 Artists, 2 Scientists, 3 Merchants, 4 Industrialists, 5 Nobles) are <b>active</b>. Traitors never are.</p>
<h3>About this app</h3>
<p>This is an unofficial fan-made learning tool. The rules text is our own summary. The pictures come from the official rulebook (© CrowD Games). The rulebook doesn't say how many faces of the Escape die show handcuffs, so this app uses 2 of 6.</p>`;
