import type { MapDef } from './logic';

/**
 * Act II: the Scriptorium and its five wings. Legend as in maps.ts, plus `|` for bookshelves (tall walls).
 * Every wing is home to one family of bugs and teaches one skill; three of them also hide a world rune:
 * the Stanza Stride (`{` `}`) on the Tally Shore, the Waymarks (`m` `'` `` ` ``) in the Echo Vale and the
 * Searchlight (`/` `?` `n` `N` `*` `#`) on Lantern Lake. The hub's doors open in that order.
 */

/**
 * The Scriptorium. Stairs climb from behind Klik's throne to Folio's desk. West is open to the Tally
 * Shore. The Echo Vale lies past a stanza of embers (`{`), Lantern Lake past a portcullis whose lever
 * hides at the end of the stacks (mark the gate, pull, jump back), the Hive across an ink lake whose only
 * stones are a word (`/hive`), and the Archive behind four seals, one for each wing's warden.
 * Secrets: a lore stone behind a second stanza (`}`), a heart on an ink islet (`/`).
 * Once the Archivist falls, the seal under the deepest shelf (the foot of the stacks) breaks on stairs down.
 */
const scriptorium: MapDef = {
  id: 'scriptorium',
  name: 'The Scriptorium',
  theme: 'scriptorium',
  rows: [
    '#####e##############A#############g#####',
    '####_c_#############d############_h_####',
    '####___####L########1############v__####',
    '####i__####_########2#############Q#####',
    '####j__####_########3#############_#####',
    '####k__####m########4#############_#####',
    '####___####n########_#############_#####',
    '#__M________________________________N__#',
    '#__||||_||||___7____:____||||_||||_____#',
    'wb_||||_||||________:____||||_||||_____#',
    '#__________________________O___________#',
    '#______________||______||___|~~~~~~~####',
    '#||||||||||_|_______________|~~~~~~~####',
    '#___________|_______________|~~~~~~~___#',
    '#_|||||||||||_______________|~~~~~~~___#',
    '#___________|___r___________|~~~o~~~__Uu',
    '#||||||||||_|_______________|~~~~~~~___#',
    '#___________|_______________|~~~~~~~___#',
    '#_|||||||||||_______________|~p~~q~~####',
    '#____9_____V|______S________|~~~~~~~####',
    '#####8##############f###################',
    '#####z##############_###################',
    '####################a###################',
    '####################y###################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    y: { t: 'exit', to: 'peaks', at: 'Y', under: '_' },
    f: { t: 'npc', sprite: 'scribe', name: 'Folio the Librarian', dialog: 'folio', aside: [1, -1], under: '_' },
    S: {
      t: 'sign',
      text: [
        '*The Scriptorium.* Every line in the Buffer was copied here once, by hand, by someone who never touched a mouse.',
        'West: the Tally Shore. North-west: the Echo Vale. North-east: Lantern Lake. East: the Hive. North: the Archive.',
      ],
    },
    w: { t: 'exit', to: 'tally', at: 'a', under: '_' },
    b: { t: 'spawn', under: '_' },
    // the Echo Vale: up past three burning lines with `{`
    M: {
      t: 'sign',
      text: [
        '*A stanza of embers.* Nobody walks through a poem like that. You leap it, a whole stanza at a time.',
        'The rune that does it washed up somewhere on the Tally Shore.',
      ],
    },
    i: { t: 'glyphs', text: 'too', hot: '!!!' },
    j: { t: 'glyphs', text: 'hot', hot: '!!!' },
    k: { t: 'glyphs', text: 'now', hot: '!!!' },
    c: { t: 'spawn', under: '_' },
    e: { t: 'exit', to: 'echo', at: 'a', under: '_' },
    // the Archive: one seal for each wing's warden
    '1': { t: 'seal', bug: 'tally.Z', under: '_' },
    '2': { t: 'seal', bug: 'echo.Z', under: '_' },
    '3': { t: 'seal', bug: 'grep.Z', under: '_' },
    '4': { t: 'seal', bug: 'hive.Z', under: '_' },
    d: { t: 'spawn', under: '_' },
    A: { t: 'exit', to: 'archive', at: 'a', under: '_' },
    // Lantern Lake: the portcullis lifts for three moves; one lever is at the far end of the stacks
    N: {
      t: 'sign',
      text: [
        '*The Lantern Gate.* Its lever hangs at the far end of the stacks, and the gate drops again three moves after it lifts.',
        'Nobody runs that fast. But a knight who left a mark at the gate could be back in one.',
      ],
    },
    Q: { t: 'portcullis', under: '_' },
    V: { t: 'lever', opens: 'scriptorium.Q', moves: 3, under: '_' },
    v: { t: 'lever', opens: 'scriptorium.Q', moves: 3, under: '_' },
    h: { t: 'spawn', under: '_' },
    g: { t: 'exit', to: 'grep', at: 'a', under: '_' },
    // the Hive: only a word stands in the ink
    O: {
      t: 'sign',
      text: [
        '*The Ink Lake.* Not a stone you could step to, not a row you could leap along. Just one word out there: *hive*.',
        'Lantern Lake keeps a light that finds any word you name. Then `/hive` and `Enter`, and you are standing on it.',
      ],
    },
    o: { t: 'glyphs', text: 'hive' },
    U: { t: 'spawn', under: '_' },
    u: { t: 'exit', to: 'hive', at: 'a', under: '_' },
    r: { t: 'glyphs', text: 'hall' },
    '7': { t: 'shrine', hole: 'sc-hub' },
    L: {
      t: 'sign',
      secret: '}',
      text: [
        '*Behind two burning lines, a note in the margin:* The first scribe of the Buffer kept no index. She simply remembered where everything was.',
        '*Then the Buffer grew past remembering, and she invented the mark. The Archivist has been collecting them ever since.*',
      ],
    },
    m: { t: 'glyphs', text: 'x', hot: '!', under: '_' },
    n: { t: 'glyphs', text: 'x', hot: '!', under: '_' },
    p: { t: 'glyphs', text: 'ink' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: '/', under: '.' },
    // the deepest shelf: once the Archivist falls, stairs lead down into the Undertext (Act III)
    '8': { t: 'seal', bug: 'archive.Z', under: '_' },
    z: { t: 'exit', to: 'undertext', at: 'a', under: '_' },
    '9': { t: 'spawn', under: '_' },
  },
};


