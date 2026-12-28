import { Test } from "@nestjs/testing";
import type { INestApplication } from "@nestjs/common";
import type { NextFunction, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiRequest } from "../../../../../src/common/request-context.js";
import { AuthService } from "../../../../../src/modules/identity-access/auth/auth.service.js";
import { SessionAuthGuard } from "../../../../../src/modules/identity-access/auth/session-auth.guard.js";
import { PermissionsGuard } from "../../../../../src/modules/identity-access/authorization/permissions.guard.js";
import { DepartureManifestController } from "../../../../../src/modules/operations/departure-manifest/departure-manifest.controller.js";
import { DepartureManifestService } from "../../../../../src/modules/operations/departure-manifest/departure-manifest.service.js";

const departureId = "11111111-1111-4111-8111-111111111111";
const cookie = "zc_admin_session=" + "s".repeat(43);
const manifest = {
  departure: {
    id: departureId,
    departureReference: "DEP-MANIFEST-HTTP",
    startsAt: "2027-01-20T01:00:00.000Z",
    status: "PUBLISHED",
  },
  registeredCount: 1,
  participants: [
    {
      bookingReference: "NUN-B-HTTP",
      participantReference: "NUN-P-HTTP",
      fullName: "Authorized Participant",
      phoneMasked: "••••4567",
      intakeComplete: true,
    },
  ],
};

describe("DepartureManifestController HTTP authorization", () => {
  let app: INestApplication;
  let baseUrl: string;
  let currentUser: Record<string, unknown>;
  const read = vi.fn().mockResolvedValue(manifest);

  beforeEach(async () => {
    currentUser = {
      sessionId: "manifest-session",
      userId: "33333333-3333-4333-8333-333333333333",
      email: "admin@example.invalid",
      displayName: "Admin",
      permissions: ["operations.manifest.read", "participant.pii.read"],
      mfaEnabled: false,
    };
    read.mockClear();
    const moduleRef = await Test.createTestingModule({
      controllers: [DepartureManifestController],
      providers: [
        { provide: DepartureManifestService, useValue: { read } },
        {
          provide: AuthService,
          useValue: { authenticateSession: vi.fn(async () => currentUser) },
        },
        SessionAuthGuard,
        PermissionsGuard,
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((request: ApiRequest, _response: Response, next: NextFunction) => {
      request.requestId = "manifest-http-test";
      next();
    });
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await app.close();
  });

  it("allows an Admin with both manifest and participant PII permissions", async () => {
    const response = await fetch(
      `${baseUrl}/admin/operations/departures/${departureId}/manifest`,
      {
        headers: { cookie },
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(manifest);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toBe("Cookie, Origin");
    expect(read).toHaveBeenCalledWith(
      departureId,
      currentUser.userId,
      expect.objectContaining({ requestId: "manifest-http-test" }),
    );
  });

  it("rejects an Admin missing either required permission before reading data", async () => {
    for (const permissions of [
      ["participant.pii.read"],
      ["operations.manifest.read"],
      [],
    ]) {
      currentUser = { ...currentUser, permissions };
      const response = await fetch(
        `${baseUrl}/admin/operations/departures/${departureId}/manifest`,
        {
          headers: { cookie },
        },
      );
      expect(response.status).toBe(403);
    }
    expect(read).not.toHaveBeenCalled();
  });
});
