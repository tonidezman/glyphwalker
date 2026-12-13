/**
 * Which keys reach a battle's round, and when. The game repeats a held key itself, about twenty times a second,
 * so without this gate one held key would turn lesson cards, end demos, flood a round it was never meant for, or
 * ring the bell (half a heart each on Hardcore) at every repeat. Keys typed in a pause (the intro, a hit, a hurt,
 * a new phase) only ever land in the buffer that was on screen when they were typed.
 * No DOM: the scene asks, the tests check.
 */

/** Keys typed in pauses are kept, up to this many. */
export const QUEUE_MAX = 40;

export class KeyGate {
  /** Bumped every time a round goes live: begun, resumed after a demo, or retried after a hurt. */
  private live = 0;
  /** The press the live round took: only its repeats follow it in, and only until the round stops being live. */
  private press: { tok: string; live: number } | null = null;
  /** Keys typed in a pause, each with the buffer (attempt) that was on screen. */
  private queue: { tok: string; at: object | null }[] = [];

  /** A round has gone live (call before replaying the queue into it). */
  goLive() {
    this.live++;
    this.press = null;
  }

  /**
   * May the live round take `tok`? Always for a fresh press, which the gate remembers; a repeat only while it
   * repeats that same press in the same live stretch. A key held from before the round went live (a card, a
   * pause, another scene) never repeats into it.
   */
  admit(tok: string, repeat: boolean): boolean {
    if (!repeat) {
      this.press = { tok, live: this.live };
      return true;
    }
    return this.press !== null && this.press.tok === tok && this.press.live === this.live;
  }

  /** The repeat just admitted was refused or rang the bell: that press repeats no more (until pressed again). */
  stop() {
    this.press = null;
  }

  /** A fresh key typed while the battle is paused, typed at buffer `at` (null: none on screen). Repeats are dropped. */
  hold(tok: string, repeat: boolean, at: object | null) {
    if (!repeat && this.queue.length < QUEUE_MAX) this.queue.push({ tok, at });
  }

  /** The keys that were typed at buffer `at`, in order, to replay into it now; every other key is dropped. */
  replay(at: object | null): string[] {
    const q = this.queue;
    this.queue = [];
    return at === null ? [] : q.filter((k) => k.at === at).map((k) => k.tok);
  }

  /** Forget the queued keys. */
  clear() {
    this.queue = [];
  }
}
