-- M1A-M1D schema behavior and catalog probes. Runs in a transaction and leaves no rows.
BEGIN;

DO $m1a_catalog$
BEGIN
  IF to_regclass('public.temporary_restricted_uploads') IS NOT NULL THEN
    RAISE EXCEPTION 'M1A failed: temporary_restricted_uploads still exists';
  END IF;
  IF to_regclass('public.public_checkout_contexts') IS NULL
     OR to_regclass('public.checkout_participant_slots') IS NULL THEN
    RAISE EXCEPTION 'M1A failed: checkout context/slot tables must remain';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants'
      AND column_name = 'registered_address_ciphertext' AND data_type = 'bytea'
  ) OR EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants'
      AND column_name = 'ktp_address_ciphertext'
  ) THEN
    RAISE EXCEPTION 'M1A failed: encrypted registered address rename is incomplete';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'restricted_evidence_records_ktp_front_pair_ck'
  ) OR to_regclass('public.restricted_evidence_records_one_ktp_front_per_participant_uq') IS NOT NULL THEN
    RAISE EXCEPTION 'M1A failed: KTP-only RestrictedEvidence constraints remain';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname IN (
      'temporary_restricted_uploads_claimed_immutable',
      'restricted_evidence_v1_checkout_complete_at_commit'
    ) AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'M1A failed: KTP/upload-specific triggers remain';
  END IF;
  IF pg_get_functiondef('enforce_v1_booking_checkout_completeness()'::regprocedure) ILIKE '%KTP_FRONT%'
     OR pg_get_functiondef('enforce_v1_booking_checkout_completeness()'::regprocedure) ILIKE '%temporary_restricted_uploads%'
     OR pg_get_functiondef('enforce_public_checkout_context_completion()'::regprocedure) ILIKE '%KTP_FRONT%'
     OR pg_get_functiondef('enforce_public_checkout_context_completion()'::regprocedure) ILIKE '%temporary_restricted_uploads%' THEN
    RAISE EXCEPTION 'M1A failed: checkout deferred functions still depend on KTP upload';
  END IF;
END;
$m1a_catalog$;

DO $m1b_behavior$
DECLARE
  deposit_check TEXT;
  booker_check TEXT;
  rejected BOOLEAN;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO deposit_check
  FROM pg_constraint WHERE conname = 'payment_obligations_deposit_amount_ck' AND contype = 'c';
  IF deposit_check IS NULL OR deposit_check NOT ILIKE '%deposit_amount = round%' OR deposit_check NOT ILIKE '%0.50%' THEN
    RAISE EXCEPTION 'M1B failed: exact 50 percent DP CHECK is missing';
  END IF;

  SELECT pg_get_constraintdef(oid) INTO booker_check
  FROM pg_constraint WHERE conname = 'bookers_full_name_nonblank_ck' AND contype = 'c';
  IF booker_check IS NULL OR booker_check NOT ILIKE '%full_name%'
     OR booker_check NOT ILIKE '%length%' OR booker_check NOT ILIKE '%> 0%' THEN
    RAISE EXCEPTION 'M1B failed: Booker nonblank name CHECK is missing';
  END IF;

  CREATE TEMP TABLE m1b_dp_probe (
    payment_plan VARCHAR(24) NOT NULL,
    amount_due NUMERIC(14,2) NOT NULL,
    deposit_amount NUMERIC(14,2),
    CONSTRAINT m1b_dp_probe_ck CHECK (
      (payment_plan = 'FULL' AND deposit_amount IS NULL)
      OR (payment_plan = 'DEPOSIT_AND_BALANCE'
        AND deposit_amount IS NOT NULL
        AND deposit_amount = round(amount_due * 0.50, 2))
    )
  );
  INSERT INTO m1b_dp_probe VALUES ('FULL', 100.00, NULL), ('DEPOSIT_AND_BALANCE', 100.00, 50.00);

  rejected := FALSE;
  BEGIN
    INSERT INTO m1b_dp_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, 50.01);
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M1B failed: DP above 50 percent was accepted'; END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO m1b_dp_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, 49.99);
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M1B failed: DP below 50 percent was accepted'; END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO m1b_dp_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, NULL);
  EXCEPTION WHEN check_violation THEN rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M1B failed: NULL DP was accepted'; END IF;

  DROP TABLE m1b_dp_probe;
END;
$m1b_behavior$;

DO $m1c_catalog$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'capacity_allocations_booking_departure_fkey'
  ) OR to_regclass('public.bookings_id_departure_id_key') IS NOT NULL THEN
    RAISE EXCEPTION 'M1C failed: invalid composite Booking/Departure FK or supporting index remains';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.capacity_allocations'::regclass
      AND conname = 'capacity_allocations_booking_id_fkey' AND contype = 'f'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.capacity_allocations'::regclass
      AND conname = 'capacity_allocations_departure_id_fkey' AND contype = 'f'
  ) THEN
    RAISE EXCEPTION 'M1C failed: independent Booking and Departure FKs must remain';
  END IF;
END;
$m1c_catalog$;

DO $m1d_behavior$
DECLARE
  index_definition TEXT;
BEGIN
  SELECT pg_get_indexdef(indexrelid) INTO index_definition
  FROM pg_index
  WHERE indexrelid = to_regclass('public.refund_payouts_one_success_per_refund_uq')
    AND indisunique;
  IF index_definition IS NULL OR index_definition NOT ILIKE '%(refund_id)%' THEN
    RAISE EXCEPTION 'M1D failed: one-successful-payout-per-Refund unique index is missing';
  END IF;
END;
$m1d_behavior$;

