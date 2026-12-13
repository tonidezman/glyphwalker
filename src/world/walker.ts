/**
 * A hero without a canvas: keys typed into one land and read as the scene reads them (the same
 * parser, motions, marks, searches, levers and dances), with no animation or timing. The tests play
 * scripted solutions through it: a script that solves a Hive puzzle here melts its wax in the game.
 */
import { hasRune } from './content';
import { follow, homing, melt, MAX_PLAYBACK, playback, Recorder, watchers, type DanceBook } from './dance';
import { LiftedGates } from './gates';
import { getMark, isMarkName, lastOffset, setMark, type MarkBook } from './jumps';
import { tokens, WorldKeys, type WorldCmd } from './keys';
import { DIRS, entAt, JUMP_MOTIONS, jumpTo, keywordAt, parseSearch, resolveMotion, searchMotion, type Ent, type GameMap, type Motion, type SearchOffset } from './logic';

const FACE: Record<string, [number, number]> = { h: [-1, 0], l: [1, 0], k: [0, -1], j: [0, 1] };

export class Walker {
  readonly keys = new WorldKeys();
  readonly rec = new Recorder();
  readonly gates = new LiftedGates();
  readonly book: DanceBook & MarkBook = {};
  readonly flags: string[] = [];
  /** Chests opened on the way, in order. */
  readonly opened: string[] = [];
  /** Why each playback stopped early, for test messages. */
  readonly stumbles: string[] = [];
  facing: [number, number] = [0, 1];
  private prompt: { kind: 'search' | 'cmd'; back: boolean; count: number; text: string } | null = null;
  private replay: string[] = [];
  private watching: Ent[] = [];
  private dancing = false;
  private sent = 0;

  constructor(
    readonly map: GameMap,
    public x: number,
    public y: number,
    readonly runes: string[] = [],
  ) {}

  /** Type a script (`qa2j3lq@a`, `/hive<CR>`): every key as if pressed, playbacks run to the end. */
  type(script: string): this {
    for (const tok of tokens(script)) {
      if (this.rec.reg !== null) this.rec.feed(tok);
      this.route(tok);
      while (this.replay.length) this.route(this.replay.shift()!);
      this.endDance();
    }
    return this;
  }

  private route(tok: string) {
    if (this.prompt) {
      this.promptKey(tok);
      return;
    }
    const cmd = this.keys.feed(tok, { can: (k) => hasRune(this.runes, k), recording: this.rec.reg !== null });
    if (cmd) this.run(cmd);
  }

  private run(c: WorldCmd) {
    switch (c.t) {
      case 'motion':
        if (c.key in DIRS) {
          for (let i = 0; i < c.count && this.step(c.key); i++);
        } else this.leap(c.key, c.arg, c.count, c.again);
        return;
      case 'mark':
        setMark(this.book, c.name, this.here());
        return;
      case 'jump':
        this.markJump(c.name);
        return;
      case 'search':
        this.prompt = { kind: 'search', back: c.back, count: c.count, text: '' };
        return;
      case 'next': {
        const last = this.book.lastSearch;
        if (!last) return this.stumble('E35: No previous regular expression');
        this.searchJump(last.pattern, c.reverse ? !last.back : last.back, c.count, last.offset);
        return;
      }
      case 'star': {
        const k = keywordAt(this.map, this.x, this.y);
        if (!k) return this.stumble('E348: No string under cursor');
        const offset = { end: false, off: 0 };
        this.book.lastSearch = { pattern: `\\<${k.word}\\>`, back: c.back, offset };
        // from the word's first letter, as Vim searches: the word picked is skipped
        this.searchJump(`\\<${k.word}\\>`, c.back, c.count, offset, { x: k.x, y: this.y });
        return;
      }
      case 'record':
        this.rec.start(c.name);
        return;
      case 'stop':
        this.rec.stop(this.book);
        return;
      case 'play':
        this.play(c.name, c.count);
        return;
      case 'interact': {
        const e = entAt(this.map, this.x + this.facing[0], this.y + this.facing[1]);
        if (e) this.interact(e);
        return;
      }
      case 'cmdline':
        this.prompt = { kind: 'cmd', back: false, count: 1, text: '' };
        return;
      case 'slash':
        return;
      default:
        // the grimoire, arrows, edit keys, missing runes and dead ends all stop a playback
        this.stumble(c.t);
    }
  }

  private here() {
    return { map: this.map.id, x: this.x, y: this.y };
  }

