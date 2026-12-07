# SG-001 Change Proposal — 15-Minute Initial Payment Instruction Expiry

> Status: **PROPOSED — FROZEN API CONTRACT NOT MODIFIED.** This proposal records a newly confirmed product-owner decision and the exact contract discrepancy that must be resolved before runtime implementation. It is not itself an amendment to any frozen source.

## 1. Decision and scope

On 7 December 2026, the product owner confirmed an initial payment-instruction validity of **15 minutes** for public checkout. The timer starts when the Booking has been created and the system has successfully issued the payment instruction/reference.

It applies consistently to:
- Open Trip checkout.
- Publicly displayed Private Trip Offer acceptance.
- All trip formats offered through those flows, including camping and One Day Trip/Tektok.

The browser countdown is presentation only. The backend deadline is authoritative. An unpaid attempt expires at the deadline and its held capacity is released exactly once.

## 2. Existing frozen-contract evidence

The current frozen [Booking/Payment API Contract](../api/api-contracts-booking-payment-v1.md) states in §4.1 that due timestamps and expiry/late-payment rules remain NUN policy decisions. Section §4.2 describes payment-instruction validity but does not specify the 15-minute duration or a canonical response field name.

The current Prisma schema already contains:
- `PaymentInstruction.valid_until` as a nullable persisted timestamp.
- `PaymentObligation.deposit_due_at` and `balance_due_at` for the later DP/balance schedule.

This proposal therefore does not assume a new database column is required. The runtime specification identifies `PaymentInstruction.valid_until` as the intended persisted deadline, subject to confirming that its lifecycle and uniqueness semantics fit every supported payment method.

## 3. Proposed frozen API contract amendment

After approval, update the frozen API contract through a separate controlled change:
1. Replace the statement that initial payment-instruction expiry remains an undecided NUN policy with the confirmed 15-minute rule.
2. Define the active payment-instruction response validity as an explicit server-generated `validUntil` timestamp (or preserve the existing contract's canonical field naming if already specified elsewhere).
3. Specify that the browser timer cannot extend the deadline and the server evaluates expiry using its own clock.
4. Specify that provider instruction expiry should align to the same deadline where supported.
5. Preserve H-3 as the separate DP balance deadline; do not conflate it with the initial 15-minute payment window.
6. Define webhook timing: a delayed callback proving provider success before the deadline is timely; a transaction actually completed after expiry, or one with untrusted/ambiguous timing, enters reconciliation and does not automatically reactivate the Booking.

## 4. Proposed state and capacity behavior

- Payment instruction receives a server-side `valid_until = issued_at + 15 minutes`.
- If no valid payment is recognized by the deadline, the Booking/payment attempt transitions to the approved expired state.
- Held capacity is released atomically/idempotently exactly once.
- Stale payment attempts and duplicate callbacks cannot create a second Booking, reclaim capacity automatically, or confirm an expired Booking without an explicit audited recovery operation.
- Funds received after expiry are reconciled by an authorized Admin against provider reference, amount/currency, authenticated transaction timestamp, Booking state, and remaining capacity.
- If capacity is unavailable, use the applicable refund procedure; do not oversell.

## 5. Required impact review

| Area | Required review |
|---|---|
| API contract | Explicit `validUntil` semantics and stable error/state response for expired instructions |
| Prisma/SQL | Confirm existing `PaymentInstruction.valid_until` supports required lifecycle; add migration only through separately approved schema change if not |
| Payment provider adapter | Verify provider-side expiry support and authenticated transaction timestamp semantics |
| Booking/capacity transaction | Expiry worker/callback race, one-time release, idempotency, and lock ordering |
| Frontend | Countdown from server deadline; handle expired state and refresh/reconciliation without client-side extension |
| Notifications | Payment deadline notice and expiry notice without exposing sensitive payment data |
| Tests | SG001-EXP-001 through SG001-EXP-004 in the traceability matrix |
| Operations | Late-payment reconciliation, capacity check, manual recovery authority, and refund route |

## 6. Approval boundary

The 15-minute business decision itself is confirmed by the product owner. The contract amendment remains proposed until the frozen API contract's owners/approval process accepts the exact API/state semantics. No frozen API/design/schema file is changed by this proposal. Runtime implementation of the affected payment-expiry behavior must wait until the contract discrepancy is formally closed.
