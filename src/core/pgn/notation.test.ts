import {expect, it} from 'vitest';
import {readNotation} from './notation.ts';

/** "$n" for symbols, "?" for unreadable words. */
const read = (text: string) =>
  readNotation(text).map(n => {
    if (n.type === 'move') return n.kind === 'unreadable' ? `?${n.san}` : n.san;
    if (n.type === 'nag') return `$${n.nag}`;
    if (n.type === 'number') return `${n.number}${n.blackToMove ? '...' : '.'}`;
    return n.type === 'result' ? `result ${n.result}` : n.type;
  });

it.each<[string, string[]]>([
  // Moves
  ['e4', ['e4']],
  ['Pe4', ['e4']],
  ['Ng1-f3', ['Ng1-f3']],
  ['e:d5', ['exd5']],
  ['e8=Q+', ['e8=Q+']],
  ['e8Q#', ['e8Q#']],
  ['Bxf3++', ['Bxf3+']],
  ['exf6e.p.', ['exf6']],
  ['0-0', ['O-O']],
  ['o–o–o+', ['O-O-O+']],
  // Moves with an evaluation attached
  ['e4=', ['e4', '$10']],
  ['Qe2+-', ['Qe2', '$18']],
  ['Qe2+=', ['Qe2', '$14']],
  ['0-0+-', ['O-O', '$18']],
  ['e:d5-+', ['exd5', '$19']],
  // Numbers
  ['12', ['12.']],
  ['1.', ['1.']],
  ['1...', ['1...']],
  ['1. ...', ['1...']],
  ['1…', ['1...']],
  ['1.e4', ['1.', 'e4']],
  ['8.0-0', ['8.', 'O-O']],
  // Symbols
  ['!?', ['$5']],
  ['$146', ['$146']],
  ['±', ['$16']],
  ['!!!', ['ignored']],
  ['$', ['ignored']],
  ['~', ['ignored']],
  // Results and null moves
  ['1-0', ['result 1-0']],
  ['0–1', ['result 0-1']],
  ['1/2-1/2', ['result 1/2-1/2']],
  ['½–½', ['result 1/2-1/2']],
  ['*', ['result *']],
  ['--', ['--']],
  ['0000', ['--']],
  // No information
  ['...', []],
  ['e.p.', []],
  // Not notation
  ['Nx9', ['?Nx9']],
  ['e4foo', ['?e4foo']],
  ['constructor', ['?constructor']],
])('reads %s', (text, expected) => {
  expect(read(text)).toEqual(expected);
});
