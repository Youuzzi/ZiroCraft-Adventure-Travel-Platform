-- SQL-only integrity layer for the Prisma baseline.
-- This migration is intentionally explicit: cross-row invariants remain in application transactions.

-- ---------------------------------------------------------------------------
-- Composite foreign keys: enforce cross-domain ownership and snapshot matching.
-- MATCH SIMPLE is intentional for nullable Open Trip / optional source references.
-- ---------------------------------------------------------------------------

ALTER TABLE departures
  ADD CONSTRAINT departures_package_product_fkey
  FOREIGN KEY (price_package_id, travel_product_id)
  REFERENCES price_packages (id, travel_product_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE departure_meeting_points
  ADD CONSTRAINT departure_meeting_points_departure_product_fkey
  FOREIGN KEY (departure_id, travel_product_id)
  REFERENCES departures (id, travel_product_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT departure_meeting_points_package_product_fkey
  FOREIGN KEY (price_package_id, travel_product_id)
  REFERENCES price_packages (id, travel_product_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT departure_meeting_points_itinerary_product_package_fkey
  FOREIGN KEY (itinerary_variant_id, travel_product_id, price_package_id)
  REFERENCES itinerary_variants (id, travel_product_id, price_package_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT departure_meeting_points_package_meeting_point_fkey
  FOREIGN KEY (price_package_id, meeting_point_id)
  REFERENCES package_meeting_point_prices (price_package_id, meeting_point_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT departure_meeting_points_package_currency_fkey
  FOREIGN KEY (price_package_id, currency)
  REFERENCES price_packages (id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE package_meeting_point_prices
  ADD CONSTRAINT package_meeting_point_prices_amount_ck CHECK (amount IS NULL OR amount >= 0),
  ADD CONSTRAINT package_meeting_point_prices_package_currency_fkey
  FOREIGN KEY (price_package_id, currency)
  REFERENCES price_packages (id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_departure_product_fkey
  FOREIGN KEY (departure_id, travel_product_id)
  REFERENCES departures (id, travel_product_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_package_product_fkey
  FOREIGN KEY (price_package_id, travel_product_id)
  REFERENCES price_packages (id, travel_product_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_package_product_currency_fkey
  FOREIGN KEY (price_package_id, travel_product_id, currency)
  REFERENCES price_packages (id, travel_product_id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_private_offer_commercial_snapshot_fkey
  FOREIGN KEY (private_trip_offer_id, travel_product_id, currency, grand_total)
  REFERENCES private_trip_offers (id, travel_product_id, currency, grand_total)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_private_offer_participant_count_fkey
  FOREIGN KEY (private_trip_offer_id, participant_count)
  REFERENCES private_trip_offers (id, participant_count)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_private_offer_meeting_point_fkey
  FOREIGN KEY (private_trip_offer_id, meeting_point_id)
  REFERENCES private_trip_offers (id, meeting_point_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE capacity_allocations
  ADD CONSTRAINT capacity_allocations_booking_departure_fkey
  FOREIGN KEY (booking_id, departure_id)
  REFERENCES bookings (id, departure_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE private_trip_offers
  ADD CONSTRAINT private_trip_offers_request_product_fkey
  FOREIGN KEY (private_trip_request_id, travel_product_id)
  REFERENCES private_trip_requests (id, travel_product_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE payment_transactions
  ADD CONSTRAINT payment_transactions_obligation_currency_fkey
  FOREIGN KEY (payment_obligation_id, currency)
  REFERENCES payment_obligations (id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT payment_transactions_submission_obligation_stage_fkey
  FOREIGN KEY (payment_submission_id, payment_obligation_id, payment_stage)
  REFERENCES payment_submissions (id, payment_obligation_id, payment_stage)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE refunds
  ADD CONSTRAINT refunds_obligation_booking_currency_fkey
  FOREIGN KEY (payment_obligation_id, booking_id, currency)
  REFERENCES payment_obligations (id, booking_id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT refunds_transaction_obligation_currency_fkey
  FOREIGN KEY (payment_transaction_id, payment_obligation_id, currency)
  REFERENCES payment_transactions (id, payment_obligation_id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT refunds_booking_cancellation_case_fkey
  FOREIGN KEY (booking_cancellation_request_id, booking_id)
  REFERENCES booking_cancellation_requests (id, booking_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT refunds_operator_cancellation_resolution_fkey
  FOREIGN KEY (departure_cancellation_resolution_id, booking_id)
  REFERENCES departure_cancellation_resolutions (id, booking_id)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE refund_payouts
  ADD CONSTRAINT refund_payouts_refund_currency_fkey
  FOREIGN KEY (refund_id, currency)
  REFERENCES refunds (id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_refund_currency_fkey
  FOREIGN KEY (refund_id, currency)
  REFERENCES refunds (id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT refund_payout_attempts_payout_refund_currency_fkey
  FOREIGN KEY (payout_id, refund_id, currency)
  REFERENCES refund_payouts (id, refund_id, currency)
  ON DELETE RESTRICT ON UPDATE RESTRICT;

-- ---------------------------------------------------------------------------
-- Unique expression and partial indexes not expressible in Prisma schema.
-- ---------------------------------------------------------------------------

CREATE UNIQUE INDEX pages_slug_lower_uq ON pages (lower(slug));
CREATE UNIQUE INDEX articles_slug_lower_uq ON articles (lower(slug));
CREATE UNIQUE INDEX article_categories_slug_lower_uq ON article_categories (lower(slug));
CREATE UNIQUE INDEX gallery_albums_slug_lower_uq ON gallery_albums (lower(slug));
CREATE UNIQUE INDEX destinations_slug_lower_uq ON destinations (lower(slug));
CREATE UNIQUE INDEX experience_categories_slug_lower_uq ON experience_categories (lower(slug));
CREATE UNIQUE INDEX travel_products_slug_lower_uq ON travel_products (lower(slug));
CREATE UNIQUE INDEX slug_redirects_entity_old_slug_lower_uq ON slug_redirects (entity_type, lower(old_slug));

CREATE UNIQUE INDEX page_revisions_one_draft_per_page_uq
  ON page_revisions (page_id) WHERE publication_state = 'DRAFT';
CREATE UNIQUE INDEX travel_product_revisions_one_draft_per_product_uq
  ON travel_product_revisions (travel_product_id) WHERE publication_state = 'DRAFT';
CREATE UNIQUE INDEX site_configuration_revisions_one_draft_per_config_uq
  ON site_configuration_revisions (site_configuration_id) WHERE publication_state = 'DRAFT';
CREATE UNIQUE INDEX capacity_allocations_one_active_per_booking_uq
  ON capacity_allocations (booking_id) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX private_trip_offers_one_accepted_per_request_uq
  ON private_trip_offers (private_trip_request_id) WHERE status = 'ACCEPTED';
CREATE UNIQUE INDEX bookings_one_booking_per_private_offer_uq
  ON bookings (private_trip_offer_id) WHERE private_trip_offer_id IS NOT NULL;
CREATE UNIQUE INDEX payment_transactions_provider_reference_uq
  ON payment_transactions (provider_reference) WHERE provider_reference IS NOT NULL;
CREATE UNIQUE INDEX booking_cancellation_requests_one_active_per_booking_uq
  ON booking_cancellation_requests (booking_id)
  WHERE status IN ('SUBMITTED', 'UNDER_REVIEW');
CREATE UNIQUE INDEX data_retention_policies_one_active_per_category_uq
  ON data_retention_policies (data_category) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX refund_policies_one_active_per_code_uq
  ON refund_policies (code) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX product_media_one_cover_per_product_uq
  ON product_media (travel_product_id) WHERE usage_role = 'COVER';
CREATE UNIQUE INDEX payment_instructions_one_active_per_stage_uq
  ON payment_instructions (payment_obligation_id, payment_stage) WHERE status = 'ACTIVE';

-- ---------------------------------------------------------------------------
-- Operational indexes.
-- ---------------------------------------------------------------------------

CREATE INDEX sessions_user_expires_idx ON sessions (user_id, expires_at);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);
CREATE INDEX recovery_codes_user_used_idx ON recovery_codes (user_id, used_at);
CREATE INDEX navigation_items_menu_parent_order_idx ON navigation_items (menu_id, parent_id, sort_order);
CREATE INDEX page_revisions_owner_revision_idx ON page_revisions (page_id, revision_number DESC);
CREATE INDEX travel_product_revisions_owner_revision_idx ON travel_product_revisions (travel_product_id, revision_number DESC);
CREATE INDEX site_configuration_revisions_owner_revision_idx ON site_configuration_revisions (site_configuration_id, revision_number DESC);
CREATE INDEX page_revision_media_revision_order_idx ON page_revision_media (page_revision_id, sort_order);
CREATE INDEX travel_product_revision_media_revision_order_idx ON travel_product_revision_media (travel_product_revision_id, sort_order);
CREATE INDEX site_configuration_revision_media_revision_order_idx ON site_configuration_revision_media (site_configuration_revision_id, sort_order);
CREATE INDEX media_assets_scan_visibility_idx ON media_assets (scan_status, visibility);
CREATE INDEX gallery_items_album_order_idx ON gallery_items (album_id, sort_order);
CREATE INDEX itinerary_items_day_order_idx ON itinerary_items (itinerary_day_id, sort_order);
CREATE INDEX departures_product_start_status_idx ON departures (travel_product_id, starts_at, status);
CREATE INDEX departures_status_booking_close_idx ON departures (status, booking_closes_at);
CREATE INDEX capacity_allocations_departure_status_idx ON capacity_allocations (departure_id, status);
CREATE INDEX bookings_booker_created_idx ON bookings (booker_id, created_at DESC);
CREATE INDEX bookings_departure_status_idx ON bookings (departure_id, status);
CREATE INDEX bookings_status_created_idx ON bookings (status, created_at DESC);
CREATE INDEX booking_participants_booking_status_idx ON booking_participants (booking_id, status);
CREATE INDEX payment_obligations_status_balance_due_idx ON payment_obligations (status, balance_due_at);
CREATE INDEX payment_submissions_status_submitted_idx ON payment_submissions (status, submitted_at);
CREATE INDEX payment_transactions_obligation_received_idx ON payment_transactions (payment_obligation_id, received_at);
CREATE INDEX refunds_status_requested_idx ON refunds (status, requested_at);
CREATE INDEX booking_cancellation_requests_booking_requested_idx ON booking_cancellation_requests (booking_id, requested_at DESC);
CREATE INDEX refund_payouts_refund_paid_idx ON refund_payouts (refund_id, paid_at);
CREATE INDEX refund_payout_attempts_refund_attempted_idx ON refund_payout_attempts (refund_id, attempted_at DESC);
CREATE INDEX refund_payout_attempts_failed_retry_idx ON refund_payout_attempts (attempted_at DESC) WHERE status = 'FAILED';
CREATE INDEX outbox_messages_ready_idx ON outbox_messages (available_at, created_at) WHERE status IN ('PENDING', 'RETRY_WAIT');
CREATE INDEX outbox_messages_lease_idx ON outbox_messages (lease_until) WHERE status = 'PROCESSING';
CREATE INDEX notification_delivery_attempts_delivery_attempt_idx ON notification_delivery_attempts (notification_delivery_id, attempt_number DESC);
CREATE INDEX audit_events_target_created_idx ON audit_events (entity_type, entity_id, created_at DESC);
CREATE INDEX audit_events_subject_created_idx ON audit_events (subject_type, subject_id, created_at DESC);
CREATE INDEX audit_events_actor_created_idx ON audit_events (actor_user_id, created_at DESC);
CREATE INDEX audit_events_request_idx ON audit_events (request_id);
CREATE INDEX expenses_status_occurred_idx ON expenses (status, occurred_at);
CREATE INDEX reconciliation_records_transaction_reconciled_idx ON reconciliation_records (payment_transaction_id, reconciled_at);

-- ---------------------------------------------------------------------------
-- Local CHECK constraints: technical allowlists and row-local invariants.
-- ---------------------------------------------------------------------------

ALTER TABLE users
  ADD CONSTRAINT users_status_ck CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'DISABLED'));

ALTER TABLE sessions
  ADD CONSTRAINT sessions_expiry_ck CHECK (expires_at > created_at);

ALTER TABLE mfa_credentials
  ADD CONSTRAINT mfa_credentials_type_ck CHECK (type IN ('TOTP')),
  ADD CONSTRAINT mfa_credentials_secret_nonempty_ck CHECK (length(secret_ciphertext) > 0);

ALTER TABLE pages
  ADD CONSTRAINT pages_status_ck CHECK (status IN ('DRAFT', 'PUBLISHED', 'UNPUBLISHED')),
  ADD CONSTRAINT pages_revision_pointer_ck CHECK (
    (status = 'DRAFT' AND published_revision_id IS NULL)
    OR (status IN ('PUBLISHED', 'UNPUBLISHED') AND published_revision_id IS NOT NULL)
  );

ALTER TABLE page_revisions
  ADD CONSTRAINT page_revisions_number_ck CHECK (revision_number > 0),
  ADD CONSTRAINT page_revisions_state_ck CHECK (publication_state IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED', 'DISCARDED')),
  ADD CONSTRAINT page_revisions_published_at_ck CHECK ((publication_state IN ('PUBLISHED', 'SUPERSEDED') AND published_at IS NOT NULL) OR (publication_state IN ('DRAFT', 'DISCARDED') AND published_at IS NULL));

ALTER TABLE site_configurations
  ADD CONSTRAINT site_configurations_singleton_code_ck CHECK (code = 'PRIMARY'),
  ADD CONSTRAINT site_configurations_status_ck CHECK (status IN ('DRAFT', 'PUBLISHED', 'UNPUBLISHED')),
  ADD CONSTRAINT site_configurations_revision_pointer_ck CHECK (
    (status = 'DRAFT' AND published_revision_id IS NULL)
    OR (status IN ('PUBLISHED', 'UNPUBLISHED') AND published_revision_id IS NOT NULL)
  );

ALTER TABLE site_configuration_revisions
  ADD CONSTRAINT site_configuration_revisions_number_ck CHECK (revision_number > 0),
  ADD CONSTRAINT site_configuration_revisions_state_ck CHECK (publication_state IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED', 'DISCARDED')),
  ADD CONSTRAINT site_configuration_revisions_published_at_ck CHECK ((publication_state IN ('PUBLISHED', 'SUPERSEDED') AND published_at IS NOT NULL) OR (publication_state IN ('DRAFT', 'DISCARDED') AND published_at IS NULL));

ALTER TABLE articles
  ADD CONSTRAINT articles_status_ck CHECK (status IN ('DRAFT', 'PUBLISHED', 'UNPUBLISHED'));

ALTER TABLE gallery_albums
  ADD CONSTRAINT gallery_albums_status_ck CHECK (status IN ('DRAFT', 'PUBLISHED', 'UNPUBLISHED'));

ALTER TABLE destinations
  ADD CONSTRAINT destinations_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'));

ALTER TABLE experience_categories
  ADD CONSTRAINT experience_categories_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'));

ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_size_ck CHECK (size_bytes >= 0),
  ADD CONSTRAINT media_assets_visibility_ck CHECK (visibility IN ('PUBLIC', 'PRIVATE', 'RESTRICTED')),
  ADD CONSTRAINT media_assets_scan_status_ck CHECK (scan_status IN ('PENDING_SCAN', 'CLEAN', 'REJECTED', 'QUARANTINED'));

ALTER TABLE page_revision_media
  ADD CONSTRAINT page_revision_media_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE travel_product_revision_media
  ADD CONSTRAINT travel_product_revision_media_role_ck CHECK (usage_role IN ('COVER', 'GALLERY')),
  ADD CONSTRAINT travel_product_revision_media_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE site_configuration_revision_media
  ADD CONSTRAINT site_configuration_revision_media_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE travel_products
  ADD CONSTRAINT travel_products_participation_type_ck CHECK (participation_type IN ('OPEN_TRIP', 'PRIVATE_TRIP')),
  ADD CONSTRAINT travel_products_status_ck CHECK (status IN ('DRAFT', 'PUBLISHED', 'UNPUBLISHED')),
  ADD CONSTRAINT travel_products_revision_pointer_ck CHECK ((status = 'DRAFT' AND published_revision_id IS NULL) OR (status IN ('PUBLISHED', 'UNPUBLISHED') AND published_revision_id IS NOT NULL));

ALTER TABLE travel_product_revisions
  ADD CONSTRAINT travel_product_revisions_number_ck CHECK (revision_number > 0),
  ADD CONSTRAINT travel_product_revisions_state_ck CHECK (publication_state IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED', 'DISCARDED')),
  ADD CONSTRAINT travel_product_revisions_published_at_ck CHECK ((publication_state IN ('PUBLISHED', 'SUPERSEDED') AND published_at IS NOT NULL) OR (publication_state IN ('DRAFT', 'DISCARDED') AND published_at IS NULL));

ALTER TABLE product_media
  ADD CONSTRAINT product_media_role_ck CHECK (usage_role IN ('COVER', 'GALLERY')),
  ADD CONSTRAINT product_media_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE product_safety_notices
  ADD CONSTRAINT product_safety_notices_severity_ck CHECK (severity IN ('INFO', 'CAUTION', 'WARNING', 'CRITICAL'));

ALTER TABLE itinerary_variants
  ADD CONSTRAINT itinerary_variants_duration_ck CHECK (duration_days > 0);

ALTER TABLE itinerary_days
  ADD CONSTRAINT itinerary_days_number_ck CHECK (day_number > 0);

ALTER TABLE itinerary_items
  ADD CONSTRAINT itinerary_items_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE faq_items
  ADD CONSTRAINT faq_items_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE navigation_items
  ADD CONSTRAINT navigation_items_sort_order_ck CHECK (sort_order >= 0),
  ADD CONSTRAINT navigation_items_not_own_parent_ck CHECK (parent_id IS NULL OR parent_id <> id);

ALTER TABLE gallery_items
  ADD CONSTRAINT gallery_items_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE price_packages
  ADD CONSTRAINT price_packages_code_ck CHECK (code IN ('A', 'B', 'C')),
  ADD CONSTRAINT price_packages_min_participants_ck CHECK (min_participants > 0),
  ADD CONSTRAINT price_packages_max_participants_ck CHECK (max_participants IS NULL OR max_participants >= min_participants),
  ADD CONSTRAINT price_packages_base_amount_ck CHECK (base_amount >= 0),
  ADD CONSTRAINT price_packages_valid_period_ck CHECK (valid_until IS NULL OR valid_from IS NULL OR valid_until > valid_from);

ALTER TABLE package_inclusions
  ADD CONSTRAINT package_inclusions_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE meeting_points
  ADD CONSTRAINT meeting_points_coordinates_pair_ck CHECK ((latitude IS NULL) = (longitude IS NULL)),
  ADD CONSTRAINT meeting_points_latitude_range_ck CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT meeting_points_longitude_range_ck CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180);

ALTER TABLE add_ons
  ADD CONSTRAINT add_ons_base_amount_ck CHECK (base_amount >= 0);

ALTER TABLE product_add_ons
  ADD CONSTRAINT product_add_ons_quantity_range_ck CHECK (min_quantity >= 0 AND (max_quantity IS NULL OR max_quantity >= min_quantity)),
  ADD CONSTRAINT product_add_ons_price_override_ck CHECK (price_override IS NULL OR price_override >= 0);

ALTER TABLE departures
  ADD CONSTRAINT departures_status_ck CHECK (status IN ('DRAFT', 'PUBLISHED', 'CANCELLED', 'ABORTED', 'COMPLETED')),
  ADD CONSTRAINT departures_capacity_unit_ck CHECK (capacity_unit IN ('PARTICIPANT', 'GROUP')),
  ADD CONSTRAINT departures_time_range_ck CHECK (ends_at > starts_at),
  ADD CONSTRAINT departures_booking_window_ck CHECK (booking_opens_at < booking_closes_at AND booking_closes_at <= starts_at),
  ADD CONSTRAINT departures_capacity_ck CHECK (capacity_total >= 0 AND capacity_allocated >= 0 AND capacity_allocated <= capacity_total);

ALTER TABLE departure_cancellation_events
  ADD CONSTRAINT departure_cancellation_events_status_ck CHECK (status IN ('OPEN', 'RESOLVED', 'CLOSED'));

ALTER TABLE departure_cancellation_resolutions
  ADD CONSTRAINT departure_cancellation_resolutions_status_ck CHECK (status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'CANCELLED')),
  ADD CONSTRAINT departure_cancellation_resolutions_choice_ck CHECK (customer_choice IN ('FULL_REFUND', 'RESCHEDULE')),
  ADD CONSTRAINT departure_cancellation_resolutions_target_ck CHECK (
    (customer_choice = 'FULL_REFUND' AND target_departure_id IS NULL AND target_schedule_snapshot IS NULL)
    OR (customer_choice = 'RESCHEDULE' AND target_departure_id IS NOT NULL AND target_schedule_snapshot IS NOT NULL)
  ),
  ADD CONSTRAINT departure_cancellation_resolutions_no_charge_ck CHECK (no_additional_charge = true);

ALTER TABLE capacity_allocations
  ADD CONSTRAINT capacity_allocations_sequence_ck CHECK (allocation_sequence > 0),
  ADD CONSTRAINT capacity_allocations_units_ck CHECK (capacity_units > 0 AND participant_count > 0),
  ADD CONSTRAINT capacity_allocations_status_ck CHECK (status IN ('ACTIVE', 'RELEASED')),
  ADD CONSTRAINT capacity_allocations_release_time_ck CHECK (
    (status = 'ACTIVE' AND released_at IS NULL)
    OR (status = 'RELEASED' AND released_at IS NOT NULL)
  );

ALTER TABLE private_trip_requests
  ADD CONSTRAINT private_trip_requests_status_ck CHECK (status IN ('SUBMITTED', 'UNDER_REVIEW', 'OFFERED', 'CONVERTED', 'CANCELLED', 'CLOSED')),
  ADD CONSTRAINT private_trip_requests_participants_ck CHECK (participant_count > 0),
  ADD CONSTRAINT private_trip_requests_date_range_ck CHECK (requested_end_date IS NULL OR (requested_start_date IS NOT NULL AND requested_end_date >= requested_start_date));

ALTER TABLE private_trip_offers
  ADD CONSTRAINT private_trip_offers_status_ck CHECK (status IN ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'SUPERSEDED', 'WITHDRAWN')),
  ADD CONSTRAINT private_trip_offers_participants_ck CHECK (participant_count > 0),
  ADD CONSTRAINT private_trip_offers_revision_ck CHECK (revision_number > 0),
  ADD CONSTRAINT private_trip_offers_schedule_pair_ck CHECK ((proposed_start_at IS NULL) = (proposed_end_at IS NULL)),
  ADD CONSTRAINT private_trip_offers_schedule_ck CHECK (proposed_end_at IS NULL OR proposed_end_at > proposed_start_at),
  ADD CONSTRAINT private_trip_offers_meeting_point_snapshot_pair_ck CHECK ((meeting_point_id IS NULL) = (meeting_point_snapshot IS NULL)),
  ADD CONSTRAINT private_trip_offers_money_ck CHECK (subtotal >= 0 AND discount_total >= 0 AND grand_total >= 0 AND discount_total <= subtotal AND grand_total = subtotal - discount_total),
  ADD CONSTRAINT private_trip_offers_sent_snapshot_ck CHECK (status NOT IN ('SENT', 'ACCEPTED') OR (proposed_start_at IS NOT NULL AND proposed_end_at IS NOT NULL AND meeting_point_id IS NOT NULL AND meeting_point_snapshot IS NOT NULL AND itinerary_snapshot IS NOT NULL)),
  ADD CONSTRAINT private_trip_offers_accepted_at_ck CHECK ((status = 'ACCEPTED') = (accepted_at IS NOT NULL)),
  ADD CONSTRAINT private_trip_offers_valid_until_ck CHECK (valid_until > created_at);

ALTER TABLE private_trip_offer_lines
  ADD CONSTRAINT private_trip_offer_lines_category_ck CHECK (line_category IN ('TRIP_SERVICE', 'TRANSPORT', 'LODGING')),
  ADD CONSTRAINT private_trip_offer_lines_quantity_ck CHECK (quantity > 0),
  ADD CONSTRAINT private_trip_offer_lines_unit_amount_ck CHECK (unit_amount >= 0),
  ADD CONSTRAINT private_trip_offer_lines_total_ck CHECK (line_total >= 0),
  ADD CONSTRAINT private_trip_offer_lines_arithmetic_ck CHECK (line_total = round(quantity * unit_amount, 2));

ALTER TABLE bookings
  ADD CONSTRAINT bookings_status_ck CHECK (status IN ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED', 'COMPLETED')),
  ADD CONSTRAINT bookings_participation_type_ck CHECK (participation_type_snapshot IN ('OPEN_TRIP', 'PRIVATE_TRIP')),
  ADD CONSTRAINT bookings_source_exclusive_ck CHECK (
    (participation_type_snapshot = 'OPEN_TRIP' AND price_package_id IS NOT NULL AND private_trip_offer_id IS NULL)
    OR (participation_type_snapshot = 'PRIVATE_TRIP' AND price_package_id IS NULL AND private_trip_offer_id IS NOT NULL)
  ),
  ADD CONSTRAINT bookings_participant_count_ck CHECK (participant_count > 0),
  ADD CONSTRAINT bookings_grand_total_ck CHECK (grand_total >= 0),
  ADD CONSTRAINT bookings_confirmed_at_ck CHECK (status <> 'CONFIRMED' OR confirmed_at IS NOT NULL),
  ADD CONSTRAINT bookings_cancelled_at_ck CHECK (status <> 'CANCELLED' OR cancelled_at IS NOT NULL);

ALTER TABLE booking_participants
  ADD CONSTRAINT booking_participants_reference_ck CHECK (length(trim(participant_reference)) > 0),
  ADD CONSTRAINT booking_participants_full_name_ck CHECK (length(trim(full_name)) > 0),
  ADD CONSTRAINT booking_participants_status_ck CHECK (status = 'ACTIVE');

ALTER TABLE booking_cancellation_requests
  ADD CONSTRAINT booking_cancellation_requests_status_ck CHECK (status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
  ADD CONSTRAINT booking_cancellation_requests_requester_type_ck CHECK (requested_by_type IN ('CUSTOMER', 'ADMIN', 'SYSTEM')),
  ADD CONSTRAINT booking_cancellation_requests_review_fields_ck CHECK (
    (status IN ('APPROVED', 'REJECTED') AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL)
    OR (status NOT IN ('APPROVED', 'REJECTED'))
  );

ALTER TABLE payment_obligations
  ADD CONSTRAINT payment_obligations_status_ck CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID')),
  ADD CONSTRAINT payment_obligations_plan_ck CHECK (payment_plan IN ('FULL', 'DEPOSIT_AND_BALANCE')),
  ADD CONSTRAINT payment_obligations_amount_ck CHECK (amount_due > 0),
  ADD CONSTRAINT payment_obligations_deposit_amount_ck CHECK (
    (payment_plan = 'FULL' AND deposit_amount IS NULL)
    OR (payment_plan = 'DEPOSIT_AND_BALANCE' AND deposit_amount = round(amount_due * 0.50, 2))
  );

ALTER TABLE payment_instructions
  ADD CONSTRAINT payment_instructions_status_ck CHECK (status IN ('ACTIVE', 'SUPERSEDED', 'REVOKED')),
  ADD CONSTRAINT payment_instructions_stage_ck CHECK (payment_stage IN ('FULL', 'DEPOSIT', 'BALANCE')),
  ADD CONSTRAINT payment_instructions_amount_ck CHECK (amount_expected > 0);

ALTER TABLE payment_submissions
  ADD CONSTRAINT payment_submissions_status_ck CHECK (status IN ('PENDING_VERIFICATION', 'ACCEPTED', 'REJECTED', 'WITHDRAWN')),
  ADD CONSTRAINT payment_submissions_stage_ck CHECK (payment_stage IN ('FULL', 'DEPOSIT', 'BALANCE')),
  ADD CONSTRAINT payment_submissions_amount_ck CHECK (submitted_amount > 0);

ALTER TABLE payment_verifications
  ADD CONSTRAINT payment_verifications_decision_ck CHECK (decision IN ('ACCEPTED', 'REJECTED')),
  ADD CONSTRAINT payment_verifications_amount_ck CHECK (
    (decision = 'ACCEPTED' AND verified_amount IS NOT NULL AND verified_amount > 0)
    OR (decision = 'REJECTED' AND verified_amount IS NULL)
  );

ALTER TABLE payment_transactions
  ADD CONSTRAINT payment_transactions_stage_ck CHECK (payment_stage IN ('FULL', 'DEPOSIT', 'BALANCE')),
  ADD CONSTRAINT payment_transactions_amount_ck CHECK (amount > 0);

ALTER TABLE refunds
  ADD CONSTRAINT refunds_status_ck CHECK (status IN ('REQUESTED', 'APPROVED', 'REJECTED', 'PROCESSING', 'PAID', 'CANCELLED')),
  ADD CONSTRAINT refunds_requested_amount_ck CHECK (requested_amount > 0),
  ADD CONSTRAINT refunds_approved_amount_ck CHECK (approved_amount IS NULL OR (approved_amount >= 0 AND approved_amount <= requested_amount)),
  ADD CONSTRAINT refunds_source_exclusive_ck CHECK (booking_cancellation_request_id IS NULL OR departure_cancellation_resolution_id IS NULL);

ALTER TABLE refund_payouts
  ADD CONSTRAINT refund_payouts_sequence_ck CHECK (payout_sequence > 0),
  ADD CONSTRAINT refund_payouts_amount_ck CHECK (amount > 0),
  ADD CONSTRAINT refund_payouts_reference_ck CHECK (length(trim(payout_reference)) > 0),
  ADD CONSTRAINT refund_payouts_proof_required_ck CHECK (proof_media_asset_id IS NOT NULL);

ALTER TABLE refund_payout_attempts
  ADD CONSTRAINT refund_payout_attempts_status_ck CHECK (status IN ('PENDING', 'SUCCEEDED', 'FAILED')),
  ADD CONSTRAINT refund_payout_attempts_number_ck CHECK (attempt_number > 0),
  ADD CONSTRAINT refund_payout_attempts_amount_ck CHECK (intended_amount > 0),
  ADD CONSTRAINT refund_payout_attempts_result_ck CHECK (
    (status = 'SUCCEEDED' AND payout_id IS NOT NULL)
    OR (status = 'FAILED' AND (failure_code IS NOT NULL OR failure_reason IS NOT NULL))
    OR status = 'PENDING'
  );

ALTER TABLE refund_policies
  ADD CONSTRAINT refund_policies_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'RETIRED')),
  ADD CONSTRAINT refund_policies_version_ck CHECK (version > 0),
  ADD CONSTRAINT refund_policies_period_ck CHECK (effective_until IS NULL OR effective_until > effective_from);

ALTER TABLE refund_policy_rules
  ADD CONSTRAINT refund_policy_rules_days_ck CHECK (max_days_before_departure IS NULL OR max_days_before_departure >= min_days_before_departure),
  ADD CONSTRAINT refund_policy_rules_percentage_ck CHECK (refund_percentage BETWEEN 0 AND 100),
  ADD CONSTRAINT refund_policy_rules_deduction_ck CHECK (fixed_deduction >= 0);

ALTER TABLE expenses
  ADD CONSTRAINT expenses_status_ck CHECK (status IN ('RECORDED', 'VOIDED')),
  ADD CONSTRAINT expenses_amount_ck CHECK (amount > 0);

ALTER TABLE reconciliation_records
  ADD CONSTRAINT reconciliation_records_amount_ck CHECK (reconciled_amount > 0);

ALTER TABLE data_retention_policies
  ADD CONSTRAINT data_retention_policies_status_ck CHECK (status IN ('DRAFT', 'ACTIVE', 'RETIRED')),
  ADD CONSTRAINT data_retention_policies_action_ck CHECK (retention_action IN ('DELETE', 'ANONYMIZE', 'ARCHIVE')),
  ADD CONSTRAINT data_retention_policies_days_ck CHECK (retention_days IS NULL OR retention_days >= 0),
  ADD CONSTRAINT data_retention_policies_period_ck CHECK (effective_until IS NULL OR effective_until > effective_from),
  ADD CONSTRAINT data_retention_policies_active_approval_ck CHECK (
    status <> 'ACTIVE' OR (retention_days IS NOT NULL AND approved_by_user_id IS NOT NULL AND length(trim(retention_basis)) > 0)
  );

ALTER TABLE legal_hold_cases
  ADD CONSTRAINT legal_hold_cases_status_ck CHECK (status IN ('OPEN', 'CLOSED')),
  ADD CONSTRAINT legal_hold_cases_closed_fields_ck CHECK (
    (status = 'OPEN' AND closed_at IS NULL AND closed_by_user_id IS NULL)
    OR (status = 'CLOSED' AND closed_at IS NOT NULL)
  );

ALTER TABLE trip_executions
  ADD CONSTRAINT trip_executions_status_ck CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'ABORTED')),
  ADD CONSTRAINT trip_executions_completed_time_ck CHECK (completed_at IS NULL OR completed_at >= started_at),
  ADD CONSTRAINT trip_executions_terminal_time_ck CHECK ((status = 'IN_PROGRESS' AND completed_at IS NULL) OR (status IN ('COMPLETED', 'ABORTED') AND completed_at IS NOT NULL));

ALTER TABLE operational_checklists
  ADD CONSTRAINT operational_checklists_scope_ck CHECK (scope IN ('PRE_TRIP', 'ON_TRIP', 'POST_TRIP'));

ALTER TABLE checklist_items
  ADD CONSTRAINT checklist_items_sort_order_ck CHECK (sort_order >= 0);

ALTER TABLE checklist_records
  ADD CONSTRAINT checklist_records_status_ck CHECK (status IN ('PENDING', 'COMPLETED', 'SKIPPED')),
  ADD CONSTRAINT checklist_records_sort_order_ck CHECK (sort_order_snapshot >= 0),
  ADD CONSTRAINT checklist_records_skipped_notes_ck CHECK (status <> 'SKIPPED' OR length(trim(notes)) > 0),
  ADD CONSTRAINT checklist_records_completed_at_ck CHECK (status <> 'COMPLETED' OR completed_at IS NOT NULL);

ALTER TABLE crew_profiles
  ADD CONSTRAINT crew_profiles_status_ck CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED'));

ALTER TABLE outbox_messages
  ADD CONSTRAINT outbox_messages_status_ck CHECK (status IN ('PENDING', 'PROCESSING', 'RETRY_WAIT', 'PROCESSED', 'DEAD_LETTER')),
  ADD CONSTRAINT outbox_messages_event_version_ck CHECK (event_version > 0),
  ADD CONSTRAINT outbox_messages_attempt_count_ck CHECK (attempt_count >= 0),
  ADD CONSTRAINT outbox_messages_lease_pair_ck CHECK ((lease_owner IS NULL) = (lease_until IS NULL)),
  ADD CONSTRAINT outbox_messages_processing_lease_ck CHECK ((status = 'PROCESSING') = (lease_owner IS NOT NULL)),
  ADD CONSTRAINT outbox_messages_processed_at_ck CHECK ((status = 'PROCESSED') = (processed_at IS NOT NULL)),
  ADD CONSTRAINT outbox_messages_dead_lettered_at_ck CHECK ((status = 'DEAD_LETTER') = (dead_lettered_at IS NOT NULL));

ALTER TABLE notification_templates
  ADD CONSTRAINT notification_templates_channel_ck CHECK (channel IN ('EMAIL', 'WHATSAPP', 'SMS', 'IN_APP'));

ALTER TABLE notification_deliveries
  ADD CONSTRAINT notification_deliveries_status_ck CHECK (status IN ('PENDING', 'PROCESSING', 'RETRY_WAIT', 'DELIVERED', 'FAILED', 'CANCELLED')),
  ADD CONSTRAINT notification_deliveries_channel_ck CHECK (channel IN ('EMAIL', 'WHATSAPP', 'SMS', 'IN_APP')),
  ADD CONSTRAINT notification_deliveries_recipient_ck CHECK (length(trim(recipient_normalized)) > 0),
  ADD CONSTRAINT notification_deliveries_delivered_at_ck CHECK ((status = 'DELIVERED') = (delivered_at IS NOT NULL));

ALTER TABLE notification_delivery_attempts
  ADD CONSTRAINT notification_delivery_attempts_status_ck CHECK (status IN ('STARTED', 'SUCCEEDED', 'FAILED')),
  ADD CONSTRAINT notification_delivery_attempts_number_ck CHECK (attempt_number > 0);

ALTER TABLE audit_events
  ADD CONSTRAINT audit_events_outcome_ck CHECK (outcome IN ('SUCCESS', 'DENIED', 'FAILED')),
  ADD CONSTRAINT audit_events_subject_pair_ck CHECK ((subject_type IS NULL) = (subject_id IS NULL));

-- ---------------------------------------------------------------------------
-- Immutability guards. Mutations are recorded as new events/records.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_draft_revision_pointer()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  owner_status text;
  draft_revision_id uuid;
  published_revision_id uuid;
  draft_revision_state text;
  published_revision_state text;
BEGIN
  IF TG_TABLE_NAME = 'pages' THEN
    SELECT status, current_draft_revision_id, published_revision_id
      INTO owner_status, draft_revision_id, published_revision_id
      FROM pages WHERE id = NEW.id;
    IF draft_revision_id IS NOT NULL THEN
      SELECT publication_state INTO draft_revision_state FROM page_revisions WHERE id = draft_revision_id;
    END IF;
    IF published_revision_id IS NOT NULL THEN
      SELECT publication_state INTO published_revision_state FROM page_revisions WHERE id = published_revision_id;
    END IF;
  ELSIF TG_TABLE_NAME = 'travel_products' THEN
    SELECT status, current_draft_revision_id, published_revision_id
      INTO owner_status, draft_revision_id, published_revision_id
      FROM travel_products WHERE id = NEW.id;
    IF draft_revision_id IS NOT NULL THEN
      SELECT publication_state INTO draft_revision_state FROM travel_product_revisions WHERE id = draft_revision_id;
    END IF;
    IF published_revision_id IS NOT NULL THEN
      SELECT publication_state INTO published_revision_state FROM travel_product_revisions WHERE id = published_revision_id;
    END IF;
  ELSE
    SELECT status, current_draft_revision_id, published_revision_id
      INTO owner_status, draft_revision_id, published_revision_id
      FROM site_configurations WHERE id = NEW.id;
    IF draft_revision_id IS NOT NULL THEN
      SELECT publication_state INTO draft_revision_state FROM site_configuration_revisions WHERE id = draft_revision_id;
    END IF;
    IF published_revision_id IS NOT NULL THEN
      SELECT publication_state INTO published_revision_state FROM site_configuration_revisions WHERE id = published_revision_id;
    END IF;
  END IF;

  IF owner_status = 'DRAFT' AND draft_revision_id IS NULL THEN
    RAISE EXCEPTION 'DRAFT content owner must reference its current draft revision at transaction commit';
  END IF;
  IF draft_revision_id IS NOT NULL AND draft_revision_state IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'current_draft_revision_id must point to a DRAFT revision';
  END IF;
  IF published_revision_id IS NOT NULL AND published_revision_state IS DISTINCT FROM 'PUBLISHED' THEN
    RAISE EXCEPTION 'published_revision_id must point to the current PUBLISHED revision';
  END IF;
  RETURN NULL;
END;
$func$;

CREATE CONSTRAINT TRIGGER pages_draft_pointer_at_commit
  AFTER INSERT OR UPDATE ON pages
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_draft_revision_pointer();

CREATE CONSTRAINT TRIGGER travel_products_draft_pointer_at_commit
  AFTER INSERT OR UPDATE ON travel_products
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_draft_revision_pointer();

CREATE CONSTRAINT TRIGGER site_configurations_draft_pointer_at_commit
  AFTER INSERT OR UPDATE ON site_configurations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_draft_revision_pointer();

CREATE OR REPLACE FUNCTION reject_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  RAISE EXCEPTION 'table % is append-only; % is not permitted', TG_TABLE_NAME, TG_OP;
END;
$func$;

CREATE TRIGGER audit_events_append_only
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER payment_transactions_append_only
  BEFORE UPDATE OR DELETE ON payment_transactions
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER payment_verifications_append_only
  BEFORE UPDATE OR DELETE ON payment_verifications
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER refund_payouts_append_only
  BEFORE UPDATE OR DELETE ON refund_payouts
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER booking_status_history_append_only
  BEFORE UPDATE OR DELETE ON booking_status_history
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER booking_price_snapshots_append_only
  BEFORE UPDATE OR DELETE ON booking_price_snapshots
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER booking_refund_policy_snapshots_append_only
  BEFORE UPDATE OR DELETE ON booking_refund_policy_snapshots
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER departure_history_records_append_only
  BEFORE UPDATE OR DELETE ON departure_history_records
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER departure_history_participants_append_only
  BEFORE UPDATE OR DELETE ON departure_history_participants
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER finance_adjustments_append_only
  BEFORE UPDATE OR DELETE ON finance_adjustments
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE TRIGGER reconciliation_records_append_only
  BEFORE UPDATE OR DELETE ON reconciliation_records
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();


CREATE OR REPLACE FUNCTION finalize_refund_payout_attempt_once()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'refund payout attempts cannot be deleted';
  END IF;
  IF OLD.status <> 'PENDING' OR NEW.status NOT IN ('SUCCEEDED', 'FAILED') THEN
    RAISE EXCEPTION 'refund payout attempt may only be finalized once from PENDING';
  END IF;
  IF (to_jsonb(NEW) - ARRAY['status', 'payout_id', 'failure_code', 'failure_reason'])
     IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['status', 'payout_id', 'failure_code', 'failure_reason']) THEN
    RAISE EXCEPTION 'refund payout attempt identity and amount are immutable';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER refund_payout_attempt_finalize_once
  BEFORE UPDATE OR DELETE ON refund_payout_attempts
  FOR EACH ROW EXECUTE FUNCTION finalize_refund_payout_attempt_once();

CREATE OR REPLACE FUNCTION finalize_notification_attempt_once()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'notification delivery attempts cannot be deleted';
  END IF;
  IF OLD.status <> 'STARTED' OR NEW.status NOT IN ('SUCCEEDED', 'FAILED') THEN
    RAISE EXCEPTION 'notification attempt may only be finalized once from STARTED';
  END IF;
  IF (to_jsonb(NEW) - ARRAY['status', 'provider_reference', 'error_code', 'error_detail', 'next_attempt_at'])
     IS DISTINCT FROM
     (to_jsonb(OLD) - ARRAY['status', 'provider_reference', 'error_code', 'error_detail', 'next_attempt_at']) THEN
    RAISE EXCEPTION 'notification attempt identity is immutable';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER notification_delivery_attempt_finalize_once
  BEFORE UPDATE OR DELETE ON notification_delivery_attempts
  FOR EACH ROW EXECUTE FUNCTION finalize_notification_attempt_once();

CREATE OR REPLACE FUNCTION guard_private_trip_offer_after_sent()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'DRAFT' THEN
      RAISE EXCEPTION 'sent or finalized Private Trip Offers cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'DRAFT' THEN
    RETURN NEW;
  END IF;
  IF OLD.status = 'SENT'
     AND NEW.status IN ('ACCEPTED', 'DECLINED', 'EXPIRED', 'SUPERSEDED', 'WITHDRAWN')
     AND (to_jsonb(NEW) - ARRAY['status', 'accepted_at']) IS NOT DISTINCT FROM
         (to_jsonb(OLD) - ARRAY['status', 'accepted_at']) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'sent or finalized Private Trip Offer snapshot is immutable; create a new revision';
END;
$func$;

CREATE TRIGGER private_trip_offer_snapshot_immutable_after_sent
  BEFORE UPDATE OR DELETE ON private_trip_offers
  FOR EACH ROW EXECUTE FUNCTION guard_private_trip_offer_after_sent();

CREATE OR REPLACE FUNCTION guard_private_trip_offer_lines_before_sent()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  offer_status text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    SELECT status INTO offer_status FROM private_trip_offers WHERE id = OLD.private_trip_offer_id FOR UPDATE;
    IF offer_status IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'Private Trip Offer lines are immutable after the Offer is sent';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT status INTO offer_status FROM private_trip_offers WHERE id = NEW.private_trip_offer_id FOR UPDATE;
    IF offer_status IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'Private Trip Offer lines are immutable after the Offer is sent';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER private_trip_offer_lines_draft_only
  BEFORE INSERT OR UPDATE OR DELETE ON private_trip_offer_lines
  FOR EACH ROW EXECUTE FUNCTION guard_private_trip_offer_lines_before_sent();

CREATE OR REPLACE FUNCTION guard_active_policy_version()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'DELETE' AND OLD.status = 'ACTIVE' THEN
    RAISE EXCEPTION 'active policy versions cannot be deleted';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'ACTIVE' THEN
    IF (to_jsonb(NEW) - ARRAY['status', 'updated_at']) IS DISTINCT FROM
       (to_jsonb(OLD) - ARRAY['status', 'updated_at']) OR NEW.status <> 'RETIRED' THEN
      RAISE EXCEPTION 'active policy versions are immutable; retire and create a new version';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER refund_policy_active_version_immutable
  BEFORE UPDATE OR DELETE ON refund_policies
  FOR EACH ROW EXECUTE FUNCTION guard_active_policy_version();

CREATE TRIGGER data_retention_policy_active_version_immutable
  BEFORE UPDATE OR DELETE ON data_retention_policies
  FOR EACH ROW EXECUTE FUNCTION guard_active_policy_version();

CREATE OR REPLACE FUNCTION guard_published_revision_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.publication_state <> 'DRAFT' THEN
      RAISE EXCEPTION 'published or finalized revisions cannot be deleted';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.publication_state = 'DRAFT' THEN
    RETURN NEW;
  END IF;
  IF OLD.publication_state = 'PUBLISHED'
     AND NEW.publication_state = 'SUPERSEDED'
     AND (to_jsonb(NEW) - ARRAY['publication_state']) IS NOT DISTINCT FROM
         (to_jsonb(OLD) - ARRAY['publication_state']) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'published or finalized revision content is immutable';
END;
$func$;

CREATE TRIGGER page_revisions_immutable_after_publish
  BEFORE UPDATE OR DELETE ON page_revisions
  FOR EACH ROW EXECUTE FUNCTION guard_published_revision_mutation();

CREATE TRIGGER travel_product_revisions_immutable_after_publish
  BEFORE UPDATE OR DELETE ON travel_product_revisions
  FOR EACH ROW EXECUTE FUNCTION guard_published_revision_mutation();

CREATE TRIGGER site_configuration_revisions_immutable_after_publish
  BEFORE UPDATE OR DELETE ON site_configuration_revisions
  FOR EACH ROW EXECUTE FUNCTION guard_published_revision_mutation();

CREATE OR REPLACE FUNCTION guard_outbox_payload_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  mutable_columns text[] := ARRAY[
    'status', 'attempt_count', 'available_at', 'lease_owner',
    'lease_until', 'last_error', 'processed_at', 'dead_lettered_at'
  ];
BEGIN
  IF (to_jsonb(NEW) - mutable_columns) IS DISTINCT FROM (to_jsonb(OLD) - mutable_columns) THEN
    RAISE EXCEPTION 'outbox event identity and payload are immutable';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER outbox_message_payload_immutable
  BEFORE UPDATE ON outbox_messages
  FOR EACH ROW EXECUTE FUNCTION guard_outbox_payload_immutable();

CREATE TRIGGER outbox_messages_no_delete
  BEFORE DELETE ON outbox_messages
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

CREATE OR REPLACE FUNCTION validate_page_revision_public_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.publication_state = 'PUBLISHED' AND OLD.publication_state = 'DRAFT'
     AND EXISTS (
       SELECT 1 FROM page_revision_media prm
       JOIN media_assets ma ON ma.id = prm.media_asset_id
       WHERE prm.page_revision_id = NEW.id
         AND (ma.scan_status <> 'CLEAN' OR ma.visibility <> 'PUBLIC')
     ) THEN
    RAISE EXCEPTION 'published Page revision may reference only CLEAN and PUBLIC media';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER page_revision_public_media_check
  BEFORE UPDATE OF publication_state ON page_revisions
  FOR EACH ROW EXECUTE FUNCTION validate_page_revision_public_media();

CREATE OR REPLACE FUNCTION validate_travel_product_revision_public_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.publication_state = 'PUBLISHED' AND OLD.publication_state = 'DRAFT'
     AND EXISTS (
       SELECT 1 FROM travel_product_revision_media prm
       JOIN media_assets ma ON ma.id = prm.media_asset_id
       WHERE prm.travel_product_revision_id = NEW.id
         AND (ma.scan_status <> 'CLEAN' OR ma.visibility <> 'PUBLIC')
     ) THEN
    RAISE EXCEPTION 'published TravelProduct revision may reference only CLEAN and PUBLIC media';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER travel_product_revision_public_media_check
  BEFORE UPDATE OF publication_state ON travel_product_revisions
  FOR EACH ROW EXECUTE FUNCTION validate_travel_product_revision_public_media();

CREATE OR REPLACE FUNCTION validate_site_configuration_revision_public_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
BEGIN
  IF NEW.publication_state = 'PUBLISHED' AND OLD.publication_state = 'DRAFT'
     AND EXISTS (
       SELECT 1 FROM site_configuration_revision_media prm
       JOIN media_assets ma ON ma.id = prm.media_asset_id
       WHERE prm.site_configuration_revision_id = NEW.id
         AND (ma.scan_status <> 'CLEAN' OR ma.visibility <> 'PUBLIC')
     ) THEN
    RAISE EXCEPTION 'published SiteConfiguration revision may reference only CLEAN and PUBLIC media';
  END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER site_configuration_revision_public_media_check
  BEFORE UPDATE OF publication_state ON site_configuration_revisions
  FOR EACH ROW EXECUTE FUNCTION validate_site_configuration_revision_public_media();

CREATE OR REPLACE FUNCTION guard_page_revision_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  revision_id uuid;
  state text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    SELECT publication_state INTO state FROM page_revisions WHERE id = OLD.page_revision_id FOR UPDATE;
    IF state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'media links for a non-draft page revision are immutable';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT publication_state INTO state FROM page_revisions WHERE id = NEW.page_revision_id FOR UPDATE;
    IF state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'media links for a non-draft page revision are immutable';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER page_revision_media_draft_only
  BEFORE INSERT OR UPDATE OR DELETE ON page_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_page_revision_media();

CREATE OR REPLACE FUNCTION guard_travel_product_revision_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  revision_id uuid;
  state text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    SELECT publication_state INTO state FROM travel_product_revisions WHERE id = OLD.travel_product_revision_id FOR UPDATE;
    IF state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'media links for a non-draft product revision are immutable';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT publication_state INTO state FROM travel_product_revisions WHERE id = NEW.travel_product_revision_id FOR UPDATE;
    IF state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'media links for a non-draft product revision are immutable';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER travel_product_revision_media_draft_only
  BEFORE INSERT OR UPDATE OR DELETE ON travel_product_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_travel_product_revision_media();

CREATE OR REPLACE FUNCTION guard_site_configuration_revision_media()
RETURNS trigger
LANGUAGE plpgsql
AS $func$
DECLARE
  revision_id uuid;
  state text;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    SELECT publication_state INTO state FROM site_configuration_revisions WHERE id = OLD.site_configuration_revision_id FOR UPDATE;
    IF state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'media links for a non-draft site configuration revision are immutable';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT publication_state INTO state FROM site_configuration_revisions WHERE id = NEW.site_configuration_revision_id FOR UPDATE;
    IF state IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'media links for a non-draft site configuration revision are immutable';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$func$;

CREATE TRIGGER site_configuration_revision_media_draft_only
  BEFORE INSERT OR UPDATE OR DELETE ON site_configuration_revision_media
  FOR EACH ROW EXECUTE FUNCTION guard_site_configuration_revision_media();

