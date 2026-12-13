import { describe, expect, it } from 'vitest';
import { KeyGate, QUEUE_MAX } from '../src/battle/encounters/keygate';

describe('KeyGate: held keys and keys typed in pauses', () => {
  it('a held key repeats into the live round that took its press, and nowhere else', () => {
    const g = new KeyGate();
    g.goLive();
    expect(g.admit('j', false)).toBe(true);
    expect(g.admit('j', true)).toBe(true);
    expect(g.admit('j', true)).toBe(true);
    // a repeat of another key was pressed before this round took anything (a card, a pause, the world)
    expect(g.admit('l', true)).toBe(false);
    // the round stops being live (a hit, a hurt, a demo) and goes live again: the old press repeats no more
    g.goLive();
    expect(g.admit('j', true)).toBe(false);
    expect(g.admit('k', false)).toBe(true);
    expect(g.admit('k', true)).toBe(true);
  });

  it('a key held from before the round went live never repeats into it', () => {
    const g = new KeyGate();
    // pressed in a pause: queued, not taken by a round
    g.hold('l', false, null);
    g.goLive();
    expect(g.replay(null)).toEqual([]);
    expect(g.admit('l', true)).toBe(false);
  });

  it('a repeat that rings the bell ends its press: one held key pays at most once', () => {
    const g = new KeyGate();
    g.goLive();
    g.admit('j', false);
    expect(g.admit('j', true)).toBe(true);
    g.stop();
    expect(g.admit('j', true)).toBe(false);
    expect(g.admit('j', false)).toBe(true);
  });

  it('keys typed in a pause replay only into the buffer they were typed at', () => {
    const g = new KeyGate();
    const before = {};
    const after = {};
    for (const k of 'A!') g.hold(k, false, before);
    g.hold('x', true, before);
    // a hurt pause that deals a new challenge (Hard), or retries with a fresh buffer: nothing replays
    expect(g.replay(after)).toEqual([]);
    expect(g.replay(before)).toEqual([]);
    // a boss phase keeps its buffer through a hurt: what was typed at it lands in it
    for (const k of 'A!') g.hold(k, false, before);
    expect(g.replay(before)).toEqual(['A', '!']);
    // keys typed with no buffer on screen (the intro, a lesson card's round still to come) never replay
    g.hold('<CR>', false, null);
    expect(g.replay(null)).toEqual([]);
  });

  it('keeps at most QUEUE_MAX keys, and clear() forgets them', () => {
    const g = new KeyGate();
    const at = {};
    for (let i = 0; i < QUEUE_MAX + 5; i++) g.hold('x', false, at);
    expect(g.replay(at)).toHaveLength(QUEUE_MAX);
    g.hold('x', false, at);
    g.clear();
    expect(g.replay(at)).toEqual([]);
  });
});
