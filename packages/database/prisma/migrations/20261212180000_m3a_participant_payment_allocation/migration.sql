-- M3A: immutable participant payment allocations and participant-scoped refund sources.
-- No historical allocation or participant attribution is inferred by this migration.

ALTER TABLE refund_policies
  ADD CONSTRAINT refund_policies_id_version_key UNIQUE (id, version);

ALTER TABLE payment_transactions
  ADD CONSTRAINT payment_transactions_id_currency_key UNIQUE (id, currency);

ALTER TABLE booking_price_snapshots
  ADD CONSTRAINT booking_price_snapshots_id_booking_key UNIQUE (id, booking_id);

ALTER TABLE booking_price_snapshot_lines
  ADD COLUMN booking_id UUID,
  ADD COLUMN participant_id UUID,
  ADD COLUMN allocation_scope VARCHAR(24);

-- Booking ownership is derivable from the existing immutable parent snapshot.
UPDATE booking_price_snapshot_lines line
SET booking_id = snapshot.booking_id
FROM booking_price_snapshots snapshot
WHERE snapshot.id = line.price_snapshot_id;

ALTER TABLE booking_price_snapshot_lines
  ALTER COLUMN booking_id SET NOT NULL,
  DROP CONSTRAINT booking_price_snapshot_lines_price_snapshot_id_fkey,
  ADD CONSTRAINT booking_price_snapshot_lines_snapshot_booking_fkey
    FOREIGN KEY (price_snapshot_id, booking_id)
    REFERENCES booking_price_snapshots(id, booking_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT booking_price_snapshot_lines_participant_booking_fkey
    FOREIGN KEY (participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT booking_price_snapshot_lines_allocation_scope_ck CHECK (
    (allocation_scope IS NULL AND participant_id IS NULL)
    OR (allocation_scope = 'PARTICIPANT' AND participant_id IS NOT NULL)
    OR (allocation_scope = 'BOOKING_SHARED' AND participant_id IS NULL)
  );

CREATE INDEX booking_price_snapshot_lines_participant_idx
  ON booking_price_snapshot_lines (participant_id)
  WHERE participant_id IS NOT NULL;

CREATE OR REPLACE FUNCTION enforce_new_price_snapshot_line_allocation_scope()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.allocation_scope IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'New BookingPriceSnapshotLine must declare PARTICIPANT or BOOKING_SHARED allocation scope';
  END IF;
  IF NEW.allocation_scope NOT IN ('PARTICIPANT', 'BOOKING_SHARED') THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Unsupported BookingPriceSnapshotLine allocation scope';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER booking_price_snapshot_lines_allocation_scope_guard
BEFORE INSERT ON booking_price_snapshot_lines
FOR EACH ROW EXECUTE FUNCTION enforce_new_price_snapshot_line_allocation_scope();


CREATE TABLE payment_transaction_participant_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_transaction_id UUID NOT NULL,
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  payment_stage VARCHAR(16) NOT NULL,
  allocated_amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  allocation_algorithm VARCHAR(64) NOT NULL,
  allocation_version INTEGER NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT payment_transaction_participant_allocations_tx_fkey
    FOREIGN KEY (payment_transaction_id) REFERENCES payment_transactions(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_transaction_participant_allocations_booking_fkey
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_transaction_participant_allocations_participant_booking_fkey
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_transaction_participant_allocations_stage_ck
    CHECK (payment_stage IN ('FULL', 'DEPOSIT', 'BALANCE')),
  CONSTRAINT payment_transaction_participant_allocations_amount_ck
    CHECK (allocated_amount >= 0),
  CONSTRAINT payment_transaction_participant_allocations_algorithm_ck
    CHECK (length(btrim(allocation_algorithm)) > 0),
  CONSTRAINT payment_transaction_participant_allocations_version_ck
    CHECK (allocation_version > 0),
  CONSTRAINT payment_transaction_participant_allocations_tx_participant_key
    UNIQUE (payment_transaction_id, booking_participant_id),
  CONSTRAINT payment_transaction_participant_allocations_identity_key
    UNIQUE (id, payment_transaction_id, booking_id, booking_participant_id, currency)
);

CREATE INDEX payment_transaction_participant_allocations_booking_idx
  ON payment_transaction_participant_allocations (booking_id);
CREATE INDEX payment_transaction_participant_allocations_participant_idx
  ON payment_transaction_participant_allocations (booking_participant_id);

CREATE TABLE payment_allocation_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  adjustment_batch_id UUID NOT NULL,
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  payment_transaction_id UUID NOT NULL,
  allocation_id UUID NOT NULL,
  amount_delta NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  source_reference VARCHAR(180) NOT NULL,
  reason TEXT NOT NULL,
  created_by_user_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT payment_allocation_adjustments_batch_fkey
    FOREIGN KEY (adjustment_batch_id) REFERENCES idempotency_records(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_allocation_adjustments_booking_fkey
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_allocation_adjustments_participant_fkey
    FOREIGN KEY (booking_participant_id) REFERENCES booking_participants(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_allocation_adjustments_transaction_fkey
    FOREIGN KEY (payment_transaction_id) REFERENCES payment_transactions(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_allocation_adjustments_allocation_identity_fkey
    FOREIGN KEY (allocation_id, payment_transaction_id, booking_id, booking_participant_id, currency)
    REFERENCES payment_transaction_participant_allocations
      (id, payment_transaction_id, booking_id, booking_participant_id, currency)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_allocation_adjustments_actor_fkey
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT payment_allocation_adjustments_delta_ck
    CHECK (amount_delta <> 0),
  CONSTRAINT payment_allocation_adjustments_source_reference_ck
    CHECK (length(btrim(source_reference)) > 0),
  CONSTRAINT payment_allocation_adjustments_reason_ck
    CHECK (length(btrim(reason)) > 0),
  CONSTRAINT payment_allocation_adjustments_batch_allocation_key
    UNIQUE (adjustment_batch_id, allocation_id)
);

CREATE INDEX payment_allocation_adjustments_batch_idx
  ON payment_allocation_adjustments (adjustment_batch_id);
CREATE INDEX payment_allocation_adjustments_source_reference_idx
  ON payment_allocation_adjustments (source_reference);
CREATE INDEX payment_allocation_adjustments_booking_participant_created_idx
  ON payment_allocation_adjustments (booking_id, booking_participant_id, created_at);

CREATE TABLE refund_policy_calculation_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_policy_id UUID NOT NULL,
  refund_policy_version INTEGER NOT NULL,
  booking_id UUID NOT NULL,
  booking_participant_id UUID NOT NULL,
  departure_id UUID NOT NULL,
  departure_at TIMESTAMPTZ(6) NOT NULL,
  cancellation_effective_at TIMESTAMPTZ(6) NOT NULL,
  policy_timezone VARCHAR(64) NOT NULL,
  days_before_departure INTEGER NOT NULL,
  refund_percentage NUMERIC(7,4) NOT NULL,
  paid_share_amount NUMERIC(14,2) NOT NULL,
  eligible_amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  calculated_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT refund_policy_calculation_snapshots_policy_version_fkey
    FOREIGN KEY (refund_policy_id, refund_policy_version)
    REFERENCES refund_policies(id, version)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT refund_policy_calculation_snapshots_booking_fkey
    FOREIGN KEY (booking_id) REFERENCES bookings(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT refund_policy_calculation_snapshots_departure_fkey
    FOREIGN KEY (departure_id) REFERENCES departures(id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT refund_policy_calculation_snapshots_participant_booking_fkey
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT refund_policy_calculation_snapshots_days_ck
    CHECK (days_before_departure >= 0),
  CONSTRAINT refund_policy_calculation_snapshots_percentage_ck
    CHECK (refund_percentage >= 0 AND refund_percentage <= 100),
  CONSTRAINT refund_policy_calculation_snapshots_paid_share_ck
    CHECK (paid_share_amount >= 0),
  CONSTRAINT refund_policy_calculation_snapshots_eligible_ck
    CHECK (eligible_amount >= 0 AND eligible_amount <= paid_share_amount),
  CONSTRAINT refund_policy_calculation_snapshots_calculation_ck
    CHECK (eligible_amount = ROUND(paid_share_amount * refund_percentage / 100, 2)),
  CONSTRAINT refund_policy_calculation_snapshots_timezone_ck
    CHECK (length(btrim(policy_timezone)) > 0),
  CONSTRAINT refund_policy_calculation_snapshots_identity_key
    UNIQUE (id, booking_participant_id, booking_id, currency)
);

CREATE INDEX refund_policy_calculation_snapshots_booking_participant_idx
  ON refund_policy_calculation_snapshots (booking_id, booking_participant_id);

ALTER TABLE refunds
  ALTER COLUMN payment_transaction_id DROP NOT NULL,
  ADD COLUMN booking_participant_id UUID,
  ADD COLUMN refund_policy_snapshot_id UUID,
  ADD CONSTRAINT refunds_participant_booking_fkey
    FOREIGN KEY (booking_participant_id, booking_id)
    REFERENCES booking_participants(id, booking_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT refunds_policy_snapshot_identity_fkey
    FOREIGN KEY (refund_policy_snapshot_id, booking_participant_id, booking_id, currency)
    REFERENCES refund_policy_calculation_snapshots(id, booking_participant_id, booking_id, currency)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD CONSTRAINT refunds_participant_snapshot_pair_ck
    CHECK (
      (booking_participant_id IS NULL AND refund_policy_snapshot_id IS NULL)
      OR (booking_participant_id IS NOT NULL AND refund_policy_snapshot_id IS NOT NULL)
    );

CREATE UNIQUE INDEX refunds_refund_policy_snapshot_uq
  ON refunds (refund_policy_snapshot_id)
  WHERE refund_policy_snapshot_id IS NOT NULL;

CREATE TABLE refund_payment_transaction_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  refund_id UUID NOT NULL,
  payment_transaction_id UUID NOT NULL,
  source_amount NUMERIC(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT refund_payment_transaction_sources_refund_currency_fkey
    FOREIGN KEY (refund_id, currency) REFERENCES refunds(id, currency)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT refund_payment_transaction_sources_transaction_currency_fkey
    FOREIGN KEY (payment_transaction_id, currency) REFERENCES payment_transactions(id, currency)
    ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT refund_payment_transaction_sources_amount_ck
    CHECK (source_amount > 0),
  CONSTRAINT refund_payment_transaction_sources_refund_transaction_key
    UNIQUE (refund_id, payment_transaction_id)
);

CREATE INDEX refund_payment_transaction_sources_transaction_idx
  ON refund_payment_transaction_sources (payment_transaction_id);

-- Historical Refund rows remain untouched. New Refund rows must be participant-scoped.
CREATE OR REPLACE FUNCTION enforce_new_participant_refund_shape()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.booking_participant_id IS NULL OR NEW.refund_policy_snapshot_id IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'New Refund must reference a BookingParticipant and immutable refund policy snapshot';
    END IF;
  ELSIF OLD.booking_participant_id IS NULL AND OLD.refund_policy_snapshot_id IS NULL
        AND NEW.booking_participant_id IS NULL AND NEW.refund_policy_snapshot_id IS NULL THEN
    -- Preserve legacy Refund lifecycle compatibility without fabricating attribution.
    RETURN NEW;
  ELSIF NEW.booking_participant_id IS NULL OR NEW.refund_policy_snapshot_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Participant-scoped Refund attribution cannot be cleared';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER refunds_participant_scope_guard
BEFORE INSERT OR UPDATE ON refunds
FOR EACH ROW EXECUTE FUNCTION enforce_new_participant_refund_shape();

CREATE OR REPLACE FUNCTION validate_refund_policy_calculation_snapshot()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  actual_departure_at TIMESTAMPTZ(6);
  expected_days INTEGER;
  accepted_policy_id UUID;
  accepted_policy_version INTEGER;
  participant_paid_share NUMERIC(14,2);
BEGIN
  SELECT d.starts_at INTO actual_departure_at
  FROM bookings b
  JOIN departures d ON d.id = b.departure_id
  WHERE b.id = NEW.booking_id AND b.departure_id = NEW.departure_id;

  IF actual_departure_at IS NULL OR actual_departure_at <> NEW.departure_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy snapshot departure timestamp does not match Booking departure';
  END IF;

  SELECT refund_policy_id, policy_version_snapshot
    INTO accepted_policy_id, accepted_policy_version
  FROM booking_refund_policy_snapshots
  WHERE booking_id = NEW.booking_id;

  IF NOT FOUND OR accepted_policy_id IS DISTINCT FROM NEW.refund_policy_id
     OR accepted_policy_version IS DISTINCT FROM NEW.refund_policy_version THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy calculation must use the policy version accepted on the Booking';
  END IF;

  SELECT COALESCE(SUM(a.allocated_amount + COALESCE(adjustments.net_delta, 0)), 0)
    INTO participant_paid_share
  FROM payment_transaction_participant_allocations a
  LEFT JOIN LATERAL (
    SELECT SUM(pa.amount_delta) AS net_delta
    FROM payment_allocation_adjustments pa
    WHERE pa.allocation_id = a.id
  ) adjustments ON TRUE
  WHERE a.booking_id = NEW.booking_id
    AND a.booking_participant_id = NEW.booking_participant_id;

  IF participant_paid_share <> NEW.paid_share_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy snapshot paid-share must match the immutable net participant allocation ledger';
  END IF;

  expected_days :=
    DATE(NEW.departure_at AT TIME ZONE NEW.policy_timezone)
    - DATE(NEW.cancellation_effective_at AT TIME ZONE NEW.policy_timezone);

  IF expected_days <> NEW.days_before_departure THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Refund policy snapshot calendar-day calculation is inconsistent';
  END IF;

  RETURN NEW;
END;
$function$;

CREATE TRIGGER refund_policy_calculation_snapshot_validate
BEFORE INSERT ON refund_policy_calculation_snapshots
FOR EACH ROW EXECUTE FUNCTION validate_refund_policy_calculation_snapshot();

CREATE OR REPLACE FUNCTION assert_payment_transaction_participant_allocations()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  target_transaction_id UUID;
  transaction_amount NUMERIC(14,2);
  transaction_currency CHAR(3);
  transaction_stage VARCHAR(16);
  transaction_booking_id UUID;
  allocation_count BIGINT;
  allocation_total NUMERIC(14,2);
BEGIN
  IF TG_TABLE_NAME = 'payment_transactions' THEN
    target_transaction_id := NEW.id;
  ELSE
    target_transaction_id := NEW.payment_transaction_id;
  END IF;

  SELECT pt.amount, pt.currency, pt.payment_stage, po.booking_id
    INTO transaction_amount, transaction_currency, transaction_stage, transaction_booking_id
  FROM payment_transactions pt
  JOIN payment_obligations po ON po.id = pt.payment_obligation_id
  WHERE pt.id = target_transaction_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COUNT(*), COALESCE(SUM(a.allocated_amount), 0)
    INTO allocation_count, allocation_total
  FROM payment_transaction_participant_allocations a
  WHERE a.payment_transaction_id = target_transaction_id;

  IF allocation_count = 0 OR allocation_total <> transaction_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'PaymentTransaction participant allocations must sum exactly to transaction amount';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM payment_transaction_participant_allocations a
    JOIN booking_participants bp ON bp.id = a.booking_participant_id
    WHERE a.payment_transaction_id = target_transaction_id
      AND (
        a.booking_id <> transaction_booking_id
        OR bp.booking_id <> transaction_booking_id
        OR a.currency <> transaction_currency
        OR a.payment_stage <> transaction_stage
      )
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'PaymentTransaction participant allocation identity does not match transaction/Booking';
  END IF;

  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER payment_transactions_participant_allocation_guard
AFTER INSERT OR UPDATE ON payment_transactions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION assert_payment_transaction_participant_allocations();

CREATE CONSTRAINT TRIGGER payment_transaction_participant_allocations_guard
AFTER INSERT OR UPDATE ON payment_transaction_participant_allocations
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION assert_payment_transaction_participant_allocations();

CREATE OR REPLACE FUNCTION validate_payment_allocation_adjustment_batch()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  batch_rows BIGINT;
  participant_count BIGINT;
  transaction_count BIGINT;
  booking_count BIGINT;
  source_reference_count BIGINT;
  reason_count BIGINT;
  actor_count BIGINT;
  delta_total NUMERIC(14,2);
  batch_transaction_id UUID;
  idempotency_scope VARCHAR(160);
  adjustment RECORD;
  net_allocation NUMERIC(14,2);
  reserved_amount NUMERIC(14,2);
  transaction_amount NUMERIC(14,2);
  adjusted_transaction_total NUMERIC(14,2);
BEGIN
  SELECT COUNT(*), COUNT(DISTINCT booking_participant_id),
         COUNT(DISTINCT payment_transaction_id), COUNT(DISTINCT booking_id),
         COUNT(DISTINCT source_reference), COUNT(DISTINCT reason),
         COUNT(DISTINCT created_by_user_id), COALESCE(SUM(amount_delta), 0)
    INTO batch_rows, participant_count, transaction_count, booking_count,
         source_reference_count, reason_count, actor_count, delta_total
  FROM payment_allocation_adjustments
  WHERE adjustment_batch_id = NEW.adjustment_batch_id;

  IF batch_rows < 2 OR participant_count < 2 OR transaction_count <> 1
     OR booking_count <> 1 OR source_reference_count <> 1
     OR reason_count <> 1 OR actor_count <> 1 OR delta_total <> 0 THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Payment allocation adjustment batch must be one-transaction, multi-participant, zero-sum and share source/reason/actor';
  END IF;

  SELECT payment_transaction_id INTO batch_transaction_id
  FROM payment_allocation_adjustments
  WHERE adjustment_batch_id = NEW.adjustment_batch_id
  LIMIT 1;

  SELECT scope INTO idempotency_scope
  FROM idempotency_records WHERE id = NEW.adjustment_batch_id
    AND response_reference = NEW.adjustment_batch_id;
  IF idempotency_scope IS DISTINCT FROM 'payment.allocation.adjustment' THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Payment allocation adjustment batch requires its scoped IdempotencyRecord';
  END IF;

  FOR adjustment IN
    SELECT allocation_id, payment_transaction_id
    FROM payment_allocation_adjustments
    WHERE adjustment_batch_id = NEW.adjustment_batch_id
  LOOP
    SELECT a.allocated_amount + COALESCE((
      SELECT SUM(pa.amount_delta) FROM payment_allocation_adjustments pa
      WHERE pa.allocation_id = a.id
    ), 0)
    INTO net_allocation
    FROM payment_transaction_participant_allocations a
    WHERE a.id = adjustment.allocation_id;

    SELECT COALESCE(SUM(s.source_amount), 0)
    INTO reserved_amount
    FROM refund_payment_transaction_sources s
    JOIN refunds r ON r.id = s.refund_id
    WHERE s.payment_transaction_id = adjustment.payment_transaction_id
      AND r.booking_participant_id = (
        SELECT booking_participant_id
        FROM payment_transaction_participant_allocations
        WHERE id = adjustment.allocation_id
      )
      AND r.status IN ('REQUESTED', 'APPROVED', 'PROCESSING', 'PAID');

    IF net_allocation < 0 OR net_allocation < reserved_amount THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Allocation adjustment cannot create negative balance or reduce backing below active Refund commitments';
    END IF;
  END LOOP;

  SELECT amount INTO transaction_amount
  FROM payment_transactions WHERE id = batch_transaction_id;

  SELECT COALESCE(SUM(a.allocated_amount), 0)
         + COALESCE((SELECT SUM(pa.amount_delta) FROM payment_allocation_adjustments pa
                     WHERE pa.payment_transaction_id = batch_transaction_id), 0)
    INTO adjusted_transaction_total
  FROM payment_transaction_participant_allocations a
  WHERE a.payment_transaction_id = batch_transaction_id;

  IF adjusted_transaction_total <> transaction_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Net participant allocations must continue to equal aggregate PaymentTransaction amount';
  END IF;

  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER payment_allocation_adjustments_batch_guard
AFTER INSERT ON payment_allocation_adjustments
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_payment_allocation_adjustment_batch();

CREATE OR REPLACE FUNCTION validate_refund_participant_source_reservations()
RETURNS trigger LANGUAGE plpgsql AS $function$
DECLARE
  target_refund_id UUID;
  refund_row RECORD;
  snapshot_eligible NUMERIC(14,2);
  source_count BIGINT;
  source_total NUMERIC(14,2);
  source_row RECORD;
  net_allocation NUMERIC(14,2);
  reserved_for_allocation NUMERIC(14,2);
BEGIN
  IF TG_TABLE_NAME = 'refunds' THEN
    target_refund_id := NEW.id;
  ELSE
    target_refund_id := NEW.refund_id;
  END IF;

  SELECT id, booking_id, booking_participant_id, refund_policy_snapshot_id,
         requested_amount, currency, status
    INTO refund_row
  FROM refunds WHERE id = target_refund_id;

  IF NOT FOUND OR refund_row.booking_participant_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT eligible_amount INTO snapshot_eligible
  FROM refund_policy_calculation_snapshots
  WHERE id = refund_row.refund_policy_snapshot_id
    AND booking_participant_id = refund_row.booking_participant_id
    AND booking_id = refund_row.booking_id
    AND currency = refund_row.currency;

  IF snapshot_eligible IS NULL OR snapshot_eligible <= 0
     OR snapshot_eligible <> refund_row.requested_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Participant Refund amount must exactly match a positive immutable policy calculation snapshot';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(source_amount), 0)
    INTO source_count, source_total
  FROM refund_payment_transaction_sources
  WHERE refund_id = target_refund_id;

  IF source_count = 0 OR source_total <> refund_row.requested_amount THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Participant Refund source rows must sum exactly to requested amount';
  END IF;

  FOR source_row IN
    SELECT payment_transaction_id, source_amount, currency
    FROM refund_payment_transaction_sources
    WHERE refund_id = target_refund_id
  LOOP
    SELECT a.allocated_amount + COALESCE((
      SELECT SUM(pa.amount_delta) FROM payment_allocation_adjustments pa
      WHERE pa.allocation_id = a.id
    ), 0)
    INTO net_allocation
    FROM payment_transaction_participant_allocations a
    WHERE a.payment_transaction_id = source_row.payment_transaction_id
      AND a.booking_id = refund_row.booking_id
      AND a.booking_participant_id = refund_row.booking_participant_id
      AND a.currency = source_row.currency;

    IF net_allocation IS NULL OR source_row.source_amount > net_allocation THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Refund source transaction must have sufficient net allocation for the same BookingParticipant';
    END IF;

    SELECT COALESCE(SUM(s.source_amount), 0)
      INTO reserved_for_allocation
    FROM refund_payment_transaction_sources s
    JOIN refunds r ON r.id = s.refund_id
    WHERE s.payment_transaction_id = source_row.payment_transaction_id
      AND r.booking_participant_id = refund_row.booking_participant_id
      AND r.status IN ('REQUESTED', 'APPROVED', 'PROCESSING', 'PAID');

    IF reserved_for_allocation > net_allocation THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Active Refund source reservations exceed net participant allocation';
    END IF;
  END LOOP;

  RETURN NULL;
END;
$function$;

CREATE CONSTRAINT TRIGGER refunds_participant_source_reservation_guard
AFTER INSERT OR UPDATE ON refunds
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_refund_participant_source_reservations();

CREATE CONSTRAINT TRIGGER refund_payment_transaction_sources_reservation_guard
AFTER INSERT ON refund_payment_transaction_sources
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION validate_refund_participant_source_reservations();

CREATE OR REPLACE FUNCTION reject_participant_financial_ledger_mutation()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  RAISE EXCEPTION USING ERRCODE = '55000',
    MESSAGE = 'Participant financial ledger rows are append-only';
END;
$function$;

CREATE TRIGGER payment_transaction_participant_allocations_immutable
BEFORE UPDATE OR DELETE ON payment_transaction_participant_allocations
FOR EACH ROW EXECUTE FUNCTION reject_participant_financial_ledger_mutation();

CREATE TRIGGER payment_allocation_adjustments_immutable
BEFORE UPDATE OR DELETE ON payment_allocation_adjustments
FOR EACH ROW EXECUTE FUNCTION reject_participant_financial_ledger_mutation();

CREATE TRIGGER refund_policy_calculation_snapshots_immutable
BEFORE UPDATE OR DELETE ON refund_policy_calculation_snapshots
FOR EACH ROW EXECUTE FUNCTION reject_participant_financial_ledger_mutation();

CREATE TRIGGER refund_payment_transaction_sources_immutable
BEFORE UPDATE OR DELETE ON refund_payment_transaction_sources
FOR EACH ROW EXECUTE FUNCTION reject_participant_financial_ledger_mutation();

CREATE TRIGGER booking_price_snapshot_lines_immutable
BEFORE UPDATE OR DELETE ON booking_price_snapshot_lines
FOR EACH ROW EXECUTE FUNCTION reject_participant_financial_ledger_mutation();
