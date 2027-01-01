import {describe, expect, it} from 'vitest';
import {tokenize} from './tokenize.ts';

const tokens = (text: string) => [...tokenize(text)];
const types = (text: string) => tokens(text).map(t => t.type);

describe('tokenize', () => {
  it('produces nothing for blank text', () => {
    expect(tokens('\ufeff \r\n\t\n')).toEqual([]);
  });

  it('records lines and blank lines, whatever the line endings', () => {
    const expected = [
      ['header', 1, false],
      ['move', 3, true],
      ['comment', 3, false],
      ['move', 5, false],
      ['move', 7, true],
    ];
    for (const newline of ['\n', '\r\n', '\r']) {
      const text = ['[A "1"]', '  ', 'e4 {two', 'lines}', 'e5', '', 'd4'].join(
        newline
      );
      expect(tokens(text).map(t => [t.type, t.line, t.afterBlank])).toEqual(
        expected
      );
    }
  });

  it('splits pieces that touch', () => {
    expect(types('1.e4!?(1.d4)$1{x}*')).toEqual([
      'number',
      'move',
      'nag',
      'open',
      'number',
      'move',
      'close',
      'nag',
      'comment',
      'result',
    ]);
  });

  it('reads headers with quotes, escapes and several on a line', () => {
    expect(tokens('[A "say \\"hi\\""] [B "a "b" c"]')).toMatchObject([
      {type: 'header', name: 'A', value: 'say "hi"'},
      {type: 'header', name: 'B', value: 'a "b" c'},
    ]);
    expect(tokens('[A "open]\ne4')).toMatchObject([
      {type: 'badHeader', text: '[A "open]'},
      {type: 'move'},
    ]);
  });

  it('reads a header after other text on the same line', () => {
    expect(types('e4 1-0 {x} [A "a"][B "b"]')).toEqual([
      'move',
      'result',
      'comment',
      'header',
      'header',
    ]);
    expect(types('1-0[A "a"]')).toEqual(['result', 'header']);
    expect(tokens('e4 [foo N[f3')).toMatchObject([
      {san: 'e4', kind: 'san'},
      {san: '[foo', kind: 'unreadable'},
      {san: 'N[f3', kind: 'unreadable'},
    ]);
  });

  it('reads both kinds of comment', () => {
    expect(tokens('{ a (b) } ; c } d\ne4')).toMatchObject([
      {type: 'comment', text: 'a (b)'},
      {type: 'comment', text: 'c } d'},
      {type: 'move'},
    ]);
  });

  it('stops an unclosed comment at the next header, or the end', () => {
    expect(tokens('{a\n[B "b"]\n{c}')).toMatchObject([
      {type: 'comment', text: 'a', problem: 'unclosed'},
      {type: 'header', name: 'B', line: 2},
      {type: 'comment', text: 'c'},
    ]);
    expect(tokens('{a e4')).toMatchObject([
      {text: 'a e4', problem: 'unclosed'},
    ]);
    expect(tokens('{a {b} e4')).toMatchObject([
      {text: 'a {b', problem: 'containsBrace'},
      {type: 'move'},
    ]);
  });

  it('treats % as an escape only in the first column', () => {
    expect(types('% e4\n %')).toEqual(['ignored', 'ignored']);
    expect(tokens('% e4\nd4')).toMatchObject([
      {message: 'Skipped an escaped line (starting with %)'},
      {san: 'd4'},
    ]);
  });
});