/**
 * The Tally Shore (counts, Tally Crabs). Nonna Nine keeps the dune gap. The lagoon's stones are tally
 * marks and only the first and last are cool: `7b` (or `7F|`) carries you across in one count. The
 * Stanza Stride waits on the far beach, and the Grand Tally in a cove behind a stanza of embers.
 * Secrets: a lore stone on a sandbar (`/`), a page in a tide cave whose lever is across the lagoon (`m`).
 */
const tally: MapDef = {
  id: 'tally',
  name: 'The Tally Shore',
  theme: 'shore',
  rows: [
    '############################################',
    '###.......####################..k.##########',
    '###...Z...####################v...##########',
    '###.......#####################Q############',
    '######.########~~~~~~~~~~~~~.h.......T.....#',
    '######s########~~~~~~~~~~~~~......1..T.....#',
    '######t########~~~~~~~~~~~~~.........T.....#',
    '######u########~~~~~~~~~~~~~.........T.....#',
    '#.......g......~~~~~~~~~~~~~...r.....T.....#',
    '#..............~~~~~~~~~~~~~.........N....ax',
    '#.c............p~~~~~~~~~~~~.........T.....#',
    '#..............~~~~~~~~~~~~~.........T.....#',
    '#..............~~~~~~~~~~~~~n........T.....#',
    '#..............~~~~~~~~~~~~~.........T.....#',
    '#..............~~~~~~~~~~~~~......r..T.....#',
    '#........r.....~~~~~~~~~~~~~.........T.....#',
    '#..............~~~~~~~~~~~~~..r......T.....#',
    '#..............~~~~~~~~~~~~~.........T.....#',
    '#V.............~~~~~~~~~~~~~.........T.....#',
    '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~o~~~~q~~~~~~#',
    '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
  ],
  marks: {
    a: { t: 'spawn' },
    x: { t: 'exit', to: 'scriptorium', at: 'b' },
    // she keeps the only gap in the dunes
    N: { t: 'npc', sprite: 'fisher', name: 'Nonna Nine', dialog: 'nine', aside: [1, -1] },
    r: { t: 'bug', kind: 'crab' },
    Z: { t: 'bug', kind: 'crab', warden: true },
    p: { t: 'glyphs', text: '| | | | | | |', hot: '. ! ! ! ! ! .' },
    n: {
      t: 'sign',
      text: [
        '*Tally marks.* Seven stones, and only the first and the last are cool. The five between would burn your boots off.',
        'Count them. Then leap the whole lot at once: a count in front of `b` or `w` sails over every stone it skips.',
      ],
    },
    c: { t: 'chest', runes: ['}'], lesson: 'stanza' },
    g: {
      t: 'sign',
      text: [
        '*The Grand Tally\'s cove.* Up the gully, three burning stones in a column: a stanza. Walk it and you burn.',
        'Stand below a stanza and `{` vaults it upward, onto the first open ground past it. `}` brings you back down.',
      ],
    },
    s: { t: 'glyphs', text: '3', hot: '!', under: '.' },
    t: { t: 'glyphs', text: '2', hot: '!', under: '.' },
    u: { t: 'glyphs', text: '1', hot: '!', under: '.' },
    '1': { t: 'shrine', hole: 'sc-tally' },
    h: {
      t: 'sign',
      text: [
        '*A tide cave, shut with a portcullis.* The lever is across the lagoon, on the far beach, and the gate holds for three moves.',
        'You will be back when you can leave yourself a way home in a single jump.',
      ],
    },
    Q: { t: 'portcullis', under: '.' },
    V: { t: 'lever', opens: 'tally.Q', moves: 3 },
    v: { t: 'lever', opens: 'tally.Q', moves: 3, under: '.' },
    k: { t: 'chest', lesson: 'memory', secret: 'm', under: '.' },
    o: { t: 'glyphs', text: 'shell' },
    q: {
      t: 'sign',
      secret: '/',
      text: [
        '*Scratched on a stone on the sandbar:* The crabs were counters once, set to tally the keys the scribes pressed.',
        '*They counted too well. Now every wasted key makes them angry, and every saved one makes them very slightly proud.*',
      ],
      under: '.',
    },
  },
};

