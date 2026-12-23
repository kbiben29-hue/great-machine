# To-do list

Say "do the next one" and take the first open item. Cross items off (`[x]`, with a one-line result) when they're live.
Do one feature per go; group items only when they touch the same code.

## Next up
- [x] **Solo hints that win.** Following the 💡 hints won only 1 in 10 Novice games. Now about 2 in 3
  (Normal about half, Insane about a quarter). `js/solohint.js`, checked by `test/hints.mjs`.
- [ ] **Mission hints for sets III and IV.** Following the hints wins about 45% with sets I and II but only about 15% with
  "Bugs in the Gears" and "Resist the Inevitable". Plan the three Heroes together for Unauthorized Access, Falsification,
  Guard Control, Tweak, Disclosure and Rise (`planAccess` in `js/solohint.js`; today it only borrows `msAccess`).
- [ ] **Guided first Solo game.** A step-by-step Solo game like "Your first game", with a fixed seed (`js/guide.js`).
- [ ] **One-vs-Many hints.** They win about 48%. Give them the same all-three-Heroes planning. The guided game
  follows these hints, so its step texts need re-checking afterwards.

## Bigger features
- [ ] **More City layouts.** Only Normal Preset 1 is in. Add the other Reference Guide layouts and a picker on the setup screen.
- [ ] **Play as the Great Machine.** You run the Servants, Guards, Raids and Directives; the computer plays the Heroes.
- [ ] **End-of-game review.** What moved the Master Plan and Discontent each round, and which choice mattered most.
- [ ] **Home Screen icon and offline play.** There's no app icon yet, and the game needs a connection to load.

## Needs photos from Kris
- [ ] **Velvet District tile** (straight down, no miniatures on it). The art in the app is blurry.
- [ ] **Velvet District token.** The app shows a plain placeholder with the word VELVET.
