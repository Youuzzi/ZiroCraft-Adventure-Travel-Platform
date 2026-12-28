import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { RequireStepUp } from '../identity-access/authorization/step-up.decorator.js';
import { StepUpGuard } from '../identity-access/authorization/step-up.guard.js';
import { WhatsAppAutomationSettingsService } from './whatsapp-automation-settings.service.js';
import { OwnerOnlyGuard } from './whatsapp-owner-only.guard.js';

@Controller('admin/whatsapp/settings')
@UseGuards(SessionAuthGuard, OwnerOnlyGuard)
export class WhatsAppSettingsController {
  constructor(private readonly settings: WhatsAppAutomationSettingsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get() {
    return { data: await this.settings.getSettings() };
  }

  @Post('connection-test')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequireStepUp(300)
  @Header('Cache-Control', 'private, no-store')
  async testConnection(@Req() request: ApiRequest) {
    if (!request.auth?.userId) throw new BadRequestException({ code: 'WHATSAPP_ACTOR_REQUIRED' });
    return {
      data: await this.settings.testConnection(request.auth.userId, auditRequestContext(request)),
    };
  }

  @Put('automation')
  @UseGuards(CsrfGuard, StepUpGuard)
  @RequireStepUp(300)
  @Header('Cache-Control', 'private, no-store')
  async setAutomation(@Body() body: { enabled?: unknown }, @Req() request: ApiRequest) {
    if (typeof body?.enabled !== 'boolean' || !request.auth?.userId) {
      throw new BadRequestException({ code: 'WHATSAPP_AUTOMATION_SETTING_INVALID' });
    }
    return {
      data: await this.settings.setAutomationEnabled(
        body.enabled,
        request.auth.userId,
        auditRequestContext(request),
      ),
    };
  }
}