/**
 * The Echo Vale (the dot, Echo Crickets). Repeata keeps the hedge gap. The Waymarks lie on a terrace
 * up a stanza of embers (`{`). The Chorus sings in a glade behind a gate whose lever is at the heart of
 * the hedge maze, far too far to run back from: mark the gate, pull, jump back.
 * Secrets: a lore stone and a page on pond islets, reached only by name (`/`).
 */
const echo: MapDef = {
  id: 'echo',
  name: 'The Echo Vale',
  theme: 'vale',
  rows: [
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    'T...........T...TTTT...c...TTTT...........TT',
    'T.TTTTTTT.T.T.T.TTTT.......TTTT.....Z.....TT',
    'T.....T...T.T.T.TTTT..L....TTTT...........TT',
    'TTT.TTT.TTT.TTT.TTTTTTT.TTTTTTT....v......TT',
    'T.T.T...T.T...T.TTTTTTTsTTTTTTTTTTTTQTTTTTTT',
    'T.T.T.TTT.TTT.T.TTTTTTTtTTTTTTTTTTTT.TTTTTTT',
    'T.T.T.T.....T...TTTTTTTuTTTTTTTTTTTT.TTTTTTT',
    'T.T.T.TTT.T.TTT.TTT..................m...1.T',
    'T.T.T...T.T.....TTT.....r..............r...T',
    'T.T.TTT.TTT.TTTTTTT.y......................T',
    'T.T.T.T...T.....TTT.........T~~~~~~~~~~~T..T',
    'T.T.T.TTT.TTTTTTTTT.........T~~o~~~~q~~~T..T',
    'T...T...T.T...T.............T~~~~~~~~~~~T..T',
    'T.TTT.T.T.T.T.T.TTT...r.....T~~~ke~~~~~~T..T',
    'T.....TVT...T...TTT.........T~~~~~~~~~~~T..T',
    'TTTTTTTTTTTTTTTTTTT..........,.......,...r.T',
    'TTTTTTTTTTTTTTTTTTT........................T',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTnTTTTTTTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTT...........TTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTT...........TTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTT...........TTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTT.....a.....TTTTTTTT',
    'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTxTTTTTTTTTTTTT',
  ],
  marks: {
    a: { t: 'spawn' },
    x: { t: 'exit', to: 'scriptorium', at: 'c' },
    // she keeps the only gap in the hedge
    n: { t: 'npc', sprite: 'villager', name: 'Repeata', dialog: 'repeata', tint: 'violet', aside: [1, -1] },
    r: { t: 'bug', kind: 'cricket' },
    Z: { t: 'bug', kind: 'cricket', warden: true },
    s: { t: 'glyphs', text: 'h', hot: '!', under: '.' },
    t: { t: 'glyphs', text: 'u', hot: '!', under: '.' },
    u: { t: 'glyphs', text: 'm', hot: '!', under: '.' },
    c: { t: 'chest', runes: ['m'], lesson: 'waymarks' },
    L: {
      t: 'sign',
      text: [
        '*A waymark stone.* Press `m` and a letter, and this spot is yours to come back to: a backtick and the same letter, and you are back on this very stone.',
        '`\'` and the letter works out here too. In a buffer it is the line-wise jump: it lands on the first non-blank of the marked line, not on the spot.',
        'The gate in the north-east remembers nothing. You can.',
      ],
    },
    m: {
      t: 'sign',
      text: [
        '*The Chorus Gate.* Its lever is lost at the heart of the hedge maze, and the gate drops three moves after it lifts.',
        'Leave a mark right under the gate, no more than two steps from it. Then go and find that lever.',
      ],
    },
    Q: { t: 'portcullis', under: '.' },
    V: { t: 'lever', opens: 'echo.Q', moves: 3 },
    v: { t: 'lever', opens: 'echo.Q', moves: 3 },
    '1': { t: 'shrine', hole: 'sc-echo' },
    // a word on dry land, for anyone who named their way out to the islets
    y: { t: 'glyphs', text: 'vale' },
    o: { t: 'glyphs', text: 'chirp' },
    q: {
      t: 'sign',
      secret: '/',
      text: [
        '*Carved on a stone in the pond:* The crickets learned the dot from a scribe who fixed the same typo four hundred times in one night.',
        '*She typed the fix once, and then only `.` until morning. The crickets have been humming it ever since.*',
      ],
      under: '.',
    },
    e: { t: 'glyphs', text: 'echo' },
    k: { t: 'chest', lesson: 'case', secret: '/', under: '.' },
  },
};

