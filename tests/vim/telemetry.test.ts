import { describe, expect, it } from 'vitest';
import { type CommandEvent, Vim, parseKeys } from '../../src/vim';

/** The events reported while `keys` are fed, as "name kind [flags] :keys". */
function events(text: string | string[], keys: string): string[] {
  const out: string[] = [];
  const vim = new Vim({
    text: Array.isArray(text) ? text.join('\n') : text,
    onCommand: (e) => {
      const flags = [e.changed && 'changed', e.bell && 'bell', e.count && `count=${e.count}`, e.register && `reg=${e.register}`];
      out.push(`${e.name} ${e.kind}${flags.filter(Boolean).map((f) => ' ' + f).join('')} :${e.keys.join('')}`);
    },
  });
  vim.feedKeys(keys);
  return out;
}

describe('onCommand reports completed commands', () => {
  it('names operators, objects, counts, dot and undo', () => {
    expect(events('aa bb cc dd', '2dwciwX<Esc>w.u')).toEqual([
      'dw operator changed count=2 :2dw',
      'ciw operator changed :ciwX<Esc>',
      'w motion :w',
      '. other changed :.',
      'u other changed :u',
    ]);
  });

  it('folds aliases and drops character arguments', () => {
    expect(events('f(a) x', 'cibZ<Esc>fxrq2d)ma')).toEqual([
      'ci( operator changed :cibZ<Esc>',
      'f motion :fx',
      'r operator changed :rq',
      'd) operator bell count=2 :2d)',
      'm other :ma',
    ]);
  });

  it('reports registers and macros, not the commands a macro runs', () => {
    expect(events('abc', '"ayyqqxq@q')).toEqual([
      'yy operator reg=a :"ayy',
      'qq macro :qq',
      'x operator changed :x',
      'q macro :q',
      '@q macro changed :@q',
    ]);
  });

  it('reports Visual mode commands and motions', () => {
    expect(events('one two', 'vedV<Esc>')).toEqual([
      'v visual :v',
      'e motion :e',
      'v_d visual changed :d',
      'V visual :V',
      '<Esc> visual :<Esc>',
    ]);
    expect(events('one two', 'vawd')).toEqual(['v visual :v', 'v_aw visual :aw', 'v_d visual changed :d']);
  });

  it('names command lines by their command', () => {
    expect(events(['a b', 'a'], ':%s/a/x/g<CR>:2<CR>:norm! x<CR>:g/b/d<CR>:w<CR>/x<CR>')).toEqual([
      ':s ex changed ::%s/a/x/g<CR>',
      ':range ex ::2<CR>',
      ':normal ex changed ::norm! x<CR>',
      ':g ex changed ::g/b/d<CR>',
      ':w ex ::w<CR>',
      '/ motion bell :/x<CR>',
    ]);
  });

  it('splits an insert around its CTRL-O command', () => {
    expect(events('xyz', 'iab<C-o>~cd<Esc>')).toEqual([
      'i insert changed :iab<C-o>',
      '~ operator changed :~',
      'i insert changed :cd<Esc>',
    ]);
  });

  it('reports bells and cancelled commands', () => {
    expect(events('abc', 'd<Esc>j')).toEqual(['<Esc> other :d<Esc>', 'j motion bell :j']);
  });

  it('gives every key to exactly one event', () => {
    const keys = 'ifoo<CR>bar<Esc>yyp:s/o/0/g<CR>vjd"bp3J<C-o>g;qaxq@a.u';
    const seen: CommandEvent[] = [];
    const vim = new Vim({ text: 'one\ntwo\nthree', onCommand: (e) => seen.push(e) });
    vim.feedKeys(keys);
    expect(seen.flatMap((e) => e.keys)).toEqual(parseKeys(keys));
  });

  it('can be attached after construction', () => {
    const vim = new Vim({ text: 'abc' });
    const names: string[] = [];
    vim.onCommand = (e) => names.push(e.name);
    vim.feedKeys('xp');
    expect(names).toEqual(['x', 'p']);
  });
});
