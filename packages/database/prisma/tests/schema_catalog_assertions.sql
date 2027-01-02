-- Catalog assertions for the canonical 100-table PostgreSQL schema after SG-008 schema delivery.
-- Run only after prisma migrate deploy against a clean test database.

DO $assert$
DECLARE
  table_count integer;
  primary_key_count integer;
  foreign_key_count integer;
  composite_foreign_key_count integer;
  unique_index_count integer;
  partial_or_expression_unique_count integer;
  operational_index_count integer;
  check_count integer;
  trigger_count integer;
BEGIN
  SELECT count(*) INTO table_count
  FROM information_schema.tables
  WHERE table_schema = 'public'
    AND table_type = 'BASE TABLE'
    AND table_name <> '_prisma_migrations';

  SELECT count(*) INTO primary_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'p';

  SELECT count(*) INTO foreign_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'f';

  SELECT count(*) INTO composite_foreign_key_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'f' AND cardinality(c.conkey) > 1;

  SELECT count(*) INTO unique_index_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND i.indisunique AND NOT i.indisprimary;

  SELECT count(*) INTO partial_or_expression_unique_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname <> '_prisma_migrations'
    AND i.indisunique
    AND NOT i.indisprimary
    AND (
      pg_get_indexdef(i.indexrelid) LIKE '% WHERE %'
      OR pg_get_indexdef(i.indexrelid) LIKE '%lower(%'
    );

  SELECT count(*) INTO operational_index_count
  FROM pg_index i
  JOIN pg_class t ON t.oid = i.indrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND NOT i.indisunique AND NOT i.indisprimary;

  SELECT count(*) INTO check_count
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND c.contype = 'c';

  SELECT count(*) INTO trigger_count
  FROM pg_trigger tr
  JOIN pg_class t ON t.oid = tr.tgrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public' AND t.relname <> '_prisma_migrations' AND NOT tr.tgisinternal;

  RAISE NOTICE 'Observed catalog: tables %, PK %, FK %, composite FK %, unique indexes %, partial/expression unique %, operational indexes %, CHECK %, triggers %',
    table_count, primary_key_count, foreign_key_count, composite_foreign_key_count,
    unique_index_count, partial_or_expression_unique_count, operational_index_count,
    check_count, trigger_count;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_obligations_deposit_amount_ck'
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%deposit_amount IS NOT NULL%'
      AND pg_get_constraintdef(oid) ILIKE '%deposit_amount = round%' AND pg_get_constraintdef(oid) ILIKE '%0.50%'
      AND pg_get_constraintdef(oid) NOT ILIKE '%deposit_amount >=%'
  ) THEN
    RAISE EXCEPTION 'DP CHECK must require a non-null deposit of at least fifty percent and below the full amount';
  END IF;


  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookers_full_name_nonblank_ck' AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%full_name%'
      AND pg_get_constraintdef(oid) ILIKE '%length%' AND pg_get_constraintdef(oid) ILIKE '%> 0%'
  ) THEN
    RAISE EXCEPTION 'Booker nonblank contact CHECK is missing';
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
    RAISE EXCEPTION 'registered address ciphertext rename is missing or legacy column remains';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'destinations'
      AND column_name = 'registered_address_policy'
  ) OR EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'destinations_registered_address_policy_ck'
  ) THEN
    RAISE EXCEPTION 'Destination-specific registered-address policy must not exist';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants'
      AND column_name = 'hiking_booking_code_ciphertext' AND data_type = 'text'
  ) OR EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants'
      AND column_name = 'hiking_booking_code'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_participants_hiking_booking_code_ciphertext_ck'
      AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%^v[12]%'
  ) THEN
    RAISE EXCEPTION 'Permit code must use versioned encrypted text storage without a plaintext column';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'booking_participants_v1_required_fields_ck' AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%intake_schema_version = 2%'
      AND pg_get_constraintdef(oid) ILIKE '%registered_address_ciphertext IS NULL%'
  ) OR pg_get_functiondef('enforce_v1_booking_checkout_completeness()'::regprocedure)
      NOT ILIKE '%participantRequirements%' THEN
    RAISE EXCEPTION 'Per-Trip participant address completeness guard is missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'capacity_allocations_booking_departure_fkey'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.capacity_allocations'::regclass
      AND conname = 'capacity_allocations_booking_id_fkey' AND contype = 'f'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.capacity_allocations'::regclass
      AND conname = 'capacity_allocations_departure_id_fkey' AND contype = 'f'
  ) THEN
    RAISE EXCEPTION 'CapacityAllocation independent FK topology is incorrect';
  END IF;

  IF to_regclass('public.user_invitations') IS NULL
     OR to_regclass('public.password_reset_tokens') IS NULL
     OR to_regclass('public.user_invitations_one_outstanding_per_user') IS NULL
     OR to_regclass('public.password_reset_tokens_one_outstanding_per_user') IS NULL
     OR to_regclass('public.user_invitations_token_hash_unique') IS NULL
     OR to_regclass('public.password_reset_tokens_token_hash_unique') IS NULL THEN
    RAISE EXCEPTION 'M2B identity token tables and uniqueness guards are missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='audit_events' AND column_name='actor_display_name')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='audit_events_actor_display_name_snapshot' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'AuditEvent actor display-name snapshot column or trigger is missing';
  END IF;

  IF to_regclass('public.user_permission_grants') IS NULL
     OR to_regclass('public.user_permission_grants_one_active_uq') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'user_permission_grants_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Per-user permission grant table, uniqueness, or mutation guard is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'user_invitations_guard' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'password_reset_tokens_guard' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'M2B one-time token state and account-binding triggers are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'outbox_messages_status_ck'
      AND pg_get_constraintdef(oid) ILIKE '%CANCELLED%'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'notification_delivery_attempts_status_ck'
      AND pg_get_constraintdef(oid) ILIKE '%CANCELLED%'
  ) THEN
    RAISE EXCEPTION 'M2B delivery cancellation terminal states are not supported';
  END IF;

  IF to_regclass('public.price_package_tiers') IS NULL
     OR to_regclass('public.product_add_on_eligibilities') IS NULL
     OR to_regclass('public.price_package_tiers_price_package_id_min_participants_key') IS NULL
     OR to_regclass('public.price_package_tiers_id_price_package_id_currency_key') IS NULL
     OR to_regclass('public.product_add_on_eligibilities_unique') IS NULL THEN
    RAISE EXCEPTION 'Catalog pricing tier or ProductAddOn eligibility schema is missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'package_meeting_point_prices'
      AND column_name = 'amount' AND is_nullable = 'YES'
  ) THEN
    RAISE EXCEPTION 'PackageMeetingPointPrice.amount must be explicit and NOT NULL';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings'
      AND column_name = 'price_package_tier_id' AND data_type = 'uuid'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_price_package_tier_package_currency_fkey' AND contype = 'f'
  ) THEN
    RAISE EXCEPTION 'Booking selected package tier and package/currency binding are missing';
  END IF;

  IF to_regclass('public.departure_meeting_points_departure_id_meeting_point_id_key') IS NOT NULL
     OR to_regclass('public.departure_meeting_points_departure_id_meeting_point_id_price_package_id_key') IS NULL THEN
    RAISE EXCEPTION 'DepartureMeetingPoint uniqueness must include the selected PricePackage';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bookings_source_exclusive_ck' AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%price_package_tier_id%'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'public_checkout_contexts_kind_target_ck' AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%PRIVATE_TRIP_BOOKING%'
  ) THEN
    RAISE EXCEPTION 'Direct catalog Private Trip Booking and checkout context invariants are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'price_package_tiers_overlap_guard' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'price_package_tiers_last_row_guard' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'price_package_tiers_sync_package_summary' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'price_packages_create_default_tier' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'price_packages_derived_tier_summary_guard' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'PricePackage tier overlap, summary, or last-tier guards are missing';
  END IF;

  IF table_count < 122 THEN
    RAISE EXCEPTION 'expected at least 113 application tables after M3B2, found %', table_count;
  END IF;
  IF primary_key_count < 122 THEN
    RAISE EXCEPTION 'expected at least 113 primary keys after M3B2, found %', primary_key_count;
  END IF;
  IF foreign_key_count < 256 THEN
    RAISE EXCEPTION 'expected at least 232 foreign keys after M3B2, found %', foreign_key_count;
  END IF;
  IF composite_foreign_key_count < 57 THEN
    RAISE EXCEPTION 'expected at least 49 composite foreign keys after M3B2, found %', composite_foreign_key_count;
  END IF;
  IF unique_index_count < 175 THEN
    RAISE EXCEPTION 'expected at least 151 non-primary unique indexes after M3B2, found %', unique_index_count;
  END IF;
  IF partial_or_expression_unique_count < 29 THEN
    RAISE EXCEPTION 'expected at least 29 partial/expression unique indexes after M3B2, found %', partial_or_expression_unique_count;
  END IF;
  IF operational_index_count < 83 THEN
    RAISE EXCEPTION 'expected at least 66 operational indexes after M3B2, found %', operational_index_count;
  END IF;
  IF check_count < 281 THEN
    RAISE EXCEPTION 'expected at least 234 CHECK constraints after M3B2, found %', check_count;
  END IF;
  IF to_regclass('public.public_checkout_contexts_status_expires_at_absolute_expires_at_idx') IS NULL
     OR to_regclass('public.booking_participants_checkout_participant_slot_id_key') IS NULL
     OR to_regclass('public.restricted_evidence_records_one_ktp_front_per_participant_uq') IS NOT NULL
     OR to_regclass('public.temporary_restricted_uploads') IS NOT NULL
     OR to_regclass('public.bookings_id_departure_id_key') IS NOT NULL
     OR to_regclass('public.refund_payouts_one_success_per_refund_uq') IS NULL THEN
    RAISE EXCEPTION 'M1A/M1C/M1D schema objects are missing or obsolete objects remain';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'data_attested_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants' AND column_name = 'date_of_birth'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'public_checkout_contexts'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'checkout_participant_slots'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants'
      AND column_name = 'checkout_participant_slot_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'booking_participants'
      AND column_name = 'registered_address_ciphertext' AND data_type = 'bytea'
  ) OR EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'temporary_restricted_uploads'
  ) THEN
    RAISE EXCEPTION 'SG-001 context/slot schema is missing or obsolete upload schema remains';
  END IF;

  IF to_regclass('public.rate_limit_buckets_expires_at_idx') IS NULL THEN
    RAISE EXCEPTION 'durable rate-limit expiry index is missing';
  END IF;
  IF to_regclass('public.sessions_pending_challenge_expiry_idx') IS NOT NULL THEN
    RAISE EXCEPTION 'unused MFA challenge expiry index must not be present';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'mfa_credentials' AND column_name = 'last_accepted_counter'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'challenge_expires_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'recovery_codes' AND column_name = 'revoked_at'
  ) THEN
    RAISE EXCEPTION 'MFA replay/challenge/recovery lifecycle columns are missing';
  END IF;

  IF trigger_count < 84 THEN
    RAISE EXCEPTION 'expected at least 84 user triggers after M3B2, found %', trigger_count;
  END IF;

  IF to_regclass('public.media_assets_purpose_scan_visibility_idx') IS NULL
     OR to_regclass('public.media_asset_upload_intents_media_asset_id_purpose_key') IS NULL
     OR to_regclass('public.media_asset_upload_intents_media_asset_id_key') IS NULL
     OR to_regclass('public.media_asset_upload_intents_status_expires_idx') IS NULL
     OR to_regclass('public.media_asset_upload_intents_purpose_status_uploaded_idx') IS NULL
     OR to_regclass('public.payment_submissions_proof_media_asset_id_key') IS NULL
     OR to_regclass('public.refund_payouts_proof_media_asset_id_key') IS NULL
     OR to_regclass('public.expenses_attachment_media_asset_id_key') IS NULL THEN
    RAISE EXCEPTION 'SG-008 media purpose indexes are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'media_assets' AND column_name = 'purpose'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'media_asset_upload_intents'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'media_asset_upload_intents' AND column_name = 'refund_payout_attempt_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'media_assets_purpose_ck' AND contype = 'c'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'media_assets_purpose_visibility_ck' AND contype = 'c'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'media_asset_upload_intents_target_shape_ck' AND contype = 'c'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'media_asset_upload_intents_status_ck' AND contype = 'c'
  ) THEN
    RAISE EXCEPTION 'SG-008 purpose schema objects or CHECK constraints are missing';
  END IF;

  IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'booking_price_snapshot_lines_snapshot_booking_fkey' AND contype = 'f'
    ) OR NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'booking_price_snapshot_lines_participant_booking_fkey' AND contype = 'f'
    ) OR to_regclass('public.booking_price_snapshot_lines_participant_idx') IS NULL
    OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'booking_price_snapshot_lines_allocation_scope_guard' AND NOT tgisinternal)
    OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'booking_price_snapshot_lines_immutable' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'M3A participant price snapshot line allocation scope objects are missing';
  END IF;

  IF to_regclass('public.payment_transaction_participant_allocations') IS NULL
    OR to_regclass('public.payment_allocation_adjustments') IS NULL
    OR to_regclass('public.refund_policy_calculation_snapshots') IS NULL
    OR to_regclass('public.refund_payment_transaction_sources') IS NULL
    OR to_regclass('public.payment_transaction_participant_allocations_tx_participant_key') IS NULL
    OR to_regclass('public.payment_allocation_adjustments_batch_allocation_key') IS NULL
    OR to_regclass('public.refund_policy_calculation_snapshots_identity_key') IS NULL
    OR to_regclass('public.refund_payment_transaction_sources_refund_transaction_key') IS NULL
    OR to_regclass('public.refunds_refund_policy_snapshot_uq') IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conrelid = 'public.refunds'::regclass
        AND conname = 'refunds_obligation_booking_currency_fkey'
        AND contype = 'f' AND cardinality(conkey) = 3
    )
    OR NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'refunds'
        AND column_name = 'payment_transaction_id' AND is_nullable = 'YES'
    )
    OR NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'refunds'
        AND column_name = 'booking_participant_id'
    )
    OR NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'refunds'
        AND column_name = 'refund_policy_snapshot_id'
    ) THEN
    RAISE EXCEPTION 'M3A participant allocation/refund schema objects are missing';
  END IF;

  IF to_regclass('public.capacity_allocations_one_active_per_booking_uq') IS NULL
     OR to_regclass('public.booking_cancellation_requests_active_booking_uq') IS NULL
     OR to_regclass('public.booking_cancellation_requests_active_participant_uq') IS NULL
     OR to_regclass('public.page_revisions_one_draft_per_page_uq') IS NULL
     OR to_regclass('public.private_trip_offers_one_accepted_per_request_uq') IS NULL THEN
    RAISE EXCEPTION 'one or more critical partial unique indexes are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'audit_events'
      AND column_name = 'actor_type' AND character_maximum_length = 24
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'audit_events'
      AND column_name = 'actor_reference' AND character_maximum_length = 160
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.audit_events'::regclass
      AND conname = 'audit_events_actor_provenance_ck' AND contype = 'c'
  ) OR to_regclass('public.audit_events_actor_type_created_idx') IS NULL
    OR to_regclass('public.audit_events_actor_reference_created_idx') IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgname = 'audit_events_actor_provenance_required' AND NOT tgisinternal
    ) THEN
    RAISE EXCEPTION 'M2G AuditEvent actor provenance schema objects are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'public_booking_access_grants'
      AND column_name = 'access_token_hash' AND udt_name = 'bytea'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'public_private_trip_request_access_grants'
      AND column_name = 'access_token_hash' AND udt_name = 'bytea'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'public_booking_access_grants_booking_fkey' AND contype = 'f'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'public_private_trip_request_access_grants_request_fkey' AND contype = 'f'
  ) OR to_regclass('public.public_booking_access_grants_booking_id_key') IS NULL
    OR to_regclass('public.public_booking_access_grants_access_token_hash_key') IS NULL
    OR to_regclass('public.public_private_trip_request_access_grants_access_token_hash_key') IS NULL
    OR to_regclass('public.public_private_trip_request_access_grants_one_active_per_request_uq') IS NULL
    OR to_regclass('public.public_booking_access_grants_expiry_revocation_idx') IS NULL
    OR to_regclass('public.public_private_trip_request_access_grants_expiry_revocation_idx') IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgname = 'public_private_trip_request_access_grants_open_guard' AND NOT tgisinternal
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgname = 'private_trip_requests_revoke_public_access_grant' AND NOT tgisinternal
    ) THEN
    RAISE EXCEPTION 'M2A public capability grant schema objects are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.booking_participants'::regclass
      AND conname = 'booking_participants_status_ck'
      AND pg_get_constraintdef(oid) ILIKE '%ACTIVE%'
      AND pg_get_constraintdef(oid) ILIKE '%CANCELLED%'
      AND pg_get_constraintdef(oid) ILIKE '%FORFEITED%'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.booking_cancellation_requests'::regclass
      AND conname = 'booking_cancellation_requests_scope_ck' AND contype = 'c'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.booking_cancellation_requests'::regclass
      AND conname = 'booking_cancellation_requests_participant_booking_fkey'
      AND contype = 'f' AND cardinality(conkey) = 2
  ) OR to_regclass('public.booking_cancellation_requests_active_booking_uq') IS NULL
    OR to_regclass('public.booking_cancellation_requests_active_participant_uq') IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgname = 'booking_participants_lifecycle_guard' AND NOT tgisinternal
    )
    OR NOT EXISTS (
      SELECT 1 FROM pg_trigger
      WHERE tgname = 'booking_cancellation_requests_scope_conflict_guard' AND NOT tgisinternal
    ) THEN
    RAISE EXCEPTION 'M2D participant lifecycle/cancellation scope schema objects are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'public_checkout_contexts_completion_guard' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'bookings_v1_checkout_complete_at_commit' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'booking_participants_v1_checkout_complete_at_commit' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'public_checkout_contexts_identity_immutable' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'checkout_participant_slots_immutable' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'bookings_checkout_intake_version_monotonic' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'booking_participants_intake_schema_version_monotonic' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'audit_events_append_only' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'private_trip_offer_snapshot_immutable_after_sent' AND NOT tgisinternal
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'page_revision_public_media_check' AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION 'one or more critical integrity triggers are missing';
  END IF;

  IF to_regclass('public.travel_product_revision_reviews') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'travel_product_revision_reviews_revision_scope_fk' AND contype = 'f')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'travel_product_revision_reviews_immutable_trg' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'travel_product_revision_reviews_current_draft_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM permissions WHERE code = 'catalog.product.review')
     OR NOT EXISTS (
       SELECT 1 FROM role_permissions rp
       INNER JOIN roles role ON role.id = rp.role_id AND role.code = 'OWNER' AND role.is_system = true
       INNER JOIN permissions permission ON permission.id = rp.permission_id AND permission.code = 'catalog.product.review'
     )
     OR EXISTS (
       SELECT 1 FROM role_permissions rp
       INNER JOIN roles role ON role.id = rp.role_id AND role.code = 'ADMIN' AND role.is_system = true
       INNER JOIN permissions permission ON permission.id = rp.permission_id AND permission.code = 'catalog.product.review'
     )
     OR to_regclass('public.user_permission_grants') IS NULL THEN
    RAISE EXCEPTION 'TravelProduct revision Review evidence schema, immutability, or per-user Admin permission grants are missing';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'media_assets_identity_immutable' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'media_assets_visibility_change_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'media_asset_upload_intents_lifecycle_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'zz_gallery_items_media_purpose_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'zz_page_revision_media_purpose_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'zz_site_configuration_revision_media_purpose_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'zz_product_media_purpose_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'zz_travel_product_revision_media_purpose_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payment_submissions_proof_intent_claim' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payouts_proof_intent_claim' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payouts_proof_attempt_binding' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'expenses_attachment_intent_claim' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'media_asset_upload_intents_claimed_source_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'SG-008 purpose/claim enforcement triggers are missing';
  END IF;


  IF to_regclass('public.payment_exceptions') IS NULL
     OR to_regclass('public.payment_exception_applications') IS NULL
     OR to_regclass('public.payment_exception_return_payout_attempts') IS NULL
     OR to_regclass('public.payment_exception_resolutions') IS NULL
     OR to_regclass('public.payment_exceptions_provider_event_uq') IS NULL
     OR to_regclass('public.payment_exception_return_payout_attempts_exception_attempt_uq') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payment_exceptions_immutable_facts' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payment_exception_return_payout_attempts_state_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payment_exception_applications_amount_ceiling_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'payment_exception_resolutions_amount_ceiling_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'M3B PaymentException schema objects or integrity guards are missing';
  END IF;

  IF to_regclass('public.departure_crew_roster_entries') IS NULL
     OR to_regclass('public.departure_crew_roster_entries_normalized_role_uq') IS NULL
     OR to_regclass('public.departure_crew_roster_entries_crew_profile_idx') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'crew_profiles_version_ck' AND contype = 'c')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'departure_crew_roster_entries_version_ck' AND contype = 'c')
     OR (SELECT count(*) FROM pg_constraint WHERE conrelid = 'public.departure_crew_roster_entries'::regclass AND contype = 'f') <> 4 THEN
    RAISE EXCEPTION 'M2E Departure crew roster/CrewProfile schema objects are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'expenses' AND column_name = 'void_provenance_status'
  ) OR to_regclass('public.expenses_voided_by_user_idx') IS NULL
    OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'expenses_void_lifecycle_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'M3E Expense void provenance schema or lifecycle trigger is missing';
  END IF;

  IF to_regclass('public.refund_payout_exceptions') IS NULL
     OR to_regclass('public.refund_payout_exceptions_payout_attempt_uq') IS NULL
     OR to_regclass('public.refund_payout_exceptions_external_transfer_uq') IS NULL
     OR to_regclass('public.refund_payout_attempts_one_active_per_refund_uq') IS NULL
     OR to_regclass('public.media_asset_upload_intents_refund_payout_exception_idx') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refund_payout_attempts_status_ck' AND pg_get_constraintdef(oid) ILIKE '%EXTERNAL_DUPLICATE%')
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payout_exceptions_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payout_attempt_state_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payout_attempt_initial_state_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payout_attempts_no_delete' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'refund_payout_exceptions_no_delete' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'media_asset_upload_intents' AND column_name = 'refund_payout_exception_id') THEN
    RAISE EXCEPTION 'M3B2 RefundPayoutException schema, attempt state, or proof binding objects are missing';
  END IF;

  IF to_regclass('public.finance_report_export_jobs') IS NULL
     OR to_regclass('public.finance_report_export_jobs_claim_idx') IS NULL
     OR to_regclass('public.finance_report_export_jobs_requester_idx') IS NULL
     OR to_regclass('public.finance_report_export_jobs_expiry_idx') IS NULL
     OR to_regclass('public.finance_report_export_jobs_storage_key_uq') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'finance_report_export_jobs_update_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'finance_report_export_jobs_report_key_ck')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'finance_report_export_jobs_lifecycle_ck') THEN
    RAISE EXCEPTION 'Finance report export job schema and lifecycle guards are missing';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'finance_adjustments_append_only' AND NOT tgisinternal)
     OR to_regclass('public.finance_adjustments_one_reversal_per_adjustment_uq') IS NULL
     OR to_regclass('public.finance_adjustments_idempotency_record_uq') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'finance_adjustments'
         AND column_name = 'reversal_of_adjustment_id'
     ) THEN
    RAISE EXCEPTION 'M3F FinanceAdjustment reversal/idempotency objects are missing';
  END IF;

  RAISE NOTICE 'Schema catalog assertions passed: tables %, PK %, FK %, composite FK %, unique indexes %, partial/expression unique %, operational indexes %, CHECK %, triggers %',
    table_count, primary_key_count, foreign_key_count, composite_foreign_key_count,
    unique_index_count, partial_or_expression_unique_count, operational_index_count,
    check_count, trigger_count;
