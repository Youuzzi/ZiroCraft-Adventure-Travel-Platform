import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../../common/request-context.js';
import { auditRequestContext } from '../../../common/request-context.js';
import { CurrentUser } from '../../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../../identity-access/security/csrf.guard.js';
import { CreateExpenseCategoryDto, UpdateExpenseCategoryDto } from './expense-category.dto.js';
import { ExpenseCategoryService } from './expense-category.service.js';

@Controller('admin/finance/expense-categories')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CategoryController {
  constructor(private readonly categories: ExpenseCategoryService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('finance.expense_category.read')
  async list(@Req() request: ApiRequest) {
    return { data: await this.categories.list(), meta: { requestId: request.requestId } };
  }

  @Post()
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('finance.expense_category.manage')
  async create(
    @Body() body: CreateExpenseCategoryDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.categories.create(body, key, user.userId, auditRequestContext(request));
    return { data, meta: { requestId: request.requestId } };
  }

  @Put(':id')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'private, no-store')
  @RequirePermissions('finance.expense_category.manage')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateExpenseCategoryDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    const data = await this.categories.update(
      id,
      body,
      key,
      user.userId,
      auditRequestContext(request),
    );
    return { data, meta: { requestId: request.requestId } };
  }
}
