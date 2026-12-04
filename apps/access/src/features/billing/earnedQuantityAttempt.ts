import type { EarnedQuantityRequest } from '@wg-paid/api';

const storageKey = 'wg-paid-earned-quantity-v1';

export interface EarnedQuantityAttempt {
  userId: string;
  grantId: string;
  key: string;
  body: EarnedQuantityRequest;
}

export function readEarnedQuantityAttempt(userId: string, grantId?: string): EarnedQuantityAttempt | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<EarnedQuantityAttempt> | null;
    if (value?.userId === userId && typeof value.grantId === 'string'
      && (grantId === undefined || value.grantId === grantId)
      && typeof value.key === 'string' && Number.isInteger(value.body?.target_quantity)) {
      return value as EarnedQuantityAttempt;
    }
  } catch {
    return null;
  }
  return null;
}

export function writeEarnedQuantityAttempt(attempt: EarnedQuantityAttempt) {
  sessionStorage.setItem(storageKey, JSON.stringify(attempt));
}

export function clearEarnedQuantityAttempt(userId: string) {
  if (readEarnedQuantityAttempt(userId)) sessionStorage.removeItem(storageKey);
}
