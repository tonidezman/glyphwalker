import type { MapDef } from './logic';
import type { RoomDef } from './script';

/**
 * Act III: the Undertext, the raw text beneath the world, where the land itself is a buffer. Every land here
 * holds script rooms (script.ts): blocks of stones edited at their lecterns with real Vim. Uppercase stones are
 * walls, lowercase are floor, a door reads SHUT or OPEN, and a line with an ember in it burns.
 *
 * The plaza's doors open in order: the Lattice is open; the Burrows lie past a wall only a selection lowers, the
 * Hall of Masks across a river only a moved line bridges, the Wide Marsh behind a door only a substitution opens,
 * the Foundry past rows only a sweep clears. Five seals, one per warden, hold the Core and the Overwriter.
 */

/** The golf hole each shrine plays: the Undertext's own, in the Act III courses (UNDERTEXT_SHRINE_HOLES in src/golf/holes.ts). */
const HOLE = { hub: 'ut-hub', select: 'ut-select', range: 'ut-range', sub: 'ut-sub', global: 'ut-global', norm: 'ut-norm' } as const;

/** A room with nothing to add: the defaults every room shares. */
const room = (r: Omit<RoomDef, 'hint'> & { hint: string | string[] }): RoomDef => ({ ...r, hint: typeof r.hint === 'string' ? [r.hint] : r.hint });

/**
 * The Undertext. Stairs come down from the Scriptorium's deepest shelf onto a ledge above the raw-text sea, where
 * Tilde keeps watch. The Overwriter has already deleted the bridge (`u`, or `:e!`), and past it the plaza rings
 * with five doors and the Core's corridor of seals.
 * Secrets: a heart on a wreck in the bay, reached only by name (`/`); a lore stone behind the margin (`:norm`).
 */
