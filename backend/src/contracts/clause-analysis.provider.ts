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
