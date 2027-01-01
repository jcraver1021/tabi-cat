import {readNotation} from './notation.ts';
import type {Token} from './types.ts';

const HEADER =
  /\[\s*([A-Za-z0-9_+#=:-]+)\s+"((?:[^"\\\n]|\\.|"(?![ \t]*(?:\]|\n|$)))*)"[ \t]*\]/y;
const HEADER_LINE = /\n[ \t]*\[\s*[A-Za-z0-9_+#=:-]+\s+"/;
const REST_OF_LINE = /.*/y;
/** Keeps "1. ..." whole. "[" splits a word only at a header, or "N[f3" would become legal. */
const PIECE =
  /\d+\.?[ \t]*(?:\.{2,}|…)|\$\d*|[!?]+|\*|(?:(?!\[\s*[A-Za-z0-9_+#=:-]+\s+")[^\s{}();$!?*])+|./uy;

type Content = Token extends infer T
  ? T extends Token
    ? Omit<T, 'line' | 'afterBlank'>
    : never
  : never;

export function* tokenize(input: string): Generator<Token, void, undefined> {
  const text = input.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  let at = 0;
  let line = 1;
  let lineStart = true;
  let afterBlank = false;
  let previous: Token['type'] | undefined;

  const match = (pattern: RegExp): RegExpExecArray | null => {
    pattern.lastIndex = at;
    return pattern.exec(text);
  };

  while (at < text.length) {
    const char = text[at];
    if (char === '\n') {
      if (lineStart) afterBlank = true;
      lineStart = true;
      line++;
      at++;
      continue;
    }
    // Leaves lineStart alone, so a line of spaces is blank.
    if (/\s/.test(char)) {
      at++;
      continue;
    }

    // Complete headers count anywhere, broken ones only where expected.
    const header = char === '[' ? match(HEADER) : null;
    const expectsHeader =
      lineStart || previous === 'header' || previous === 'result';

    let contents: Content[];
    let length: number;
    const escaped = char === '%' && (at === 0 || text[at - 1] === '\n');
    if (escaped) {
      length = match(REST_OF_LINE)![0].length;
      contents = [
        {type: 'ignored', message: 'Skipped an escaped line (starting with %)'},
      ];
    } else if (header || (char === '[' && expectsHeader)) {
      const whole = header?.[0] ?? match(REST_OF_LINE)![0];
      length = whole.length;
      contents = header
        ? [
            {
              type: 'header',
              name: header[1],
              value: header[2].replace(/\\(["\\])/g, '$1'),
            },
          ]
        : [{type: 'badHeader', text: whole.trim()}];
    } else if (char === '{') {
      const comment = readComment(text, at);
      length = comment.length;
      contents = [comment.content];
    } else if (char === ';') {
      const whole = match(REST_OF_LINE)![0];
      length = whole.length;
      contents = [{type: 'comment', text: whole.slice(1).trim()}];
    } else if (char === '(' || char === ')') {
      length = 1;
      contents = [{type: char === '(' ? 'open' : 'close'}];
    } else {
      const piece = match(PIECE)![0];
      length = piece.length;
      contents = readNotation(piece);
    }

    for (const content of contents) {
      yield {...content, line, afterBlank} as Token;
      previous = content.type;
      if (!escaped) afterBlank = false;
    }
    for (let i = at; i < at + length; i++) if (text[i] === '\n') line++;
    at += length;
    lineStart = text[at - 1] === '\n';
  }
}

function readComment(
  text: string,
  open: number
): {content: Content; length: number} {
  const start = open + 1;
  const close = text.indexOf('}', start);
  let end = close === -1 ? text.length : close;
  // A header inside a comment means the "}" is missing.
  const header = HEADER_LINE.exec(text.slice(start, end));
  if (header) end = start + header.index + 1;
  const comment = text.slice(start, end);
  const closed = close !== -1 && !header;
  const problem = !closed
    ? 'unclosed'
    : comment.includes('{')
      ? 'containsBrace'
      : undefined;
  return {
    content: {type: 'comment', text: comment.trim(), ...(problem && {problem})},
    length: end - open + (closed ? 1 : 0),
  };
}