const undertext: MapDef = {
  id: 'undertext',
  name: 'The Undertext',
  theme: 'undertext',
  rows: [
      '##############b########C########################',
      '############__r___#####c###########M~~~~~#######',
      '###_L_######______#####1######____#~~~~~~#######',
      '###___######B_____#####2######_i__#~~~~~~#######',
      '###___######______#####3######_____~~~~~~_____km',
      '####_#######______#####4######____#~~~~~~#######',
      '####N__#####______#####5######____#~~~~~~#######',
      '####___#####______#####_#######__##~~~~~~#######',
      '####___###____________P_______________##########',
      '####_#####_____j______________7______g##########',
      '##t#_#####______________S_____________##d_____##',
      'wl____________________________________________eh',
      '##########____________________________##______##',
      '##########________________________v___##########',
      '###################_____############__##########',
      '#~~~~~~~~~~~~~~~~~~E~~~~~~~~~~~~~~##G~~~~~~~####',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~##~~~~~~~~####',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~##~~~~~~~~####',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~##~~~~~~~~__of',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~##~~~~~~~~####',
      '#~~~~~~~##________________________##~~~~~~~~####',
      '#~~~q~~~##_______u_________z______##~~~~~~~~####',
      '#~K~~~~~##________________________##############',
      '#~~~~~~~#############n##########################',
      '#~~~~~~~#########____a____######################',
      '#####################x##########################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'scriptorium', at: '9', under: '_' },
    n: { t: 'npc', sprite: 'proofreader', name: 'Tilde the Proofreader', dialog: 'tilde', aside: [1, -1], under: '_' },
    E: {
      t: 'script',
      room: room({
        name: 'The Erased Bridge',
        text: [''],
        disk: ['mend ', 'every', 'line ', 'with ', 'care.'],
        w: 5,
        h: 5,
        gap: '~',
        runes: [],
        solution: 'u',
        solved: ['mend ', 'every', 'line ', 'with ', 'care.'],
        hint: [
          '*The bridge is gone.* Someone ran `:%d` on it, every line at once, and walked away without writing.',
          'A deletion that was never written can be undone. Press `u`. (Or `:e!`: read the stones back as they were.)',
        ],
      }),
    },
    u: { t: 'lectern', room: 'undertext.E', under: '_' },
    z: { t: 'glyphs', text: 'ink' },
    K: { t: 'glyphs', text: 'wreck' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: '/', under: '_' },
    S: {
      t: 'sign',
      text: [
        '*The Undertext.* Five halls ring this plaza: the Lattice, the Burrows, the Hall of Masks, the Wide Marsh and the Foundry.',
        'Each hall\'s door answers to what the hall before it teaches. West is open.',
      ],
    },
    P: {
      t: 'sign',
      text: [
        '*The Core.* Five seals, one for each hall\'s warden. Past them the Overwriter is deleting the world from the bottom up.',
      ],
    },
    '7': { t: 'shrine', hole: HOLE.hub, under: '_' },
    // the Core's corridor: a seal for each warden
    C: { t: 'exit', to: 'core', at: 'a', under: '_' },
    c: { t: 'spawn', under: '_' },
    '1': { t: 'seal', bug: 'lattice.Z', under: '_' },
    '2': { t: 'seal', bug: 'burrows.Z', under: '_' },
    '3': { t: 'seal', bug: 'masks.Z', under: '_' },
    '4': { t: 'seal', bug: 'marsh.Z', under: '_' },
    '5': { t: 'seal', bug: 'foundry.Z', under: '_' },
    // west: the Lattice, open from the start
    w: { t: 'exit', to: 'lattice', at: 'a', under: '_' },
    l: { t: 'spawn', under: '_' },
    // north-west: the Burrows, past a silk wall (v)
    B: {
      t: 'script',
      room: room({
        name: 'The Silk Seal',
        text: ['SILKEN', 'SILKEN', 'SILKEN'],
        w: 6,
        h: 3,
        gap: '_',
        runes: ['v'],
        solution: 'VGu',
        solved: ['silken', 'silken', 'silken'],
        hint: 'Three rows of raised silk. Hold them all in a selection, and lower them.',
      }),
    },
    j: { t: 'lectern', room: 'undertext.B', under: '_' },
    b: { t: 'exit', to: 'burrows', at: 'a', under: '_' },
    r: { t: 'spawn', under: '_' },
    // north-east: the Hall of Masks, across a river whose bridge is on the wrong line (:m)
    M: {
      t: 'script',
      room: room({
        name: 'The Wrong Line',
        text: ['bridge', '', '', '', '', '', ''],
        w: 6,
        h: 7,
        gap: '~',
        runes: [':m'],
        solution: ':1m4<CR>',
        solved: ['', '', '', 'bridge', '', '', ''],
        hint: 'The bridge is line 1. The road crosses on line 4. Move it: `:1m4` puts line 1 below line 4.',
      }),
    },
    i: { t: 'lectern', room: 'undertext.M', under: '_' },
    m: { t: 'exit', to: 'masks', at: 'a', under: '_' },
    k: { t: 'spawn', under: '_' },
    // east: the Wide Marsh, behind a shut door (:s)
    d: {
      t: 'script',
      room: room({
        name: 'The Bolted Door',
        text: ['BOLTED', ' SHUT ', 'BOLTED'],
        w: 6,
        h: 3,
        gap: '_',
        runes: [':s'],
        solution: ':%s/SHUT/OPEN/<CR>',
        solved: ['BOLTED', ' OPEN ', 'BOLTED'],
        hint: 'A door that reads SHUT is shut. Make it read OPEN.',
      }),
    },
    g: { t: 'lectern', room: 'undertext.d', under: '_' },
    h: { t: 'exit', to: 'marsh', at: 'a', under: '_' },
    e: { t: 'spawn', under: '_' },
    // south-east: the Foundry, past burning rows (:g)
    G: {
      t: 'script',
      room: room({
        name: 'The Burning Rows',
        plural: true,
        text: ['glyphrow', 'emberash', 'glyphrow', 'ashember', 'glyphrow', 'emberash', 'glyphrow'],
        w: 8,
        h: 7,
        gap: '~',
        runes: [':g'],
        inner: [':m'],
        solution: ':g/ember/d<CR>',
        solved: ['glyphrow', 'glyphrow', 'glyphrow', 'glyphrow'],
        hint: 'Every row with an ember in it burns. Delete every one of them at once.',
      }),
    },
    v: { t: 'lectern', room: 'undertext.G', under: '_' },
    f: { t: 'exit', to: 'foundry', at: 'a', under: '_' },
    o: { t: 'spawn', under: '_' },
    // the margin, and what Tilde wrote in it (:norm)
    N: {
      t: 'script',
      room: room({
        name: 'The Margin',
        text: ['Ink', 'Dry', 'Now'],
        w: 3,
        h: 3,
        gap: '_',
        runes: [':norm'],
        solution: ':%norm ~<CR>',
        solved: ['ink', 'dry', 'now'],
        hint: 'A capital at the start of every line. One Normal-mode key, on every line.',
      }),
    },
    t: { t: 'lectern', room: 'undertext.N', under: '_' },
    L: {
      t: 'sign',
      secret: ':norm',
      text: [
        '*In the margin, in a proofreader\'s hand:* I corrected the Buffer for a thousand years and never once rewrote a line I could mend.',
        '*The Overwriter says that was a waste of time. The Overwriter has never had to read its own first draft.*',
      ],
      under: '_',
    },
  },
};

/**
 * The Lattice (selection, Lattice Spiders). Vee keeps the gap. The Selection Silk is in a chest at the west end of
 * the web hall; a wall of raised silk (`V`, `u`) leads up to the upper hall, a woven wall (a block, `Ctrl-v`) to
 * the Weaver, and a chasm only a column of new stones crosses (`Ctrl-v`, `r`) to the shrine.
 * Secrets: a lore stone behind a web strand (`x`), a page behind a shut door (`:s`).
 */
