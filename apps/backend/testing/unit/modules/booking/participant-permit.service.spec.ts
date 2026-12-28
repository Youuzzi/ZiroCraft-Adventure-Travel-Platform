import { describe, expect, it, vi } from "vitest";
import { ParticipantPermitService } from "../../../../src/modules/booking/participant-permit.service.js";

const departureId = "11111111-1111-4111-8111-111111111111";
const participantId = "22222222-2222-4222-8222-222222222222";
const actorId = "33333333-3333-4333-8333-333333333333";
const updatedAt = "2026-12-26T10:00:00.123456Z";

function createService(responses: unknown[][] = []) {
  let index = 0;
  const queries: string[] = [];
  const tx = {
    $queryRaw: vi.fn((strings: TemplateStringsArray) => {
      queries.push(strings.join(" "));
      return Promise.resolve(responses[index++] ?? []);
    }),
  };
  const prisma = {
    $transaction: vi.fn(async (callback: (executor: typeof tx) => unknown) =>
      callback(tx),
    ),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const pii = {
    encrypt: vi.fn((value: string) => `encrypted:${value}`),
    decrypt: vi.fn((value: string) => value.replace(/^encrypted:/, "")),
  };
  return {
    service: new ParticipantPermitService(prisma as never, audit as never, pii as never),
    tx,
    audit,
    pii,
    queries,
  };
}

describe("ParticipantPermitService", () => {
  it("lists only paid, active participants with matching active assignment and allocation for the requested Departure", async () => {
    const { service, audit, pii, queries } = createService([
      [
        {
          departureId,
          departureReference: "DEP-PERMIT-01",
          departureStartsAt: new Date("2027-01-20T01:00:00.000Z"),
          participantId,
          participantReference: "NUN-P-001",
          bookingReference: "NUN-B-001",
          hikingBookingCodeCiphertext: "encrypted:IZIN-123",
          updatedAt,
        },
      ],
    ]);

    const result = await service.list(departureId, actorId, {
      requestId: "permit-read",
    });

    expect(result.participants).toEqual([
      {
        participantReference: "NUN-P-001",
        bookingReference: "NUN-B-001",
        hikingBookingCode: "IZIN-123",
        updatedAt,
        recorded: true,
      },
    ]);
    expect(result.participants[0]).not.toHaveProperty("participantId");
    expect(pii.decrypt).toHaveBeenCalledWith("encrypted:IZIN-123", "PERMIT_CODE");
    expect(queries[0]).toContain("hiking_booking_code_ciphertext");
    expect(queries[0]).not.toContain("participant.hiking_booking_code AS");
    expect(queries[0]).toContain("booking.status = 'CONFIRMED'");
    expect(queries[0]).toContain("participant.status = 'ACTIVE'");
    expect(queries[0]).toContain("assignment.status = 'ACTIVE'");
    expect(queries[0]).toContain("membership.status = 'ACTIVE'");
    expect(queries[0]).toContain("allocation.status = 'ACTIVE'");
    expect(queries[0]).toContain(
      "allocation.departure_id = assignment.departure_id",
    );
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain("IZIN-123");
  });

  it("returns an empty record list without treating missing codes as permit approval", async () => {
    const { service } = createService([
      [
        {
          departureId,
          departureReference: "DEP-PERMIT-01",
          departureStartsAt: new Date("2027-01-20T01:00:00.000Z"),
          participantId: null,
          participantReference: null,
          bookingReference: null,
          hikingBookingCodeCiphertext: null,
          updatedAt: null,
        },
      ],
    ]);

    await expect(
      service.list(departureId, actorId, { requestId: "permit-empty" }),
    ).resolves.toMatchObject({ participants: [] });
  });

  it("does not return success when permit-code AuditEvent persistence fails", async () => {
    const { service, audit } = createService([
      [
        {
          departureId,
          departureReference: "DEP-PERMIT-01",
          departureStartsAt: new Date("2027-01-20T01:00:00.000Z"),
          participantId,
          participantReference: "NUN-P-001",
          bookingReference: "NUN-B-001",
          hikingBookingCodeCiphertext: null,
          updatedAt,
        },
      ],
    ]);
    audit.record.mockRejectedValue(new Error("AUDIT_UNAVAILABLE"));

    await expect(
      service.list(departureId, actorId, { requestId: "permit-audit" }),
    ).rejects.toThrow("AUDIT_UNAVAILABLE");
  });

  it("records a code only for an active participant in the requested Departure and audits no code value", async () => {
    const { service, audit, pii, queries } = createService([
      [
        {
          request_hash: "hash",
          response_reference: "44444444-4444-4444-8444-444444444444",
        },
      ],
      [{ id: departureId }],
      [
        {
          id: participantId,
          participant_reference: "NUN-P-001",
          booking_reference: "NUN-B-001",
        },
      ],
      [{ updated_at: new Date("2026-12-26T10:01:00.000Z") }],
    ]);

    await expect(
      service.recordCode(
        departureId,
        "NUN-P-001",
        { hikingBookingCode: "IZIN-SECRET-456", expectedUpdatedAt: updatedAt },
        "permit-update-key-1",
        actorId,
        { requestId: "permit-update" },
      ),
    ).resolves.toMatchObject({ operationId: expect.any(String) });

    expect(pii.encrypt).toHaveBeenCalledWith("IZIN-SECRET-456", "PERMIT_CODE");
    expect(queries[3]).toContain("hiking_booking_code_ciphertext =");
    expect(queries[3]).not.toContain("SET hiking_booking_code =");
    expect(queries[2]).toContain("booking.status = 'CONFIRMED'");
    expect(queries[2]).toContain("assignment.status = 'ACTIVE'");
    expect(queries[2]).toContain("participant.participant_reference =");
    expect(queries[3]).toContain("updated_at =");
    expect(audit.record).toHaveBeenCalledOnce();
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain(
      "IZIN-SECRET-456",
    );
  });

  it("rejects a concurrent permit update when the expected timestamp is stale", async () => {
    const { service, audit } = createService([
      [
        {
          request_hash: "hash",
          response_reference: "44444444-4444-4444-8444-444444444444",
        },
      ],
      [{ id: departureId }],
      [
        {
          id: participantId,
          participant_reference: "NUN-P-001",
          booking_reference: "NUN-B-001",
        },
      ],
      [],
    ]);

    await expect(
      service.recordCode(
        departureId,
        "NUN-P-001",
        { hikingBookingCode: "IZIN-SECRET-456", expectedUpdatedAt: updatedAt },
        "permit-update-key-2",
        actorId,
        { requestId: "permit-stale" },
      ),
    ).rejects.toMatchObject({
      response: { code: "PARTICIPANT_PERMIT_VERSION_CONFLICT" },
    });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("does not update a participant after its assignment moves to another Departure", async () => {
    const { service, audit } = createService([
      [
        {
          request_hash: "hash",
          response_reference: "44444444-4444-4444-8444-444444444444",
        },
      ],
      [{ id: departureId }],
      [],
    ]);

    await expect(
      service.recordCode(
        departureId,
        "NUN-P-001",
        { hikingBookingCode: "IZIN-SECRET-456", expectedUpdatedAt: updatedAt },
        "permit-update-key-3",
        actorId,
        { requestId: "permit-moved" },
      ),
    ).rejects.toMatchObject({
      response: { code: "PARTICIPANT_NOT_IN_DEPARTURE_SCOPE" },
    });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it("fails closed if audit persistence fails after a code update", async () => {
    const { service, audit } = createService([
      [
        {
          request_hash: "hash",
          response_reference: "44444444-4444-4444-8444-444444444444",
        },
      ],
      [{ id: departureId }],
      [
        {
          id: participantId,
          participant_reference: "NUN-P-001",
          booking_reference: "NUN-B-001",
        },
      ],
      [{ updated_at: new Date("2026-12-26T10:01:00.000Z") }],
    ]);
    audit.record.mockRejectedValue(new Error("AUDIT_UNAVAILABLE"));

    await expect(
      service.recordCode(
        departureId,
        "NUN-P-001",
        { hikingBookingCode: "IZIN-SECRET-456", expectedUpdatedAt: updatedAt },
        "permit-update-key-4",
        actorId,
        { requestId: "permit-audit-failure" },
      ),
    ).rejects.toThrow("AUDIT_UNAVAILABLE");
    expect(audit.record).toHaveBeenCalledOnce();
  });
});