END;
$assert$;

-- Owner-approved operational legacy tables must be absent after migration deploy.
DO $legacy_workflow_absence$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'departure_history_participants', 'departure_history_records', 'trip_executions',
    'operational_checklists', 'checklist_items', 'checklist_records',
    'crew_assignments', 'operational_notes'
  ];
BEGIN
  FOREACH v_table IN ARRAY v_tables LOOP
    IF to_regclass(format('public.%I', v_table)) IS NOT NULL THEN
      RAISE EXCEPTION 'Approved legacy operational table remains after migration: %', v_table;
    END IF;
  END LOOP;

  IF to_regclass('public.crew_profiles') IS NULL
     OR to_regclass('public.departure_crew_roster_entries') IS NULL THEN
    RAISE EXCEPTION 'CrewProfile and DepartureCrewRosterEntry must remain available';
  END IF;
END;
$legacy_workflow_absence$;

-- Reuse the actual production CHECK expression from pg_constraint for boundary probes.
DO $dp_probe_setup$
DECLARE
  v_check_definition TEXT;
BEGIN
  SELECT pg_get_constraintdef(oid)
    INTO v_check_definition
  FROM pg_constraint
  WHERE conname = 'payment_obligations_deposit_amount_ck'
    AND contype = 'c';

  IF v_check_definition IS NULL THEN
    RAISE EXCEPTION 'Production DP CHECK constraint is missing';
  END IF;

  EXECUTE format(
    'CREATE TEMP TABLE sg001_deposit_constraint_probe (
      payment_plan VARCHAR(24) NOT NULL,
      amount_due NUMERIC(14,2) NOT NULL,
      deposit_amount NUMERIC(14,2),
      CONSTRAINT sg001_deposit_constraint_probe_ck %s
    )',
    v_check_definition
  );