const lattice: MapDef = {
  id: 'lattice',
  name: 'The Lattice',
  theme: 'lattice',
  rows: [
      '################################################',
      '#L__####__k___#####_____Z_____###########_____##',
      '#___####______#####___________###########__1__##',
      '#___####______#####w~~~~~~~~~~###########_____##',
      '###Q#####O___######~~~~~~~~~~~#############_####',
      '###__________________________________###X~~~~~~#',
      '####___o_____________________________###~~~~~~~#',
      '####____________________j____________###~~~~~~~#',
      '####_________________________________###~~~~~~~#',
      '#####################S______############~~~~~~~#',
      '#####################_______############~~~~~~~#',
      '#####################_______###############_####',
      '#______________________________________________#',
      '#_c________________G__________________v_r______#',
      '#_______________________i______________________#',
      '#______________________________________________#',
      '#_________r_____________________r______________#',
      '#____y_________________________________________#',
      '#______________________________________________#',
      '########################n#######################',
      '####################_________###################',
      '####################_________###################',
      '####################____a____###################',
      '########################x#######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'undertext', at: 'l', under: '_' },
    n: { t: 'npc', sprite: 'lacemaker', name: 'Vee the Lacemaker', dialog: 'vee', aside: [1, -1], under: '_' },
    c: { t: 'chest', runes: ['v'], lesson: 'silk', under: '_' },
    r: { t: 'bug', kind: 'spider', under: '_' },
    Z: { t: 'bug', kind: 'spider', warden: true, under: '_' },
    y: { t: 'glyphs', text: 'thread' },
    G: {
      t: 'sign',
      text: [
        '*A lectern.* Step up to it and press `Enter`, or just walk into it. Its room\'s stones are a buffer, one line to a row.',
        'Raised stones are capitals: walls. Lowered ones are floor. `Esc` steps back, `u` undoes, `:e!` puts every stone back as it was.',
      ],
    },
    S: {
      t: 'script',
      room: room({
        name: 'The Silk Wall',
        text: ['STRANDS', 'STRANDS', 'STRANDS'],
        w: 7,
        h: 3,
        gap: '_',
        runes: ['v'],
        solution: 'VGu',
        solved: ['strands', 'strands', 'strands'],
        hint: ['Three lines of raised strands. `V` holds a whole line, `G` stretches it to the last, and `u` lowers what you hold.'],
      }),
    },
    i: { t: 'lectern', room: 'lattice.S', under: '_' },
    w: {
      t: 'script',
      room: room({
        name: 'The Woven Wall',
        text: ['WARPWARPWAR', 'WEFTWEFTWEF'],
        w: 11,
        h: 2,
        gap: '~',
        tears: true,
        runes: ['v'],
        solution: '5l<C-v>jlu',
        solved: ['WARPWarPWAR', 'WEFTWefTWEF'],
        hint: [
          'The Weaver sleeps behind two rows of warp and weft, woven across the chasm. You need a doorway, not a ruin: a row with no raised stone left tears away.',
          '`Ctrl-V` holds a block, a rectangle of stones. Lower just that.',
        ],
      }),
    },
    j: { t: 'lectern', room: 'lattice.w', under: '_' },
    X: {
      t: 'script',
      room: room({
        name: 'The Chasm',
        text: ['web web', 'web web', 'web web', 'web web', 'web web', 'web web'],
        w: 7,
        h: 6,
        gap: '~',
        runes: ['v'],
        solution: '3l<C-v>5jr-',
        solved: ['web-web', 'web-web', 'web-web', 'web-web', 'web-web', 'web-web'],
        hint: ['The path crosses in the gap between the webs, where there is nothing to stand on.', 'Hold the gap from top to bottom with `Ctrl-V`, then `r` and a stone fills every cell of it.'],
      }),
    },
    v: { t: 'lectern', room: 'lattice.X', under: '_' },
    '1': { t: 'shrine', hole: HOLE.select, under: '_' },
    // a shut door to a vault, for a knight who comes back with the Shifting Quill
    O: {
      t: 'script',
      room: room({
        name: 'The Spinner\'s Door',
        text: ['SHUT'],
        w: 4,
        h: 1,
        gap: '_',
        runes: [':s'],
        solution: ':s/SHUT/OPEN/<CR>',
        solved: ['OPEN'],
        hint: 'A door spelled SHUT. It does not answer to selections.',
      }),
    },
    o: { t: 'lectern', room: 'lattice.O', under: '_' },
    k: { t: 'chest', lesson: 'corners', secret: ':s', under: '_' },
    // a web strand grown across the alcove door, for a blade
    Q: { t: 'thorn', under: '_' },
    L: {
      t: 'sign',
      secret: 'x',
      text: [
        '*Spun into the web behind the strand:* The first spider of the Lattice was a selection that nobody ever let go of.',
        '*It is still holding the same three columns. It has forgotten what it was going to do with them.*',
      ],
      under: '_',
    },
  },
};

/**
 * The Burrows (ranges, Range Moles). Comma keeps the gap. The Range Chain is at the east end of the tunnel; bramble
 * rows (`:3,6d`) block the way up, the underground river's only bridge lies on the wrong line (`:1m5`), and a
 * shaft of rungs must be copied down (`:t`) to reach Old Burrow.
 * Secrets: a lore stone up a stanza of hot rivets (`}`), a page past burning rows (`:g`).
 */
