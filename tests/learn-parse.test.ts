import { describe, expect, it } from 'vitest';
import { parseCommands, skillsOf, skillsOfTag } from '../src/learn/parse';
import { BELTS, forgeTags, isSkill, skillById, SKILLS } from '../src/learn/skills';

/** Drill recipes with their placeholders filled by fixed stand-ins. */
const sample = (recipe: string) =>
  recipe.replace(/‹c›|‹b›/g, 'o').replace(/‹lw›|‹w›/g, 'moss').replace(/‹W›|‹LW›/g, 'MOSS').replace(/‹t›/g, 'ink').replace(/‹x›/g, '-');

const keysOf = (s: string) => parseCommands(s).map((c) => c.keys.join(''));

describe('skill taxonomy', () => {
  it('has about 120 skills with unique ids in nine belts', () => {
    expect(SKILLS.length).toBeGreaterThanOrEqual(100);
    expect(SKILLS.length).toBeLessThanOrEqual(130);
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    expect(BELTS.map((b) => b.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const b of BELTS) expect(SKILLS.some((s) => s.belt === b.n)).toBe(true);
  });

  it('gives every skill a name, example keys, a short description and a family id', () => {
    for (const s of SKILLS) {
      expect(s.id, s.id).toMatch(/^(mo|op|to|ct|dot|put|reg|mac|vis|mk|se|ex|num|cs|jn|un|in)\.[a-z0-9-]+$/);
      expect(s.name.length, s.id).toBeGreaterThan(2);
      expect(s.keys.length, s.id).toBeGreaterThan(0);
      expect(s.about.length, s.id).toBeLessThanOrEqual(110);
    }
  });

  it('only names prerequisites that exist, in the same belt or an earlier one, without cycles', () => {
    for (const s of SKILLS)
      for (const p of s.prereqs) {
        const q = skillById(p);
        expect(q, `${s.id} needs ${p}`).toBeDefined();
        expect(q!.belt, `${s.id} needs ${p}`).toBeLessThanOrEqual(s.belt);
      }
    const state = new Map<string, 'open' | 'done'>();
    const visit = (id: string) => {
      expect(state.get(id), `cycle through ${id}`).not.toBe('open');
      if (state.get(id) === 'done') return;
      state.set(id, 'open');
      for (const p of skillById(id)!.prereqs) visit(p);
      state.set(id, 'done');
    };
    for (const s of SKILLS) visit(s.id);
  });

  it('maps every Forge tag back to its skill (or, for a shared tag like the dot, to a skill it builds on)', () => {
    const below = (id: string): string[] => skillById(id)!.prereqs.flatMap((p) => [p, ...below(p)]);
    for (const s of SKILLS)
      for (const tag of s.tags ?? []) {
        const ids = skillsOfTag(tag);
        expect([s.id, ...below(s.id)].some((p) => ids.includes(p)), `${s.id} tag ${tag}: ${ids}`).toBe(true);
      }
    expect(forgeTags(['op.x', 'to.word'])).toEqual(['x', 'X', 'ciw', 'diw', 'yiw']);
  });

  it('reads every drill recipe as using its skill', () => {
    for (const s of SKILLS) for (const d of s.drills ?? []) expect(skillsOf(sample(d)), `${s.id}: ${d}`).toContain(s.id);
  });
});

describe('splitting a key log into commands', () => {
  it('keeps counts, registers, operators, motions and typed text together', () => {
    expect(keysOf('3wd2w"ayyciwfoo<Esc>')).toEqual(['3w', 'd2w', '"ayy', 'ciwfoo<Esc>']);
    expect(keysOf('fxdt;F(')).toEqual(['fx', 'dt;', 'F(']);
    expect(keysOf('/foo<CR>nN*')).toEqual(['/foo<CR>', 'n', 'N', '*']);
    expect(keysOf(':%s/a/b/g<CR>jA;<Esc>')).toEqual([':%s/a/b/g<CR>', 'j', 'A;<Esc>']);
    expect(keysOf('vjjdVkyp')).toEqual(['vjjd', 'Vky', 'p']);
    expect(keysOf('qaA;<Esc>jq3@a')).toEqual(['qa', 'A;<Esc>', 'j', 'q', '3@a']);
  });

  it('reads Insert-mode text as text, not commands', () => {
    const [c] = parseCommands('idd dw<Esc>');
    expect(c.keys.join('')).toBe('idd dw<Esc>');
    expect(c.skills).toEqual(['in.insert']);
  });

  it('accepts tokens as well as Vim notation', () => {
    expect(parseCommands(['d', 'i', 'w']).map((c) => c.skills)).toEqual([['to.word']]);
  });

  it('labels what each command does', () => {
    const kinds = parseCommands('wdwiX<Esc>vd:q<CR>ma@q').map((c) => c.kind);
    expect(kinds).toEqual(['motion', 'edit', 'insert', 'visual', 'ex', 'mark', 'macro']);
  });

  it('tolerates a log that stops in the middle of a command', () => {
    expect(skillsOf('d')).toEqual(['op.delete']);
    expect(skillsOf('ciwfo')).toEqual(['to.word']);
    expect(skillsOf(':s/a/')).toEqual([]);
    expect(skillsOf('"')).toEqual([]);
  });
});

describe('skills of a command', () => {
  const cases: [string, string[]][] = [
    // motions and counts
    ['jjk', ['mo.hjkl']],
    ['3w', ['mo.word', 'ct.motion']],
    ['5G', ['mo.goto-line']],
    ['G', ['mo.file-edge']],
    [':12<CR>', ['mo.goto-line']],
    ['f(;,', ['mo.find', 'mo.find-repeat']],
    ['T,', ['mo.till']],
    ['%', ['mo.match']],
    ['}', ['mo.paragraph']],
    ['^g_', ['mo.first-nonblank']],
    // operators and their targets
    ['dw', ['op.delete']],
    ['dd', ['op.delete-line']],
    ['3dd', ['op.delete-line', 'ct.operator']],
    ['d2w', ['op.delete', 'ct.operator']],
    ['dt;', ['op.find-target']],
    ['yt=', ['op.yank', 'op.find-target']],
    ['dj', ['op.line-range']],
    ['d%', ['op.match-target']],
    ['d/end<CR>', ['op.search-target', 'se.search']],
    ["d'a", ['mk.operate']],
    ['dvj', ['op.line-range', 'op.force']],
    ['cwnew<Esc>', ['op.change']],
    ['ccx<Esc>', ['op.change-line']],
    ['Cx<Esc>', ['op.change']],
    ['3sab<Esc>', ['op.subst-char', 'ct.operator']],
    ['>>', ['op.indent']],
    ['>ip', ['op.indent', 'to.paragraph']],
    ['gUiw', ['cs.operator', 'to.word']],
    ['g~~', ['cs.operator']],
    ['gUgU', ['cs.operator']],
    ['g??', ['cs.rot13']],
    ['4~', ['cs.tilde', 'ct.operator']],
    // text objects
    ['ciwx<Esc>', ['to.word']],
    ['daw', ['to.a-word']],
    ['daW', ['to.bigword']],
    ['di"', ['to.quote']],
    ['ci(x<Esc>', ['to.paren']],
    ['dab', ['to.paren']],
    ['di[', ['to.bracket']],
    ['daB', ['to.brace']],
    ['cit<Esc>', ['to.tag']],
    ['d2aw', ['to.a-word', 'to.nested']],
    ['yiw', ['op.yank', 'to.word']],
    // simple edits
    ['x', ['op.x']],
    ['4x', ['op.x', 'ct.operator']],
    ['rx', ['op.replace']],
    ['r<CR>', ['op.replace']],
    ['J', ['jn.join']],
    ['gJ', ['jn.raw']],
    ['<C-a>', ['num.step']],
    ['5<C-x>', ['num.count']],
    ['Rab<Esc>', ['op.overtype']],
    // insert entries
    ['ix<Esc>', ['in.insert']],
    ['A;<Esc>', ['in.line-ends']],
    ['Ox<Esc>', ['in.open']],
    ['3ix<Esc>', ['in.insert', 'ct.insert']],
    ['ax<C-[>', ['in.insert', 'in.escape']],
    ['ifoo<C-w>bar<Esc>', ['in.insert', 'in.erase']],
    ['A<C-r>a<Esc>', ['in.line-ends', 'reg.insert-paste']],
    ['o<C-r>/<Esc>', ['in.open', 'reg.insert-paste', 'reg.special']],
    ['gix<Esc>', ['mk.last-insert']],
    ['ia<C-o>3wb<Esc>', ['in.insert', 'mo.word', 'ct.motion']],
    // undo
    ['u', ['un.undo']],
    ['<C-r>', ['un.redo']],
    ['3u', ['un.undo', 'un.chunks']],
    // registers and puts
    ['"ayy', ['reg.named', 'op.yank']],
    ['"Ayy', ['reg.append', 'op.yank']],
    ['"0p', ['reg.yank0', 'put.put']],
    ['"2p', ['reg.numbered', 'put.put']],
    ['"_dd', ['reg.blackhole', 'op.delete-line']],
    ['":p', ['reg.special', 'put.put']],
    ['3p', ['put.put', 'put.count']],
    ['gp', ['put.put', 'put.count']],
    ['xp', ['op.x', 'put.put', 'put.swap']],
    ['ddp', ['op.delete-line', 'put.put', 'put.swap']],
    ['dwwP', ['op.delete', 'mo.word', 'put.put', 'put.swap']],
    ['yyp', ['op.yank', 'put.put', 'put.dup']],
    ['yyjp', ['op.yank', 'mo.hjkl', 'put.put', 'put.linewise']],
    ['yiwP', ['op.yank', 'to.word', 'put.put']],
    // the dot
    ['x.', ['op.x', 'dot.repeat']],
    ['3.', ['dot.repeat', 'dot.count']],
    ['A;<Esc>j.', ['in.line-ends', 'mo.hjkl', 'dot.repeat', 'dot.move-repeat', 'dot.craft']],
    ['$a;<Esc>j.', ['mo.line-edge', 'in.insert', 'mo.hjkl', 'dot.repeat', 'dot.move-repeat']],
    ['*ciwx<Esc>n.', ['se.star', 'to.word', 'se.next', 'dot.repeat', 'dot.move-repeat', 'dot.search-formula', 'dot.craft']],
    ['Vj>.', ['vis.line', 'mo.hjkl', 'op.indent', 'dot.repeat', 'dot.count']],
    ['cgnx<Esc>.', ['dot.gn', 'dot.repeat']],
    // search
    ['/foo<CR>', ['se.search']],
    ['?foo<CR>', ['se.search']],
    ['/foo\\c<CR>', ['se.search', 'se.case']],
    ['/\\d\\+<CR>', ['se.search', 'se.regex-core']],
    ['/\\<in\\><CR>', ['se.search', 'se.regex-word']],
    ['/\\v(a|b)<CR>', ['se.search', 'se.regex-group']],
    ['/foo\\zsbar<CR>', ['se.search', 'se.regex-bounds']],
    ['//<CR>', ['se.reuse']],
    ['/foo<Esc>', []],
    ['#', ['se.star']],
    // Visual mode
    ['vjd', ['vis.char', 'mo.hjkl']],
    ['Vd', ['vis.line']],
    ['<C-v>jI# <Esc>', ['vis.block', 'mo.hjkl']],
    ['viwd', ['vis.char', 'vis.object', 'to.word']],
    ['vjokd', ['vis.char', 'mo.hjkl', 'vis.other-end']],
    ['veU', ['vis.char', 'mo.word-end', 'vis.ops']],
    ['gvd', ['vis.char', 'vis.reselect']],
    ['viwp', ['vis.char', 'vis.object', 'to.word', 'reg.visual-put']],
    ['Vj:s/a/b/<CR>', ['vis.line', 'mo.hjkl', 'vis.ex', 'ex.sub']],
    ['vjj<Esc>', []],
    ['vv', []],
    // marks
    ['ma', ['mk.set-jump']],
    ['`a', ['mk.set-jump']],
    ['``', ['mk.context']],
    ["'<", ['mk.visual']],
    // macros
    ['qaxjq', ['mac.record', 'op.x', 'mo.hjkl']],
    ['@a', ['mac.record']],
    ['@@', ['mac.repeat']],
    ['5@a', ['mac.record', 'mac.repeat']],
    ['qa0xjq', ['mac.record', 'mo.line-edge', 'op.x', 'mo.hjkl', 'mac.robust']],
    ['qaqqaxj@aq', ['mac.record', 'op.x', 'mo.hjkl', 'mac.recursive']],
    ['qAjq', ['mac.edit', 'mo.hjkl']],
    ['yyp<C-a>', ['op.yank', 'put.put', 'put.dup', 'num.step', 'num.sequence']],
    ['@:', ['ex.sub-repeat']],
    // the command line
    [':s/a/b/<CR>', ['ex.sub']],
    [':%s/a/b/g<CR>', ['ex.range', 'ex.sub']],
    [':2,5d<CR>', ['ex.range', 'ex.lines']],
    [':s//x/<CR>', ['ex.sub', 'se.reuse']],
    [':s/\\(a\\)b/\\1/<CR>', ['ex.sub', 'se.regex-group', 'ex.sub-special']],
    [':s/a/&&/<CR>', ['ex.sub', 'ex.sub-special']],
    [':s/a/\\r/<CR>', ['ex.sub', 'ex.sub-special']],
    [':s/a\\/b/x/<CR>', ['ex.sub']],
    ['&', ['ex.sub-repeat']],
    ['g&', ['ex.sub-repeat']],
    [':&&<CR>', ['ex.sub-repeat']],
    // flags beyond g, and a line count
    [':s/a/b/i<CR>', ['ex.sub', 'ex.sub-flags']],
    [':%s/a/b/gI<CR>', ['ex.range', 'ex.sub', 'ex.sub-flags']],
    [':%s/a/b/ge<CR>', ['ex.range', 'ex.sub', 'ex.sub-flags']],
    [':s/a/b/g 3<CR>', ['ex.sub', 'ex.sub-flags']],
    [':s/a/b/&<CR>', ['ex.sub', 'ex.sub-flags']],
    [':s/a/b/g|s/c/d/i<CR>', ['ex.sub', 'ex.chain', 'ex.sub-flags']],
    [':g/x/s/a/b/gi<CR>', ['ex.global', 'ex.global-cmd', 'ex.sub', 'ex.sub-flags']],
    [':co$<CR>', ['ex.move-copy']],
    [':.,+1m$<CR>', ['ex.range', 'ex.move-copy']],
    [':g/x/d<CR>', ['ex.global']],
    [':v/x/d<CR>', ['ex.global']],
    [':g/^/m0<CR>', ['ex.global', 'se.regex-core', 'ex.global-cmd', 'ex.move-copy']],
    [':g/x/norm A;<CR>', ['ex.global', 'ex.global-cmd', 'ex.normal', 'in.line-ends']],
    [':%norm @a<CR>', ['ex.range', 'ex.normal', 'mac.record', 'mac.parallel']],
    [':t.<CR>', ['ex.move-copy', 'put.dup']],
    [':m0<CR>', ['ex.move-copy']],
    [':j<CR>', ['ex.join-shift']],
    [':><CR>', ['ex.join-shift']],
    [':sort u<CR>', ['ex.sort']],
    [":'a,'bd<CR>", ['mk.operate', 'ex.address', 'ex.range', 'ex.lines']],
    [':/foo/d<CR>', ['ex.address', 'ex.range', 'ex.lines']],
    [':s/a/b/|s/c/d/<CR>', ['ex.sub', 'ex.chain']],
    [':s/<C-r><C-w>/x/<CR>', ['ex.cmdline-keys', 'reg.special', 'ex.sub']],
    ['3:d<CR>', ['ex.cmdline-keys', 'ex.range', 'ex.lines']],
    [':undo<CR>', ['un.undo']],
    [':w<CR>', []],
    [':s/a/b<Esc>', []],
  ];
  for (const [keys, want] of cases)
    it(keys, () => {
      expect(skillsOf(keys)).toEqual(want);
    });

  it('names only taxonomy skills', () => {
    for (const [keys] of cases) for (const id of skillsOf(keys)) expect(isSkill(id), `${keys}: ${id}`).toBe(true);
  });
});

describe('tags', () => {
  it('maps Challenge tags and taxonomy ids to skills', () => {
    expect(skillsOfTag('count')).toEqual(['ct.motion']);
    expect(skillsOfTag('dw')).toEqual(['op.delete']);
    expect(skillsOfTag('ci"')).toEqual(['to.quote']);
    expect(skillsOfTag(':s')).toEqual(['ex.sub']);
    expect(skillsOfTag('f')).toEqual(['mo.find']);
    expect(skillsOfTag('q')).toEqual(['mac.record']);
    expect(skillsOfTag('"a')).toEqual(['reg.named']);
    expect(skillsOfTag('to.word')).toEqual(['to.word']);
  });
});