DO $m4_catalog_behavior$
DECLARE
  product_a UUID := 'a1000000-0000-4000-8000-000000000001';
  product_b UUID := 'a1000000-0000-4000-8000-000000000002';
  package_a UUID := 'a2000000-0000-4000-8000-000000000001';
  package_b UUID := 'a2000000-0000-4000-8000-000000000002';
  tier_b UUID;
  addon_id UUID := 'a3000000-0000-4000-8000-000000000001';
  product_addon_id UUID := 'a4000000-0000-4000-8000-000000000001';
  departure_a UUID := 'a5000000-0000-4000-8000-000000000001';
  departure_b UUID := 'a5000000-0000-4000-8000-000000000002';
  rejected BOOLEAN := FALSE;
  summary_min INTEGER;
  summary_max INTEGER;
  summary_amount NUMERIC(14,2);
BEGIN
  INSERT INTO travel_products (id, slug, participation_type, status)
  VALUES
    (product_a, 'schema-tier-test-a', 'PRIVATE_TRIP', 'DRAFT'),
    (product_b, 'schema-tier-test-b', 'PRIVATE_TRIP', 'DRAFT');

  INSERT INTO price_packages (
    id, travel_product_id, code, name, pricing_mode, pricing_unit,
    min_participants, max_participants, base_amount, currency, valid_from
  ) VALUES
    (package_a, product_a, 'A', 'Tier Test A', 'TIERED', 'PER_PARTICIPANT', 1, 5, 100, 'IDR', NOW()),
    (package_b, product_b, 'A', 'Tier Test B', 'TIERED', 'PER_PARTICIPANT', 1, 5, 200, 'IDR', NOW());

  INSERT INTO price_package_tiers (price_package_id, min_participants, max_participants, base_amount, currency)
  VALUES (package_a, 6, 8, 80, 'IDR')
  RETURNING id INTO tier_b;

  SELECT min_participants, max_participants, base_amount
  INTO summary_min, summary_max, summary_amount
  FROM price_packages WHERE id = package_a;
  IF summary_min <> 1 OR summary_max <> 8 OR summary_amount <> 100 THEN
    RAISE EXCEPTION 'M4 failed: PricePackage summary is not derived from the tier schedule';
  END IF;

  rejected := FALSE;
  BEGIN
    INSERT INTO price_package_tiers (price_package_id, min_participants, max_participants, base_amount, currency)
    VALUES (package_a, 5, 9, 70, 'IDR');
  EXCEPTION WHEN raise_exception THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M4 failed: overlapping inclusive participant tiers were accepted'; END IF;

  rejected := FALSE;
  BEGIN
    UPDATE price_packages SET base_amount = 999 WHERE id = package_a;
  EXCEPTION WHEN raise_exception THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M4 failed: derived PricePackage starting amount was directly mutable'; END IF;

  DELETE FROM price_package_tiers WHERE id = tier_b;
  rejected := FALSE;
  BEGIN
    DELETE FROM price_package_tiers WHERE price_package_id = package_a;
  EXCEPTION WHEN raise_exception THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M4 failed: the last PricePackage tier could be deleted'; END IF;

  INSERT INTO add_ons (id, code, name, pricing_unit, base_amount, currency)
  VALUES (addon_id, 'SCHEMA-TIER-ADDON', 'Schema Tier Add-on', 'PER_UNIT', 10, 'IDR');
  INSERT INTO product_add_ons (id, travel_product_id, add_on_id, is_available, min_quantity)
  VALUES (product_addon_id, product_a, addon_id, TRUE, 0);

  INSERT INTO departures (
    id, departure_reference, travel_product_id, starts_at, ends_at,
    booking_opens_at, booking_closes_at, status, capacity_unit, capacity_total, capacity_allocated
  ) VALUES
    (departure_a, 'SCHEMA-TIER-DEP-A', product_a, NOW() + INTERVAL '2 days', NOW() + INTERVAL '3 days',
     NOW(), NOW() + INTERVAL '1 day', 'DRAFT', 'PARTICIPANT', 10, 0),
    (departure_b, 'SCHEMA-TIER-DEP-B', product_b, NOW() + INTERVAL '2 days', NOW() + INTERVAL '3 days',
     NOW(), NOW() + INTERVAL '1 day', 'DRAFT', 'PARTICIPANT', 10, 0);

  rejected := FALSE;
  BEGIN
    INSERT INTO product_add_on_eligibilities (
      product_add_on_id, travel_product_id, price_package_id, departure_id
    ) VALUES (product_addon_id, product_a, package_b, departure_a);
  EXCEPTION WHEN foreign_key_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M4 failed: Add-on eligibility crossed product ownership'; END IF;

  INSERT INTO product_add_on_eligibilities (
    product_add_on_id, travel_product_id, price_package_id, departure_id
  ) VALUES (product_addon_id, product_a, package_a, departure_a);

  INSERT INTO public_checkout_contexts (
    context_token_hash, checkout_kind, departure_id, participant_count,
    status, expires_at, absolute_expires_at
  ) VALUES (
    decode(repeat('b', 64), 'hex'), 'PRIVATE_TRIP_BOOKING', departure_a, 1,
    'ACTIVE', NOW() + INTERVAL '1 hour', NOW() + INTERVAL '2 hours'
  );

  rejected := FALSE;
  BEGIN
    INSERT INTO public_checkout_contexts (
      context_token_hash, checkout_kind, participant_count, status, expires_at, absolute_expires_at
    ) VALUES (
      decode(repeat('c', 64), 'hex'), 'PRIVATE_TRIP_BOOKING', 1,
      'ACTIVE', NOW() + INTERVAL '1 hour', NOW() + INTERVAL '2 hours'
    );
  EXCEPTION WHEN check_violation THEN
    rejected := TRUE;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'M4 failed: Private Trip catalog context without a Departure was accepted'; END IF;
END;
$m4_catalog_behavior$;

ROLLBACK;
