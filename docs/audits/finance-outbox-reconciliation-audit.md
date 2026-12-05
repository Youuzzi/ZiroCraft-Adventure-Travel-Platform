# Finance, Payment Boundary, Reconciliation & Transactional Outbox Audit

> Status: audit teknis V1, 5 Desember 2026. Finance tetap modul internal di Admin Dashboard. Definisi akuntansi formal dan kebijakan participant-side refund yang belum diputuskan NUN tidak di-hardcode.

## 1. Ringkasan

Skema sudah memisahkan sumber fakta operasional dari pencatatan Finance dan efek eksternal:

- Booking owns booking value, participant count, status, and snapshots.
- Payment owns obligations, submissions, verification decisions, and recognized PaymentTransaction facts.
- Refund owns request/approval/processing state; RefundPayout records money actually sent; RefundPayoutAttempt records transfer attempts.
- Finance owns expenses, append-only adjustments, reconciliation records, and reports derived from source facts.
- Outbox owns durable post-commit work; Notification owns delivery state and attempts.

Finance cannot rewrite Booking or Payment facts. External notifications cannot be sent before the source transaction commits.

## 2. Finance domain boundary

Finance is a distinct domain/module inside the single Admin Dashboard, not a separate V1 subdomain/application.

Finance may:
- Read Booking totals/snapshots and recognized PaymentTransactions under Finance permissions.
- Read PaymentObligation due/paid/balance facts.
- Read Refund request, decision, and successful payout facts.
- Create/manage Expense records and attach private evidence.
- Create append-only FinanceAdjustment with a reason and actor.
- Create append-only ReconciliationRecord against a recognized PaymentTransaction.
- Generate reports using explicitly named measures.

Finance may not:
- Confirm/expire/cancel Booking.
- Verify PaymentSubmission or create PaymentTransaction.
- Change PaymentObligation amount, payment stage, or recognized PaymentTransaction.
- Approve a refund or mark a refund PAID merely because Finance has recorded an expense/adjustment.
- Rewrite source snapshots or operator/participant cancellation decisions.

Finance RBAC is independent. CMS access does not grant Finance access; Finance read does not grant Payment verification or Booking mutation.

## 3. Money facts and reporting semantics

Reports must keep these measures separate:

1. Booking commercial value (Booking grand_total / immutable price snapshot).
2. Recognized cash received (sum of immutable PaymentTransactions).
3. Outstanding obligation balance (amount_due minus recognized payments).
4. Refund requested.
5. Refund approved.
6. Actual successful money-out (sum of RefundPayout rows).
7. Expense records.
8. Finance adjustments.
9. Reconciliation amount linked to recognized payment facts.

Booking value is not automatically cash received or formally recognized revenue. A deposit is a recognized payment stage, not a second booking sale. FULL is one 100% stage; DEPOSIT_AND_BALANCE is exactly one 50% DP and one final 50% balance. Over/underpayment is an exception requiring review; it must not automatically mark the obligation PAID.

Finance V1 is not a general ledger/ERP. Revenue recognition, cash/accrual method, tax, accounting period close, chart of accounts, and statutory financial statements remain outside the schema until NUN/accounting policy defines them.

## 4. Expense and adjustment controls

- `expenses` is a Finance-owned record with category, amount, currency, occurred_at, description, optional private attachment, actor, and RECORDED/VOIDED status.
- Expense categories are configurable business data; do not seed NUN-specific categories or hardcode category meaning.
- Expense amount must be positive. VOIDED requires reason and AuditEvent; do not delete a recorded expense.
- Expense attachments use private MediaAsset/evidence access rules, never public media delivery.
- `finance_adjustments` is append-only. It can point to an external source using reference_type/reference_id, but that pointer is not a database FK. The application service must validate the referenced domain object and permission.
- Corrections create a new adjustment/reversal with reason and audit; they do not overwrite the original.
- Adjustment sign/meaning and report treatment must be explicit in the adjustment type/policy. Do not infer revenue/expense semantics from positive/negative amount alone.

## 5. Reconciliation

- A ReconciliationRecord is linked to one recognized PaymentTransaction and records amount, time, actor, and optional reference note.
- Reconciliation is evidence that an accepted payment fact was matched to an external bank/provider statement; it does not create a PaymentTransaction or change Booking status.
- Cumulative reconciled amount must not exceed the source PaymentTransaction amount.
- Concurrent reconciliation locks the source PaymentTransaction (and uses a stable lock order) before checking the remaining amount and inserting a new immutable record.
- Corrections use a new reconciliation/reversal record with reason; historical reconciliation is not overwritten.
- Reconciliation status/variance workflows and bank statement import formats can be expanded after NUN selects the operating procedure/provider.

## 6. Refund vs actual payout

