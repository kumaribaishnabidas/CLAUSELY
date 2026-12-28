import { resolveFinalContractProcessingStatus } from './contract-processing-status';

describe('resolveFinalContractProcessingStatus', () => {
  it('keeps a contract processing while any version remains pending or active', () => {
    expect(resolveFinalContractProcessingStatus(1, 0)).toBe('PROCESSING');
    expect(resolveFinalContractProcessingStatus(2, 1)).toBe('PROCESSING');
  });

  it('marks the contract failed when all versions finish and any version failed', () => {
    expect(resolveFinalContractProcessingStatus(0, 1)).toBe('FAILED');
    expect(resolveFinalContractProcessingStatus(0, 3)).toBe('FAILED');
  });

  it('marks the contract ready for review only when all versions completed successfully', () => {
    expect(resolveFinalContractProcessingStatus(0, 0)).toBe('READY_FOR_REVIEW');
  });

  it('rejects invalid counts', () => {
    expect(() => resolveFinalContractProcessingStatus(-1, 0)).toThrow();
    expect(() => resolveFinalContractProcessingStatus(0, 1.5)).toThrow();
  });
});
