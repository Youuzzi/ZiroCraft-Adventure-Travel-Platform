# Finance, Outbox & Cross-Domain Integrity Audit

## Finance boundary
- Finance is a peer module inside the single Admin Dashboard. It has independent RBAC and does not create a second application or API.
- Booking and Payment remain the authoritative sources for booking lifecycle and recognized money-in facts. Finance consumes those facts for reconciliation and reporting.
- Expenses are Finance-owned records. Finance adjustments are append-only audit/accounting entries and must not rewrite Booking totals, PaymentObligation, PaymentSubmission, PaymentTransaction, Refund, or payout facts.
- Reconciliation records reference recognized PaymentTransactions. The aggregate reconciled amount is checked transactionally under a source-transaction lock and cannot exceed the transaction amount.
- No general ledger, tax engine, accrual accounting, revenue recognition, or formal accounting-period close is implied by this V1 schema.
- Expense categories and reporting classifications are configurable data, not hardcoded business assumptions. Expense approval/limits and reporting definitions remain subject to NUN policy.

## Payment and refund source-of-truth
- PaymentObligation is the amount owed by a Booking; PaymentSubmission is a payer claim/evidence; PaymentTransaction is recognized money received.
- A submission is not a transaction until verified/recognized. Rejected claims may be resubmitted; an accepted payment stage cannot produce a second recognized transaction.
- FULL is one 100% payment stage. DEPOSIT_AND_BALANCE is one aggregate Booking-level DP payment using exactly one of the fixed choices 50%, 60%, or 70% of the total obligation, followed by one BALANCE payment for the entire remaining amount. Payment is not allocated to individual participants; group collection arrangements are outside system scope.
- Refund is an approved/managed obligation; RefundPayout is money actually sent; RefundPayoutAttempt is an execution attempt. Failed attempts do not count as money out.
- Refund PAID is derived from successful payout totals and proof/reference, not merely approval. Refund ceiling and payout aggregation are checked under canonical source locks.
- Finance views must not expose private proof documents to users without the separate payment-evidence permission.

## Transactional Outbox
- The business state mutation and OutboxMessage insert occur in the same PostgreSQL transaction.
- Each message has a unique deduplication_key, event_type, positive event_version, aggregate identity, and minimal payload. The payload is immutable after insert.
- Worker claims ready messages with row locking and SKIP LOCKED, sets lease_owner/lease_until, and commits the lease before calling an external provider.
- Expired leases are reclaimable. available_at drives bounded retry/backoff. attempt_count is monotonic. Terminal failures move to DEAD_LETTER with a timestamp and sanitized error.
- Delivery is at-least-once, not exactly-once. Consumers and external side effects must use deduplication_key/provider idempotency and persist their own result before marking the event processed.
- Mark PROCESSED only after durable downstream acknowledgement. Dead-letter replay is an explicit audited operation and must preserve the original event identity; do not mutate the original event payload.
- Payloads contain event identifiers and necessary non-sensitive values only. No participant PII, full NIK, identity documents, payment proof bytes, access tokens, passwords, MFA secrets, or encryption keys.
- NotificationDeliveries are unique per outbox message, normalized recipient, and channel. NotificationDeliveryAttempts are append-only. Recipient data and provider error details are restricted and sanitized.

## Cross-domain invariants
- Booking creation, capacity allocation, PaymentObligation creation, and Private Trip Offer conversion are atomic within their documented transaction boundaries.
- Outbox events are emitted only after the source aggregate has passed its invariants; the outbox row is committed with that aggregate mutation.
- External email/WhatsApp/payment/bank operations never run inside the database transaction. They execute after commit through workers.
- Cancellation, expiry, reschedule, and refund operations remain idempotent. Outbox retries cannot repeat capacity release or create duplicate recognized payments/refunds.
- Cross-domain reads preserve ownership and privacy boundaries: public CMS cannot read Finance, identity evidence, payment proof, internal crew notes, or audit internals.

## Required tests before migration approval
- Concurrent duplicate event creation is rejected by deduplication_key.
- Worker lease expiry permits safe reclaim without double-processing.
- Consumer retry after external success but before local acknowledgement remains idempotent.
- Dead-letter/replay is audited and does not mutate source financial facts.
- Reconciliation aggregate cannot exceed its PaymentTransaction under concurrency.
- Finance adjustment cannot mutate the referenced source aggregate.
- Notification recipient and provider error data are not exposed to public or CMS roles.
- Cancellation/expiry/outbox retries do not release capacity more than once.
