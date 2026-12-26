import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { ApiRequest } from "../../../common/request-context.js";
import { auditRequestContext } from "../../../common/request-context.js";
import { CurrentUser } from "../../identity-access/auth/current-user.decorator.js";
import type { AuthenticatedUser } from "../../identity-access/auth/auth.types.js";
import { SessionAuthGuard } from "../../identity-access/auth/session-auth.guard.js";
import { RequirePermissions } from "../../identity-access/authorization/permissions.decorator.js";
import { PermissionsGuard } from "../../identity-access/authorization/permissions.guard.js";
import { DepartureManifestService } from "./departure-manifest.service.js";

@Controller("admin/operations/departures/:departureId/manifest")
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class DepartureManifestController {
  constructor(private readonly manifest: DepartureManifestService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @Header("Vary", "Cookie, Origin")
  @RequirePermissions("operations.manifest.read", "participant.pii.read")
  read(
    @Param("departureId", ParseUUIDPipe) departureId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: ApiRequest,
  ) {
    return this.manifest.read(
      departureId,
      user.userId,
      auditRequestContext(request),
    );
  }
}