const burrows: MapDef = {
  id: 'burrows',
  name: 'The Burrows',
  theme: 'burrows',
  rows: [
      '################################################',
      '##############################U~~~~~#__________#',
      '####_________________________#~~~~~~#__K_______#',
      '####_______________________i_#~~~~~~#__________#',
      '####_________________________#~~~~~~#________e_#',
      '####__________________________~~~~~~___________#',
      '####_________________________#~~~~~~#####_######',
      '#####################B_____###~~~~~~####S~~~####',
      '#####################______#############~~~~####',
      '###_L_###############______#############~~~~####',
      '###___###############______#############~~~~####',
      '####_################______###########_________#',
      '####u################______###########______Z__#',
      '####t################______###########_________#',
      '####s################______#####################',
      '#______________________________________________#',
      '#__________________G__________________r______c_#',
      '#_______r__________j___________________________#',
      '#_____________________________r_______g________#',
      '#_1_________y__________________________________#',
      '#______________________________________________#',
      '########################n###############E____###',
      '####################_________###########_____#k#',
      '####################_________###########_______#',
      '####################____a____###################',
      '########################x#######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'undertext', at: 'r', under: '_' },
    n: { t: 'npc', sprite: 'surveyor', name: 'Comma the Surveyor', dialog: 'comma', aside: [1, -1], under: '_' },
    c: { t: 'chest', runes: [':m'], lesson: 'chain', under: '_' },
    r: { t: 'bug', kind: 'mole', under: '_' },
    Z: { t: 'bug', kind: 'mole', warden: true, under: '_' },
    '1': { t: 'shrine', hole: HOLE.range, under: '_' },
    y: { t: 'glyphs', text: 'loam' },
    G: {
      t: 'sign',
      text: [
        '*Survey stone.* Down here every row of stones has a number, counted from the top of its room: line 1, line 2, and so on.',
        'Name the lines and the Range Chain does the digging: `:3,6d` takes lines three to six, `:1m5` moves line one below line five.',
      ],
    },
    B: {
      t: 'script',
      room: room({
        name: 'The Bramble Rows',
        plural: true,
        text: ['', '', 'THORNS', 'THORNS', 'THORNS', 'THORNS', '', ''],
        w: 6,
        h: 8,
        gap: '_',
        runes: [':m'],
        solution: ':3,6d<CR>',
        solved: ['', '', '', ''],
        hint: ['Four rows of bramble, lines 3 to 6. A range takes them all in one stroke.'],
      }),
    },
    j: { t: 'lectern', room: 'burrows.B', under: '_' },
    U: {
      t: 'script',
      room: room({
        name: 'The River Below',
        text: ['planks', '', '', '', '', '', ''],
        w: 6,
        h: 7,
        gap: '~',
        runes: [':m'],
        solution: ':1m5<CR>',
        solved: ['', '', '', '', 'planks', '', ''],
        hint: ['The tunnel meets the river on line 5. The planks are on line 1.'],
      }),
    },
    i: { t: 'lectern', room: 'burrows.U', under: '_' },
    K: {
      t: 'sign',
      text: ['*The old survey office.* Old Burrow dug the shaft below and took the ladder with him. One rung is left.', 'A rung can be copied: `:t` is `:copy`. `:1t1` puts a copy of line 1 under it.'],
    },
    S: {
      t: 'script',
      room: room({
        name: 'The Shaft',
        text: ['rung', '', '', ''],
        w: 4,
        h: 4,
        gap: '~',
        runes: [':m'],
        solution: ':1t1<CR>:1,2t2<CR>',
        solved: ['rung', 'rung', 'rung', 'rung', '', '', ''],
        hint: ['Four lines deep and one rung. Copy it down until the ladder reaches.'],
      }),
    },
    e: { t: 'lectern', room: 'burrows.S', under: '_' },
    // a stanza of hot rivets up to a lore nook
    s: { t: 'glyphs', text: '3', hot: '!', under: '_' },
    t: { t: 'glyphs', text: '2', hot: '!', under: '_' },
    u: { t: 'glyphs', text: '1', hot: '!', under: '_' },
    L: {
      t: 'sign',
      secret: '}',
      text: [
        '*Chalked on the nook wall, in a mole\'s careful hand:* Line numbers are not where a line is. They are where it is *now*.',
        '*Delete one above, and every line below has a new name. Old Burrow never forgave the Buffer for that.*',
      ],
      under: '_',
    },
    // burning rows above a vault, for a knight who brings the Wide Bell
    E: {
      t: 'script',
      room: room({
        name: 'The Furnace Seam',
        text: ['ember', 'stone', 'ember'],
        w: 5,
        h: 3,
        gap: '_',
        runes: [':g'],
        inner: [':m'],
        solution: ':g/ember/d<CR>',
        solved: ['stone'],
        hint: 'Two burning rows. A sweep takes every one.',
      }),
    },
    g: { t: 'lectern', room: 'burrows.E', under: '_' },
    k: { t: 'chest', lesson: 'addresses', secret: ':g', under: '_' },
  },
};

/**
 * The Hall of Masks (substitution, Glyph Shifters). Esse keeps the gap. The Shifting Quill is at the west end of
 * the hall; a shut door (`:s`) leads to the lower gallery, a word that hides inside a longer one (`\<` `\>`) to the
 * upper gallery, three doors of two kinds to the Changeling (`:%s` with `\|`), and a mirror whose two words must
 * swap places (`\(` `\)` `\1`) to the shrine.
 * Secrets: a lore stone behind a portcullis whose lever is at the far end of the hall (`m`), a page behind a gear
 * of capitals (`:norm`).
 */
