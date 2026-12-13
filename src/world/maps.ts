import type { MapDef } from './logic';
import { ACT2_MAPS } from './maps-act2';
import { ACT3_MAPS } from './maps-act3';

/**
 * Terrain legend:  . grass  , flowers  " tall grass  : path  ~ liquid  % mire  # rock  T tree
 *                  = bridge  _ floor  H R D W house  F fence  * boulder
 * Every other character is a marker defined in the map's `marks`.
 * A `glyphs` marker lays its text out to the right, one rune-stone per character.
 */

/**
 * Homerow Hamlet. The road runs past Elder Esc to Inserta's garden maze (four long rows: counts pay),
 * whose back gate opens onto the Glyph River once the chest is taken. The river has a clever row
 * (`3w` sails over the embers) and a safe staircase north (`so we go far`).
 * Secrets: a lore stone behind thorns (x), a heart on an ember islet (f), a bracket vault (%).
 */
const hamlet: MapDef = {
  id: 'hamlet',
  name: 'Homerow Hamlet',
  theme: 'meadow',
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTT~~~~~~~~~TTTTT',
    'T..,....TT.....,.T.L.T~~~~~~~~~.,..T',
    'T.RRRRR..........T...T~~~~~~~~~...,T',
    'T.RRRRR...,..1...T...T~~~~~~~~~....T',
    'T.HWDWH..........TTtTT~~~~~~~~~.2..T',
    'T...s.a...............~~~~~~~~~....T',
    'T...::::::::::::::::::~~~~~~~~~....T',
    'T........FFnFFFFFFFFT:~~~~~~~~~....T',
    'T.RRRRR..F.:........T:p~~~~~~~~....T',
    'T.RRRRR..FFFFFFFFFF.T:~~~~~r~~~....T',
    'T.HDHWH..F....g.....T:~~~~~~u~~....T',
    'T........F.FFFFFFFFFT:~~~~~~~~~....T',
    'T........F.........:k:o~~~~~~~~...Gx',
    'T........FFFFFFFFFFcTb~~~~~~~~~...zT',
    'T.,......,....,....F..~~~~~~~~~.,..T',
    'T....TT...............h~~~~~~~~....T',
    'T....TT....~~~........~~~~~q~~~....T',
    'T.....(....~~~~.......~~~~~~~~~....T',
    'TTTT.......~~~........~~~~~~~~~....T',
    'Tv)T..................~~~~~~~~~....T',
    'TTTT.,.........,......~~~~~~~~~....T',
    'TTTTTTTTTTTTTTTTTTTTTT~~~~~~~~~TTTTT',
  ],
  marks: {
    s: { t: 'spawn', under: ':' },
    a: { t: 'npc', sprite: 'sage', name: 'Elder Esc', dialog: 'elder' },
    // she guards the garden gate until she has taught you how bugs fight
    n: { t: 'npc', sprite: 'villager', name: 'Inserta', dialog: 'inserta', aside: [-1, -2], under: ':' },
    c: { t: 'chest', runes: ['w', 'b', 'e'], lesson: 'words' },
    k: { t: 'gate', chest: 'hamlet.c', under: ':' },
    p: { t: 'glyphs', text: 'so  we' },
    r: { t: 'glyphs', text: 'go' },
    u: { t: 'glyphs', text: 'far' },
    o: { t: 'glyphs', text: 'go hot on', hot: '   !!!   ' },
    h: { t: 'glyphs', text: 'oh ashes', hot: '   !!.!!' },
    b: {
      t: 'sign',
      text: [
        '*The Glyph River.* Its stones answer only to those who walk by the *word*.',
        'Glowing stones are *embers*. Count your leap to sail over them: `3w` is three words in one bound. Or take the long way up north, one safe stone at a time.',
      ],
    },
    '1': { t: 'shrine', hole: 'h1' },
    '2': { t: 'shrine', hole: 'h2' },
    g: { t: 'bug', kind: 'slime' },
    G: { t: 'bug', kind: 'slime', warden: true, under: ':' },
    x: { t: 'exit', to: 'wordwood', at: 'a', under: ':' },
    // arriving back from the Wordwood
    z: { t: 'spawn', under: ':' },
    t: { t: 'thorn' },
    L: {
      t: 'sign',
      secret: 'x',
      text: [
        'An old stone, half swallowed by thorns: *In the beginning the Buffer was empty, and a cursor blinked alone on line one, column one.*',
        '*It pressed `i`, and there was text. It pressed `Esc`, and the text held still. Every knight of the home row has been called Blink ever since.*',
      ],
    },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: 'f' },
    v: { t: 'chest', lesson: 'swaps', secret: '%', under: '.' },
    '(': { t: 'glyphs', text: '(', under: '.' },
    ')': { t: 'glyphs', text: ')', under: '.' },
  },
};

