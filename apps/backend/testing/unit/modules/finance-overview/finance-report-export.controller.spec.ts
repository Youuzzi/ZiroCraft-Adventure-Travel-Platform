import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { REQUIRED_PERMISSIONS } from '../../../../src/modules/identity-access/authorization/permissions.decorator.js';
import { STEP_UP_MAX_AGE_SECONDS } from '../../../../src/modules/identity-access/authorization/step-up.decorator.js';
import { CsrfGuard } from '../../../../src/modules/identity-access/security/csrf.guard.js';
import { StepUpGuard } from '../../../../src/modules/identity-access/authorization/step-up.guard.js';
import { FinanceReportExportController } from '../../../../src/modules/finance-overview/finance-report-export.controller.js';

describe('FinanceReportExportController security contract', () => {
  it('requires export permission, CSRF and fresh MFA to create an export', () => {
    const handler = FinanceReportExportController.prototype.create;
    expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual(['finance.report.export']);
    expect(Reflect.getMetadata(STEP_UP_MAX_AGE_SECONDS, handler)).toBe(300);
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual(
      expect.arrayContaining([CsrfGuard, StepUpGuard]),
    );
  });

  it('requires export permission to read job status', () => {
    const handler = FinanceReportExportController.prototype.getStatus;
    expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual(['finance.report.export']);
  });

  it('requires download permission and fresh MFA to download an export', () => {
    const handler = FinanceReportExportController.prototype.download;
    expect(Reflect.getMetadata(REQUIRED_PERMISSIONS, handler)).toEqual(['finance.report.download']);
    expect(Reflect.getMetadata(STEP_UP_MAX_AGE_SECONDS, handler)).toBe(300);
    expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toContain(StepUpGuard);
  });
});
