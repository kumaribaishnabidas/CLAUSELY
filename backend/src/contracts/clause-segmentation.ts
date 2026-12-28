export interface ClauseSegment {
  sequence: number;
  text: string;
  startOffset: number;
  endOffset: number;
}

/**
 * Splits extracted text on blank lines while retaining exact source offsets.
 * Offsets are JavaScript UTF-16 code-unit positions and endOffset is exclusive.
 */
export function segmentParagraphs(source: string): ClauseSegment[] {
  const segments: ClauseSegment[] = [];
  const matches = source.matchAll(/\S[\s\S]*?(?=\r?\n[ \t]*\r?\n|$)/g);

  for (const match of matches) {
    if (match.index === undefined) continue;

    let endOffset = match.index + match[0].length;
    while (endOffset > match.index && /\s/.test(source[endOffset - 1])) {
      endOffset -= 1;
    }
    if (endOffset <= match.index) continue;

    segments.push({
      sequence: segments.length + 1,
      text: source.slice(match.index, endOffset),
      startOffset: match.index,
      endOffset,
    });
  }

  return segments;
}
