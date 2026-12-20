-- PaymentAttempt is separate from recognized PaymentTransaction facts.
CREATE TABLE payment_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_obligation_id UUID NOT NULL REFERENCES payment_obligations(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  payment_stage VARCHAR(16) NOT NULL CHECK (payment_stage IN ('FULL', 'DEPOSIT', 'BALANCE')),
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  provider VARCHAR(24) NOT NULL CHECK (provider = 'MIDTRANS'),
  provider_order_reference VARCHAR(64) NOT NULL UNIQUE,
  provider_transaction_reference VARCHAR(180),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  currency CHAR(3) NOT NULL,
  status VARCHAR(24) NOT NULL,
  provider_status VARCHAR(40),
  provider_expires_at TIMESTAMPTZ(6),
  provider_transaction_at TIMESTAMPTZ(6),
  provider_display_data JSONB,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT payment_attempt_stage_sequence_uq UNIQUE (payment_obligation_id, payment_stage, attempt_number),
  CONSTRAINT payment_attempt_identity_currency_uq UNIQUE (id, payment_obligation_id, currency)
);

CREATE INDEX payment_attempt_obligation_stage_status_idx
  ON payment_attempts(payment_obligation_id, payment_stage, status);

ALTER TABLE payment_transactions
  ADD COLUMN payment_attempt_id UUID,
  ADD CONSTRAINT payment_transactions_attempt_uq UNIQUE (payment_attempt_id),
  ADD CONSTRAINT payment_transactions_attempt_scope_uq UNIQUE (payment_attempt_id, payment_obligation_id, currency),
  ADD CONSTRAINT payment_transactions_attempt_scope_fk
    FOREIGN KEY (payment_attempt_id, payment_obligation_id, currency)
    REFERENCES payment_attempts(id, payment_obligation_id, currency)
    ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMENT ON TABLE payment_attempts IS
  'Provider transaction attempts; not proof of recognized funds. Only a verified successful attempt may be linked to PaymentTransaction.';
COMMENT ON COLUMN payment_attempts.provider_display_data IS
  'Normalized allowlisted provider display fields only; never raw provider payload, credentials, or webhook secrets.';
