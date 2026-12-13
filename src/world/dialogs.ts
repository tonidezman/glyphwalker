/**
 * What the land's people say: each teacher's lesson (and the page it gives), what they say on later visits, and
 * the bugs that wait on a lesson. Only the world reads these, so they load with it, not with the title.
 */

export interface Dialog {
  lines: string[];
  /** Scroll taught at the end of the first conversation. */
  gives?: string;
  /** Said on later visits (`.` then replays the full lesson). */
  again: string[];
  /** A nudge shown right after the first conversation, to try the lesson at once. */
  tip?: string;
  /**
   * The counted walk `tip` asks for (`3l`). Said where that walk would bump into something (the Elder stands just
   * east of where the adventure starts, so a bare `3l` after talking to him walks straight back into him), the
   * tip first sends the hero a step aside: see `tipFrom`.
   */
  walk?: { key: 'h' | 'j' | 'k' | 'l'; count: number };
  /**
   * The lesson ends by sending the hero to a chest for `rune`. A hero who already holds it (a Vim-savvy start kit)
   * hears `line` instead, the last line of the lesson: see `lessonLines`.
   */
  held?: { rune: string; line: string };
}

/** A dialog's full lesson as said to this hero: no errand for a rune he already holds (`holds`). */
export function lessonLines(d: Dialog, holds: (rune: string) => boolean): string[] {
  return d.held && holds(d.held.rune) ? [...d.lines.slice(0, -1), d.held.line] : d.lines;
}

/**
 * A dialog's tip as it should be said from where the hero stands. `clear(aside)` says whether the tip's walk is
 * open after the single step `aside` ('' for none). Undefined when the dialog has no tip.
 */
export function tipFrom(d: Dialog, clear: (aside: '' | 'j' | 'k') => boolean): string | undefined {
  const w = d.walk;
  if (!d.tip || !w || clear('')) return d.tip;
  const walk = `type \`${w.count}\` then \`${w.key}\``;
  if (clear('j')) return `Try a count now: step down with \`j\`, then ${walk}.`;
  if (clear('k')) return `Try a count now: step up with \`k\`, then ${walk}.`;
  return `Try a count where the way is clear: ${walk}.`;
}