const masks: MapDef = {
  id: 'masks',
  name: 'The Hall of Masks',
  theme: 'masks',
  rows: [
      '################################################',
      '####################____Z____###################',
      '####################_________###################',
      '######################C___######################',
      '######################____######################',
      '######################____######################',
      '##########_____________________#####_______#####',
      '##########_____________________#####___1___#####',
      '##########______________j______#####_______#####',
      '#########################____#########____##_k_#',
      '################B____________####M________##___#',
      '########________________________________####___#',
      '########________________________________####___#',
      '###_L_##______________i_____________v___####N__#',
      '###___##________________________________####___#',
      '###___##________________________________####___#',
      '####Q#################O___##################___#',
      '#___________________________________________P__#',
      '#_c________________G___________________________#',
      '#_______________________e_____r___________g____#',
      '#_________r____________________________________#',
      '#_____________y_________________________r______#',
      '#____________________________________________V_#',
      '########################n#######################',
      '####################_________###################',
      '####################_________###################',
      '####################____a____###################',
      '########################x#######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'undertext', at: 'k', under: '_' },
    n: { t: 'npc', sprite: 'engraver', name: 'Esse the Engraver', dialog: 'esse', aside: [1, -1], under: '_' },
    c: { t: 'chest', runes: [':s'], lesson: 'shifting', under: '_' },
    r: { t: 'bug', kind: 'shifter', under: '_' },
    Z: { t: 'bug', kind: 'shifter', warden: true, under: '_' },
    y: { t: 'glyphs', text: 'mask' },
    G: {
      t: 'sign',
      text: ['*The Hall of Masks.* Every door here is a word. SHUT keeps you out; OPEN lets you through.', 'The Glyph Shifters change words for sport. Change them back for a reason.'],
    },
    O: {
      t: 'script',
      room: room({
        name: 'The First Door',
        text: ['SHUT'],
        w: 4,
        h: 1,
        gap: '_',
        runes: [':s'],
        solution: ':s/SHUT/OPEN/<CR>',
        solved: ['OPEN'],
        hint: '`:s/old/new/` changes the first *old* on the line into *new*.',
      }),
    },
    e: { t: 'lectern', room: 'masks.O', under: '_' },
    B: {
      t: 'script',
      room: room({
        name: 'The Shutters',
        plural: true,
        text: ['SHUTTERS SHUT'],
        w: 13,
        h: 1,
        gap: '_',
        runes: [':s'],
        solution: ':s/\\<SHUT\\>/OPEN/<CR>',
        solved: ['SHUTTERS OPEN'],
        hint: ['The door is the second SHUT. The first one hides inside SHUTTERS.', 'A word has edges: `\\<` is where it starts and `\\>` where it ends.'],
      }),
    },
    i: { t: 'lectern', room: 'masks.B', under: '_' },
    C: {
      t: 'script',
      room: room({
        name: 'The Changeling\'s Doors',
        plural: true,
        text: ['SHUT', 'BARS', 'SHUT'],
        w: 4,
        h: 3,
        gap: '_',
        runes: [':s'],
        solution: ':%s/SHUT\\|BARS/OPEN/<CR>',
        solved: ['OPEN', 'OPEN', 'OPEN'],
        hint: ['Three doors, two kinds. `%` runs a substitution on every line, and `\\|` lets a pattern name two words.'],
      }),
    },
    j: { t: 'lectern', room: 'masks.C', under: '_' },
    M: {
      t: 'script',
      room: room({
        name: 'The Mirror',
        text: ['OPEN MASK'],
        w: 9,
        h: 1,
        gap: '_',
        runes: [':s'],
        solution: ':s/\\(\\w\\+\\) \\(\\w\\+\\)/\\2 \\1/<CR>',
        solved: ['MASK OPEN'],
        insist: { pattern: /\\[1-9]/, why: 'The mirror will not be told what to show: catch the words in `\\(` `\\)` and write them back as `\\2 \\1`.' },
        hint: ['The doorway is in the wrong place, and so is the mask. Swap them.', 'Catch each word in `\\(` `\\)`, then write them back as `\\2 \\1`.'],
      }),
    },
    v: { t: 'lectern', room: 'masks.M', under: '_' },
    '1': { t: 'shrine', hole: HOLE.sub, under: '_' },
    // a portcullis, its lever at the far end of the hall
    P: {
      t: 'sign',
      text: ['*A gate in the west wall*, and its lever here at the east end. The gate holds for three moves.', 'You know what to leave at a gate before you walk away from it.'],
    },
    Q: { t: 'portcullis', under: '_' },
    V: { t: 'lever', opens: 'masks.Q', moves: 3, under: '_' },
    L: {
      t: 'sign',
      secret: 'm',
      text: [
        '*Carved behind the gate:* The Changeling was a substitution whose pattern was a lone `.*`. It matched everything.',
        '*It has been every word in the Buffer once. It cannot remember which one it was first.*',
      ],
      under: '_',
    },
    // a gear of capitals in the east wall, for a knight who brings the Clockwork Key
    N: {
      t: 'script',
      room: room({
        name: 'The Cog Door',
        text: ['COG', 'COG', 'COG', 'COG'],
        w: 3,
        h: 4,
        gap: '_',
        runes: [':norm'],
        solution: ':%norm guu<CR>',
        solved: ['cog', 'cog', 'cog', 'cog'],
        hint: 'Four lines of raised cogs. The same Normal-mode command on every line would lower them all.',
      }),
    },
    g: { t: 'lectern', room: 'masks.N', under: '_' },
    k: { t: 'chest', lesson: 'atoms', secret: ':norm', under: '_' },
  },
};

