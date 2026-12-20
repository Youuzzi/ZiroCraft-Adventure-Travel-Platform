import { Controller, Get, Header, Query, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { ExpenseReadService } from './expense-read.service.js';

@Controller('admin/finance/expenses')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ExpenseReadController {
  constructor(private readonly expenses: ExpenseReadService) {}

  @Get('categories')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('finance.expense.read')
  categories() {
    return this.expenses.listActiveCategories();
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
    const filters: { categoryId?: string; status?: string; from?: string; to?: string; limit?: string; offset?: string } = {};
    if (categoryId !== undefined) filters.categoryId = categoryId;
    if (status !== undefined) filters.status = status;
    if (from !== undefined) filters.from = from;
    if (to !== undefined) filters.to = to;
    if (limit !== undefined) filters.limit = limit;
    if (offset !== undefined) filters.offset = offset;
    return this.expenses.list(filters);
  }
}
