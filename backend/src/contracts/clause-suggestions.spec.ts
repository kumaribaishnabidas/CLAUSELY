import { suggestClauseCategories } from './clause-suggestions';

describe('suggestClauseCategories', () => {
  it('returns exact evidence and absolute source offsets', () => {
    const source = 'The supplier shall pay all invoices within thirty days.';
    const result = suggestClauseCategories([{
      sequence: 2,
      text: source,
      startOffset: 120,
    }]);
    expect(result).toEqual([{
      sequence: 2,
      category: 'PAYMENT',
      matchedEvidence: 'pay',
      startOffset: 139,
      endOffset: 142,
      methodVersion: 'KEYWORD_RULES_V1',
    }]);
    expect(source.slice(result[0].startOffset - 120, result[0].endOffset - 120))
      .toBe(result[0].matchedEvidence);
  });

  it('can return multiple category candidates without assigning a legal risk score', () => {
    const result = suggestClauseCategories([{
      sequence: 1,
      text: 'Confidential information and personal data must be protected.',
      startOffset: 0,
    }]);
    expect(result.map((item) => item.category)).toEqual(['CONFIDENTIALITY', 'DATA_PROTECTION']);
    expect(result.every((item) => item.methodVersion === 'KEYWORD_RULES_V1')).toBe(true);
  });

  it('returns no suggestion when no configured terms match', () => {
    expect(suggestClauseCategories([{
      sequence: 1,
      text: 'The parties will meet next month.',
      startOffset: 0,
    }])).toEqual([]);
  });
});
