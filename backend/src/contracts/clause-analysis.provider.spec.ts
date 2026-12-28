import {
  KeywordRulesClauseAnalysisProvider,
  OpenAICompatibleClauseAnalysisProvider,
  createClauseAnalysisProvider,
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


describe('configured clause analysis providers', () => {
  it('keeps keyword rules as the default provider', () => {
    expect(createClauseAnalysisProvider({}).providerId).toBe('keyword-rules');
  });

  it('rejects unknown provider configuration', () => {
    expect(() => createClauseAnalysisProvider({ CLAUSE_ANALYSIS_PROVIDER: 'unknown' }))
      .toThrow('must be keyword-rules or openai-compatible');
  });

  it('requires credentials and model configuration for remote analysis', () => {
    expect(() => createClauseAnalysisProvider({ CLAUSE_ANALYSIS_PROVIDER: 'openai-compatible' }))
      .toThrow('API key is required');
  });

  it('parses a remote completion and stamps model and prompt provenance', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{
          message: {
            content: JSON.stringify({
              suggestions: [{
                sequence: 1,
                category: 'PAYMENT',
                matchedEvidence: 'pay',
                startOffset: 19,
                endOffset: 22,
              }],
            }),
          },
        }],
      }),
    } as Response);
    try {
      const provider = new OpenAICompatibleClauseAnalysisProvider({
        apiKey: 'test-secret',
        baseUrl: 'https://api.example.test/v1',
        model: 'test-model',
      });
      const result = await provider.analyze([{
        sequence: 1,
        text: 'The customer shall pay all invoices.',
        startOffset: 0,
      }]);
      expect(result).toEqual([expect.objectContaining({
        sequence: 1,
        category: 'PAYMENT',
        matchedEvidence: 'pay',
        startOffset: 19,
        endOffset: 22,
        methodVersion: 'OPENAI_COMPATIBLE:test-model:CLAUSE_ANALYSIS_PROMPT_V1',
      })]);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://api.example.test/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({ authorization: 'Bearer test-secret' }),
        }),
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('rejects non-HTTPS remote endpoints', () => {
    expect(() => new OpenAICompatibleClauseAnalysisProvider({
      apiKey: 'test-secret',
      baseUrl: 'http://api.example.test/v1',
      model: 'test-model',
    })).toThrow('must use HTTPS');
  });
});
