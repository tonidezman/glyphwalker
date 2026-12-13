/**
 * Tally Crab duels: every repair wants a count (`3dd`, `d4w`, `5j`, `3J`). The crab's tally rule refuses the
 * same command a third time in a row, so each solution here is verified to pass it. All text is original.
 */
import type { Challenge } from '../../challenges';

const at = (row: number, col: number) => ({ row, col });
const lines = (...l: string[]) => l.join('\n');

const edit = (id: string, skills: string[], prompt: string, text: string, target: string, solution: string, best?: string): Challenge => ({
  kind: 'edit',
  id: `crab.${id}`,
  skills,
  prompt,
  text,
  target,
  cursor: at(0, 0),
  solution,
  ...(best ? { best } : {}),
});

export const TALLY_DUELS: Challenge[] = [
  edit('junk-lines', ['count', 'dd'], 'Three junk lines washed in. Delete them with one count.', lines('tide: low', '~~~~~~~', '~ ~ ~ ~', '~~~~~~~', 'shells: 12'), lines('tide: low', 'shells: 12'), 'j3dd'),
  edit('sand-words', ['count', 'dw'], 'Four words of sand clog the sentence. Delete them in one go.', 'the crab walks sand sand sand sand sideways', 'the crab walks sideways', '3wd4w'),
  edit('broken-line', ['count', 'J'], 'The sentence broke over three lines. Join it back together.', lines('pull the', 'net in', 'slowly'), 'pull the net in slowly', '3J'),
  edit('rope', ['count', 'x'], 'The rope should be four dashes long. Cut the rest.', 'rope: ------------', 'rope: ----', 'f-8x', '$8X'),
  edit('ladder', ['count', 'yy', 'p'], 'The ladder lost three rungs. Put them back.', lines('top', '|=|', 'bottom'), lines('top', '|=|', '|=|', '|=|', '|=|', 'bottom'), 'jyy3p', 'jY3p'),
  edit('recipe', ['count', '>>'], 'Indent the three steps under the recipe.', lines('kelp soup:', 'boil water', 'add kelp', 'stir twice'), lines('kelp soup:', '  boil water', '  add kelp', '  stir twice'), 'j3>>'),
  edit('grumpy', ['count', 'cw'], 'Three grumpy words: change them all to one happy word.', 'mood: grumpy grumpy grumpy crab', 'mood: happy crab', '2wc3whappy<Esc>'),
  edit('shout', ['count', '~'], 'Shout the warning: capitalise its first four letters.', 'warn: the tide is rising', 'WARN: the tide is rising', '4~'),
  edit('chorus', ['count', 'yy', 'p', 'G'], 'Copy the three-line chorus to the very end.', lines('chorus:', 'click click', 'scuttle', 'click', 'verse: the end'), lines('chorus:', 'click click', 'scuttle', 'click', 'verse: the end', 'click click', 'scuttle', 'click'), 'j3yyGp'),
  edit('crossed-out', ['count', 'dd'], 'Remove the three crossed-out lines.', lines('list:', 'crab', 'shrimp', 'x-x-x-x', 'x x x x', 'x-x-x-x', 'lobster'), lines('list:', 'crab', 'shrimp', 'lobster'), '3j3dd'),
  {
    kind: 'reach',
    id: 'crab.pier-post',
    skills: ['count', 'j', 'w'],
    prompt: 'A weak point hides five lines down, three words in. Strike it!',
    text: lines('one claw', 'two claws', 'shell count', 'sand dollar', 'kelp bed', 'the old pier post', 'low tide'),
    cursor: at(0, 0),
    goal: at(5, 13),
    solution: '5j3w',
  },
  {
    kind: 'reach',
    id: 'crab.tide-mark',
    skills: ['count', 'k', 'e'],
    prompt: 'A weak point hides four lines up, at the end of the second word. Strike it!',
    text: lines('high water', 'the tide mark', 'is green with weed', 'and the rocks', 'are dry by noon', 'so the crabs come out'),
    cursor: at(5, 0),
    goal: at(1, 7),
    solution: '4k2e',
  },
];
