# Kuluar

A ski race down a wild mountain without a piste, for browsers, phones and TVs. Rules for every agent that works here
(Claude, Codex and others); `CLAUDE.md` only points at this file, so change the rules here.

- What to build and why: `TASK.md` (in Ukrainian; the owner's assignment). It and `prototype.html`, the test bench of the
  ride, are only on the owner's computer, not in git.
- How to run it: `README.md`, and the same in Ukrainian in `README.uk.md`.
- Why things are the way they are: `docs/decisions.md`. Read it before changing anything it mentions, and add a short
  entry for every decision that is not obvious from the code.

## Rules of the house

- Code, comments, commits and `README.md` in English; `README.uk.md` says the same in Ukrainian, so change both together.
  The game's text is in Ukrainian and English, all of it in `src/ui/i18n.ts`. Talk to the owner in Ukrainian.
- `src/core/` never touches the browser: physics, mountains, rivals, the record of a ride. It must give the same
  mountain and the same ride everywhere from the same seed.
- Physics is a fixed step of 1/120 s with numbers tuned by hand. The control descents in `src/core/ski.test.ts` must keep
  passing; do not change a number without saying why in `docs/decisions.md` and writing down the new control numbers.
- No runtime dependencies and no game engines: TypeScript, Vite, plain WebGL.
- No third-party pictures, models, sounds or melodies, no requests to other servers. Fonts: a free licence, with
  Cyrillic, in the repository.
- TVs are slow and run an old WebView. The build target is Chrome 90: no newer CSS or JS without a fallback
  (`Array.at`, `:has`, container queries, `color-mix`, `dvh` alone...). An even 30 frames a second matter more than
  detail: about 40 thousand triangles, `mediump`, light worked out beforehand.
- Everything stored in the browser starts with `kuluar` (the origin is shared with other games).
- The whole game must be playable with arrows, OK (Enter) and Back (Esc) only, and fit every screen from 360×640 to
  1920×1080 without scrolling. No button may cover the skier.
- Nothing is told by colour alone. A fall is funny, without blood or injuries.
- No points for tricks, careers, shops, skills of the gear, online records, accounts, ads or tracking.
- `../smalta` and `../kryha` are the owner's earlier games. Read them and copy from them, never change them.

## Checks

- `npm test` and `npm run build` (includes the type check) before every commit.
- `npm run e2e` after a build, when screens, controls or drawing changed. Look at the screenshots in `.e2e/` too.
- `npm run rides` after any change to physics, mountains or rivals; compare with the tables in `docs/decisions.md`.
- Say plainly what was not checked. Nobody but the owner can judge the feel of a turn, the sound by ear, or the speed on
  a TV.

## Git

- Work goes straight to `main`; every push publishes the site and builds the APK. Do not push with failing checks.