- Refund.status represents the request/decision/processing lifecycle.
- RefundPayout represents an actual successful transfer of money out. It requires amount, currency, payout reference, proof media, paid_at, and actor/system context.
- RefundPayoutAttempt represents an attempted transfer. FAILED attempts never count as money-out; retries use a new attempt_number.
- An attempt may be finalized once from PENDING to SUCCEEDED/FAILED. A successful attempt must link to one RefundPayout; a failed attempt must have failure detail.
- Refund.status PAID is permitted only after successful payout aggregate fulfills approved_amount and payout proof/reference exists.
- Refund ceiling checks lock the canonical source payment and refund aggregate before accepting payout; approved/processing/paid totals must not exceed the applicable source payment.
- Partial payouts are not enabled in V1 until NUN approves. Do not infer partial payout support merely because the table can store payout_sequence.
- Refund eligibility, amount, and timeline for participant-side cancellation remain NUN policy. Operator cancellation is already defined separately: 100% refund of money received OR reschedule without additional charge.

## 7. Transactional Outbox

Every source transaction that requires a post-commit side effect inserts an OutboxMessage in the same database transaction as the source mutation.

- Unique deduplication_key prevents duplicate event creation for the same logical operation.
- event_type + event_version define the consumer contract; payload is immutable and versioned.
- aggregate_type/id identify the source aggregate. Payload should contain stable references and the minimum metadata needed by the consumer, not copies of full participant PII, NIK, payment evidence, secrets, or restricted documents.
- Worker claims PENDING/RETRY_WAIT rows by lease, moves them to PROCESSING, and acknowledges downstream completion as PROCESSED.
- Lease expiry allows a different worker to reclaim a PROCESSING row; consumer/provider idempotency is mandatory because delivery is at-least-once.
- Transient failures move to RETRY_WAIT with backoff/available_at. Permanent failures or attempt exhaustion move to DEAD_LETTER.
- DEAD_LETTER replay is an explicit audited Admin operation to RETRY_WAIT; event identity, payload, and deduplication_key remain unchanged.
- Outbox event identity/payload cannot be updated; only status, attempt_count, retry/lease metadata, last_error, and completion timestamps can change. Outbox rows cannot be deleted.
- Source transaction rollback must also roll back the Outbox row. External calls must never run before commit.

## 8. Notification delivery

- NotificationDelivery is the per-recipient/channel delivery state derived from an Outbox event.
- NotificationDeliveryAttempt records one delivery attempt. Attempt identity is immutable; STARTED may be finalized once to SUCCEEDED/FAILED. Attempt rows cannot be deleted.
- Recipient values and provider references are restricted PII/operational data. Error detail must be sanitized; never log credentials, tokens, full participant identity, or provider secrets.
- Channel allowlist is EMAIL, WHATSAPP, SMS, IN_APP. Actual provider, credentials, rate limits, template copy, and delivery policy remain deployment configuration.
- Duplicate event delivery must not cause duplicate business side effects. Notification delivery failure does not roll back a Booking/Payment transaction already committed.

## 9. Locking and concurrency invariants

Canonical lock order remains:
Departure → Booking → BookingCancellationRequest (when relevant) → PaymentObligation → PaymentSubmission → PaymentTransaction → Refund.

Special Private Trip conversion path:
PrivateTripRequest → PrivateTripOffer → Departure → Booking → PaymentObligation.

Additional requirements:
- Capacity allocation and counter update are atomic/idempotent.
- Payment stage uniqueness is enforced by unique obligation/stage and transaction/verification relations.
- Refund payout checks lock the source payment and refund aggregate.
- Reconciliation checks lock the source PaymentTransaction.
- Outbox workers claim by row lock/lease with SKIP LOCKED or an equivalent safe claim mechanism.
- No network/provider call is held inside a database transaction; persist intent/outbox, commit, then call provider.

## 10. Audit and access requirements

Audit at minimum:
- Expense create/void and attachment access.
- FinanceAdjustment create/reversal.
- Reconciliation create/reversal/export.
- Finance report generation/export and sensitive report access.
- Refund approval, payout attempt result, successful payout, and payout proof access.
- Outbox replay/dead-letter intervention.
- Notification template/provider configuration and sensitive recipient access.

Finance tables and reports require Finance permissions on the backend. Public API never exposes expenses, adjustments, reconciliation, refunds, payout proof, or internal payment verification details.

## 11. Implementation gates

| Area | Design | Implementation gate |
|---|---|---|
| Finance source boundaries | Ready | Domain service and authorization tests |
| Expense/adjustment lifecycle | Ready | Void/reversal integration tests |
| Reconciliation ceiling | Ready | Concurrent source-lock tests |
| Refund vs payout | Ready | Payout aggregate and failed-attempt tests |
| Outbox atomicity/idempotency | Ready | Rollback, duplicate, lease reclaim, replay tests |
| Notification attempts | Ready | One-time finalization and PII-redaction tests |
| Formal accounting semantics | NUN/accounting policy pending | Keep outside V1 reports until defined |
| Provider and notification setup | Deployment configuration pending | Select providers/secrets/limits |
| Participant-side refund policy | NUN pending | Do not implement policy outcomes yet |

## 12. Conclusion

The current schema/migration design is sufficient to begin implementing Finance, Payment boundary, Outbox, and Notification infrastructure without waiting for the unresolved business policies. The remaining work is behavioral integration/concurrency testing, provider configuration, and explicit Finance report definitions—not additional speculative database tables.
