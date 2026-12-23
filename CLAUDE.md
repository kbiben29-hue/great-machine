# CLAUDE.md

The Great Machine is a learn-to-play app for City of the Great Machine (base game, One-vs-Many rules, computer plays the Great Machine).
It's plain HTML with ES modules: no build step and no dependencies. It's a sibling of king-crown and follows the same patterns.

- `js/data.js` holds Districts (`gs` guard squares, `cs` Citizen squares, `setup`), `PRESETS` (tiles are 2×1 units,
  `v` = vertical; Districts connect when tiles share part of an edge), HEROES, EVENTS (`now`/`plan` text), DIRECTIVES and dice.
- `js/engine.js` is the `Game` class. The whole game is one async script (`run()` → `opening/access/gm/heroesPhase/closing`).
  Hero decisions go through `this.ask({kind, hero, text, options})`. Option ids: `d:<district>`, `c:<token id>`, `h:<hero>`,
  `dir:<directive>`, `n:<number>`, `pos:x:y:v`, `split:a,b,c`, `done`/`end`. `score` on an option is a hint for bots.
  Winning throws `GameOver` from `advance()`/`checkRiots()`. Discontent is `s.disc` 0–18 (18 = Riot Stage), and `stage()` returns 0–5 or 6.
  City state per District: `s.D[d] = {g, b, cits:[token id|null]}` (g = working Guards, b = broken).
- `js/ai.js`: `gmPhase` and the other `gm*` functions play the Great Machine. They must only read public info: `t.rev` tokens'
  classes, the `ident` flag (not who it is), positions, Trust, and `s.gmSeen` (Access cards the Machine saw forfeited).
  Never `h.choice`, `h.hand` or an unrevealed `t.k`. `predict()` guesses Hero destinations. `suggest()`/`heroBot()` are the
  Revolutionary side (tutorial hints and tests); those may use what the Heroes know.
- `js/ui.js` renders from state. Status bar, event ribbon, `#city` (absolute tiles sized by `--u`), hero strip, and `#panel`
  (recent log, prompt, and the choices as a fanned hand of cards via `handHTML`; wherever the game prints a card the hand uses its scan via
  `realCard()` — Access, Directive, Hero, Servant, Mission and City Event cards, Major District Special Actions = that District's Access card;
  landscape cards lie sideways, or flat in a `.hand.wide`; `revealEvent()` turns the City Event over big each round; Access, Action (`actionCard`, art from
  `ACTION_ART`/`ACTION_TILE`), District, Directive, Hero and Citizen cards; tap lifts (`ui.raised`), tap again plays.
  Trust amounts are coins; Skip/Done stay small buttons). `targets()` maps the prompt onto the board
  (tiles, Citizen squares, ghost outlines for repositioning, hero chips). `set()` only rewrites a container if its HTML changed.
  Answers are recorded in `localStorage` `gm:save` and replayed with the same seed to resume. Undo = `start()` again with
  one answer fewer. `s.gmMarks` lists the Districts the Machine touched this round (`mark()` in the engine).
- `js/guide.js` is the guided first game: `FIRST_GAME` (fixed seed 308), `INTRO` pages, `STEPS[n]` (text for the n-th
  question the game asks, plus `before` pages), and `OUTRO`. The move at each step is `suggest()`, so any change to the
  engine, the AI or the hints can change the game. `test/guide.mjs` (part of `npm test`) fails if it no longer plays out
  as 52 steps ending in a round-7 win. If that happens, re-check the transcript and rewrite the step texts.
- `#coach` floats over the board (`renderCoach`): guide pages/steps, first-time notes, hint reasons; “hide” → pill;
  `placeCoach` moves it to the top when it would cover the glowing target; `look` pages glow a part of the screen.
- `js/gemini.js` (streaming Gemini call, model fallback, same as arkham-deck-helper) and `js/ask.js` (`systemPrompt()` built
  from our rules/data, `describeGame()` = the Heroes' view only, never unrevealed info the Heroes don't have; `md()`).
  The key is `localStorage['gm:geminiKey']`, falling back to Deck Checkup's `deckcheckup.geminiKey` (same github.io origin).
- `js/coach.js` (coach notes) and `js/rules.js` (rules page) are our own words.
- Art comes from the official rulebook PDFs via `tools/extract-art.py`. Keep content below the iPhone safe area (`--st`).
- Every file is loaded with `?v=N`, and so are the card pictures in `js/ui.js` (phones cache images by URL, so replaced
  pictures with the same name otherwise keep showing the old ones). Run `python3 tools/bump-version.py` before each push.
- `npm test` runs 300 bot games and checks that Citizens (30), Guards (18), Access cards (9 per Hero) and Directives (9) are all accounted for.
  `SMART=1 node test/sim.mjs 300` makes the Heroes follow the tutorial hints, to check how well the hints play.
- Solo & Co-op mode: `new Game({ mode: 'solo', level })` (`this.solo`). `js/solo.js` holds the S&C data (LEVELS, Movement deck
  `MOVES`, Servant `PRIORITY`, `SOLO_EVENTS` with `prot`/`bt`/`safe`/`sup`, `SOLO_DIRECTIVES` with `s_` ids) and runs the Machine:
  `soloGM` (draw a card per Servant, move, first available Action), `soloDetain`, `soloClosing` (Protocol → Breakthrough → Plan).
  No Bonds; `s.prog` is the Progress marker (0 = Zero, steps Riot,5,4,3,2,1). Special Guards: `D.s` of `D.g` are special, `s.sgRes` in reserve.
  Heroes carry an `emblem` for Tracking cards. Identifying reveals at once. `test/solo.mjs` plays every difficulty.
- Real card photos: `img/access/<hero>-<district>.jpg` and `img/move/` are Kris's clean scans of the mini cards (rebuild with
  `python3 tools/build-cards.py <unzipped scans folder>`), `img/event/<event id>.jpg`, `img/dirc/<directive id>.jpg`,
  `img/servant/`, `img/herocard/`, `img/move/` (Servant Movement cards), `img/emblem/`.
  Event, Directive and Mission cards were upscaled 2x with Real-ESRGAN (`tools/upscale-cards.py`); tokens, portraits, coins and dice 3–4x and
  Hero/Servant cards 3x with `tools/upscale-tokens.py` (on the cards only the art: the text boxes keep the original print, which the AI garbles).
- Callouts (`callout()` in ui.js, fed by `io.log`): hero/good/bad/event/gm log lines pop over the board with a picture and the named District glows.
- Solo Missions: `opts.missions` = set 1–4. `js/missions.js` holds MISSIONS/MISSION_SETS and hooks the engine calls (`msRoundStart`,
  `msMoved`, `msEndMove`, `msInteract` after movement, `msEndTurn`, `msActions`/`msDoAction`, `msRiotBreak`, `msClosing` at Closing Step 4).
  State is `s.ms` (`live`, `done`, `ht` = Hero token per Hero, plus per-Mission fields); `s.riotCards` = Riot tokens (a Riot needs one).
  Interaction option ids start with `i:`. Token pictures are in `img/mtok/`, Mission cards in `img/mission/`.
- `TODO.md` is the to-do list: "do the next one" means its first open item. Cross it off when done.
- `js/solohint.js` gives the Solo hints (`suggest()` in ai.js hands over when `g.solo`). `planAccess` scores every combination of the
  three destinations (Servant odds from the cards left in the Movement deck, Security Protocol, Breakthrough, Master Plan, Riots);
  `scoreActions` ranks Actions; weights are in `K`. `test/hints.mjs` fails if the hints stop winning or react to hidden information.
