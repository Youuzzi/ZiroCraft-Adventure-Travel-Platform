import assert from 'node:assert/strict';
import test from 'node:test';
import { paymentDeadlineDisplayInstant } from '../../../../src/modules/booking/payment-deadline-display.ts';

test('displays the last payable instant before the exclusive H-2 cutoff', () => {
  assert.equal(
    paymentDeadlineDisplayInstant('2027-01-07T17:00:00.000Z')?.toISOString(),
    '2027-01-07T16:59:59.999Z',
  );
});

test('returns null for missing or invalid deadline values', () => {
  assert.equal(paymentDeadlineDisplayInstant(null), null);
  assert.equal(paymentDeadlineDisplayInstant('invalid'), null);
});
