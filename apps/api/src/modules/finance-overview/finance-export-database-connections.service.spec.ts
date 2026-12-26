import { describe, expect, it } from 'vitest';
import {
  assertFinanceExportDatabaseRole,
  FINANCE_EXPORT_QUEUE_ROLE,
  FINANCE_EXPORT_READER_ROLE,
} from './finance-export-database-connections.service.js';

describe('Finance export database identities', () => {
  it('pins queue and reader to distinct dedicated PostgreSQL roles', () => {
    expect(FINANCE_EXPORT_QUEUE_ROLE).toBe('nun_finance_export_worker');
    expect(FINANCE_EXPORT_READER_ROLE).toBe('nun_finance_export_reader');
    expect(FINANCE_EXPORT_QUEUE_ROLE).not.toBe(FINANCE_EXPORT_READER_ROLE);
  });

  it('accepts only the exact connected database identity', () => {
    expect(() => assertFinanceExportDatabaseRole(FINANCE_EXPORT_QUEUE_ROLE, FINANCE_EXPORT_QUEUE_ROLE)).not.toThrow();
    expect(() => assertFinanceExportDatabaseRole(FINANCE_EXPORT_READER_ROLE, FINANCE_EXPORT_READER_ROLE)).not.toThrow();
    expect(() => assertFinanceExportDatabaseRole('api_owner', FINANCE_EXPORT_READER_ROLE))
      .toThrow('FINANCE_EXPORT_DATABASE_ROLE_MISMATCH');
    expect(() => assertFinanceExportDatabaseRole(undefined, FINANCE_EXPORT_QUEUE_ROLE))
      .toThrow('FINANCE_EXPORT_DATABASE_ROLE_MISMATCH');
  });
});
