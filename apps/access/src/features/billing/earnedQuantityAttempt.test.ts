import { afterEach, expect, test } from 'vitest';
import { clearEarnedQuantityAttempt, readEarnedQuantityAttempt, writeEarnedQuantityAttempt } from './earnedQuantityAttempt';

afterEach(() => sessionStorage.clear());

test('restores the original key and payload only within the owning session and grant', () => {
  const saved = { userId: 'user', grantId: 'grant', key: 'idempotency', body: { target_quantity: 3 } };
  writeEarnedQuantityAttempt(saved);
  expect(readEarnedQuantityAttempt('user', 'grant')).toEqual(saved);
  expect(readEarnedQuantityAttempt('other', 'grant')).toBeNull();
  expect(readEarnedQuantityAttempt('user', 'different-grant')).toBeNull();
  clearEarnedQuantityAttempt('other');
  expect(readEarnedQuantityAttempt('user', 'grant')).toEqual(saved);
  clearEarnedQuantityAttempt('user');
  expect(readEarnedQuantityAttempt('user', 'grant')).toBeNull();
});
