import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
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
import { CreateFinanceAdjustmentDto } from './create.dto.js';
import { FinanceAdjustmentService } from './finance-adjustment.service.js';

@Controller('admin/finance/adjustments')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class FinanceAdjustmentController {
  constructor(private readonly adjustments: FinanceAdjustmentService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('finance.adjustment.read')
  list(
    @Query('referenceType') referenceType: string | undefined,
    @Query('referenceId') referenceId: string | undefined,
    @Query('currency') currency: string | undefined,
    @Query('createdFrom') createdFrom: string | undefined,
    @Query('createdTo') createdTo: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.adjustments.list(
      {
        ...(referenceType !== undefined ? { referenceType } : {}),
        ...(referenceId !== undefined ? { referenceId } : {}),
        ...(currency !== undefined ? { currency } : {}),
        ...(createdFrom !== undefined ? { createdFrom } : {}),
        ...(createdTo !== undefined ? { createdTo } : {}),
        ...(limit !== undefined ? { limit } : {}),
        ...(offset !== undefined ? { offset } : {}),
      },
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post()
  @UseGuards(CsrfGuard)
  @RequirePermissions('finance.adjustment.create')
  @RequireStepUp(300)
  create(
    @Body() body: CreateFinanceAdjustmentDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.adjustments.create(body, key, user.userId, auditRequestContext(request));
  }
}
