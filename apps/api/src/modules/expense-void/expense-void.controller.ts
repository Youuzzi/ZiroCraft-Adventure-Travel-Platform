import { Body, Controller, Headers, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { VoidExpenseDto } from './void-expense.dto.js';
import { ExpenseVoidService } from './expense-void.service.js';

@Controller('admin/finance')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class ExpenseVoidController {
  constructor(private readonly expenses: ExpenseVoidService) {}

  @Post('expenses/:expenseId/void')
  @UseGuards(CsrfGuard)
  @RequirePermissions('finance.expense.void')
  @RequireStepUp(300)
  voidExpense(
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
    @Body() body: VoidExpenseDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.expenses.voidExpense(expenseId, body.reason, key, user.userId, auditRequestContext(request));
  }
}
