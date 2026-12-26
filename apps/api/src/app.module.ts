import { Module } from '@nestjs/common';
import { DatabaseModule } from '@zirocraft/database';
import { HealthModule } from './modules/health/health.module.js';
import { IdentityAccessModule } from './modules/identity-access/identity-access.module.js';
import { PublicAccessModule } from './modules/public-access/public-access.module.js';
import { PaymentExceptionsModule } from './modules/payment-exceptions/payment-exceptions.module.js';
import { RefundPayoutExceptionsModule } from './modules/refund-payout-exceptions/refund-payout-exceptions.module.js';
import { CrewRosterModule } from './modules/operations/crew-roster/crew-roster.module.js';
import { DepartureManifestModule } from './modules/operations/departure-manifest/departure-manifest.module.js';
import { ParticipantPermitModule } from './modules/booking/participant-permit.module.js';
import { CrewProfilesModule } from './modules/operations/crew-profiles/crew-profiles.module.js';
import { ExpenseVoidModule } from './modules/expense-void/expense-void.module.js';
import { ExpenseCategoryModule } from './modules/expense-category/expense-category.module.js';
import { FinanceAdjustmentModule } from './modules/finance-adjustment/finance-adjustment.module.js';
import { FinanceOverviewModule } from './modules/finance-overview/finance-overview.module.js';
import { FinanceReconciliationModule } from './modules/finance-reconciliation/finance-reconciliation.module.js';
import { CmsModule } from './modules/cms/cms.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { SchedulingModule } from './modules/scheduling/scheduling.module.js';
import { ExpenseReadModule } from './modules/expense-read/expense-read.module.js';
import { ExpenseCreateModule } from './modules/expense-create/expense-create.module.js';
import { BookingModule } from './modules/booking/booking.module.js';
import { SystemBackupModule } from './modules/system-backup/system-backup.module.js';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module.js';

@Module({
  imports: [
    DatabaseModule,
    HealthModule,
    IdentityAccessModule,
    PublicAccessModule,
    PaymentExceptionsModule,
    RefundPayoutExceptionsModule,
    CrewRosterModule,
    DepartureManifestModule,
    ParticipantPermitModule,
    CrewProfilesModule,
    ExpenseVoidModule,
    ExpenseCategoryModule,
    FinanceAdjustmentModule,
    FinanceOverviewModule,
    FinanceReconciliationModule,
    CmsModule,
    CatalogModule,
    SchedulingModule,
    ExpenseReadModule,
    ExpenseCreateModule,
    BookingModule,
    SystemBackupModule,
    WhatsAppModule,
  ],
})
export class AppModule {}
