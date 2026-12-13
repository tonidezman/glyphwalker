/**
 * Clean snippets for the forge to corrupt. All original, 1-6 lines, ASCII, no tabs, no trailing spaces,
 * lines short enough for the battle editor. Fault operators find their own sites (words, strings, calls,
 * numbers, line ends), so any snippet can serve any operator that fits it.
 */

export interface Snippet {
  id: string;
  kind: 'code' | 'config' | 'prose' | 'list' | 'sql' | 'markup' | 'data' | 'log';
  text: string;
  /** The language's line-comment leader (#, //, --, ;), for faults that comment lines in or out. */
  lead?: string;
}

const s = (id: string, kind: Snippet['kind'], ...lines: string[]): Snippet => ({ id, kind, text: lines.join('\n') });

export const CORPUS: readonly Snippet[] = [
  s('js-greet', 'code', 'function greet(name) {', '  const msg = "hello, " + name;', '  return msg;', '}'),
  s('js-lamp', 'code', 'let lamp = { fuel: 12, lit: false };', 'lamp.lit = true;', 'log("glow", lamp.fuel);'),
  s('ts-rune', 'code', 'type Rune = { glyph: string };', 'const fire: Rune = { glyph: "f" };', 'const leap: Rune = { glyph: "w" };'),
  s('js-steps', 'code', 'const steps = [3, 5, 8];', 'const total = steps.reduce(add, 0);', 'print("total", total);'),
  s('js-loop', 'code', 'for (let i = 0; i < 4; i++) {', '  move(hero, "north");', '}'),
  s('js-door', 'code', 'door.onclick = () => {', '  open("gate");', '  play("creak", 2);', '};'),
  s('js-import', 'code', 'import { walk, leap } from "./moves";', 'export const speed = 4;'),
  s('js-owl', 'code', '// ask the owl about the key', 'let owl = summon("owl", 1);', 'owl.ask("where is it?");'),
  s('js-dirs', 'code', 'const north = 1;', 'const east = 2;', 'const south = 3;', 'const west = 4;'),
  s('js-gate', 'code', 'let gateKey = forge(ore);', 'lock.close();', 'open(gateKey);'),
  s('js-spell', 'code', 'const fireball = cast("fire");', 'queue.push(fireball);', 'mana.drain();'),
  s('py-heal', 'code', 'def heal(hero, amount):', '    hero.hp += amount', '    return hero.hp'),
  s('py-bag', 'code', 'bag = {"rope": 2, "lamp": 1}', 'bag["key"] = 3', 'print(len(bag))'),
  s('py-scroll', 'code', 'for word in scroll.split():', '    if word.isupper():', '        shout(word)'),
  s('py-slime', 'code', 'class Slime:', '    hp = 3', '    speed = 2', '    color = "green"'),
  s('py-greet', 'code', "greeting = 'well met'", "farewell = 'safe roads'", 'print(greeting)'),
  s('py-oil', 'code', 'lantern_oil = refill(flask)', 'burn(lantern_oil, 3)', 'flask.close()'),
  s('rs-mana', 'code', 'fn mana(level: u32) -> u32 {', '    level * 5 + 10', '}'),
  s('rs-steps', 'code', 'let mut steps = 0;', 'steps += 4;', 'println!("steps: {}", steps);'),
  s('go-walk', 'code', 'func walk(dx int, dy int) {', '    x += dx', '    y += dy', '}'),
  s('go-hello', 'code', 'name := "blink"', 'fmt.Println("hi", name)'),
  s('lua-torch', 'code', 'local torch = 3', 'if torch > 0 then', '  torch = torch - 1', 'end'),
  s('c-sum', 'code', 'int sum = 0;', 'for (int i = 1; i <= 9; i++)', '  sum += i;', 'printf("%d", sum);'),
  s('rb-shout', 'code', 'def shout(word)', '  puts word.upcase + "!"', 'end'),
  s('sh-build', 'code', 'mkdir -p build', 'cp map.txt build/', 'echo "done"'),
  s('lisp-twice', 'code', '(defun twice (n)', '  (* n 2))'),
  s('hs-square', 'code', 'square :: Int -> Int', 'square x = x * x'),
  s('java-score', 'code', 'public int score(int hits) {', '    return hits * 10;', '}'),
  s('kt-names', 'code', 'val names = listOf("ada", "bo")', 'for (n in names) println(n)'),
  s('js-save', 'code', 'function quit() {', '  save();', '  lamp.dim();', '  close();', '}'),
  s('sql-scrolls', 'sql', 'SELECT title, price', 'FROM scrolls', 'WHERE price < 20', 'ORDER BY title;'),
  s('sql-runes', 'sql', 'INSERT INTO runes (glyph, power)', "VALUES ('w', 2);"),
  s('sql-heroes', 'sql', 'UPDATE heroes', 'SET hp = 10', 'WHERE id = 7;'),
  s('sql-names', 'sql', 'SELECT heroes.name', 'FROM heroes', 'WHERE heroes.level > 2;'),
  s('sql-find', 'sql', 'SELECT * FROM heroes', "WHERE name = 'Blink'", 'LIMIT 1;'),
  s('css-door', 'config', '.door {', '  color: brown;', '  width: 32px;', '  margin: 0 4px;', '}'),
  s('css-text', 'config', 'h1 { font-size: 24px; }', 'p { line-height: 2; }'),
  s('html-list', 'markup', '<ul>', '  <li>rope</li>', '  <li>lamp</li>', '</ul>'),
  s('html-link', 'markup', '<a href="/map">Open the map</a>', '<p class="note">Mind the mire.</p>'),
  s('json-hero', 'data', '{', '  "name": "Blink",', '  "hearts": 3,', '  "boots": true', '}'),
  s('yaml-hero', 'config', 'hero:', '  name: Blink', '  hearts: 3', '  runes: [w, b, e]'),
  s('toml-window', 'config', '[window]', 'width = 640', 'height = 480', 'title = "Glyphwalker"'),
  s('env-server', 'config', 'PORT=8080', 'HOST=localhost', 'DEBUG=false'),
  s('vimrc', 'config', 'set number', 'set tabstop=4', 'syntax on'),
  s('docker', 'config', 'FROM alpine:3', 'COPY game /app', 'CMD ["/app/run"]'),
  s('nginx', 'config', 'server {', '  listen 80;', '  root /srv/maps;', '}'),
  s('csv-bugs', 'data', 'name,hp,speed', 'slime,3,2', 'beetle,4,3'),
  s('md-chores', 'list', '- buy rope', '- oil the lamp', '- feed the cat'),
  s('md-pack', 'list', '## Packing list', '1. map', '2. compass', '3. bread'),
  s('md-quest', 'list', '- light the lamp', '- read the scroll', '- open the gate'),
  s('git-log', 'list', 'fix: close the north gate', 'add: second save slot', 'docs: explain the mire'),
  s('prose-ferry', 'prose', 'The ferry leaves at noon.', 'Bring a warm coat and a lantern.'),
  s('prose-blink', 'prose', 'Blink packed three scrolls,', 'two candles and one stubborn map.'),
  s('prose-mill', 'prose', 'Rain fell on the old mill.', 'The miller counted sacks of grain.'),
  s('prose-moon', 'prose', 'Every rune glows when the moon is full.'),
  s('prose-recipe', 'prose', 'Mix two cups of flour', 'with one egg and some milk.', 'Bake for 20 minutes.'),
  s('prose-letter', 'prose', 'Dear Ada,', 'the tower bell is fixed.', 'See you at dawn.'),
  s('prose-harbour', 'prose', 'Seven lamps on the harbour wall,', 'six are lit and one is small.'),
  s('prose-guard', 'prose', 'The guard said the gate opens at dawn', 'and the gate closes at dusk.'),
  s('prose-market', 'prose', 'apples, pears, plums and figs', 'for the long walk home'),
  // Act II: repeated names and lines (registers, n.), comma lists (;.), indented runs (>> <<), plain word runs (c3w)
  s('js-torch', 'code', 'let torch = light("torch");', 'torch.burn(3);', 'hang(torch);'),
  s('py-lantern', 'code', 'lantern = Lamp("brass")', 'lantern.fill(oil)', 'lantern.light()', 'pack.add(lantern)'),
  s('table-bugs', 'data', '+--------+----+', '| slime  |  3 |', '+--------+----+', '| beetle |  4 |', '+--------+----+'),
  s('sh-banner', 'code', 'echo "======"', 'echo "  MIRE"', 'echo "======"', 'echo "  PEAK"', 'echo "======"'),
  s('js-blink', 'code', 'blink.move(2);', 'blink.jump();', 'blink.move(5);', 'blink.rest();'),
  s('prose-crab', 'prose', 'The crab counted every grain of sand', 'on the beach and then it counted', 'the waves that carried them away.'),
  s('md-steps', 'list', '1. open the old door with the key', '2. light both lamps in the hall', '3. read the note on the table'),
  s('py-hero', 'code', 'class Hero:', '    def __init__(self):', '        self.hp = 5', '        self.mana = 3', '        self.gold = 0', '        self.runes = []'),
  s('js-palette', 'code', 'const size = [640, 480];', 'const colors = ["red", "green", "blue"];'),
  s('sql-columns', 'sql', 'SELECT name, hp, speed, gold', 'FROM heroes', 'WHERE hp > 0;'),
  s('csv-scores', 'data', 'name,level,hp,gold', 'blink,3,5,120', 'ada,2,4,80'),
  s('py-bonus', 'code', 'max_hp_per_level = 2', 'mana_regen_per_turn = 1', 'print(max_hp_per_level)'),
  s('log-times', 'data', '2026-12-01 crab seen at the mire', '12:30:45 owl woke up', '12:31:02 owl slept'),
  s('js-tick', 'code', 'function tick(world) {', '  world.time += 1;', '  world.spawn();', '  world.move();', '  world.draw();', '}'),
  s('css-button', 'config', '.button {', '  color: white;', '  padding: 4px 8px;', '  border: none;', '  cursor: pointer;', '}'),
  s('prose-owl', 'prose', 'The old owl keeps every word you yank', 'and every line you delete in a drawer', 'with nine small numbered boxes.'),
  s('prose-wasp', 'prose', 'The wasp flew the same loop again', 'and again, and again, until Blink', 'learned the loop by heart.'),
  s('md-chores2', 'list', '- sweep the north stairs', '- refill the ink pots', '- feed the cricket', '- wake the owl at noon'),
  s('go-tick', 'code', 'for i := 0; i < 3; i++ {', '    fmt.Println("tick", i)', '}'),
  s('env-game', 'config', 'GAME_MODE=story', 'MAX_SAVE_SLOT_COUNT=3', 'MUSIC_VOLUME=70'),
  s('json-rope', 'data', '{"name": "rope", "weight": 2, "uses": 9}'),
  s('prose-ink', 'prose', 'Ink spilled across the long desk', 'and dripped onto the stone floor.'),
  s('vim-notes', 'list', 'dd deletes a line', 'yy yanks a line', 'p puts it back', 'u undoes the last change'),
  s('sql-pack', 'sql', 'SELECT item, count', 'FROM pack', 'WHERE count > 0', 'ORDER BY item;'),
  s('html-nav', 'markup', '<nav>', '  <a href="/map">Map</a>', '  <a href="/bag">Bag</a>', '  <a href="/log">Log</a>', '</nav>'),
  s('kt-cast', 'code', 'fun cast(spell: String): Int {', '    val cost = spell.length * 2', '    mana -= cost', '    return cost', '}'),
  s('lua-door', 'code', 'function door.open(self)', '  if self.locked then', '    return false', '  end', '  self.state = "open"', 'end'),
  s('prose-tally', 'prose', 'One, two, three, four: the crab', 'clicked once for each step, five,', 'six, seven, and then it stopped.'),
  s('md-trade', 'list', 'Buy: rope, chalk, bread, ink', 'Sell: moss, old boots'),
  s('prose-bell', 'prose', 'The bell rang once for the morning,', 'once for the noon meal, and once', 'more when the lamps went out.'),
  s('rb-ledger', 'code', 'ledger = Ledger.new', 'ledger.add("rope", 2)', 'ledger.add("chalk", 1)', 'puts ledger.total'),
  s('py-banner', 'code', 'print("-" * 12)', 'print("Blink")', 'print("-" * 12)', 'print("hp 5")', 'print("-" * 12)'),
  s('js-steps2', 'code', 'step();', 'await sleep(100);', 'step();', 'await sleep(100);', 'step();'),
  s('html-rules', 'markup', '<p>One</p>', '<hr class="rule">', '<p>Two</p>', '<hr class="rule">', '<p>Three</p>', '<hr class="rule">'),
  s('lua-glow', 'code', 'coroutine.yield()', 'glow(1)', 'coroutine.yield()', 'glow(2)', 'coroutine.yield()'),
  s('py-scroll2', 'code', 'scroll = open_scroll("map")', 'scroll.unroll()', 'read(scroll)'),
];