  /** One step; false when it fails (and a playback stops). Bumping into a lever or a chest still works it. */
  private step(key: string): boolean {
    this.facing = FACE[key];
    const m = resolveMotion(this.map, this.x, this.y, key);
    if (m.ok) {
      this.moveTo(m);
      this.danced(key, '', 1);
      return true;
    }
    if (m.why === 'entity' && m.ent) this.interact(m.ent);
    this.stumble(`${key}: ${m.why}`);
    return false;
  }

  private leap(key: string, arg: string, count: number, again: boolean) {
    const m = resolveMotion(this.map, this.x, this.y, key, arg, count, again);
    if (!m.ok) return this.stumble(`${key}${arg}: ${m.why}`);
    if (JUMP_MOTIONS.has(key)) setMark(this.book, "'", this.here());
    this.moveTo(m);
    this.danced(key, arg, count);
  }

  private markJump(name: string) {
    if (!isMarkName(name) && name !== "'" && name !== '`') return this.stumble(`'${name}: not a mark`);
    const spot = getMark(this.book, name, this.map.id);
    if (!spot || spot.map !== this.map.id) return this.stumble('E20: Mark not set');
    const m = jumpTo(this.map, this.x, this.y, spot.x, spot.y);
    if (!m.ok) return this.stumble(`'${name}: ${m.why}`);
    setMark(this.book, "'", this.here());
    this.moveTo(m);
  }

  private promptKey(tok: string) {
    const p = this.prompt!;
    if (tok === '<Esc>') this.prompt = null;
    else if (tok === '<BS>') p.text = p.text.slice(0, -1);
    else if (tok === '<CR>') {
      this.prompt = null;
      if (p.kind === 'search') this.runSearch(p.back, p.text, p.count);
    } else if (tok.length === 1) p.text += tok;
  }

  private runSearch(back: boolean, text: string, count: number) {
    const parsed = parseSearch(text, back ? '?' : '/');
    if (!parsed) return this.stumble('E488: Trailing characters');
    const pattern = parsed.pattern || this.book.lastSearch?.pattern || '';
    if (!pattern) return this.stumble('E35: No previous regular expression');
    const offset = lastOffset(text, this.book.lastSearch) ?? parsed.offset;
    this.book.lastSearch = { pattern, back, offset };
    this.searchJump(pattern, back, count, offset);
  }

  private searchJump(pattern: string, back: boolean, count: number, offset: SearchOffset, from?: { x: number; y: number }) {
    const m = searchMotion(this.map, this.x, this.y, pattern, back, count, offset, from);
    if (!m.ok) return this.stumble(`/${pattern}: ${m.why}`);
    setMark(this.book, "'", this.here());
    this.moveTo(m);
  }

  private moveTo(m: Extract<Motion, { ok: true }>) {
    if (m.x !== this.x) this.facing = [Math.sign(m.x - this.x), 0];
    else if (m.y !== this.y) this.facing = [0, Math.sign(m.y - this.y)];
    this.x = m.x;
    this.y = m.y;
    this.gates.tick(this.map, this.x, this.y);
    if (!this.dancing) homing(this.map, this.x, this.y, this.flags);
  }

  private interact(e: Ent) {
    const d = e.def;
    if (d.t === 'lever') {
      const door = this.map.ents.find((p) => p.id === d.opens);
      if (door) this.gates.lift(door, d.moves);
    } else if (d.t === 'chest' && !this.opened.includes(e.id)) {
      this.opened.push(e.id);
      for (const r of d.runes ?? []) if (!this.runes.includes(r)) this.runes.push(r);
    }
  }

  private play(name: string, count: number) {
    const p = playback(this.book, name, count);
    if (!p.ok) return this.stumble(p.error);
    if (this.dancing) {
      // a dance called from inside a dance plays first, as typeahead does in Vim
      this.sent += p.keys.length;
      if (this.sent > MAX_PLAYBACK) return this.stumble('Interrupted');
      this.replay.unshift(...p.keys);
      return;
    }
    this.dancing = true;
    this.sent = p.keys.length;
    this.replay.push(...p.keys);
    this.watching = watchers(this.map, this.x, this.y, this.flags);
  }

  /** A move of the hero: when it is part of a playback, the watching drones copy it. */
  private danced(key: string, arg: string, count: number) {
    if (!this.dancing) return;
    follow(this.map, this.watching, key, arg, count);
    melt(this.map, this.flags);
  }

  private stumble(why: string) {
    if (!this.dancing) return;
    this.stumbles.push(why);
    this.replay.length = 0;
    this.endDance();
  }

  private endDance() {
    if (this.replay.length) return;
    this.dancing = false;
    this.watching = [];
  }
}
