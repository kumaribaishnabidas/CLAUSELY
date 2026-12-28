export interface ClauseSuggestionCandidate {
  sequence: number;
  category: string;
  matchedEvidence: string;
  startOffset: number;
  endOffset: number;
  methodVersion: string;
}

const rules: Array<{ category: string; pattern: RegExp }> = [
  { category: 'PAYMENT', pattern: /\b(payment|pay|invoice|fees|fee|consideration|amount due|late payment)\b/i },
  { category: 'TERMINATION', pattern: /\b(terminate|termination|expires|expiration|early exit)\b/i },
  { category: 'CONFIDENTIALITY', pattern: /\b(confidential|non-disclosure|disclose|proprietary information)\b/i },
  { category: 'LIABILITY', pattern: /\b(liability|liable|damages|limitation of liability)\b/i },
  { category: 'INDEMNIFICATION', pattern: /\b(indemnif(?:y|ication)|hold harmless)\b/i },
  { category: 'INTELLECTUAL_PROPERTY', pattern: /\b(intellectual property|copyright|patent|trademark|ownership of work)\b/i },
  { category: 'DATA_PROTECTION', pattern: /\b(personal data|data protection|privacy|data controller|data processor)\b/i },
  { category: 'GOVERNING_LAW', pattern: /\b(governing law|jurisdiction|venue|courts of)\b/i },
  { category: 'RENEWAL', pattern: /\b(renewal|automatically renew|renewal term)\b/i },
];

export function suggestClauseCategories(
  clauses: Array<{ sequence: number; text: string; startOffset: number }>,
): ClauseSuggestionCandidate[] {
  const suggestions: ClauseSuggestionCandidate[] = [];
  for (const clause of clauses) {
    for (const rule of rules) {
      const match = rule.pattern.exec(clause.text);
      if (!match || match.index === undefined) continue;
      suggestions.push({
        sequence: clause.sequence,
        category: rule.category,
        matchedEvidence: match[0],
        startOffset: clause.startOffset + match.index,
        endOffset: clause.startOffset + match.index + match[0].length,
        methodVersion: 'KEYWORD_RULES_V1',
      });
    }
  }
  return suggestions;
}
