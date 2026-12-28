import {
  KeywordRulesClauseAnalysisProvider,
  validateClauseAnalysisSuggestions,
} from './clause-analysis.provider';

describe('KeywordRulesClauseAnalysisProvider', () => {
  it('implements the provider contract with deterministic evidence offsets', async () => {
    const provider = new KeywordRulesClauseAnalysisProvider();
    const clauses = [{
      sequence: 1,
      text: 'The customer shall pay all invoices within thirty days.',
      startOffset: 120,
    }];
    const result = await provider.analyze(clauses);

    expect(provider.providerId).toBe('keyword-rules');
    expect(result).toEqual([expect.objectContaining({
      sequence: 1,
      category: 'PAYMENT',
      matchedEvidence: 'pay',
      startOffset: 139,
      endOffset: 142,
      methodVersion: 'KEYWORD_RULES_V1',
    })]);
    expect(validateClauseAnalysisSuggestions(clauses, result)).toEqual(result);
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

describe('validateClauseAnalysisSuggestions', () => {
  const clauses = [{ sequence: 4, text: 'The buyer shall pay the invoice.', startOffset: 50 }];
  const valid = {
    sequence: 4,
    category: 'PAYMENT',
    matchedEvidence: 'pay',
    startOffset: 66,
    endOffset: 69,
    methodVersion: 'TEST_V1',
  };

  it('rejects suggestions that reference an unknown clause', () => {
    expect(() => validateClauseAnalysisSuggestions(clauses, [{ ...valid, sequence: 99 }]))
      .toThrow('unknown clause sequence');
  });

  it('rejects evidence that is not an exact source substring', () => {
    expect(() => validateClauseAnalysisSuggestions(clauses, [{ ...valid, matchedEvidence: 'invoice' }]))
      .toThrow('does not match the source text');
  });

  it('rejects offsets outside the source clause', () => {
    expect(() => validateClauseAnalysisSuggestions(clauses, [{ ...valid, endOffset: 500 }]))
      .toThrow('invalid source offsets');
  });

  it('rejects unsupported categories and duplicate category suggestions', () => {
    expect(() => validateClauseAnalysisSuggestions(clauses, [{ ...valid, category: 'LEGAL_ADVICE' }]))
      .toThrow('unsupported category');
    expect(() => validateClauseAnalysisSuggestions(clauses, [valid, valid]))
      .toThrow('duplicate clause category');
  });

  it('rejects missing method version metadata', () => {
    expect(() => validateClauseAnalysisSuggestions(clauses, [{ ...valid, methodVersion: '' }]))
      .toThrow('valid method version');
  });
});