/**
 * The Wide Marsh (`:global`, Glob Toads). Gee keeps the gap. The Wide Bell is at the east end of the bank; burning
 * reeds (`:g/ember/d`) block the way to the reedway, the planks to the shrine pool are scattered between empty
 * lines (`:g/plank/m0`), and Great Glob waits behind rows that keep only what is safe (`:v/safe/d`).
 * Secrets: a lore stone on a lily islet (`/`), a page behind capitals (`:norm`).
 */
const marsh: MapDef = {
  id: 'marsh',
  name: 'The Wide Marsh',
  theme: 'marsh',
  rows: [
      '################################################',
      '##_________#####################################',
      '##_________#Q________________________###########',
      '##___Z______________________________P~~~~~~~####',
      '##_________#________________________~~~~~~~~#__#',
      '##_________#________________________~~~~~~~~__1#',
      '############________________________~~~~~~~~#__#',
      '#############_______________________~~~~~~~~####',
      '#############____________________i__~~~~~~~~####',
      '#k_#E_______#___j___________________############',
      '#__#________________________________############',
      '#__#________####################################',
      '#__#________##################~~~~~~Y~~~L~~~~###',
      '#N_#________##################~~~~~~~~~~~~~~~###',
      '#__#_###########################################',
      '#______________________________________________#',
      '#__________________G_________________________c_#',
      '#___g__er______________________________________#',
      '#_____________________________r________________#',
      '#___________y___________________________r______#',
      '#______________________________________________#',
      '########################n#######################',
      '####################_________###################',
      '####################_________###################',
      '####################____a____###################',
      '########################x#######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'undertext', at: 'e', under: '_' },
    n: { t: 'npc', sprite: 'pondkeeper', name: 'Mother Gee', dialog: 'gee', aside: [1, -1], under: '_' },
    c: { t: 'chest', runes: [':g'], lesson: 'bell', under: '_' },
    r: { t: 'bug', kind: 'toad', under: '_' },
    Z: { t: 'bug', kind: 'toad', warden: true, under: '_' },
    y: { t: 'glyphs', text: 'reed' },
    G: {
      t: 'sign',
      text: ['*The Wide Marsh.* The toads here do not eat one fly. They eat every fly that matches.', 'Ring the Wide Bell at a lectern and every line that matches hears it.'],
    },
    E: {
      t: 'script',
      room: room({
        name: 'The Burning Reeds',
        plural: true,
        text: ['reedreed', 'emberash', 'reedreed', 'ashember', 'reedreed'],
        w: 8,
        h: 5,
        gap: '_',
        runes: [':g'],
        inner: [':m'],
        solution: ':g/ember/d<CR>',
        solved: ['reedreed', 'reedreed', 'reedreed'],
        hint: ['Two rows burn, and the way out is through one of them. `:g/ember/d` deletes every line with an ember in it.'],
      }),
    },
    e: { t: 'lectern', room: 'marsh.E', under: '_' },
    P: {
      t: 'script',
      room: room({
        name: 'The Scattered Planks',
        plural: true,
        text: ['', 'planking', '', 'planking', '', 'planking'],
        w: 8,
        h: 6,
        gap: '~',
        runes: [':g'],
        inner: [':m'],
        solution: ':g/plank/m0<CR>',
        solved: ['planking', 'planking', 'planking', '', '', ''],
        hint: ['Three planks, each with water between. Stack them at the top: `:g/plank/m0` moves every plank to the top, one after another.'],
      }),
    },
    i: { t: 'lectern', room: 'marsh.P', under: '_' },
    '1': { t: 'shrine', hole: HOLE.global, under: '_' },
    Q: {
      t: 'script',
      room: room({
        name: 'The Safe Rows',
        plural: true,
        text: ['safesafe', 'THORNSTH', 'safesafe', 'embersss', 'safesafe'],
        w: 8,
        h: 5,
        gap: '_',
        runes: [':g'],
        inner: [':m'],
        solution: ':v/safe/d<CR>',
        solved: ['safesafe', 'safesafe', 'safesafe'],
        hint: ['Thorns and embers between the safe rows. `:v` is the bell\'s other note: every line that does *not* match.'],
      }),
    },
    j: { t: 'lectern', room: 'marsh.Q', under: '_' },
    // a lily islet with a stone on it, reached only by name
    Y: { t: 'glyphs', text: 'lily' },
    L: {
      t: 'sign',
      secret: '/',
      text: [
        '*Carved on a stone among the lilies:* Great Glob was the Buffer\'s first `:g`. Somebody typed `:g/^/` and nothing after it.',
        '*So it matches every line, and does nothing to any of them. It just sits there, matching.*',
      ],
      under: '_',
    },
    // a vault behind capitals, for a knight who brings the Clockwork Key
    N: {
      t: 'script',
      room: room({
        name: 'The Mud Door',
        text: ['BO', 'GS'],
        w: 2,
        h: 2,
        gap: '_',
        runes: [':norm'],
        solution: ':%norm guu<CR>',
        solved: ['bo', 'gs'],
        hint: 'Two lines of raised mud. One Normal-mode command, every line.',
      }),
    },
    g: { t: 'lectern', room: 'marsh.N', under: '_' },
    k: { t: 'chest', lesson: 'recase', secret: ':norm', under: '_' },
  },
};

