import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { ExpenseReadService } from './expense-read.service.js';

@Controller('admin/finance/expenses')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ExpenseReadController {
  constructor(private readonly expenses: ExpenseReadService) {}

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
    return this.expenses.list({ categoryId, status, from, to, limit, offset });
  }
}