/**
 * The Wordwood. The river has a clever road row (`do it now`: every word starts on an ember, so `e`
 * rides the cool ends) and a safe southern staircase. Quill guards the only gap into the beetles' wood.
 * The blade waits in a fenced pen (`w` hops fences), the dash behind thorns, and the mire is crossed
 * by three dashes between islands: `$`, then `0`, then `$`.
 * Secrets: a heart past a mire band (gg/G), a lore stone mid-river (f), a brace vault (%).
 */
const wordwood: MapDef = {
  id: 'wordwood',
  name: 'The Wordwood',
  theme: 'forest',
  rows: [
    'TTTTTTTTTT~~~~~~~~~TTTTTTTTTTTTT%%%%%%TTTTTT',
    'TT..,..TT.~~~~~~~~~..T..,..T...T%%%%%%TTTTTT',
    'T...".....~~~~~~~~~..T.4...T.d.T%%%%%%TTTTTT',
    'T..,......~~~~~~~~~..T.....T...T%%%%%%TTTTTT',
    'T....T....~~~~~L~~~..T.....TTtTT%%%%%%TTTTTT',
    'T..TT.....f~~~~~~~~..T.........T%%%%%%TTTTTT',
    'T.........~~~~~~~~~..T...e.....T%%%%%%TTTTTT',
    'T.,.......~~~~~~~~~..T.,3......T%%%%%%TTTTTT',
    'T.........~~~~~~~~~..T.........T%%%%%%TTTTTT',
    'T.....b...~~~~~~~~~..T.........T%%%%%%TTTTTT',
    'xa::::::::r~~~~~~~~..s::::::::::%%%%.T.:Z:zy',
    'T.........~~~~~~~~~..T.........T.%%%.T.TTTTT',
    'T..,......w~~~~~~~~..T..,......T.%%%%%.TTTTT',
    'T.........~~~~~~p~~.kT......e..T%%%%%%TTTTTT',
    'T.........~~~~~~~o~..T..FFFF...T%%%%%%TTTTTT',
    'T.,.......~~~~~~~~~..Th.F..F...T%%%%%%TTTTTT',
    'T%%%%%%%%%~~~~~~~~~..T..F.cF...T%%%%%%TTTTTT',
    'T%%%%%%%%%~~~~~~~~~..T..FFFF...T%%%%%%TTTTTT',
    'T%%%%%%%%%~~~~~~~~~..T......TTTT%%%%%%TTTTTT',
    'T..,......~~~~~~~~~..T.{....T}.T%%%%%%TTTTTT',
    'T...q.....~~~~~~~~~..T......Tv.T%%%%%%TTTTTT',
    'TTTTTTTTTT~~~~~~~~~TTTTTTTTTTTTT%%%%%%TTTTTT',
  ],
  marks: {
    x: { t: 'exit', to: 'hamlet', at: 'z', under: ':' },
    a: { t: 'spawn', under: ':' },
    y: { t: 'exit', to: 'mire', at: 'a', under: ':' },
    z: { t: 'spawn', under: ':' },
    r: { t: 'glyphs', text: 'do it now', hot: '!. !. !!.' },
    f: { t: 'glyphs', text: 'up cinder', hot: '   !!.!!!' },
    w: { t: 'glyphs', text: 'we   go' },
    p: { t: 'glyphs', text: 'up' },
    o: { t: 'glyphs', text: 'on' },
    h: { t: 'glyphs', text: 'go in' },
    b: {
      t: 'sign',
      text: [
        '*Ember words.* `e` leaps to the *end* of a word, so a word that starts on an ember can still carry you, if it ends cool.',
        'Rather not risk the road? The stones to the south are all cool. The way is longer, and kinder.',
      ],
    },
    k: {
      t: 'sign',
      text: [
        'Heading back west? `b` lands on the *start* of a word, and on the road those burn. The southern stones are kinder.',
        'Up north a count carries you: `2b` sails clean over a burning word. And fences are low: any rune-stone beyond one is a fine place to land.',
      ],
    },
    // he blocks the only gap into the wood until the beetles' tricks are taught
    s: { t: 'npc', sprite: 'sage', name: 'Quill the Corrector', dialog: 'quill', tint: 'teal', aside: [1, -1], under: ':' },
    c: { t: 'chest', runes: ['x'], lesson: 'blade', under: '.' },
    d: { t: 'chest', runes: ['0', '$'], lesson: 'dash' },
    t: { t: 'thorn' },
    e: { t: 'bug', kind: 'beetle' },
    Z: { t: 'bug', kind: 'beetle', warden: true, under: ':' },
    '3': { t: 'shrine', hole: 'h3' },
    '4': { t: 'shrine', hole: 'h4' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: 'gg' },
    L: {
      t: 'sign',
      secret: 'f',
      text: [
        '*Scratched into a stone in the middle of the river:* Klik was not always a king. Once he was a pointer, and he was tired of waiting for keys.',
        '*A click, he found, could land anywhere without ever knowing how it got there. He liked that very much, and he has been clicking ever since.*',
      ],
    },
    v: { t: 'chest', lesson: 'search', secret: '%', under: '.' },
    '{': { t: 'glyphs', text: '{', under: '.' },
    '}': { t: 'glyphs', text: '}', under: '.' },
  },
};

