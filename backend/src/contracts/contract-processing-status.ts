export type FinalContractProcessingStatus = 'PROCESSING' | 'READY_FOR_REVIEW' | 'FAILED';

export function resolveFinalContractProcessingStatus(
  pendingOrProcessingVersions: number,
  failedVersions: number,
): FinalContractProcessingStatus {
  if (!Number.isSafeInteger(pendingOrProcessingVersions) || pendingOrProcessingVersions < 0) {
    throw new Error('pendingOrProcessingVersions must be a non-negative integer.');
  }
  if (!Number.isSafeInteger(failedVersions) || failedVersions < 0) {
    throw new Error('failedVersions must be a non-negative integer.');
  }
  if (pendingOrProcessingVersions > 0) return 'PROCESSING';
  return failedVersions > 0 ? 'FAILED' : 'READY_FOR_REVIEW';
}
