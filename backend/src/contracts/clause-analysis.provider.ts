import {
  ClauseSuggestionCandidate,
  suggestClauseCategories,
} from './clause-suggestions';

export interface ClauseAnalysisInput {
  sequence: number;
  text: string;
  startOffset: number;
}

export interface ClauseAnalysisProvider {
  readonly providerId: string;
  analyze(clauses: ClauseAnalysisInput[]): Promise<ClauseSuggestionCandidate[]>;
}

/**
 * Deterministic local provider. This is a rules-based baseline, not an AI model.
 * Keeping the worker dependent on this interface allows a separately configured
 * model provider to be introduced without coupling document processing to it.
 */
export class KeywordRulesClauseAnalysisProvider implements ClauseAnalysisProvider {
  readonly providerId = 'keyword-rules';

  async analyze(clauses: ClauseAnalysisInput[]): Promise<ClauseSuggestionCandidate[]> {
    return suggestClauseCategories(clauses);
  }
}

const allowedCategories = new Set([
  'PAYMENT',
  'TERMINATION',
  'CONFIDENTIALITY',
  'LIABILITY',
  'INDEMNIFICATION',
  'INTELLECTUAL_PROPERTY',
  'DATA_PROTECTION',
  'GOVERNING_LAW',
  'RENEWAL',
]);

/**
 * Treat provider output as untrusted structured data. Every suggestion must
 * point to an exact substring of the supplied source clause before persistence.
 */
export function validateClauseAnalysisSuggestions(
  clauses: ClauseAnalysisInput[],
  suggestions: ClauseSuggestionCandidate[],
): ClauseSuggestionCandidate[] {
  if (!Array.isArray(suggestions)) {
    throw new Error('Clause analysis provider returned a non-array result.');
  }

  const clausesBySequence = new Map(clauses.map((clause) => [clause.sequence, clause]));
  const seen = new Set<string>();

  for (const suggestion of suggestions) {
    if (!suggestion || typeof suggestion !== 'object') {
      throw new Error('Clause analysis provider returned an invalid suggestion.');
    }
    const clause = clausesBySequence.get(suggestion.sequence);
    if (!clause) {
      throw new Error('Clause analysis suggestion references an unknown clause sequence.');
    }
    if (!allowedCategories.has(suggestion.category)) {
      throw new Error('Clause analysis suggestion contains an unsupported category.');
    }
    if (
      !Number.isSafeInteger(suggestion.startOffset) ||
      !Number.isSafeInteger(suggestion.endOffset) ||
      suggestion.startOffset < clause.startOffset ||
      suggestion.endOffset <= suggestion.startOffset ||
      suggestion.endOffset > clause.startOffset + clause.text.length
    ) {
      throw new Error('Clause analysis suggestion contains invalid source offsets.');
    }
    if (
      typeof suggestion.matchedEvidence !== 'string' ||
      suggestion.matchedEvidence.length === 0 ||
      clause.text.slice(
        suggestion.startOffset - clause.startOffset,
        suggestion.endOffset - clause.startOffset,
      ) !== suggestion.matchedEvidence
    ) {
      throw new Error('Clause analysis suggestion evidence does not match the source text.');
    }
    if (
      typeof suggestion.methodVersion !== 'string' ||
      suggestion.methodVersion.trim().length === 0 ||
      suggestion.methodVersion.length > 100
    ) {
      throw new Error('Clause analysis suggestion is missing a valid method version.');
    }
    const identity = `${suggestion.sequence}:${suggestion.category}`;
    if (seen.has(identity)) {
      throw new Error('Clause analysis provider returned a duplicate clause category.');
    }
    seen.add(identity);
  }

  return suggestions;
}
