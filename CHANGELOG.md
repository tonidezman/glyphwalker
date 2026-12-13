# Changelog

All notable changes to Glyphwalker are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-13

The first public release: a keyboard-only browser game that teaches Vim, from `hjkl` to `:g` and `:normal`.
You are Blink, a cursor-knight in a land where the ground is made of text.

### The adventure

- **Act I**: a top-down world crossed with Vim motions. `hjkl` walks, `w` `b` `e` leap between rune-stones,
  `0` `$` `gg` `G` dash across mire, `f` `t` seek a single glyph and `%` warps between brackets. Motions are found in
  chests and open new areas, on the way to King Klik.
- **Act II, the Scriptorium**: five wings teach counts, the dot, search, macros and registers, and end at The
  Archivist. New world runes: `{` `}`, marks, search (`/` `?` `n` `N` `*` `#`) and the Waggle Dance (`q`, `@`).
- **Act III, the Undertext**: the raw text beneath the world, where script rooms are blocks of text edited at their
  lecterns with real Vim, and the edit becomes the terrain. Five halls teach Visual and block selection, ranges,
  `:s`, `:g` and `:normal`, each with its warden, and the Core holds the final boss, THE OVERWRITER.
- `:help` opens the grimoire, `:map` the world map, `:reg` your recorded dances; `:w`, `:wq` and `:q!` work as in Vim.

### Battles

- Bugs corrupt a buffer and you repair it with real Vim edits, in a Vim emulator written for the game, before their
  attack lands. Solving at or under par is a critical hit.
- Lessons, hydras (one fault on many lines), ghost duels, boss files and seals that jam the keys you lean on; Act
  II's tallies, echoes, trawls, macro trials and heists; Act III's webs, burrows, shifts, globs and assembly lines.
- THE OVERWRITER fights in four phases and ends in a race against its ghost.
- The Forge generates endless extra rounds, each with a solution proved before it is dealt.

### Modes

- **Golf Dojo**: 144 holes in sixteen courses of nine, eight Club Rules cards that replay old holes under a key rule,
  bests and a ghost of your best run per tee, and a Daily hole.
- **Battle Arena**: endless waves of bugs.
- **Daily Kata**: three katas a day, the same for everyone, with a streak, a weekly card, a month calendar and a
  share line.
- **Practice**: a skill tree in belts, a four-minute Review of what is due, Drills, a Placement trial and Speed katas.
- **Gauntlet**: three quires of fights, puzzles and rests on one life, a Gauntlet of the week, and shareable run codes.
- **Profile**: your lifetime record, the adventure by region, belts and 87 achievements.

### Options and accessibility

- Four difficulties (Easy, Medium, Hard, Hardcore) that change the rules, not just the numbers.
- Text size (100%, 125%, 150%), calm mode (no shake, flashes or blinking; follows the system's reduced-motion setting
  until chosen), key repeat speed, a colour-blind palette, and separate music and sound switches.
- Options > Save data: export your progress to a file, bring it back in another browser, or erase it.
- Options > Credits: who made the game, its licence, its fonts and where its source lives.
- On a phone, a tablet or a very small window, a card first says the game wants a keyboard (and lets you play anyway).
- On Windows, Linux and ChromeOS, where the browser takes Ctrl-W before the page sees it, the game asks before the tab
  closes mid-play.
- Synthesized music and sound effects (WebAudio); no audio files and no network requests.

### Running it

- Play online at <https://tonidezman.github.io/glyphwalker/>, deployed from `main` by GitHub Actions.
- `make` installs, builds and serves the game at <http://localhost:8080>; `make docker` (or `docker compose up`)
  does the same in Docker with no Node.js needed.
- Progress is saved in the browser (localStorage). There is no account and no backend.
- A tab left open while a new version goes up offers a reload when it next needs a file the old version had, instead
  of failing with an error.

### Under the hood

- TypeScript in strict mode, built with Vite, code-split so the title loads first and each mode loads on demand.
- Over 4,700 tests: the Vim engine, the maps (the adventure can be finished from a fresh start, with no softlocks),
  and every puzzle, hole, challenge and script room, whose solution is replayed through the engine.

[Unreleased]: https://github.com/tonidezman/glyphwalker/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/tonidezman/glyphwalker/releases/tag/v1.0.0