/**
 * Lantern Lake (search, Grep Eels). Lumen keeps the shore gap. The Searchlight is in the lighthouse,
 * whose gate lever stands at the end of the pier (mark the gate first). Then the lake opens: every word
 * is a destination. Deep Grep lies on an island whose word starts on an ember, so name the cooler part.
 * `*` on the shore's *moon* finds its twin out in the lake.
 * Secrets: a heart by the far moon (`/`), a lore stone on the glowing islet (`/`).
 */
const grep: MapDef = {
  id: 'grep',
  name: 'Lantern Lake',
  theme: 'lake',
  rows: [
    '############################################',
    '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~~~~~~~~~~~~~~~~~d~~~.Z.~~~~~~~~~~~~~~~~#',
    '#~~~~~~~o~~~q~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~g~~~L~~~~~~~~#',
    '#~~~=======V~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#######~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#__c__#~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#_____#~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#_v___#~#',
    '#~~~=~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~###Q###~#',
    '#...............b..................m.......#',
    '#........................r.................#',
    '#.......M..................................#',
    '#....1........r............................#',
    '#..............................r...........#',
    '#..........................................#',
    '######################n#####################',
    '##################.........#################',
    '##################....a....#################',
    '######################x#####################',
  ],
  marks: {
    a: { t: 'spawn' },
    x: { t: 'exit', to: 'scriptorium', at: 'h' },
    // he keeps the only gap in the sea wall
    n: { t: 'npc', sprite: 'sage', name: 'Lumen the Lamplighter', dialog: 'lumen', tint: 'gold', aside: [1, -1] },
    r: { t: 'bug', kind: 'eel' },
    Z: { t: 'bug', kind: 'eel', warden: true, under: '.' },
    d: { t: 'glyphs', text: 'deep', hot: '!...' },
    b: {
      t: 'sign',
      text: [
        '*Lantern Lake.* No boat, no bridge. Out there the words are the only ground, and a word can be named.',
        'Deep Grep sleeps out on *deep*, and the *d* of it glows like a coal. Name the part that does not burn.',
      ],
    },
    m: {
      t: 'sign',
      text: [
        '*The lighthouse.* Its gate lever is at the far end of the pier. The gate holds for three moves.',
        'You know this one.',
      ],
    },
    Q: { t: 'portcullis', under: '_' },
    V: { t: 'lever', opens: 'grep.Q', moves: 3, under: '=' },
    v: { t: 'lever', opens: 'grep.Q', moves: 3, under: '_' },
    c: { t: 'chest', runes: ['/'], lesson: 'searchlight', under: '_' },
    M: { t: 'glyphs', text: 'moon' },
    o: { t: 'glyphs', text: 'moon' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: '/', under: '.' },
    g: { t: 'glyphs', text: 'glow' },
    L: {
      t: 'sign',
      secret: '/',
      text: [
        '*Scratched into a stone that glows at night:* The first lamplighter could not see the far shore, so she wrote its name on a stone and searched for it.',
        '*The light found it. Every word on this lake was put there by someone who wanted to be found.*',
      ],
      under: '.',
    },
    '1': { t: 'shrine', hole: 'sc-grep' },
  },
};

