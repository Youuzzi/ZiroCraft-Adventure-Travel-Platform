import assert from 'node:assert/strict';
import test from 'node:test';
import { isAtLeast17 } from '../../../../src/modules/booking/participant-age.ts';

const now = new Date('2026-12-25T12:00:00.000Z');

test('accepts a valid YYYY-MM-DD date when the participant is at least 17', () => {
  assert.equal(isAtLeast17('2009-12-25', now), true);
  assert.equal(isAtLeast17('2000-01-01', now), true);
});

test('rejects a participant who has not reached 17', () => {
  assert.equal(isAtLeast17('2009-12-26', now), false);
});

test('rejects malformed and impossible calendar dates', () => {
  assert.equal(isAtLeast17('25-12-2000', now), false);
  assert.equal(isAtLeast17('2000-2-01', now), false);
  assert.equal(isAtLeast17('2000-02-31', now), false);
  assert.equal(isAtLeast17('', now), false);
});


test('uses the Asia/Jakarta calendar date at the birthday boundary', () => {
  assert.equal(isAtLeast17('2009-12-25', new Date('2026-12-24T16:59:59.999Z')), false);
  assert.equal(isAtLeast17('2009-12-25', new Date('2026-12-24T17:00:00.000Z')), true);
});
