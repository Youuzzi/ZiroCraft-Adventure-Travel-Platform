import assert from 'node:assert/strict';
import test from 'node:test';
import { formatIdr } from './money.ts';

test('formats whole Rupiah using Indonesian grouping without decimal places', () => {
  assert.equal(formatIdr('1000000'), 'Rp 1.000.000');
  assert.equal(formatIdr('1000000.00'), 'Rp 1.000.000');
  assert.equal(formatIdr('-125000'), 'Rp -125.000');
});

test('rejects fractional Rupiah instead of silently rounding or truncating', () => {
  assert.equal(formatIdr('1000000.01'), null);
  assert.equal(formatIdr('1.5'), null);
});

test('rejects unsafe numeric inputs and malformed values', () => {
  assert.equal(formatIdr(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(formatIdr('1,000'), null);
  assert.equal(formatIdr(''), null);
});
