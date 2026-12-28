export interface ClauseSourceSnapshot {
  sequence: number;
  text: string;
  startOffset: number;
  endOffset: number;
}

export interface ClauseSourceCandidate extends ClauseSourceSnapshot {}

/**
 * Returns sequences whose source content is new or changed. Review decisions
 * can only be retained when the source text and both offsets remain identical.
 */
export function findChangedClauseSequences(
  existing: ClauseSourceSnapshot[],
  current: ClauseSourceCandidate[],
): number[] {
  const existingBySequence = new Map(existing.map((clause) => [clause.sequence, clause]));
  return current
    .filter((clause) => {
      const previous = existingBySequence.get(clause.sequence);
      return !previous ||
        previous.text !== clause.text ||
        previous.startOffset !== clause.startOffset ||
        previous.endOffset !== clause.endOffset;
    })
    .map((clause) => clause.sequence);
}
