# SG-001 Change Proposal — 15-Minute Initial Payment Instruction Expiry

> Status: **APPROVED CONTROLLED API AMENDMENT — APPLIED IN THIS CHANGESET.** The product-owner business decision was confirmed on 7 December 2026. This record documents the API/state semantics amendment applied to the frozen Booking/Payment API Contract in the same controlled PR. It does not authorize runtime implementation.

## 1. Decision and scope

On 7 December 2026, the product owner confirmed an initial payment-instruction validity of **15 minutes** for public checkout. The timer starts when the Booking has been created and the system has successfully issued the payment instruction/reference.

It applies consistently to:
- Open Trip checkout.
- Publicly displayed Private Trip Offer acceptance.
- All trip formats offered through those flows, including camping and One Day Trip/Tektok.

The browser countdown is presentation only. The backend deadline is authoritative. An unpaid attempt expires at the deadline and its held capacity is released exactly once.

## 2. Existing frozen-contract evidence

The pre-amendment [Booking/Payment API Contract](../api/api-contracts-booking-payment-v1.md) §4.1 described expiry as undecided and §4.2 did not name a canonical deadline response field. This controlled change updates those sections: `PaymentInstruction.valid_until` is the persisted initial deadline and `validUntil` is the server-generated response field.

The current Prisma schema already contains:
- `PaymentInstruction.valid_until` as a nullable persisted timestamp.
- `PaymentObligation.deposit_due_at` and `balance_due_at` for the later DP/balance schedule.

This proposal therefore does not assume a new database column is required. The runtime specification identifies `PaymentInstruction.valid_until` as the intended persisted deadline, subject to confirming that its lifecycle and uniqueness semantics fit every supported payment method.

## 3. Applied frozen API contract amendment

The controlled amendment now records:
1. Initial `FULL`/`DEPOSIT` instruction validity is 15 minutes from successful instruction issuance for public Open Trip and public Private Trip checkout, independent of trip format.
2. `PaymentInstruction.valid_until` stores the immutable server deadline and is exposed as `validUntil` (ISO 8601 UTC) on each active initial instruction.
3. The payment-instructions read returns `bookingStatus`; after expiry it returns `bookingStatus=EXPIRED` with an empty active-instructions array.
4. The browser timer is display-only and server time is authoritative. Reissuing/selecting another payment method cannot reset the original deadline.
5. The 15-minute rule does not apply to the later `BALANCE` instruction; H-3 remains its separate due schedule.
6. Existing schema states are reused: Booking `EXPIRED`, CapacityAllocation `RELEASED`, PaymentInstruction `REVOKED`; PaymentObligation remains derived from recognized transactions. No new status or column is introduced by this amendment.
7. A delayed provider callback is reconciled against an authenticated provider transaction timestamp. Customer-supplied `transferredAt` and browser timestamps are not authoritative. A provider payment proven successful before the deadline is not classified as late solely because webhook delivery was delayed; if Booking has already expired and capacity was released, recovery remains an audited Admin decision after checking remaining capacity. Late/ambiguous funds never automatically reactivate Booking or reacquire capacity.

## 4. Applied state and capacity behavior

- Payment instruction receives a server-side `valid_until = issued_at + 15 minutes`.
- If no timely payment is recognized by the deadline, the Booking transitions to `EXPIRED`, active initial PaymentInstruction rows transition to `REVOKED`, and held CapacityAllocation transitions to `RELEASED` atomically/idempotently exactly once.
- Stale payment attempts and duplicate callbacks cannot create a second Booking, reclaim capacity automatically, or confirm an expired Booking without an explicit audited recovery operation.
- Funds received after expiry are reconciled by an authorized Admin against provider reference, amount/currency, authenticated transaction timestamp, Booking state, and remaining capacity. A delayed callback with authenticated proof of pre-deadline payment is not mislabeled late, but if capacity has already been released it still requires an audited recovery decision and capacity check; capacity is never reacquired automatically.
- If capacity is unavailable, use the applicable refund procedure; do not oversell.

## 5. Required impact review

| Area | Required review |
|---|---|
| API contract | Explicit `validUntil` semantics and stable error/state response for expired instructions |
| Prisma/SQL | Confirm existing `PaymentInstruction.valid_until` supports required lifecycle; add migration only through separately approved schema change if not |
| Payment provider adapter | Verify provider-side expiry support and authenticated transaction timestamp semantics |
| Booking/capacity transaction | Expiry worker/callback race, one-time release, idempotency, lock ordering, and delayed authenticated provider-event reconciliation without automatic capacity reacquisition |
| Frontend | Countdown from server deadline; handle expired state and refresh/reconciliation without client-side extension |
| Notifications | Payment deadline notice and expiry notice without exposing sensitive payment data |
| Tests | SG001-EXP-001 through SG001-EXP-005 in the traceability matrix, including delayed callback and frontend expiry state |
| Operations | Late-payment reconciliation, capacity check, manual recovery authority, and refund route |

## 6. Approval boundary

The product-owner business decision and the API/state semantics are recorded together as a controlled documentation amendment in this PR. The amendment changes only the frozen Booking/Payment API contract text; it does not change the frozen SG-001 domain design, Prisma schema, migration, or runtime code. Runtime implementation remains a later stage and must follow this amended API contract.
