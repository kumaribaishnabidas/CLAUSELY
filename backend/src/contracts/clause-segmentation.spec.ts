import { segmentParagraphs } from './clause-segmentation';

describe('segmentParagraphs', () => {
  it('splits on blank lines and preserves exact source offsets', () => {
    const source = '  Payment is due within 30 days.\nDetails remain here.\n\nTermination requires notice.  ';
    const segments = segmentParagraphs(source);

    expect(segments).toEqual([
      {
        sequence: 1,
        text: 'Payment is due within 30 days.\nDetails remain here.',
        startOffset: 2,
        endOffset: 2 + 'Payment is due within 30 days.\nDetails remain here.'.length,
      },
      {
        sequence: 2,
        text: 'Termination requires notice.',
        startOffset: source.indexOf('Termination'),
        endOffset: source.indexOf('Termination') + 'Termination requires notice.'.length,
      },
    ]);

    for (const segment of segments) {
      expect(source.slice(segment.startOffset, segment.endOffset)).toBe(segment.text);
    }
  });

  it('returns no segments for whitespace-only input', () => {
    expect(segmentParagraphs(' \n\n  \t ')).toEqual([]);
  });

  it('keeps a single paragraph as one segment', () => {
    expect(segmentParagraphs('One paragraph.\nStill one paragraph.')).toEqual([
      {
        sequence: 1,
        text: 'One paragraph.\nStill one paragraph.',
        startOffset: 0,
        endOffset: 'One paragraph.\nStill one paragraph.'.length,
      },
    ]);
  });

  it('numbers segments sequentially', () => {
    const segments = segmentParagraphs('First.\n\nSecond.\n\nThird.');
    expect(segments.map((segment) => segment.sequence)).toEqual([1, 2, 3]);
  });
});
