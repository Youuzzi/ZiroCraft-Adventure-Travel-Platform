-- Enforce a small, auditable PaymentAttempt lifecycle and provider transaction identity.
ALTER TABLE payment_attempts
  ADD CONSTRAINT payment_attempt_status_ck
    CHECK (status IN (
      'CREATING', 'PENDING', 'UNKNOWN', 'SETTLED', 'EXPIRED',
      'CANCELLED', 'DENIED', 'FAILED', 'EXCEPTION', 'LATE_SUCCESS'
    )),
  ADD CONSTRAINT payment_attempt_provider_display_data_ck
    CHECK (
      provider_display_data IS NULL
      OR (
        jsonb_typeof(provider_display_data) = 'object'
        AND provider_display_data - ARRAY['snapToken', 'paymentType', 'transactionStatus', 'providerExpiresAt']::text[] = '{}'::jsonb
      )
    );

CREATE UNIQUE INDEX payment_attempts_provider_transaction_reference_uq
  ON payment_attempts(provider_transaction_reference);
