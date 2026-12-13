# Contributing to Glyphwalker

Thanks for helping! Glyphwalker is a keyboard-only browser game that teaches Vim. It is a static site with no
backend, written in strict TypeScript, and every puzzle in it is proven by its tests. This guide covers running the
game, testing it, adding content and the code style.

Bugs and ideas go in [the issue tracker](https://github.com/tonidezman/glyphwalker/issues); the forms there ask
for what helps most (for a bug, the exact keys you pressed).

## Setup

You need:

- **Node.js 22.12 or newer** (any current LTS). `.nvmrc` names 22, so `nvm install` (or `nvm use`) picks it up.
  Node 20.19+ is enough to build and play, but not to run the tests.
- **GNU make**: the 3.81 that ships with macOS is fine. Without make, every target has an npm equivalent (below).
- Optional: **Docker**, to run the production image, and **Google Chrome**, for the screenshot and layout tools.

```sh
git clone https://github.com/tonidezman/glyphwalker.git
cd glyphwalker
make dev    # installs dependencies on the first run, then serves http://localhost:5173 with hot reload
```

## Commands

`make help` lists them all. The Node.js targets install dependencies first (`npm ci`) when they are missing or the
lockfile has changed.

| make | npm | What it does |
| --- | --- | --- |
| `make` | `npm start` | Build and serve the production build at <http://localhost:8080> |
| `make dev` | `npm run dev` | Vite dev server with hot reload at <http://localhost:5173> |
| `make build` | `npm run build` | Type-check, then build the static site into `dist/` |
| `make preview` | `npm run preview` | Serve the last build at <http://localhost:8080> |
| `make test` | `npm test` | Run the test suite (over 4,700 tests, a few seconds) |
| `make check` | `npm run check` | Type-check and run the tests: what CI runs |
| `make ui-check` | `npm run test:ui` | Layout checks in headless Chrome (see [below](#seeing-it-shotmjs-and-ui-checkmjs)) |
| `make docker` | `docker compose up` | Build the image and serve it at <http://localhost:8080> |
| `make docker-down` | `docker compose down` | Stop the container |
| `make clean` | | Remove `dist/` (`make distclean` also removes `node_modules/`) |

`make PORT=8081` serves on another port and `make HOST=0.0.0.0` opens the game to other devices on your network.

Saves live in the browser's localStorage, which is kept per origin: the dev server (port 5173) and the production
build (port 8080, for `make`, `make preview` and Docker alike) each have their own saves.

## Tests

```sh
make test                          # everything
npx vitest run tests/golf.test.ts  # one file
npx vitest run -t "Home Row"       # tests whose name matches
npx vitest                         # watch mode
```

The Vim emulator in `src/vim/` is pure TypeScript with no DOM, and `tests/vim/` checks it against Vim's behaviour.
When the emulator and real Vim disagree, real Vim is right: add a test that types the keys and expects what Vim does.

## Adding content

**The rule: every puzzle, golf hole, battle challenge, script room and map carries a verified solution, and a test
replays it through the real Vim engine.** A wrong solution fails `npm test`. That is what keeps 144 holes, the
battle banks and the generated challenges honest, so a pull request that adds content without its solution and
test cannot be merged.

Key sequences are written in Vim notation and counted in keystrokes: `wwireally <Esc>`, `:s/a/b/g<CR>`, `<C-v>`.

### Golf holes

Courses live in `src/golf/courses/`, nine holes each, listed in `src/golf/holes.ts`. A hole has a unique `id`, a
`name` and `blurb`, the `start` and `target` text, a `hint`, and three routes:

- `solution`, the par: what a strong Vim user would naturally type. Par is its length.
- `naive`, a straightforward beginner's route (the silver line sits halfway between it and par).
- `best`, optional: a strictly shorter known route. Only holes that store one award an ace.

`tests/golf.test.ts` replays every route and expects the target text, Normal mode at the end, no bells, and the
hole finished exactly on the last key (not earlier).

### Battle challenges

The hand-written banks are `EDITS` in `src/battle/challenges.ts`, grouped by tier. Each entry has a stable `id`, the
`skills` its teaching solution drills, the prompt, the start and target text, the `solution`, and optionally a
shorter `best` (Hard and Hardcore judge criticals against it). `tests/content.test.ts` replays every solution and
best. Hydras and boss files live in `src/battle/encounters/` (`tests/battle-content.test.ts`), Act II's and Act
III's families in `src/battle/encounters/act2/` and `act3/` (`tests/battle-act2.test.ts`, `tests/battle-act3.test.ts`).

### The Forge

Generated challenges come from `src/forge/`: a corpus of texts, fault operators that corrupt them, and a prover
(`src/forge/prove.ts`) that finds the shortest solution before a challenge is dealt. New operators or sheets need
tests in `tests/forge*.test.ts` showing that what they generate is solvable within its par.

### Maps and script rooms

Maps are ASCII grids in `src/world/maps.ts` (Act I), `maps-act2.ts` and `maps-act3.ts`; the terrain legend is at the
top of `maps.ts`, and every other character is a marker defined in the map's `marks`. The world tests explore every
map with the runes the player would have: links resolve, the adventure can be finished from a fresh start, every
motion rune is needed, secrets are gated by a rune, and there are no softlocks (`tests/world*.test.ts`).

The Undertext's script rooms (`src/world/script.ts`) are text that becomes terrain. Each carries a scripted solution
that `tests/world-act3.test.ts` plays through the engine, along with checks that a room lies open only when the way
through it does.

### Daily Kata and Gauntlet pools

`src/modes/pools/daily-v*.json` and `run-v*.json` are frozen: the same day, or the same Gauntlet run code, must deal
the same puzzles forever. Never edit an existing pool. To add content, add a new version (`DAILY_POOLS` in
`src/modes/daily/kata.ts`, `CURRENT_POOL` in `src/modes/gauntlet/code.ts`), bake it with

```sh
VITE_WRITE_POOLS=1 npx vitest run tests/modes-pools.test.ts
```

and pin the fingerprint it prints in `src/modes/pools/prints.ts`. `tests/modes-frozen.test.ts` then checks that
every pool deals exactly what was pinned, even with the forge and the banks taken away.

### Saves

Everything the game keeps is in localStorage under keys that start with `glyphwalker.`, most of them versioned
(`glyphwalker.save.v2`). Never break an old save: change the shape under a new version and migrate the old one.
Options > Save data exports and imports all of it, which makes a handy fixture when you need a particular state.

## Seeing it: shot.mjs and ui-check.mjs

Both drive the game in headless Chrome through `playwright-core`, which uses your installed Google Chrome (no
browser download). Every run starts with an empty profile, and both exit with code 1 if the page logs an error.

**`tools/shot.mjs`** plays a list of steps and takes screenshots, so UI work can be checked without a human:

```sh
make dev   # in one terminal
# the title, then New Adventure's first step with Hard chosen, and the text on screen
node tools/shot.mjs http://localhost:5173/ wait:800 shot:.shots/title.png key:Enter wait:600 type:l wait:300 shot:.shots/hard.png text
```

Steps include `wait:<ms>`, `key:<Name>`, `type:<text>`, `shot:<file.png>`, `text` (print the UI's text),
`eval:<js>` (`window.app` is the game) and `size:<w>x<h>`; the header of the file lists them all.

**`tools/ui-check.mjs`** checks the screens that big text or a small window can break (the title, battles, the world
in every act, the endings and the mode screens) at 1280x720 and 1920x1080, each at 100%, 125% and 150% text, and
saves screenshots to `.shots/ui-*.png`. Run `make ui-check`, which starts a dev server of its own, or
`npm run test:ui` while `make dev` is running.

## Code style

There is no formatter or linter to satisfy; `make check` is the gate. Match the code around you:

- TypeScript in strict mode, ES modules, no `any`.
- Two-space indentation, single quotes, semicolons, trailing commas in multi-line lists, LF line endings
  (`.editorconfig` sets the basics). Lines may run long (about 140 columns) when that reads better than wrapping.
- Doc comments on exported things, and comments that explain why rather than what.
- `src/vim/` stays free of the DOM, so the engine runs and is tested in plain Node.
- Keyboard only: everything must be reachable without a mouse.
- Respect the options: calm mode (no shake, flashes or blinking), the colour-blind palette (colour is never the only
  signal; anything coloured with meaning also carries a mark) and every text size (`make ui-check`).
- No runtime dependencies and no network requests. Fonts are bundled at build time (the `@fontsource` packages are
  devDependencies) and all sound is synthesized with WebAudio. If you add third-party material, credit it in
  `THIRD_PARTY_NOTICES.md`.
- Player-facing text uses British spelling (colour, licence).

## Pull requests

- Keep each pull request to one change, and say what it does and why.
- `make check` must pass. CI runs the type-check, tests and build on Node 22 and 24, and builds and smoke-tests the
  Docker image.
- Add tests for new behaviour, and a verified solution for new content (see above).
- Attach screenshots for visual changes.
- Add a line under "Unreleased" in `CHANGELOG.md` for anything a player would notice.

## Releasing

For maintainers:

1. Set the version: `npm version 1.1.0 --no-git-tag-version` updates `package.json` and `package-lock.json`.
2. Move the "Unreleased" entries in `CHANGELOG.md` under the new version and date, and update the links at the bottom.
3. Merge to `main`. The Pages workflow tests, builds and deploys <https://tonidezman.github.io/glyphwalker/>.
4. Tag the release (`v1.1.0`) and publish a GitHub release with its changelog section.

Pages needs a one-time setup: **Settings > Pages > Build and deployment > Source: GitHub Actions**.
