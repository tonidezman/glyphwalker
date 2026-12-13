import { describe, expect, it } from 'vitest';
import { type VimRow, expectLikeVim, run } from './helpers';

// Each VimRow was recorded by feeding the same keys to Vim 9.1 (vim -u DEFAULTS, sw=2 et).

// The = operator re-indents code made of { } blocks and ; statements as Vim's
// C-indenting does with sw=2; other code is refused (see src/vim/reindent.ts).
const REINDENT: VimRow[] = [
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '=G', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '  } else {', '    x = x + 1;', '  }', '  while (x < 9) {', '    x++;', '  }', '  return x;', '}'], [0,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], 'gg=G', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '  } else {', '    x = x + 1;', '  }', '  while (x < 9) {', '    x++;', '  }', '  return x;', '}'], [0,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], 'jj=G', [0,0], ['function f(x) {', 'if (x) {', '  return 1;', '} else {', '  x = x + 1;', '}', 'while (x < 9) {', '  x++;', '}', 'return x;', '}'], [2,2]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '4G==', [0,0], ['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [3,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '4G3==', [0,0], ['function f(x) {', 'if (x) {', 'return 1;', '} else {', '  x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [3,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '=ip', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '  } else {', '    x = x + 1;', '  }', '  while (x < 9) {', '    x++;', '  }', '  return x;', '}'], [0,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '3G=j', [0,0], ['function f(x) {', 'if (x) {', '  return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [2,2]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '3G=k', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [1,2]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '3GV3j=', [0,0], ['function f(x) {', 'if (x) {', '  return 1;', '} else {', '  x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [2,2]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '3GVj=j.', [0,0], ['function f(x) {', 'if (x) {', '  return 1;', '} else {', '  x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [3,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], 'gg=Gu', [0,0], ['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [0,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '=G`[', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '  } else {', '    x = x + 1;', '  }', '  while (x < 9) {', '    x++;', '  }', '  return x;', '}'], [0,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '=G`]', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '  } else {', '    x = x + 1;', '  }', '  while (x < 9) {', '    x++;', '  }', '  return x;', '}'], [10,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], 'jj=G`.', [0,0], ['function f(x) {', 'if (x) {', '  return 1;', '} else {', '  x = x + 1;', '}', 'while (x < 9) {', '  x++;', '}', 'return x;', '}'], [2,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], 'ggVG=', [0,0], ['function f(x) {', '  if (x) {', '    return 1;', '  } else {', '    x = x + 1;', '  }', '  while (x < 9) {', '    x++;', '  }', '  return x;', '}'], [0,0]],
    [['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], '5G=%', [0,0], ['function f(x) {', 'if (x) {', 'return 1;', '} else {', 'x = x + 1;', '}', 'while (x < 9) {', 'x++;', '}', 'return x;', '}'], [4,0]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], 'gg=G', [0,0], ['int main() {', '  int a = 1;', '  a++;', '  {', '    b = a;', '  }', '  do {', '    a--;', '  } while (a > 0);', '  return 0;', '}'], [0,0]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], '2G==', [0,0], ['int main() {', '  int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], [1,2]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], '3G==', [0,0], ['int main() {', '    int a = 1;', '    a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], [2,4]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], '2G=4j', [0,0], ['int main() {', '  int a = 1;', '  a++;', '  {', '    b = a;', '  }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], [1,2]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], 'jjjj==', [0,0], ['int main() {', '    int a = 1;', '        a++;', '  {', '    b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], [4,4]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], 'G=gg', [0,0], ['int main() {', '  int a = 1;', '  a++;', '  {', '    b = a;', '  }', '  do {', '    a--;', '  } while (a > 0);', '  return 0;', '}'], [0,0]],
    [['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', 'a--;', '} while (a > 0);', 'return 0;', '}'], '8G==', [0,0], ['int main() {', '    int a = 1;', '        a++;', '  {', 'b = a;', '      }', '  do {', '    a--;', '} while (a > 0);', 'return 0;', '}'], [7,4]],
    [['x = 1;', '  y = 2;', 'z;'], '2j==', [0,0], ['x = 1;', '  y = 2;', '  z;'], [2,2]],
    [['  if (a) {', '      x;', '    }', 'y;'], '3j==', [0,0], ['  if (a) {', '      x;', '    }', 'y;'], [3,0]],
    [['{', '    if (a) {', '      x;', '      }', 'y;', '}'], '4j==', [0,0], ['{', '    if (a) {', '      x;', '      }', '    y;', '}'], [4,4]],
    [['   a;', '{', 'b;', '}'], 'j=G', [0,0], ['   a;', '{', '  b;', '}'], [1,0]],
    [['   a;', '   {', 'b;', '}'], 'jj=G', [0,0], ['   a;', '   {', '     b;', '   }'], [2,5]],
    [['{', '    a;', '', '  b;', '}'], '3j==', [0,0], ['{', '    a;', '', '    b;', '}'], [3,4]],
    [['  int f() {', '   y;', '  }', '   int g() {', 'x;', '}'], '3j=G', [0,0], ['  int f() {', '   y;', '  }', 'int g() {', '  x;', '}'], [3,0]],
    [['if (a) {', '    s = "hi";', '\tprint(s);', '}'], 'gg=G', [0,0], ['if (a) {', '  s = "hi";', '  print(s);', '}'], [0,0]],
];

describe('= re-indents like Vim', () => {
  it.each<VimRow>(REINDENT)('%j %s', (...row) => expectLikeVim(row));

  it('reports how many lines it indented', () => {
    expect(run(['{', 'a;', 'b;', '}'], '=G').vim.message).toBe('4 lines indented ');
  });

  it.each<[string | string[], string, RegExp]>([
    [['if (a)', 'b;'], '=G', /line 1: a line not ending in ; { or }/],
    [['{', '// note', '}'], '=G', /comments/],
    [['f(a,', 'b);'], '=G', /line 1/],
    [['{', 'case 1:', '}'], '=G', /labels/],
    [['x = {', '1;', '};'], '=G', /initializer braces/],
    [['{ a; }'], '==', /braces inside a line/],
    [['while (a) {', '} else {', '}'], '=G', /an else without its if/],
  ])('refuses %j %s', (text, keys, why) => {
    const r = run(text, keys);
    expect(r.result.bell).toBe(true);
    expect(r.vim.message).toMatch(/^= \(re-indent\) only works here/);
    expect(r.vim.message).toMatch(why);
    expect(r.lines).toEqual(Array.isArray(text) ? text : [text]);
  });

  it('can be repeated with .', () => {
    expect(run(['{', '    a;', 'b;', '}'], 'j==j.').lines).toEqual(['{', '  a;', '  b;', '}']);
  });
});
