import { describe, expect, it, vi } from "vitest";
import { DepartureManifestService } from "../../../../../src/modules/operations/departure-manifest/departure-manifest.service.js";

const departureId = "11111111-1111-4111-8111-111111111111";
const participantId = "22222222-2222-4222-8222-222222222222";
const ciphertext = "ciphertext-never-return-this";

function createService(rows: unknown[]) {
  const query = vi.fn().mockResolvedValue(rows);
  const execute = vi.fn().mockResolvedValue(1);
  const tx = { $queryRaw: query, $executeRaw: execute };
  const prisma = {
    $transaction: vi.fn(async (callback: (executor: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const recipients = { reveal: vi.fn().mockReturnValue("+6281234567890") };
  return {
    service: new DepartureManifestService(
      prisma as never,
      audit as never,
      recipients as never,
    ),
    query,
    audit,
    recipients,
  };
}

const departureRow = {
  departureId,
  departureReference: "DEP-MANIFEST-01",
  departureStartsAt: new Date("2027-01-20T01:00:00.000Z"),
  departureStatus: "PUBLISHED",
};

describe("DepartureManifestService", () => {
  it("returns only the allowlisted participant projection and masks the final four phone digits", async () => {
    const { service, audit, recipients } = createService([
      {
        ...departureRow,
        bookingReference: "NUN-B-001",
        participantReference: "NUN-P-001",
        participantId,
        fullName: "Participant Example",
        phoneCiphertext: ciphertext,
        intakeComplete: true,
      },
    ]);

    const result = await service.read(
      departureId,
      "33333333-3333-4333-8333-333333333333",
      {
        requestId: "manifest-test-request",
      },
    );

    expect(result).toEqual({
      departure: {
        id: departureId,
        departureReference: "DEP-MANIFEST-01",
        startsAt: departureRow.departureStartsAt,
        status: "PUBLISHED",
      },
      registeredCount: 1,
      participants: [
        {
          bookingReference: "NUN-B-001",
          participantReference: "NUN-P-001",
          fullName: "Participant Example",
          phoneMasked: "••••7890",
          intakeComplete: true,
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain(ciphertext);
    expect(JSON.stringify(result)).not.toContain("+6281234567890");
    expect(recipients.reveal).toHaveBeenCalledWith(ciphertext);
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain(
      "+6281234567890",
    );
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain(ciphertext);
  });

  it("returns an empty manifest for a real Departure without an eligible participant", async () => {
    const { service } = createService([
      {
        ...departureRow,
        bookingReference: null,
        participantReference: null,
        participantId: null,
        fullName: null,
        phoneCiphertext: null,
        intakeComplete: null,
      },
    ]);

    await expect(
      service.read(departureId, "33333333-3333-4333-8333-333333333333", {
        requestId: "manifest-test-request",
      }),
    ).resolves.toMatchObject({ registeredCount: 0, participants: [] });
  });

  it("uses current active assignment and same-Departure active allocation predicates, not checkout departure", async () => {
    const { service, query } = createService([{ ...departureRow }]);
    await service.read(departureId, "33333333-3333-4333-8333-333333333333", {
      requestId: "manifest-test-request",
    });
    const sql = query.mock.calls[0]![0].join(" ");
    expect(sql).toContain("booking.status = 'CONFIRMED'");
    expect(sql).toContain("booking.confirmed_at IS NOT NULL");
    expect(sql).toContain("participant.status = 'ACTIVE'");
    expect(sql).toContain("assignment.status = 'ACTIVE'");
    expect(sql).toContain("allocation_participant.status = 'ACTIVE'");
    expect(sql).toContain("allocation.status = 'ACTIVE'");
    expect(sql).toContain("allocation.departure_id = assignment.departure_id");
    expect(sql).toContain("WHERE assignment.departure_id = departure.id");
    expect(sql).not.toContain("booking.departure_id = departure.id");
    const topLevelProjection = sql.slice(0, sql.indexOf("FROM departures"));
    expect(topLevelProjection).not.toContain("identity_reference_ciphertext");
    expect(topLevelProjection).not.toContain("health_notes_ciphertext");
  });

  it("does not return a phone or expose raw decrypt failures", async () => {
    const { service, recipients } = createService([
      {
        ...departureRow,
        bookingReference: "NUN-B-001",
        participantReference: "NUN-P-001",
        participantId,
        fullName: "Participant Example",
        phoneCiphertext: ciphertext,
        intakeComplete: false,
      },
    ]);
    recipients.reveal.mockImplementation(() => {
      throw new Error("PARTICIPANT_PII_ENCRYPTION_KEY_V1=secret");
    });

    await expect(
      service.read(departureId, "33333333-3333-4333-8333-333333333333", {
        requestId: "manifest-test-request",
      }),
    ).rejects.toMatchObject({
      response: { code: "MANIFEST_CONTACT_UNAVAILABLE" },
    });
  });

  it("fails closed and does not return PII when AuditEvent persistence fails", async () => {
    const { service, audit } = createService([
      {
        ...departureRow,
        bookingReference: "NUN-B-001",
        participantReference: "NUN-P-001",
        participantId,
        fullName: "Participant Example",
        phoneCiphertext: ciphertext,
        intakeComplete: true,
      },
    ]);
    audit.record.mockRejectedValue(new Error("AUDIT_DATABASE_UNAVAILABLE"));

    await expect(
      service.read(departureId, "33333333-3333-4333-8333-333333333333", {
        requestId: "manifest-audit-failure",
      }),
    ).rejects.toThrow("AUDIT_DATABASE_UNAVAILABLE");
    expect(audit.record).toHaveBeenCalledTimes(1);
  });
});