/**
 * The Foundry (`:normal`, Norm Automatons). Norma keeps the gap. The Clockwork Key is at the west end of the floor;
 * a gear wall where every line starts with a capital (`:%norm x`) leads to the upper floor, rails too short to span
 * the melt (`:%norm A---`) to the shrine, and the Foreman waits behind cog rows that only some lines need turned
 * (`:g/^C/norm ~`).
 * Secrets: a lore stone up a stanza of hot rivets (`}`), a heart on an ingot in the melt (`/`).
 */
const foundry: MapDef = {
  id: 'foundry',
  name: 'The Foundry',
  theme: 'foundry',
  rows: [
      '################################################',
      '#~~~~~~~~##########_____Z_____##################',
      '#~~~q~~~~##########___________##################',
      '#~K~~~~~~#############C___######################',
      '#~~~~~~~~#############____######################',
      '#~~~~~~~~#############____######################',
      '######################____######################',
      '######################____######################',
      '####____________________________________B~~~~###',
      '####____________________________________~~~~~__#',
      '####____________________j_______________~~~~~_1#',
      '####____________________________________~~~~~__#',
      '####_________________________________i__~~~~~###',
      '#####################A_____#####################',
      '#####################______##################L_#',
      '#####################______##################__#',
      '#####################______###################_#',
      '#####################______###################u#',
      '#####################______###################t#',
      '#####################_########################s#',
      '#______________________________________________#',
      '#_c________________G____________________r______#',
      '#_________r_____________e______________________#',
      '#_____________y_______________r________________#',
      '#______________________________________________#',
      '########################n#######################',
      '####################_________###################',
      '####################_________###################',
      '####################____a____###################',
      '########################x#######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'undertext', at: 'o', under: '_' },
    n: { t: 'npc', sprite: 'clockmaker', name: 'Norma the Clockmaker', dialog: 'norma', aside: [1, -1], under: '_' },
    c: { t: 'chest', runes: [':norm'], lesson: 'clockwork', under: '_' },
    r: { t: 'bug', kind: 'automaton', under: '_' },
    Z: { t: 'bug', kind: 'automaton', warden: true, under: '_' },
    y: { t: 'glyphs', text: 'cog' },
    G: {
      t: 'sign',
      text: ['*The Foundry.* Nothing here is made once. Everything is made once and then repeated, line by line.', '`:normal` types Normal-mode keys for you, on every line of a range.'],
    },
    A: {
      t: 'script',
      room: room({
        name: 'The Gear Wall',
        text: ['Xgears', 'Xgears', 'Xgears', 'Xgears', 'Xgears', 'Xgears'],
        w: 6,
        h: 6,
        gap: '_',
        runes: [':norm'],
        solution: ':%norm x<CR>',
        solved: ['gears', 'gears', 'gears', 'gears', 'gears', 'gears'],
        hint: ['Every line starts with a raised X. `x` deletes one. `:%norm x` deletes one on every line.'],
      }),
    },
    e: { t: 'lectern', room: 'foundry.A', under: '_' },
    B: {
      t: 'script',
      room: room({
        name: 'The Short Rails',
        plural: true,
        text: ['rai', 'r', 'ra', 'rai', 'r'],
        w: 5,
        h: 5,
        gap: '~',
        runes: [':norm'],
        solution: ':%norm A---<CR>',
        solved: ['rai---', 'r---', 'ra---', 'rai---', 'r---'],
        hint: ['The rails stop short of the far side. `A` appends at the end of a line, however long it is.'],
      }),
    },
    i: { t: 'lectern', room: 'foundry.B', under: '_' },
    '1': { t: 'shrine', hole: HOLE.norm, under: '_' },
    C: {
      t: 'script',
      room: room({
        name: 'The Cog Rows',
        plural: true,
        text: ['COGS', 'nUTS', 'COGS', 'bOLT', 'COGS'],
        w: 4,
        h: 5,
        gap: '_',
        runes: [':norm', ':g'],
        solution: ':g/^C/norm ~<CR>',
        solved: ['cOGS', 'nUTS', 'cOGS', 'bOLT', 'cOGS'],
        hint: ['The way runs down the first column. Only the cog rows need turning: turn the nuts and bolts too and they close.', 'A sweep can carry a Normal command: `:g/pattern/normal keys`.'],
      }),
    },
    j: { t: 'lectern', room: 'foundry.C', under: '_' },
    // a stanza of hot rivets up to a lore nook
    s: { t: 'glyphs', text: 'o', hot: '!', under: '_' },
    t: { t: 'glyphs', text: 'o', hot: '!', under: '_' },
    u: { t: 'glyphs', text: 'o', hot: '!', under: '_' },
    L: {
      t: 'sign',
      secret: '}',
      text: [
        '*Stamped into a cooling plate:* The Foreman was built to repeat one good edit on every line. Then someone recorded a bad one.',
        '*It has been repeating it ever since. It does not know there is a difference.*',
      ],
      under: '_',
    },
    // an ingot in the melt, reached only by name
    K: { t: 'glyphs', text: 'ingot' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: '/', under: '_' },
  },
};

/**
 * The Core. The Overwriter has deleted the bridge again (`u`), and the Blank Hall past it. The door rows need a
 * sweep that rewrites (`:g/SHUT/s//OPEN/`) and the last stair needs a line deleted and one copied (`:3d`, `:1t0`).
 * Then the Overwriter.
 * Secrets: a lore stone up a stanza of burning cursors (`}`), a heart behind a portcullis whose lever is back in the
 * Blank Hall (`m`).
 */
