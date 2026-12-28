import {
  Body,
  Controller,
  Get,
  Headers,
  Header,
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
import { CreateReconciliationDto } from './dto/create-reconciliation.dto.js';
import { ReverseReconciliationDto } from './dto/reverse-reconciliation.dto.js';
import { FinanceReconciliationService } from './finance-reconciliation.service.js';

@Controller('admin/finance/reconciliations')
@UseGuards(SessionAuthGuard, PermissionsGuard, StepUpGuard)
export class FinanceReconciliationController {
  constructor(private readonly reconciliations: FinanceReconciliationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('finance.reconciliation.read')
  list(
    @Query('limit') limit: string | undefined,
    @Query('offset') offset: string | undefined,
    @Query('sourceType') sourceType: string | undefined,
    @Query('sourceId') sourceId: string | undefined,
    @Query('statementProvider') statementProvider: string | undefined,
    @Query('settlementAccountReference') settlementAccountReference: string | undefined,
    @Query('reconciledFrom') reconciledFrom: string | undefined,
    @Query('reconciledTo') reconciledTo: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.reconciliations.list(
      {
        limit: Number(limit ?? 50),
        offset: Number(offset ?? 0),
        sourceType,
        sourceId,
        statementProvider,
        settlementAccountReference,
        reconciledFrom,
        reconciledTo,
      },
      user.userId,
      auditRequestContext(request),
    );
  }

  @Post()
  @UseGuards(CsrfGuard)
  @RequirePermissions('finance.reconciliation.create')
  @RequireStepUp(300)
  create(
    @Body() body: CreateReconciliationDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.reconciliations.create(body, key, user.userId, auditRequestContext(request));
  }

  @Post(':reconciliationId/reverse')
  @UseGuards(CsrfGuard)
  @RequirePermissions('finance.reconciliation.reverse')
  @RequireStepUp(300)
  reverse(
    @Param('reconciliationId', ParseUUIDPipe) id: string,
    @Body() body: ReverseReconciliationDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.reconciliations.reverse(
      id,
      body.reason,
      body.evidenceReference,
      key,
      user.userId,
      auditRequestContext(request),
    );
  }
}