/**
 * The Hive (macros, Loop Wasps). Qora keeps the comb gate. The Waggle Dance waits in a chest in the
 * comb, and the Hive's drones copy any dance played back where they can see it (dance.ts): bring a
 * drone home to its cradle and the wax that cradle holds melts. The stair to the royal gallery is waxed
 * shut (the Waggle Floor); past it, a stanza of hot wax (`{`) and a gate whose lever is lost in the comb
 * (mark it first) guard the Queen.
 * Secrets: a heart past the twin combs (`q`, a counted dance), a lore stone behind two pens (`q`, one
 * dance for two drones), another on a honey islet (`/`), a page in a sealed cell under hot wax (`}`).
 */
const hive: MapDef = {
  id: 'hive',
  name: 'The Hive',
  theme: 'hive',
  rows: [
    '#############################################################',
    '##########____________________#_______##~~~~~~~~~~~~~~~~~~~~#',
    '##########____________________#v______##~~~w~~~~~~~~~~~~~~~~#',
    '##########____________________Q____Z__##~~~~~~~~~z~~~~L~~~~~#',
    '##########____________________#_______##~~~~~~~~~~~~~~~~~~~~#',
    '##########____________________#_______###########.Y##########',
    '#############s###################################O###########',
    '#############t################################.......#i######',
    '#############u################################.......#_######',
    '########.c...M...............#################.......#___j###',
    '########..#######............#################.......########',
    '########..#d#####.......r....################K.......#k___###',
    '########..#_#####....................................####_###',
    '#......#..#___e##............############################l###',
    '#......#..#######.....1......################################',
    'xa.....n....G................################################',
    '#......#.....................################################',
    '#.h....#.................r...################################',
    '#......#.....................################################',
    '########..............r.............#########################',
    '########.....................######.#########################',
    '#########.#################S#######.#########################',
    '########.......############U#######.#####b#___#___#___#__f###',
    '##############.###########p.#######.#####_#_#_#_#_#_#_#_#####',
    '########.....#.####################.#####___#___#___#___#####',
    '########.###.#.####################.#########################',
    '########.#V..#.###################J...#...#...#...#...#...Nq#',
    '########.#####.######################.#.#.#.#.#.#.#.#.#.#####',
    '########.......######################...#...#...#...#...#####',
    '#############################################################',
  ],
  marks: {
    a: { t: 'spawn' },
    x: { t: 'exit', to: 'scriptorium', at: 'U' },
    h: { t: 'glyphs', text: 'hive' },
    // she keeps the only gate into the comb
    n: { t: 'npc', sprite: 'keeper', name: 'Qora the Beekeeper', dialog: 'qora', aside: [1, -1] },
    r: { t: 'bug', kind: 'wasp' },
    Z: { t: 'bug', kind: 'wasp', warden: true, under: '_' },
    c: { t: 'chest', runes: ['q'], lesson: 'dance' },
    // the Waggle Floor: a drone sealed in a comb-stone, and the stair it unwaxes
    G: {
      t: 'sign',
      text: [
        '*The Waggle Floor.* The drone sealed in this comb-stone copies any dance it sees played back: `qa`, your moves, `q`, then `@a`. A plain walk it ignores.',
        'Bring it home to its cradle and the wax sealing the stair melts. A drone that bumps a wall only waits for your next move.',
      ],
    },
    d: { t: 'drone', cradle: 'hive.e', under: '_' },
    e: { t: 'cradle', melts: 'hive.M', under: '_' },
    M: { t: 'wax', under: '.' },
    s: { t: 'glyphs', text: 'b', hot: '!', under: '.' },
    t: { t: 'glyphs', text: 'z', hot: '!', under: '.' },
    u: { t: 'glyphs', text: 'z', hot: '!', under: '.' },
    Q: { t: 'portcullis', under: '_' },
    V: { t: 'lever', opens: 'hive.Q', moves: 3, under: '.' },
    v: { t: 'lever', opens: 'hive.Q', moves: 3, under: '_' },
    '1': { t: 'shrine', hole: 'sc-hive' },
    // the twin combs: record one cell, then play it once for every cell the drone has to cross
    J: {
      t: 'sign',
      text: [
        '*Twin combs.* Yours has five cells and the drone\'s has four, side by side. It watches while you record, and dances only when you play back.',
        'Every cell is the same. Record one, then count.',
      ],
    },
    b: { t: 'drone', cradle: 'hive.f', under: '_' },
    f: { t: 'cradle', melts: 'hive.N', under: '_' },
    N: { t: 'wax', under: '.' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: 'q', under: '.' },
    // two pens, one wax: a single dance can bring both drones home
    K: {
      t: 'sign',
      text: [
        '*Two drones, one wax.* It melts only while both rest in their cradles at once.',
        'A drone that bumps a wall just waits for your next move, so one dance can carry them both home.',
      ],
    },
    i: { t: 'drone', cradle: 'hive.j', under: '_' },
    j: { t: 'cradle', melts: 'hive.O', under: '_' },
    k: { t: 'drone', cradle: 'hive.l', under: '_' },
    l: { t: 'cradle', melts: 'hive.O', under: '_' },
    O: { t: 'wax', under: '.' },
    Y: {
      t: 'sign',
      secret: 'q',
      text: [
        '*Pressed into the wax behind the pens:* The first drone never found a flower herself. She watched another bee dance, and flew the dance exactly.',
        '*She arrived where the dancer had been, not where the flowers were. The Hive has copied that mistake ever since, perfectly.*',
      ],
      under: '.',
    },
    // the honey lake
    w: { t: 'glyphs', text: 'wax' },
    z: { t: 'glyphs', text: 'drone' },
    L: {
      t: 'sign',
      secret: '/',
      text: [
        '*Pressed into the wax of a drifting cell:* Every wasp in this hive is one macro, recorded once by a queen who hated typing.',
        '*None of them knows how to stop. That is why the comb never ends.*',
      ],
      under: '.',
    },
    // the sealed cell, under a stanza of hot wax
    S: { t: 'glyphs', text: 'q', hot: '!', under: '.' },
    U: { t: 'glyphs', text: '@', hot: '!', under: '.' },
    p: { t: 'chest', lesson: 'ampersand', secret: '}', under: '.' },
  },
};