/**
 * Mire of Lines. A `$` dash crosses the mire column to Dee, who guards the wraiths' marsh. The slide
 * field to the north needs every dash: `gg` onto an island, `$` to the next, `gg` again (and `G` `0` `G`
 * home). Up north, `fm` finds the one cool stone in `go quagmires` and the wraith queen beyond it.
 * Secrets, all for the Matching Rune: a lore islet, a brace vault, a heart vault.
 */
const mire: MapDef = {
  id: 'mire',
  name: 'Mire of Lines',
  theme: 'swamp',
  rows: [
    'TTTTTTTTT%%%%%TTTTTTTTTTTTTyTTTTTTTT',
    'TTTTTTTTT%%%%%TT.......~~~~z~~~~~~~T',
    'TTTTTTTTT%%%%%TT.f...{.~~~~Z~~~~L~~T',
    'TTTTTTTTT%%%%%TT.......~~~~.~~#~[~~T',
    'TTTTTTTTT%%%%%TT....u..~~~~~~~~~~~~T',
    'TTTTTTTTT%%%%%TT..6....~~~~~~~~~~~~T',
    'TTTTTTTTT%%%%%TT.]..,..~~~~~~~~~~~~T',
    'TTTTTTTTT%%%%%TT...................T',
    'TTTTTTTTT%%%%%TTTTTTTTTTTTT:TTTTTTTT',
    'TTTTTTTTT%%%%%TT%%%%%%%%%%%%%%%%%%%T',
    'TTTTTTTTT%%%%%TT%%%%#%%%%%%%%%%%%%%T',
    'TTTTTTTTT%%%%%TT%%%#.%%%%%%.#%%%%%%T',
    'TTTTTTTTT%%%%%TT%%%%%%%%%%%#%%%%%%%T',
    'T........%%%%%TT%%%%%%%%%%%%%%%%%%%T',
    'T.,......%%%%%.T.....n.............T',
    'T........%%%%%.T.....~~~.....(.....T',
    'T....b...%%%%%.T....~~~~~......g...T',
    'T........%%%%%.T.....~~~...........T',
    'xa.......%%%%%.s...................T',
    'T......,.%%%%%.T...v...........,...T',
    'T........%%%%%.T.........v......TTTT',
    'T........%%%%%.TTTT...5.........T)qT',
    'T...,....%%%%%.Tk}T.............TTTT',
    'TTTTTTTTT%%%%%TTTTTTTTTTTTTTTTTTTTTT',
  ],
  marks: {
    x: { t: 'exit', to: 'wordwood', at: 'z' },
    a: { t: 'spawn' },
    y: { t: 'exit', to: 'peaks', at: 'b', under: ':' },
    z: { t: 'spawn', under: ':' },
    b: {
      t: 'sign',
      text: [
        '*Mire of Lines.* Walk into it and it bites. Dash across with `$`: a dash runs until something stops it.',
        'So before you dash, look at where it will stop. A tree, a rock or a friend is a fine place to end up.',
      ],
    },
    n: {
      t: 'sign',
      text: [
        '*Islands.* Every dash runs until a rock stops it, and it has to end on solid ground.',
        'Up with `gg`, across with `$` and `0`, down with `G`. Pick the column, then commit.',
      ],
    },
    // she stands in the only gap into the wraiths' marsh
    s: { t: 'npc', sprite: 'sage', name: 'Dee the Deleter', dialog: 'dee', tint: 'red', aside: [1, -1], under: '.' },
    g: { t: 'chest', runes: ['gg', 'G'], lesson: 'vertical' },
    f: { t: 'chest', runes: ['f', 't'], lesson: 'seek' },
    u: { t: 'glyphs', text: 'go quagmires', hot: '   !!!! !!!!', under: '.' },
    v: { t: 'bug', kind: 'wraith' },
    Z: { t: 'bug', kind: 'wraith', warden: true },
    '5': { t: 'shrine', hole: 'h5' },
    '6': { t: 'shrine', hole: 'h6' },
    L: {
      t: 'sign',
      secret: '%',
      text: [
        '*Carved on a stone no boat has reached:* The wraiths were lines once, deleted in a hurry and never put back.',
        '*Every `u` that was never pressed is still out here somewhere, drifting. Be kind to them. Be quick, too.*',
      ],
    },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: '%', under: '.' },
    k: { t: 'chest', lesson: 'visual', secret: '%', under: '.' },
    '(': { t: 'glyphs', text: '(', under: '.' },
    ')': { t: 'glyphs', text: ')', under: '.' },
    '[': { t: 'glyphs', text: '[' },
    ']': { t: 'glyphs', text: ']', under: '.' },
    '{': { t: 'glyphs', text: '{', under: '.' },
    '}': { t: 'glyphs', text: '}', under: '.' },
  },
};

