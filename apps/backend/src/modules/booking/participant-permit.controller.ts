import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { ApiRequest } from "../../common/request-context.js";
import { auditRequestContext } from "../../common/request-context.js";
import { CurrentUser } from "../identity-access/auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../identity-access/auth/auth.types.js";
import { SessionAuthGuard } from "../identity-access/auth/session-auth.guard.js";
import { RequirePermissions } from "../identity-access/authorization/permissions.decorator.js";
import { PermissionsGuard } from "../identity-access/authorization/permissions.guard.js";
import { CsrfGuard } from "../identity-access/security/csrf.guard.js";
import { RecordParticipantPermitCodeDto } from "./participant-permit.dto.js";
import { ParticipantPermitService } from "./participant-permit.service.js";

@Controller("admin/operations/departures/:departureId/permits")
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class ParticipantPermitController {
  constructor(private readonly permits: ParticipantPermitService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @Header("Vary", "Cookie, Origin")
  @RequirePermissions("participant.permit.read")
  list(
    @Param("departureId", ParseUUIDPipe) departureId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.permits.list(
      departureId,
      user.userId,
      auditRequestContext(request),
    );
  }

  @Put(":participantReference")
  @UseGuards(CsrfGuard)
  @Header("Cache-Control", "no-store")
  @RequirePermissions("participant.permit.manage")
  update(
    @Param("departureId", ParseUUIDPipe) departureId: string,
    @Param("participantReference") participantReference: string,
    @Body() body: RecordParticipantPermitCodeDto,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.permits.recordCode(
      departureId,
      participantReference,
      body,
      idempotencyKey,
      user.userId,
      auditRequestContext(request),
    );
  }
}
