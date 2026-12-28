import { findChangedClauseSequences, findRemovedClauseSequences } from './clause-reconciliation';

describe('findChangedClauseSequences', () => {
  const source = [
    { sequence: 1, text: 'Payment is due.', startOffset: 0, endOffset: 15 },
    { sequence: 2, text: 'Either party may terminate.', startOffset: 17, endOffset: 44 },
  ];

  it('preserves review state for identical source segments', () => {
    expect(findChangedClauseSequences(source, [...source])).toEqual([]);
  });

  it('marks changed text for review reset', () => {
    expect(findChangedClauseSequences(source, [
      source[0],
      { ...source[1], text: 'Either party may end this agreement.' },
    ])).toEqual([2]);
  });

  it('marks changed offsets even when text is identical', () => {
    expect(findChangedClauseSequences(source, [
      { ...source[0], startOffset: 1, endOffset: 16 },
      source[1],
    ])).toEqual([1]);
  });

  it('marks newly introduced sequences as changed', () => {
    expect(findChangedClauseSequences(source, [
      ...source,
      { sequence: 3, text: 'Governing law applies.', startOffset: 46, endOffset: 68 },
    ])).toEqual([3]);
  });

  it('does not report removed clauses as changed current sequences', () => {
    expect(findChangedClauseSequences(source, [source[0]])).toEqual([]);
  });
});
