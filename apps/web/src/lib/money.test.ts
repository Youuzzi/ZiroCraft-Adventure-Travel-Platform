import assert from 'node:assert/strict';
import test from 'node:test';
import { formatIdr, parseIdr } from './money.ts';

test('formats whole Rupiah using Indonesian grouping without decimal places', () => {
  assert.equal(formatIdr('1000000'), 'Rp 1.000.000');
  assert.equal(formatIdr('1000000.00'), 'Rp 1.000.000');
  assert.equal(formatIdr(-125000), 'Rp -125.000');
  assert.equal(formatIdr(123456789012345n), 'Rp 123.456.789.012.345');
});

test('parses whole Rupiah exactly, including large decimal database strings', () => {
  assert.equal(parseIdr('999999999999.00'), 999999999999n);
  assert.equal(parseIdr('100000000000000000000'), 100000000000000000000n);
  assert.equal(parseIdr(1000000), 1000000n);
});

test('rejects fractional Rupiah instead of silently rounding or truncating', () => {
  assert.equal(parseIdr('1000000.01'), null);
  assert.equal(parseIdr('1.5'), null);
  assert.equal(formatIdr('1000000.01'), null);
  assert.equal(formatIdr('1.5'), null);
});

test('rejects unsafe numeric inputs and malformed values', () => {
  assert.equal(parseIdr(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(formatIdr(Number.MAX_SAFE_INTEGER + 1), null);
  assert.equal(formatIdr('1,000'), null);
  assert.equal(formatIdr(''), null);
});
