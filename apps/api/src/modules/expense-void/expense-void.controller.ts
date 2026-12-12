import { Body, Controller, Headers, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { VoidExpenseDto } from './void-expense.dto.js';
import { ExpenseVoidService } from './expense-void.service.js';

@Controller('admin/finance')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class ExpenseVoidController {
  constructor(private readonly expenses: ExpenseVoidService) {}

  @Post('expenses/:expenseId/void')
  @RequirePermissions('finance.expense.void')
  @RequireStepUp(300)
  voidExpense(
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
    @Body() body: VoidExpenseDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.expenses.voidExpense(expenseId, body.reason, key, user.userId);
  }
}