/** Junk words for stray, wrong and substituted words. */
export const JUNK_WORDS: readonly string[] = [
  'mud', 'fog', 'rust', 'soot', 'moth', 'dust', 'gunk', 'ooze', 'grit', 'smog', 'murk', 'slag',
  'blot', 'smear', 'static', 'noise', 'glitch', 'bogus', 'wobble', 'splat', 'crumb', 'lint', 'fuzz', 'zap',
];

/** Junk for corrupted strings. */
export const JUNK_STRINGS: readonly string[] = ['ERROR', 'null', '???', 'TODO', 'static', 'mud mud', 'oops', 'NaN', 'xxx', '%%%'];

/** Junk argument lists. */
export const JUNK_ARGS: readonly string[] = ['null', 'x, y', '0, 0, 0', 'oops', '-1', 'true, true', 'mud'];

/** Junk stuck to the end of a line: a space, then symbols. */
export const JUNK_TAILS: readonly string[] = [' ~~~', ' %%%', ' @@@', ' ^^^', ' ###', ' $$$', ' &&&', ' ???', ' !!!', ' ===', ' +++'];

/** Junk lines dropped into a snippet. */
export const JUNK_LINES: readonly string[] = ['~~~~~~~~', '%% static %%', '#@!? noise', 'NUL NUL NUL', '........', 'zzzzzzzz', '/* lost */'];

/** Junk prefixes that a single `dw` removes from the start of a line. */
export const JUNK_PREFIXES: readonly string[] = ['# ', '// ', '-- ', 'xx ', 'DEL ', '>> ', 'old '];

/** Stray single characters. */
export const STRAY_CHARS = '#%@^&*$!?~';
