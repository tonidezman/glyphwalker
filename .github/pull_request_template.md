## What and why

<!-- What does this change, and why? Link the issue it closes, e.g. "Closes #12". -->

## Checklist

- [ ] `make check` passes (typecheck and the full test suite)
- [ ] New or changed content (puzzle, golf hole, battle challenge, script room, map) carries a verified solution and a test that replays it
- [ ] Frozen pools (`src/modes/pools/*-v*.json`) are untouched; new Daily or Gauntlet content goes into a new pool version
- [ ] Old saves still load: new or changed `localStorage` data is versioned, with a migration
- [ ] Screens I touched still fit at every text size: `make ui-check` passes, or screenshots are below
- [ ] `CHANGELOG.md` has a line under "Unreleased" for anything a player would notice

## Screenshots

<!-- For visual changes, before and after. `node tools/shot.mjs` takes them headlessly (see CONTRIBUTING.md). -->
