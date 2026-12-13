<div align="center">

<a href="https://tonidezman.github.io/glyphwalker/"><img src="docs/media/banner.png" alt="Glyphwalker: a Vim adventure" width="100%"></a>

**Learn Vim by playing it.** A keyboard-only pixel-art adventure where the ground is made of text,
<br>every fight is a real edit in a Vim emulator, and every keystroke counts.

[![CI](https://github.com/tonidezman/glyphwalker/actions/workflows/ci.yml/badge.svg)](https://github.com/tonidezman/glyphwalker/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-3b5dc9.svg)](LICENSE)
[![Play in your browser](https://img.shields.io/badge/play-in_your_browser-38b764.svg)](https://tonidezman.github.io/glyphwalker/)

<img src="docs/media/hero.gif" width="800" alt="From the title screen into the Wordwood: Blink leaps a river on its word-stones with 2w, hops down a staircase of stones with e and j, climbs the bank with 4k and walks into a Typo Beetle, then wins the fight with two clean edits, each a Perfect!">

### [Play Glyphwalker in your browser &rarr;](https://tonidezman.github.io/glyphwalker/)

Free, keyboard only, nothing to install. No account either: your progress is saved in your browser.

</div>

## Contents

[Quick start](#quick-start) · [Controls](#controls) · [What's inside](#whats-inside) · [Screenshots](#screenshots) ·
[Tips and FAQ](#tips-and-faq) · [Development](#development) · [Contributing](#contributing) ·
[Licence and credits](#licence-and-credits)

## Quick start

The quickest way to play is [the browser version](https://tonidezman.github.io/glyphwalker/). To run your own
copy, clone the repository and pick whichever of these you have:

```sh
git clone https://github.com/tonidezman/glyphwalker.git
cd glyphwalker
```

| You have | Run | Then open |
| --- | --- | --- |
| make and Node.js | `make` | <http://localhost:8080> |
| Docker | `docker compose up` | <http://localhost:8080> |
| Node.js without make (Windows, say) | `npm ci`, then `npm start` | <http://localhost:8080> |

- **make** installs the dependencies on the first run, builds the game and serves it; Ctrl+C stops it. It needs
  Node.js 22.12 or newer (20.19 is enough to build and play; the tests want 22.12). `nvm install` picks the version
  from `.nvmrc`.
- **Docker** needs no Node.js at all. Ctrl+C stops it, and `docker compose down` then removes the container (add
  `--rmi all` to remove the game's image too). `make docker` runs it in the background and waits until the game
  answers, and `make docker-down` stops it.
- Port 8080 taken? `make PORT=8081`, `GLYPHWALKER_PORT=8081 docker compose up` or `npm start -- --port 8081`.
- All three serve the same address, so they share one set of saves. `make help` lists everything else.

## Controls

Keyboard only, the Vim way. The game teaches each key when you find it, and `:help` lists every key you know so far.

| Where | Keys | What they do |
| --- | --- | --- |
| World | `h` `j` `k` `l` | Walk. Hold a key to keep walking, or give a count: `5j`. |
| | `w` `b` `e` · `0` `$` `gg` `G` · `f` `t` · `%` | Runes you find on the road: leap between word-stones, dash across the mire, seek a glyph, warp between brackets. Act II adds `{` `}`, marks, search and macros. |
| | `Enter` | Talk to people and open things (or just walk into them). |
| | `:help` · `:map` · `:reg` | Your grimoire · the world map (`:ls` lists the regions) · the dances you have recorded. |
| | `:w` · `:wq` or `ZZ` · `:q!` | Save · save and return to the title · leave without saving. The world also saves as you go. |
| Battles | real Vim | Make the buffer match the goal and finish in Normal mode. At or under par is a **Perfect!** |
| | `u` · `:hint` · `:e!` · `:q` | Undo · a hint · start the round over · flee. |
| Golf | `:hint` · `:e!` · `:n` · `:q` | A hint · try again · next hole · leave. |
| Lecterns | `Esc` · `u` · `:e!` | Step back · undo · put the room back as you found it. |
| Menus | `j` `k` · `Enter` · `q` or `Esc` | Choose · select · back. |

## What's inside

### An adventure in three acts

You are **Blink**, a cursor-knight in a land where the ground is made of text. Motions are runes found on the road,
and each one opens new ground. When you start, tell the game how well you know Vim: *New to Vim* begins with
`h` `j` `k` `l`, *I know the basics* with `w` `b` `e` `x` `0` `$` as well, and *Vim is my home* with every rune.

- **Act I, from Homerow Hamlet to Bracket Peaks**: through the Wordwood and the Mire of Lines you learn to walk, leap
  word-stones (`w` `b` `e`), dash (`0` `$` `gg` `G`), seek (`f` `t`) and warp between brackets (`%`), while the bugs
  teach `x` `r` `~` `i` `a` `o`, then operators, counts, the dot, text objects, yank and put. At the top waits King
  Klik, who thinks everyone should just use the mouse.
- **Act II, the Scriptorium**: five wings teach counts, the dot, search, macros and registers, up to The Archivist.
  New runes reach the world too: `{` `}` leap a stanza of stones, marks (`ma`, `'a`) blink you back, search (`/` `?`
  `n` `N` `*` `#`) finds a word, and the Waggle Dance (`q`, `@`) records your moves and plays them back.
- **Act III, the Undertext**: the raw text beneath the world, where the land itself is a buffer. Script rooms are
  blocks of stones that you edit at their lecterns with real Vim, and the edit becomes the terrain: capitals are walls,
  lower case is floor, a door reads `SHUT` or `OPEN`, and a line with "ember" in it burns. Five halls teach Visual and
  block selection, ranges (`:m`, `:t`), `:s`, `:g` and `:normal`, and the Core holds THE OVERWRITER.

<p align="center"><img src="docs/media/undertext.gif" width="800" alt="In the Undertext, Blink steps up to the Bolted Door's lectern and types :%s/SHUT/OPEN/, the door's stones turn from SHUT to OPEN, and he walks through"></p>

### Battles in a real Vim emulator

Bugs scramble text, and you mend it with real Vim before their attack lands: the corrupted buffer on one side, the
goal on the other, your key count against par. The engine was written for the game in TypeScript, and its tests check
it against what Vim really does.

- **Duels**: one repair against the clock. Solve it at or under par for a **Perfect!**, a critical hit.
- **Lessons**: your first meeting with each kind of bug is untimed, and a ghost shows you how first.
- **Hydras**: one fault on many lines. Repeat yourself with `.`, a macro or `:s`.
- **Ghost duels**: race a rival who types the best known solution.
- **Boss files**: wardens are whole files with several wounds, fought in phases.
- **Seals**: enemies that jam the keys you lean on.
- **Families**: Act II brings tallies, echoes, trawls through long files, macro trials and heists; Act III brings
  webs (Visual blocks), burrows (`:m`, `:t`), shifts (`:s`), globs (`:g`) and assembly lines (`:normal`), each under
  a key budget that only the family's own tool fits.
- **The Forge** generates endless extra rounds, each with a solution proved before it is dealt.

### More ways to play

From the title screen, outside the adventure:

- **Golf Dojo**: 144 holes in sixteen courses. Turn the buffer into the target in as few keystrokes as you can, for
  bronze, silver, gold or an ace. Eight Club Rules cards replay old holes under a rule (no `hjkl`, no Insert mode,
  one command line...), your best run waits as a ghost to race, and there is a Daily hole.
- **Battle Arena**: endless waves of bugs, for a high score.
- **Daily Kata**: three katas a day, the same for everyone, with a streak, a month calendar and a line to share.
- **Practice**: 120 Vim skills in nine belts, White to Black. A four-minute Review brings back what is due, Drills
  work one skill at a time, and experts can take a Placement trial to skip ahead.
- **Gauntlet**: three quires of fights, puzzles and rests on a single life, with a stationer, an anvil and a proctor.
  Every run comes from a code you can share, and there is a Gauntlet of the week.
- **Profile**: your lifetime record, the adventure region by region, your belts and 87 achievements.

<p align="center"><img src="docs/media/golf.gif" width="800" alt="The Golf Dojo: the Tag Team hole of the Text Objects course solved at par with citdone, Escape, j, dot, j, dot, up to the gold medal card"></p>

### Four difficulties

They change the rules, not just the numbers, and each adventure keeps the one it started with.

- **Easy**, no pressure: generous clocks that wait for your first key, every hint free, and a lost fight simply
  starts again.
- **Medium**, the intended way to play: fair clocks with a moment to read, hints shown as shapes before answers, and
  a lost fight wakes you at the last shrine.
- **Hard**, quick hands and few hints: fast clocks, a Perfect! judged against the best known solution, one hint per
  round that costs you, and bugs that are quicker and chase further.
- **Hardcore**, for the best and brightest: no hints and no `:e!`, every bell costs half a heart, wander past your
  key budget and the bug strikes, and falling in battle rewinds the region.

### Comfortable to play

Options on the title screen:

- **Text size**: 100%, 125% or 150%, with the screens laid out for each.
- **Calm mode**: no shake, flashes or blinking. Until you choose, it follows your system's reduced-motion setting.
- **Colours**: Standard, or Colour-blind, which uses blue and orange for red and green and puts a mark beside every
  colour that means something.
- **Key repeat**: Off, Slow, Normal or Fast, for how soon and how quickly a held key repeats.
- **Music** and **sound effects**, each with its own switch. Every note is synthesized live in your browser.
- **Save data**: export your progress to a file, bring it back in another browser, or erase it.

## Screenshots

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/media/title.png" alt="The title screen: the Glyphwalker logo and menu over Homerow Hamlet"><br><sub>The title screen</sub></td>
    <td align="center" width="33%"><img src="docs/media/world.png" alt="Homerow Hamlet: Blink on the road by the Glyph River, whose word-stones read so we go far and go hot on"><br><sub>Act I: the Glyph River's word-stones</sub></td>
    <td align="center" width="33%"><img src="docs/media/battle.png" alt="A battle with a Line Wraith: a hydra file of six locked gates beside its goal, three gates already open"><br><sub>A hydra, mended with the dot</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/media/boss.png" alt="King Klik's boss file, the Keyboard Charter, beside its goal, with its wounds marked"><br><sub>King Klik's boss file</sub></td>
    <td align="center"><img src="docs/media/golf-dojo.png" alt="The Golf Dojo: the Text Objects course, nine holes with their medals"><br><sub>The Golf Dojo</sub></td>
    <td align="center"><img src="docs/media/practice.png" alt="Practice: nine belts of Vim skills, the Blue belt's selection skills listed with their progress"><br><sub>Practice and its belts</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/media/lectern.png" alt="The Undertext: at the lectern of the Burning Rows, a room of glyphrow and ember lines, with :g/ember/d typed"><br><sub>The Undertext, at a lectern</sub></td>
    <td align="center"><img src="docs/media/profile.png" alt="The Profile: achievement badges by group, a gold badge selected"><br><sub>87 achievements</sub></td>
    <td align="center"><img src="docs/media/difficulty.png" alt="Choosing a difficulty: Easy, Medium, Hard and Hardcore"><br><sub>Four difficulties</sub></td>
  </tr>
</table>

## Tips and FAQ

**Stuck?** `:hint` helps, a little more each time you ask (Hard gives one per round, Hardcore none), and `:e!` puts a
round back as it was. In the world, `:help` lists every key you have learned and `:messages` repeats the last lesson.

**Keys don't reach the game.** Browser extensions that give every page Vim keys (Vimium and friends) usually swallow
`h` `j` `k` `l`, but they let keys through to editable fields, so Glyphwalker makes its whole page one. If keys still
go missing, click the page once, or switch the extension off for this site. The title screen says so too if it hears
nothing for a while.

**Ctrl-W closed my tab!** On Windows, Linux and ChromeOS the browser takes Ctrl-W before any page sees it, and Vim
hands reach for it all the time (it erases a word in Insert mode). While you are playing, Glyphwalker asks before the
tab closes, and your progress is saved either way. On a Mac, Ctrl-W reaches the game.

**Where are my saves, and how do I back them up?** In your browser's local storage, for the address you play at;
nothing is sent anywhere. Each address keeps its own saves: the browser version, your local copy at
`localhost:8080` and the dev server at `localhost:5173` know nothing of each other. **Options > Save data > Export
save** writes everything to a file, and **Import save** brings it back in any browser or on another computer.
Browsers can clear a site's storage (Safari does after seven days without a visit), so export a copy now and then.

**Which browsers?** Glyphwalker is written for current desktop browsers (Chrome, Edge, Firefox and Safari) and is
developed and tested in Chrome. It needs a real keyboard: on a phone or tablet it says so first, and you can still
play with a keyboard attached.

**Does my keyboard layout work?** Yes. The game reads the character each key types, not where the key sits, so
AZERTY, QWERTZ, Dvorak and Colemak behave as they do in Vim, and symbols typed with AltGr or Option (`[` `]` `{` `}`
`@` `\` `|`) work too.

**I have never used Vim.** Then this is for you. Choose *New to Vim* and Easy: you start with four keys, find the
rest one rune at a time, and every new kind of bug comes with an untimed lesson. Practice's Review and the Daily Kata
take a few minutes a day.

**Is it real Vim?** It is a Vim emulator written for the game (`src/vim/`), not Vim itself, but it aims to behave
exactly like Vim, and thousands of tests hold it to that. Found a difference? Please
[open an issue](https://github.com/tonidezman/glyphwalker/issues) with the keys you pressed: real Vim is the
reference.

**Does it collect anything?** No. There is no account, no analytics and no request to anyone but the site that
serves it: the game, its fonts and its code all come from there, and every sound is made in your browser.

## Development

Glyphwalker is a static site: strict TypeScript built with Vite, no runtime dependencies and no backend. Every
puzzle, golf hole, battle challenge and script room carries a solution that the tests replay through the Vim engine,
so a broken puzzle fails the build.

| make | npm | What it does |
| --- | --- | --- |
| `make dev` | `npm run dev` | Dev server with hot reload at <http://localhost:5173> |
| `make check` | `npm run check` | Type-check and run the 4,700+ tests (what CI runs) |
| `make test` | `npm test` | Just the tests |
| `make build` | `npm run build` | Type-check and build the static site into `dist/` |
| `make preview` | `npm run preview` | Serve the last build at <http://localhost:8080> |
| `make ui-check` | `npm run test:ui` | Layout checks in headless Chrome |

### Tools

Three scripts drive the game in headless Chrome through `playwright-core`, using your installed Google Chrome:

- [`tools/shot.mjs`](tools/shot.mjs) plays a list of steps (keys, waits, a line of JavaScript) and takes
  screenshots, so UI work can be checked without a human. With `make dev` running, this saves the title screen and
  the first step of a new adventure:
  `node tools/shot.mjs http://localhost:5173/ wait:800 shot:.shots/title.png key:Enter wait:600 shot:.shots/difficulty.png`
- [`tools/ui-check.mjs`](tools/ui-check.mjs) checks the screens that big text or a small window could break, at
  1280x720 and 1920x1080 and at every text size. `make ui-check` starts a dev server for it.
- [`tools/record-demo.mjs`](tools/record-demo.mjs) makes this README's media: the GIFs (scripted, human-paced runs
  with real key presses, recorded by Playwright and turned into GIFs by ffmpeg), the screenshots, the banner and
  `public/og-image.png`. Serve a build, then run it (it needs ffmpeg, and Playwright's recorder, which
  `npx playwright-core install ffmpeg` fetches once):

  ```sh
  npm run build && npx vite preview --port 4174 --strictPort   # in one terminal
  node tools/record-demo.mjs                                    # in another: everything, or name what to make
  ```

### Project layout

| Path | What lives there |
| --- | --- |
| `src/vim/` | The Vim emulator: pure TypeScript with no DOM, tested against Vim's behaviour |
| `src/world/` | Maps, movement, the world scene, script rooms and their lecterns, dialogue and grimoire text |
| `src/battle/` | Enemies, challenge banks, encounter types, boss files and the battle scene |
| `src/forge/` | Generated challenges: a corpus, fault operators and a prover that finds the shortest solution |
| `src/golf/` | Holes and courses, Club Rules, medals, bests and ghosts, and the Dojo |
| `src/learn/` | Mastery: the skill taxonomy, key-log parser, ledger, review scheduler and drills |
| `src/modes/` | Daily Kata, Practice, Gauntlet and Profile, their shared puzzle runner, and the frozen content pools |
| `src/achievements/` | Achievements derived from the game's stores, and the play clock |
| `src/rules/` | Difficulty rule sets, new-game setup and display settings |
| `src/gfx/` · `src/audio/` | Pixel art drawn as text, tiles and particles · synthesized music and sound (WebAudio) |
| `src/ui/` · `src/core/` | The title, options, save data, credits and editor view · the game loop, keys and saves |
| `tests/` | Vitest suites: the engine, every map and puzzle solution, saves and scenes |
| `tools/` | The headless-Chrome scripts above |
| `docs/media/` | The README's GIFs and screenshots |
| `public/` | Files served as they are, such as the social preview image |
| `Dockerfile` · `docker/` · `docker-compose.yml` | The nginx image and its configuration |
| `.github/` | The CI and Pages workflows, issue forms and the pull request template |

## Contributing

Bug reports, puzzle ideas and pull requests are all welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, the
tests, the code style and how to add golf holes, battles, maps and script rooms (each needs a verified solution and a
test). Report a bug or suggest a puzzle in the [issue tracker](https://github.com/tonidezman/glyphwalker/issues),
whose forms ask for what helps most, such as the exact keys you pressed. Changes are listed in
[CHANGELOG.md](CHANGELOG.md).

## Licence and credits

Glyphwalker is made by [Toni Dezman](https://github.com/tonidezman) and released under the [MIT Licence](LICENSE).
Copyright © 2026 Toni Dezman.

- **Fonts**: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38,
  [Pixelify Sans](https://github.com/eifetx/Pixelify-Sans) by Stefie Justprince and
  [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) by JetBrains, under the SIL Open Font License 1.1 and
  bundled from [Fontsource](https://fontsource.org/). Their licence texts are in
  [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Art and sound**: the pixel art is drawn as text in the source, and every note of music and every sound effect is
  synthesized in your browser. There is not a single image or audio file in the game.
- Built with [Vite](https://vite.dev/) and [TypeScript](https://www.typescriptlang.org/), tested with
  [Vitest](https://vitest.dev/).
