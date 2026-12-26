import { Body, Controller, Header, Headers, Post, Req, UseGuards } from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CreateExpenseDto } from './create-expense.dto.js';
import { ExpenseCreateService } from './expense-create.service.js';

@Controller('admin/finance/expenses')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ExpenseCreateController {
  constructor(private readonly expenses: ExpenseCreateService) {}

  @Post()
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('finance.expense.create')
  create(
    @Body() body: CreateExpenseDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.expenses.create(body, key, user.userId, auditRequestContext(request));
  }
}
