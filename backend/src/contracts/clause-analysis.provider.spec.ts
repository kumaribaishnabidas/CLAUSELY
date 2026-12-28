import { KeywordRulesClauseAnalysisProvider } from './clause-analysis.provider';

describe('KeywordRulesClauseAnalysisProvider', () => {
  it('implements the provider contract with deterministic evidence offsets', async () => {
    const provider = new KeywordRulesClauseAnalysisProvider();
    const result = await provider.analyze([{
      sequence: 1,
      text: 'The customer shall pay all invoices within thirty days.',
      startOffset: 120,
    }]);

    expect(provider.providerId).toBe('keyword-rules');
    expect(result).toEqual([expect.objectContaining({
      sequence: 1,
      category: 'PAYMENT',
      matchedEvidence: 'pay',
      startOffset: 140,
      endOffset: 143,
      methodVersion: 'KEYWORD_RULES_V1',
    })]);
  });

  it('returns no suggestions when there is no matching evidence', async () => {
    const provider = new KeywordRulesClauseAnalysisProvider();
    await expect(provider.analyze([{
      sequence: 1,
      text: 'The parties acknowledge receipt of this document.',
      startOffset: 0,
    }])).resolves.toEqual([]);
  });
});