const core: MapDef = {
  id: 'core',
  name: 'The Core',
  theme: 'core',
  rows: [
      '################################################',
      '#################_______Z_______################',
      '####_L_##########_______________################',
      '####___##########___O___________################',
      '####___##############G    ######################',
      '#####_###############     ##############_q_#####',
      '#####K###############     ##############___#####',
      '#####J###############     ##############___#####',
      '#####U###############     ###############Q######',
      '####________________________________________####',
      '####_______________________________________P####',
      '####________________________j_______________####',
      '######################S___######################',
      '######################____######################',
      '######################____######################',
      '######################____######################',
      '####________________________________________####',
      '####__________________________B_____________####',
      '####______y_____________i___________________####',
      '####_V______________________________________####',
      '#~~~~~~~~~~~~~~~~~~~~~E~~~~~~~~~~~~~~~~~~~~~~~~#',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
      '#~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~#',
      '##################_______w_____#################',
      '##################__u_______N__#################',
      '##################______a______#################',
      '########################x#######################',
  ],
  marks: {
    a: { t: 'spawn', under: '_' },
    x: { t: 'exit', to: 'undertext', at: 'c', under: '_' },
    Z: { t: 'bug', kind: 'overwriter', warden: true, under: '_' },
    N: {
      t: 'sign',
      text: ['*The Core.* The Overwriter came this way first. The bridge is gone again: deleted, and not written.', 'It never learned the one key you know best.'],
    },
    E: {
      t: 'script',
      room: room({
        name: 'The Last Bridge',
        text: [''],
        disk: ['every', 'line ', 'you  ', 'wrote', 'is   ', 'here.'],
        w: 5,
        h: 6,
        gap: '~',
        runes: [],
        solution: 'u',
        solved: ['every', 'line ', 'you  ', 'wrote', 'is   ', 'here.'],
        hint: 'Deleted again, and again never written. `u`.',
      }),
    },
    u: { t: 'lectern', room: 'core.E', under: '_' },
    y: { t: 'glyphs', text: 'blank' },
    // a word on dry ground: a knight who named his way across the sea can name his way back
    w: { t: 'glyphs', text: 'home' },
    B: {
      t: 'sign',
      text: ['*The Blank Hall.* Everything that stood here was deleted to make room. Nothing was written in its place.', 'The Overwriter does not want a better Buffer. It wants an empty one, with its own name on line 1.'],
    },
    S: {
      t: 'script',
      room: room({
        name: 'The Door Rows',
        plural: true,
        text: ['SHUT', 'SHUT', 'SHUT', 'SHUT'],
        w: 4,
        h: 4,
        gap: '_',
        runes: [':g'],
        inner: [':s'],
        solution: ':g/SHUT/s//OPEN/<CR>',
        solved: ['OPEN', 'OPEN', 'OPEN', 'OPEN'],
        hint: ['This lectern answers only to the Wide Bell. But a sweep can carry any command, a substitution too.', 'An empty pattern in `:s//new/` means the last one used: the sweep\'s.'],
      }),
    },
    i: { t: 'lectern', room: 'core.S', under: '_' },
    G: {
      t: 'script',
      room: room({
        name: 'The Last Stair',
        text: ['stair', 'stair', 'WALLS', 'stair', 'stair'],
        w: 5,
        h: 5,
        gap: ' ',
        runes: [':m'],
        solution: ':3d<CR>:1t0<CR>',
        solved: ['stair', 'stair', 'stair', 'stair', 'stair'],
        hint: ['A wall on line 3, and a stair too short without it. Take the wall out, then copy a stair back in.', 'The stair stands over the void: where a stair is missing there is nothing, and no leap crosses nothing.'],
      }),
    },
    j: { t: 'lectern', room: 'core.G', under: '_' },
    O: {
      t: 'sign',
      text: ['*THE OVERWRITER.* It does not mend lines. It replaces them.', 'Behind it, the whole Buffer waits for its `:%d`. In front of it: you.'],
    },
    // a heart behind a portcullis, its lever back in the Blank Hall
    P: { t: 'sign', text: ['*A gate*, and no lever on this side. The Overwriter hid it somewhere in the Blank Hall.'] },
    Q: { t: 'portcullis', under: '_' },
    V: { t: 'lever', opens: 'core.Q', moves: 3, under: '_' },
    q: { t: 'chest', heart: true, lesson: 'heart', secret: 'm', under: '_' },
    // a stanza of burning cursors up to a lore nook
    K: { t: 'glyphs', text: '_', hot: '!', under: '_' },
    J: { t: 'glyphs', text: '_', hot: '!', under: '_' },
    U: { t: 'glyphs', text: '_', hot: '!', under: '_' },
    L: {
      t: 'sign',
      secret: '}',
      text: [
        '*Scratched above three burning cursors:* The Overwriter was the Buffer\'s first editor. It never made a typo.',
        '*It never kept a line long enough to make one.*',
      ],
      under: '_',
    },
  },
};

export const ACT3_MAPS: Record<string, MapDef> = { undertext, lattice, burrows, masks, marsh, foundry, core };
