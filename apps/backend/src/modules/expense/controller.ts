import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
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
import { CreateExpenseDto, VoidExpenseDto } from './expense.dto.js';
import { ExpenseService } from './expense.service.js';

@Controller('admin/finance/expenses')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ExpenseController {
  constructor(private readonly expenses: ExpenseService) {}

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

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('finance.expense.read')
  list(
    @Query('categoryId') categoryId: string | undefined,
    @Query('status') status: string | undefined,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
  ) {
    const filters: {
      categoryId?: string;
      status?: string;
      from?: string;
      to?: string;
      limit?: string;
      offset?: string;
    } = {};
    if (categoryId !== undefined) filters.categoryId = categoryId;
    if (status !== undefined) filters.status = status;
    if (from !== undefined) filters.from = from;
    if (to !== undefined) filters.to = to;
    if (limit !== undefined) filters.limit = limit;
    if (offset !== undefined) filters.offset = offset;
    return this.expenses.list(filters);
  }

  @Post(':expenseId/void')
  @UseGuards(StepUpGuard, CsrfGuard)
  @RequirePermissions('finance.expense.void')
  @RequireStepUp(300)
  voidExpense(
    @Param('expenseId', ParseUUIDPipe) expenseId: string,
    @Body() body: VoidExpenseDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.expenses.voidExpense(
      expenseId,
      body.reason,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }
}