END;
$dp_probe_setup$;

INSERT INTO sg001_deposit_constraint_probe VALUES
  ('DEPOSIT_AND_BALANCE', 100.00, 50.00),
  ('FULL', 100.00, NULL);

DO $dp_boundary$
BEGIN
  BEGIN
    INSERT INTO sg001_deposit_constraint_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, 49.99);
    RAISE EXCEPTION 'DP below exactly fifty percent was incorrectly accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO sg001_deposit_constraint_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, 50.01);
    RAISE EXCEPTION 'DP above exactly fifty percent was incorrectly accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO sg001_deposit_constraint_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, 100.00);
    RAISE EXCEPTION 'DP equal to full amount was incorrectly accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  BEGIN
    INSERT INTO sg001_deposit_constraint_probe VALUES ('DEPOSIT_AND_BALANCE', 100.00, NULL);
    RAISE EXCEPTION 'NULL DP was incorrectly accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;
END;
$dp_boundary$;

DROP TABLE sg001_deposit_constraint_probe;



DO $trip_availability_catalog$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='travel_products' AND column_name='availability_status')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='travel_products' AND column_name='availability_reason')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='travel_products_availability_status_ck')
     OR NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='travel_products_public_availability_idx')
     OR NOT EXISTS (SELECT 1 FROM permissions WHERE code='catalog.product.availability.manage') THEN
    RAISE EXCEPTION 'Trip operational availability schema, index, or permission is missing';
  END IF;
END;
$trip_availability_catalog$;

DO $operator_cancellation_remedy_catalog$
BEGIN
  IF to_regclass('public.departure_cancellation_participant_remedies') IS NULL
     OR to_regclass('public.departure_cancellation_resolutions') IS NULL THEN
    RAISE EXCEPTION 'participant-scoped remedies must be additive and preserve legacy resolutions';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='dcp_remedy_event_participant_uq' AND contype='u')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='booking_participant_departure_assignments_provenance_ck' AND contype='c')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='booking_participant_departure_assignments_operator_remedy_fk' AND contype='f')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='refunds_operator_cancellation_remedy_fk' AND contype='f')
     OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='refunds_operator_remedy_requires_participant_ck' AND contype='c')
     OR NOT EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='refunds_operator_cancellation_remedy_uq') THEN
    RAISE EXCEPTION 'operator remedy identity, assignment provenance, or refund binding is missing';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='departure_cancellation_participant_remedies_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='refunds_operator_cancellation_remedy_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='departure_cancellation_remedy_completion_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'operator remedy lifecycle guards are missing';
  END IF;
END;
$operator_cancellation_remedy_catalog$;