/**
 * The Cipher Archive (registers, Cipher Owls). Regina keeps the door. The Archivist reads in a room
 * ringed with ink: name the *catalog* to reach its island (`/`), vault the stanza above it (`{`) to the
 * mezzanine, then mark the reading-room gate, drop back down, pull the lever and jump home (`m`).
 * Secrets: a heart by the *quill* (`/`), a lore stone up a stanza (`}`), a page behind a gate whose
 * lever is across the stacks (`m`).
 */
const archive: MapDef = {
  id: 'archive',
  name: 'The Cipher Archive',
  theme: 'archive',
  rows: [
    '############################################',
    '##################...Z...###################',
    '##L#X______#######..v....#######_____#..k..#',
    '##_#_______##########Q##########_____#.Y...#',
    '##J#_______#~~~____________~~~~#_____###P###',
    '##K#_______#~~~____________~~~~#___________#',
    '#__________#~~~~~~s~~~~~~~~~~~~#__1________#',
    '#__________#~~~~~~t~~~~~~~~~~~~#___________#',
    '#__________#~~~c~~~~~~~~~~~~~~~#______o____#',
    '#__________#~~~.......~~~~~~~~~#___________#',
    '#_____o____#~~~V......~~~~~~~~~#___________#',
    '#__________#~~~~~~~~~~~~i~~~~h~#___________#',
    '#___####################################___#',
    '#__________________________________________#',
    '#_||||_||||_||||_||||_||||_||||_||||_||||__#',
    '#_||||_||||_||||_||||_||||_||||_||||_||||__#',
    '#_________o________r_______________________#',
    '#_||||_||||_||||_||||_||||_||||_||||_||||__#',
    '#________________________o_________________#',
    '#####################n######################',
    '#################_________##################',
    '#################_________##################',
    '#################____a____##################',
    '#####################x######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'scriptorium', at: 'd', under: '_' },
    // she keeps the only door into the stacks
    n: { t: 'npc', sprite: 'scribe', name: 'Regina the Registrar', dialog: 'regina', tint: 'red', aside: [1, -1], under: '_' },
    o: { t: 'bug', kind: 'owl', under: '_' },
    Z: { t: 'bug', kind: 'owl', warden: true, under: '.' },
    r: { t: 'glyphs', text: 'index' },
    c: { t: 'glyphs', text: 'catalog' },
    s: { t: 'glyphs', text: '*', hot: '!' },
    t: { t: 'glyphs', text: '+', hot: '!' },
    V: { t: 'lever', opens: 'archive.Q', moves: 3, under: '.' },
    Q: { t: 'portcullis', under: '.' },
    v: { t: 'lever', opens: 'archive.Q', moves: 3, under: '.' },
    i: { t: 'glyphs', text: 'quill' },
    h: { t: 'chest', heart: true, lesson: 'heart', secret: '/', under: '.' },
    L: {
      t: 'sign',
      secret: '}',
      text: [
        '*A card filed where no card should be:* The Archivist was the Buffer\'s first register. It held one yank, for one moment, and then it was never emptied.',
        '*It has been holding things ever since. It does not know how to put them back.*',
      ],
      under: '_',
    },
    J: { t: 'glyphs', text: '"', hot: '!', under: '_' },
    K: { t: 'glyphs', text: 'a', hot: '!', under: '_' },
    X: { t: 'lever', opens: 'archive.P', moves: 3, under: '_' },
    P: { t: 'portcullis', under: '.' },
    Y: { t: 'lever', opens: 'archive.P', moves: 3, under: '.' },
    k: { t: 'chest', lesson: 'ranges', secret: 'm', under: '.' },
    '1': { t: 'shrine', hole: 'sc-archive', under: '_' },
  },
};

export const ACT2_MAPS: Record<string, MapDef> = { scriptorium, tally, echo, grep, hive, archive };
