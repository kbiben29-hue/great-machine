# The Great Machine

**Play:** https://kbiben29-hue.github.io/great-machine/

A learn-to-play app for **City of the Great Machine** (German Tikhomirov / CrowD Games). It's an unofficial fan project.
**New here? Tap “Your first game · step by step”.** It's a guided game: a floating guide box (tap “hide” to tuck it
into a pill) says what to tap at every step and why, and the move glows on the board. The shuffle and dice are fixed,
so it always plays out the same way: 52 steps over 7 rounds, ending in a Revolution. Along the way it covers rousing the
Square, identifying Citizens, breaking Guards, a Raid, the Escape die, cancelling a Directive and three Riots.
☰ → “Play on my own” leaves the guide at any point and carries on with normal hints.

You lead three Heroes against the Great Machine, which the computer plays using the standard One-vs-Many rules. The board is built from the real District art. In tutorial mode, a coach explains each Phase the first time it comes up, and a 💡 Hint button suggests a move and explains why.

- **All 6 Heroes** with their abilities (Veteran, Fowler, Actress, Vagabond, Artificer, Physician). You pick 3.
- **All 20 City Events plus The Countdown**, dealt the rulebook's way: 6 from City Event I, then 6 from II, then The Countdown.
- **All 9 Directives**: Confiscate, Levy, Mechanize, Optimize, Pacify, Provoke, Reinforce, Resettle and Shadow.
- **Every Phase:** Opening (Trust and Bonds, sharing Trust), Access (secret cards), Great Machine (Guards, Servants, Raids,
  Repairs, Arrests, Directives), Heroes (movement with the Escape die, detainment, every Standard and Special Action, Riots)
  and Closing (failed Raids, end-of-round effects, the Master Plan check).
- **The City:** Normal Preset 1. Repositioning Districts follows the full rules: a free side, at least 2 connections, and the Two Route Principle.
- **A fair Great Machine.** The AI never looks at your chosen Access cards or at Citizens you identified. It guesses
  where you'll go from the board, as a real player would (`js/ai.js`, `predict`).
- **Your choices are a hand of cards** (like King's Crown): Access cards, Action cards with the game's art and Trust cost,
  Directives, Citizens and Heroes. Tap a card to lift it, tap it again to play it. The hint lifts the suggested one.
- **↶ Undo** (next to every question, and in ☰) takes back your last choice, as many times as you like, even after a
  reload. The game is seeded, so undoing replays everything else exactly, with the same dice and the same Machine.
- Where the Machine acted this round gets a dashed red outline; tap the District to see what it did there. Access
  cards say what the trip costs and warn you when you'd have to roll the Escape die or when a Servant is waiting.
- **💬 Ask Gemini** (next to every question, in ☰ and on the title screen): ask about a rule or what to do next. Gemini
  gets our rules summary, every Hero, City Event and Directive, and (if you tick the box) the current position as
  the Heroes see it. It needs a free key from aistudio.google.com/apikey, kept only in this browser and sent only to
  Google. A key saved in Deck Checkup on the same device is picked up automatically. `js/gemini.js`, `js/ask.js`.
- Tap any District for its details, a Hero for their cards, and the event ribbon for the City Event and Directives.
  ☰ opens the Rules and the full Log. Games save after every choice, so you can resume later.

- **Solo & Co-op mode** with the Servant Movement deck, its City Events and Directives, six difficulty levels and the
  four Mission sets. The hints plan all three Heroes' moves together and tell you the odds of meeting a Servant.

What's planned next is in [TODO.md](TODO.md). Only Normal Preset 1 is included so far.

## Pictures and rules

The rules text in the app is our own summary of the official Game Rules and Reference Guide, which Tabletopia hosts.
All the pictures come from those PDFs. Art © CrowD Games.

- `tools/build-board.py` makes the District tiles in `img/board/` (PNG, since an iPhone showed the WebP and CSS-background versions blank). The 4 Major tiles are the rulebook's own pictures.
  The rulebook only has one clean Minor tile (Science), so its frame is used as a template for the other four. Each gets
  its own art: the Art and Commerce illustrations from the Reference Guide, and the Industrial and Velvet art from the
  setup photo (Velvet is a little blurry where a miniature had to be patched out). The Citizen token back and the green table come from there too.
- `tools/extract-art.py` cuts out the Hero and Servant portraits, Citizen tokens, Directive icons, dice and the Progress Board.
- Pieces sit on the printed squares: yellow Guards in the Guard squares, Citizen tokens in the Citizen squares. The square
  positions are `TILE_GEOM` in `js/data.js`.

The Escape die has 4 running men and 2 handcuffs, checked on the real die (`ESCAPE` in `js/data.js`).

## Running it

There's no build step: plain HTML and ES modules.

```bash
npm start        # python3 -m http.server 8000, then open http://localhost:8000
npm test         # guided game, solo games, solo hints, and 300 Hero-bot vs Great Machine games; checks no Citizen, Guard, card or Directive goes missing
```

Every push to `main` runs the test and publishes to GitHub Pages (`.github/workflows/pages.yml`).
To set it up once, go to Settings → Pages → Source: **GitHub Actions**.
Run `python3 tools/bump-version.py` before each push so phones don't keep old cached files.