/**
 * Bracket Peaks. Paren guards the gate of the entry hall. `ft` crosses the molten stones to the
 * Matching Rune, `)` warps up to the middle hall, and there the brackets nest: the inner `]` opens a
 * vault, the outer one (past the golem warden) climbs to King Klik. Behind his throne a seal breaks
 * when he falls, and stairs climb to the Scriptorium (Act II).
 * Secrets: the vault, a heart behind braces, and a lore stone behind a second pair of parentheses.
 */
const peaks: MapDef = {
  id: 'peaks',
  name: 'Bracket Peaks',
  theme: 'peaks',
  rows: [
    '#################y##################',
    '####____________#S#_____________####',
    '####_____________Y______________####',
    '####_____________K__________[___####',
    '####____________________________####',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
    '#..........####....................#',
    '#.{.....(..#[k#....................#',
    '#..........####.....]..8........####',
    '#....o.............*............O]##',
    '#..........T....................####',
    '####################################',
    '####################################',
    '#..................................#',
    '#.......)....T........~~~~~~~~~.(..#',
    '#.....................~~~c~~~~~....#',
    '#..7..................~~~.~~~~~....#',
    '#...................a.~~~~~~~~~....#',
    '#.......o....####s####~~~~~~~~~....#',
    '####.........#.......#...........###',
    '#q}#.........#...:...#..........#)L#',
    '####.........#...b...#...........###',
    '#################x##################',
  ],
  marks: {
    x: { t: 'exit', to: 'mire', at: 'z', under: ':' },
    b: { t: 'spawn', under: ':' },
    // he holds the gate of the entry hall
    s: { t: 'npc', sprite: 'sage', name: 'Paren the Wise', dialog: 'paren', tint: 'orange', aside: [1, -1], under: '.' },
    a: { t: 'glyphs', text: 'a molten', hot: '  !!! !!', under: '.' },
    c: { t: 'chest', runes: ['%'], lesson: 'match', under: '.' },
    '(': { t: 'glyphs', text: '(', under: '.' },
    ')': { t: 'glyphs', text: ')', under: '.' },
    '[': { t: 'glyphs', text: '[', under: '_' },
    ']': { t: 'glyphs', text: ']', under: '.' },
    '{': { t: 'glyphs', text: '{', under: '.' },
    '}': { t: 'glyphs', text: '}', under: '.' },
    o: { t: 'bug', kind: 'golem' },
    O: { t: 'bug', kind: 'golem', warden: true, under: '.' },
    K: { t: 'bug', kind: 'klik', warden: true, under: '_' },
    // the back door: a seal that breaks when the king falls, and the stairs up to the Scriptorium
    S: { t: 'seal', bug: 'peaks.K', under: '_' },
    y: { t: 'exit', to: 'scriptorium', at: 'a', under: '_' },
    Y: { t: 'spawn', under: '_' },
    '7': { t: 'shrine', hole: 'h7' },
    '8': { t: 'shrine', hole: 'h8' },
    k: { t: 'chest', lesson: 'macros', secret: '%', under: '.' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: '%', under: '.' },
    L: {
      t: 'sign',
      secret: '%',
      text: [
        '*A stone at the top of the world:* Klik built his castle where no road could reach, because roads are for people who walk.',
        '*He never guessed that a knight might simply stand on one bracket and arrive at the other. Pointers never think in pairs.*',
      ],
    },
  },
};

export const MAPS: Record<string, MapDef> = { hamlet, wordwood, mire, peaks, ...ACT2_MAPS, ...ACT3_MAPS };
