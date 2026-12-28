import { describe, expect, it } from 'vitest';
import {
  buildFinanceExportCsv,
  normalizeFinanceExportCurrencyScope,
  parseFinanceExportFilters,
} from '../../../../src/modules/finance-overview/finance-report-export.worker.js';

describe('Finance report export CSV', () => {
  it('uses stable report columns and protects spreadsheet formula cells', () => {
    const csv = buildFinanceExportCsv('booking-value', [
      {
        currency: 'IDR',
        bookingStatus: '=HYPERLINK("https://example.invalid","open")',
        amount: '-125000.00',
        bookingCount: 2,
      },
    ]).toString('utf8');
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"currency","bookingStatus","amount","bookingCount"');
    expect(csv).toContain('"\'=HYPERLINK(""https://example.invalid"",""open"")"');
    expect(csv).toContain('"-125000"');
    expect(csv).not.toContain('.00');
  });
  it('rejects malformed numeric report values instead of exporting ambiguous data', () => {
    expect(() =>
      buildFinanceExportCsv('recognized-inflow', [
        { currency: 'IDR', amount: '12x', recordCount: 1 },
      ]),
    ).toThrow('FINANCE_EXPORT_NUMERIC_VALUE_INVALID');
  });
  it('normalizes database numeric values ending in zero-only decimals to whole Rupiah', () => {
    const csv = buildFinanceExportCsv('recognized-inflow', [
      { currency: 'IDR', amount: '125000.00', recordCount: '2.00' },
    ]).toString('utf8');
    expect(csv).toContain('"125000","2"');
    expect(csv).not.toContain('.00');
  });
  it('rejects fractional Rupiah instead of exporting decimal amounts', () => {
    expect(() =>
      buildFinanceExportCsv('recognized-inflow', [
        { currency: 'IDR', amount: '125000.50', recordCount: 1 },
      ]),
    ).toThrow('FINANCE_EXPORT_NUMERIC_VALUE_INVALID');
  });
  it('emits a header-only CSV for an empty report', () => {
    const csv = buildFinanceExportCsv('recognized-inflow', []).toString('utf8');
    expect(csv).toContain('"currency","amount","recordCount"');
    expect(csv).toBe('\uFEFF"currency","amount","recordCount"\r\n');
    expect(csv.endsWith('\r\n')).toBe(true);
  });
});

describe('Finance report export filter snapshot', () => {
  it('accepts only normalized from/to date filters', () => {
    expect(parseFinanceExportFilters({ from: '2026-01-01', to: '2026-01-31' })).toEqual({
      from: '2026-01-01',
      to: '2026-01-31',
    });
    expect(parseFinanceExportFilters({})).toEqual({});
  });
  it('rejects unexpected keys and non-string values', () => {
    expect(() => parseFinanceExportFilters({ from: '2026-01-01', report: 'all' })).toThrow(
      'FINANCE_EXPORT_FILTER_SNAPSHOT_INVALID',
    );
    expect(() => parseFinanceExportFilters({ to: 123 })).toThrow(
      'FINANCE_EXPORT_FILTER_SNAPSHOT_INVALID',
    );
  });
});

describe('Finance report export currency scope', () => {
  it('uses IDR as the only currency scope, including for empty reports', () => {
    expect(normalizeFinanceExportCurrencyScope([{ currency: 'IDR' }, { currency: 'IDR' }])).toEqual(
      ['IDR'],
    );
    expect(normalizeFinanceExportCurrencyScope([])).toEqual(['IDR']);
  });
  it('rejects every non-IDR or missing currency before artifact creation', () => {
    for (const currency of ['USD', 'SGD', 'idr', null, undefined]) {
      expect(() => normalizeFinanceExportCurrencyScope([{ currency }])).toThrow(
        'FINANCE_EXPORT_CURRENCY_SCOPE_INVALID',
      );
    }
  });
});