export const DIALOGS: Record<string, Dialog> = {
  elder: {
    lines: [
      'Blink! You are awake at last. The Buffer is in trouble: *King Klik* and his bugs are corrupting every line in the land.',
      'He wants everyone to point and click. We walk the old way, by the *home row*.',
      '`h` west, `j` south, `k` north, `l` east. Forget the arrow keys. They are a long way from home.',
      'Put a number first and the step repeats: `3l` walks three tiles east in one go. `9l` would carry you to the end of a long row.',
      "There is a chest in Inserta's garden maze, just along the road. What is inside will carry you across the river.",
      'Talk to *Inserta* at the garden gate first. She knows how bugs fight, and how to fight back.',
      'And if you ever forget a key, type `:help` and press `Enter` to open your grimoire. `:messages` repeats the last lesson you heard.',
    ],
    again: ['Count your steps, Blink: `3l` beats `l` `l` `l`. The garden maze is along the road.'],
    tip: 'Try a count now: type `3` then `l`.',
    walk: { key: 'l', count: 3 },
  },
  inserta: {
    lines: [
      'Oh! A cursor-knight. A *slime* has got into my garden maze, and bugs fight dirty: they scramble a text and you must *fix it* before they strike.',
      'In Normal mode, `x` deletes the character under you. `i` lets you type *before* the cursor and `a` types *after* it.',
      'Always come home with `Esc`. Typed something silly? `u` undoes it.',
      'The maze is all long straight rows, so count: `8l` crosses one without a single wasted key.',
      'Those flag shrines are *golf holes*: mend the text in as few keys as you can. There is one just up the road!',
    ],
    gives: 'edits',
    again: ['`x` deletes, `i` and `a` type, `Esc` brings you home, `u` undoes. You have got this.'],
  },
  quill: {
    lines: [
      'Halt, knight! Typo Beetles crawl all over this wood, and they chew *letters*.',
      'One wrong letter? Do not delete and retype: `r` and then the right letter replaces it in a single stroke. `~` flips its case.',
      '`A` jumps to the end of the line and starts typing. `I` does the same at the start. `o` opens a fresh line below, `O` above.',
      'Their queen guards the east road, beyond the mire. Only the *Line Dash* will get you across, and it is hidden behind thorns up north.',
      'Thorns want a blade. Look for a fenced pen to the south: fences are low, and a word on the far side is a fine place to land.',
    ],
    gives: 'fixes',
    again: ['`r` to replace, `~` to flip, `A` to append, `o` to open a line. And find the blade in the pen.'],
  },
  dee: {
    lines: [
      'Shh. The Line Wraiths beyond me hear every wasted keystroke.',
      'You know motions. Now learn *operators*. `d` deletes and `c` changes, and each takes a motion: `dw` deletes a word, `d$` deletes to the end of the line.',
      'Double it for the whole line: `dd`, `cc`. Capitals reach to the end of the line: `D`, `C`.',
      'And the laziest spell of all: `.` repeats your last change.',
      'North of here the mire runs sideways too, so you will want to dash *up*. Look for a chest beyond the pond.',
    ],
    gives: 'operators',
    again: ['Operator, then motion. `dw`, `cw`, `dd`. Then `.` to do it again.'],
  },
  paren: {
    lines: [
      "So you made it to the peaks. Klik's castle sits beyond the lava, and only the brackets lead there.",
      'Up here we do not count characters. We name *things*. `iw` is the inner word. `i"` is inside the quotes. `i(` is inside the parentheses.',
      'Pair them with an operator: `ciw` changes the word you are on, `ci"` rewrites a string, `di(` empties the brackets. Use `a` instead of `i` to take the wrappers too.',
      '`y` yanks and `p` puts. `yiw` copies a word from anywhere inside it.',
      'Now find the *Matching Rune* across the molten stones. Stand on a bracket, press `%`, and you will be standing on its partner.',
      'And mind the nesting: brackets pair from the inside out, so the innermost pair always matches first.',
    ],
    gives: 'objects',
    again: ['Name the thing: `ciw`, `ci"`, `di(`. And `%` on a bracket takes you to its twin, inner pairs first.'],
  },
  folio: {
    lines: [
      'Blink? The knight who sent King Klik packing? Come up, come up, mind the ink.',
      'This is the Scriptorium. Every line in the Buffer was copied here once, by hand. Lately the copies come out wrong.',
      'Klik only ever clicked. The bugs were *written*, and the one who writes them is the *Archivist*, behind the north door.',
      'Four seals hold that door, one for each wing\'s warden: the Tally Shore, the Echo Vale, Lantern Lake and the Hive.',
      'The wings have runes in them too. You will need every one, because the doors open in an order and not otherwise.',
      'Start west, on the shore. And if you have read this far, you already know `:help` and `:messages`.',
    ],
    again: ['West to the Tally Shore first. Four wardens, four seals, then the Archivist.'],
  },
  nine: {
    lines: [
      'Mind the crabs, dear. Tally Crabs. They count every key you press, and they hate a wasted one.',
      'So count first. `3x` deletes three characters, `d3w` three words, `2dd` two lines. One stroke, not three.',
      'Nearly everything takes a count: `4~` flips four letters, `3J` joins three lines, and `10` then `Ctrl-A` adds ten to a number.',
      'Out on the lagoon the stones are tally marks, and only the first and last are cool. Count them, then leap the lot.',
      'The Grand Tally sulks in a cove behind three burning stones. You will want the rune that washed up on the far beach.',
    ],
    gives: 'counts',
    again: ['Count first, strike once. `3x`, `d3w`, `2dd`. And count the tally marks before you leap.'],
  },
  repeata: {
    lines: [
      'Listen. Hear them? Echo Crickets. Whatever you do, they do it again. And again.',
      'Learn it from them. `.` repeats your last change, whatever it was, wherever you are now.',
      'Change a word with `cw`, then `w` and `.` changes the next. Append a `;` with `A`, then `j.` on every line that needs one.',
      'A count works on the dot too: `3.` swaps in a count of three, so after `x` it deletes three more. And `u` undoes an echo that went one too far.',
      'The cricket queen sings behind a gate at the top of the vale. Its lever is lost in the hedge maze. Do not try to outrun it.',
    ],
    gives: 'dot',
    again: ['Once by hand, then `.` for the rest. And the gate? Leave yourself a way back before you pull.'],
  },
  lumen: {
    lines: [
      'Evening, knight. Watch the shallows: Grep Eels. They never swim to a line, they *search* for it.',
      'In a buffer you can too. `/` and a word, then `Enter`, and you are there. `n` finds the next, `N` the one before.',
      'A search is a motion, so operators ride it: `d/end` deletes up to the next "end". And `cgn` changes the next match, so `.` changes the one after.',
      'For whole lines: `:g/log/d` deletes every line with "log", `:v/gold/d` every line without "gold".',
      'My lighthouse keeps a light that does the same out here. Its gate lever sits at the end of the pier. You know how gates work by now.',
    ],
    gives: 'grep',
    again: ['`/word` and `Enter`, then `n`. `d/word`, `cgn` and `.`. And `:g` for whole lines.'],
  },
  qora: {
    lines: [
      'Slowly, slowly. Loop Wasps do not mind you. They are busy doing the same thing forever.',
      'That is a macro. `qa` starts recording into register a, `q` stops, `@a` plays it back, `5@a` five times over.',
      'Forgot a step? `qA` records more onto the end of a. `:%norm @a` plays it once on every line.',
      'And `@:` repeats the last `:` command. Wasps love that one.',
      'Out in the comb the drones keep the same habit with their feet. Somewhere in there is a rune that lets you dance for them, and then they copy every step you play back.',
      'The Queen keeps to her gallery, up a stair the drones have waxed shut and behind a gate whose lever is lost in the comb. Bring everything you have learned.',
    ],
    gives: 'loops',
    again: ['`qa`, the keys, `q`. Then `@a`, `@@`, `5@a`. And `qA` to add on. The drones copy the same in the comb.'],
  },
  regina: {
    lines: [
      'Quietly, please. The Cipher Owls are filing. Everything you yank, they hoard.',
      'Out-hoard them. `"ayy` yanks a line into register a, `"ap` puts it back, and nothing else will ever touch a.',
      'Capital letters append: `"Ayy` adds a line to a. `"0p` puts your last yank even after a delete wiped the other register.',
      'Deleting rubbish? `"_dd` sends it to the black hole and leaves your registers alone. In Insert mode, `Ctrl-R` then `a` types register a out.',
      'The Archivist reads in a room ringed with ink. The way in is a word, *catalog*, then a stanza, then a gate. Everything, in order.',
    ],
    gives: 'registers',
    again: ['`"ayy`, `"ap`, `"Ayy`. `"0p` for the last yank, `"_dd` for the rubbish.'],
  },
  /* ---------- Act III ---------- */
  tilde: {
    lines: [
      'Mind the edge, knight. Past it there is nothing but text, raw text. This is the *Undertext*, the page beneath the Buffer.',
      'Every tree up there is a line down here. Every river, every wall. Change a line here and the land above changes with it.',
      'Someone has been changing them. *The Overwriter.* It thinks the Buffer is one long mistake, and a mistake is quicker to delete than to mend.',
      'It means to run `:%d` on the whole world, then write its own name on the empty first line. It has started: the bridge behind me is gone.',
      'But it deleted, and it never wrote. Step up to that lectern, and the stones are a buffer in front of you. Press `u`. The Overwriter never learned it.',
      'Five wardens keep the Core where it waits, one in each of the deep halls. Each hall teaches what its stones answer to.',
    ],
    again: ['At a lectern the stones are a buffer: `u` undoes, `:e!` reads them back as they were. Five halls, five wardens, then the Core.'],
  },
  vee: {
    lines: [
      'Careful where you put your feet. Lattice Spiders string their webs across whole columns, and they bite.',
      'Down here the stones answer to *selections*. `v` holds stones as you move, `V` holds whole lines, and `Ctrl-V` cuts a block, a rectangle of them.',
      'Then an operator does the rest: `u` lowers what you hold, `U` raises it, `~` flips it, `d` cuts it, and `r` with a letter fills every stone in it.',
      'Blocks have their own tricks. `I` types down the left edge, `A` down the right, `$A` at the end of every line however ragged, and `c` rewrites the lot.',
      '`o` jumps to the other corner while you hold a selection, and `gv` picks up the last one again.',
      'The Selection Silk is in a chest at the west end of the hall. Take it to a lectern: raised stones are walls, lowered ones are floor.',
    ],
    gives: 'lacework',
    held: { rune: 'v', line: 'You came down with the Selection Silk already. Take it to a lectern: raised stones are walls, lowered ones are floor.' },
    again: ['`v`, `V`, `Ctrl-V`, then an operator: `u` lowers, `U` raises, `r` fills. `I` and `A` type down a block\'s edges.'],
  },
  comma: {
    lines: [
      'Mind the moles, friend. Range Moles. They never walk to a line: they tunnel from one line number to another.',
      'Name your lines and you can too. `:3,7d` deletes lines three to seven. `:.,+2y` yanks this line and the two below. `$` is the last line, `%` all of them.',
      'Marks make addresses: `ma` on one line, `mb` on another, and `:\'a,\'bd` takes everything between.',
      '`:m` moves lines and `:t` copies them, the same as `:co`. `:1m$` sends line one to the bottom. `:5t0` copies line five to the top.',
      'The Range Chain is at the east end of the tunnel. Rivers down here run between lines: move the right one and you have a bridge.',
    ],
    gives: 'surveying',
    held: { rune: ':m', line: 'You came down with the Range Chain already. Rivers down here run between lines: move the right one and you have a bridge.' },
    again: ['`:3,7d`, `:.,+2y`, `:\'a,\'bd`. `:m` moves, `:t` copies. Count the lines from the top of the room.'],
  },
  esse: {
    lines: [
      'Hush. The Glyph Shifters are listening. Say a word near them and they say another.',
      'Say it better. `:s/old/new/` changes the first *old* on this line. `g` at the end changes every one, and `%` in front runs it on every line.',
      'A pattern is more than a word. `\\<` and `\\>` are a word\'s edges, so `:s/\\<cat\\>/dog/` leaves *catalog* alone. In the new text, `&` is whatever matched.',
      'Groups catch parts: `\\(` and `\\)` around them, then `\\1` and `\\2` to put them back, in any order you like. In the new text, `~` is the new text you used last time: `:s/dawn/~/` writes it again.',
      'Done one? `:&&` does it again on this line, flags and all, and `g&` does it on every line.',
      'The doors of this hall are words. A door that reads SHUT is shut. Make it read OPEN.',
    ],
    gives: 'engraving',
    again: ['`:s/old/new/g`, `:%s` for every line. `\\<` `\\>` for whole words, `\\(` `\\)` and `\\1` to move parts.'],
  },
  gee: {
    lines: [
      'Croak. Oh, it\'s you. Mind the Glob Toads: they swallow every line that matches, all at once.',
      'That is `:g`. `:g/ember/d` deletes every line with *ember* in it, wherever it is. `:v` is its twin: `:v/safe/d` deletes every line *without* *safe*.',
      'Any command can ride it. `:g/old/m0` moves each matching line to the top, so they come out reversed. `:g/tag/t$` copies each one to the end.',
      'And `:g/x/normal Atext` types in Normal mode on every line that matches, once you have a key for that.',
      'The Wide Bell is in a chest at the east end of the bank. Ring it at a lectern and every line hears.',
    ],
    gives: 'sweeping',
    held: { rune: ':g', line: 'You came down with the Wide Bell already. Ring it at a lectern and every line hears.' },
    again: ['`:g/pat/d` for every match, `:v/pat/d` for every miss. `:g/pat/m0`, `:g/pat/t$`, `:g/pat/normal ...`.'],
  },
  norma: {
    lines: [
      'Tick. Tick. Do not mind the Norm Automatons. They do one thing, perfectly, forever.',
      '`:normal` runs Normal-mode keys from the command line. `:normal A;` appends a semicolon to this line, as if you had typed it.',
      'Give it a range and it runs on every line: `:%norm A;` for the whole file, `:2,5norm 3x` on four lines.',
      'Record a macro once and play it everywhere: `:%norm @q` runs register q on every line. `:norm 3@q` plays it three times.',
      'The Clockwork Key is wound up in a chest at the west end of the floor. One command, many lines: that is all automation is.',
    ],
    gives: 'automata',
    held: { rune: ':norm', line: 'You came down with the Clockwork Key already. One command, many lines: that is all automation is.' },
    again: ['`:normal keys` on this line, `:%norm keys` on every line, `:2,5norm keys` on a range. `:%norm @q` for a macro.'],
  },
};

/** NPCs whose lesson a kind of bug tests: that bug stays passive until its teacher has spoken. */
export const TEACHERS: Partial<Record<string, string>> = {
  slime: 'inserta',
  beetle: 'quill',
  wraith: 'dee',
  golem: 'paren',
  crab: 'nine',
  cricket: 'repeata',
  eel: 'lumen',
  wasp: 'qora',
  owl: 'regina',
  spider: 'vee',
  mole: 'comma',
  shifter: 'esse',
  toad: 'gee',
  automaton: 'norma',
};
