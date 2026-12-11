-- M1B: enforce the confirmed V1 payment plan and complete Booker contact.
-- Existing financial facts are never rewritten; any mismatch stops migration.

DO $m1b_preflight$
DECLARE
  invalid_obligation_count BIGINT;
  incomplete_booker_count BIGINT;
BEGIN
  SELECT count(*) INTO invalid_obligation_count
  FROM payment_obligations
  WHERE NOT (
    (payment_plan = 'FULL' AND deposit_amount IS NULL)
    OR
    (payment_plan = 'DEPOSIT_AND_BALANCE'
      AND deposit_amount IS NOT NULL
      AND deposit_amount = round(amount_due * 0.50, 2))
  );

  IF invalid_obligation_count <> 0 THEN
    RAISE EXCEPTION 'M1B preflight: % historical PaymentObligation rows violate FULL/50%% rules; reconcile explicitly before migration', invalid_obligation_count;
  END IF;

  SELECT count(*) INTO incomplete_booker_count
  FROM bookers
  WHERE email IS NULL OR length(trim(email)) = 0
     OR phone IS NULL OR length(trim(phone)) = 0;

  IF incomplete_booker_count <> 0 THEN
    RAISE EXCEPTION 'M1B preflight: % Booker rows have blank email/phone; reconcile explicitly before migration', incomplete_booker_count;
  END IF;
END;
$m1b_preflight$;

ALTER TABLE payment_obligations
  DROP CONSTRAINT payment_obligations_deposit_amount_ck,
  ADD CONSTRAINT payment_obligations_deposit_amount_ck CHECK (
    (payment_plan = 'FULL' AND deposit_amount IS NULL)
    OR
    (payment_plan = 'DEPOSIT_AND_BALANCE'
      AND deposit_amount IS NOT NULL
      AND deposit_amount = round(amount_due * 0.50, 2))
  );

ALTER TABLE bookers
  ADD CONSTRAINT bookers_contact_nonblank_ck CHECK (
    email IS NOT NULL AND length(trim(email)) > 0
    AND phone IS NOT NULL AND length(trim(phone)) > 0
  );
