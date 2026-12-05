-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(320) NOT NULL,
    "normalized_email" VARCHAR(320) NOT NULL,
    "display_name" VARCHAR(160) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "email_verified_at" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "device_metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mfa_credentials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "type" VARCHAR(32) NOT NULL,
    "secret_ciphertext" TEXT NOT NULL,
    "verified_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recovery_codes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "code_hash" VARCHAR(128) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recovery_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(180) NOT NULL,
    "template_key" VARCHAR(80) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "current_draft_revision_id" UUID,
    "published_revision_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "page_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "content_snapshot" JSONB NOT NULL,
    "publication_state" VARCHAR(24) NOT NULL,
    "edited_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),

    CONSTRAINT "page_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_configurations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "current_draft_revision_id" UUID,
    "published_revision_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_configuration_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "site_configuration_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "content_snapshot" JSONB NOT NULL,
    "publication_state" VARCHAR(24) NOT NULL,
    "edited_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),

    CONSTRAINT "site_configuration_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "page_revision_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "page_revision_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "usage_role" VARCHAR(32) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "alt_text" VARCHAR(500),
    "caption" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_revision_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_product_revision_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_revision_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "usage_role" VARCHAR(16) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "alt_text" VARCHAR(500),
    "caption" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "travel_product_revision_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "site_configuration_revision_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "site_configuration_revision_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "usage_role" VARCHAR(32) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "alt_text" VARCHAR(500),
    "caption" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "site_configuration_revision_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "articles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(180) NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "excerpt" TEXT,
    "content" JSONB NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "published_at" TIMESTAMPTZ(6),
    "author_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "article_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "article_category_assignments" (
    "article_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,

    CONSTRAINT "article_category_assignments_pkey" PRIMARY KEY ("article_id","category_id")
);

-- CreateTable
CREATE TABLE "faq_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "question" VARCHAR(500) NOT NULL,
    "answer" TEXT NOT NULL,
    "category" VARCHAR(100),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "faq_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "navigation_menus" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "navigation_menus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "navigation_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "menu_id" UUID NOT NULL,
    "parent_id" UUID,
    "label" VARCHAR(160) NOT NULL,
    "target_type" VARCHAR(32) NOT NULL,
    "target_value" VARCHAR(500) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "navigation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "storage_key" VARCHAR(500) NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(160) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "checksum" VARCHAR(128) NOT NULL,
    "visibility" VARCHAR(24) NOT NULL,
    "scan_status" VARCHAR(24) NOT NULL,
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gallery_albums" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(180) NOT NULL,
    "title" VARCHAR(240) NOT NULL,
    "description" TEXT,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gallery_albums_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gallery_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "album_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "caption" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gallery_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "slug_redirects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entity_type" VARCHAR(40) NOT NULL,
    "old_slug" VARCHAR(180) NOT NULL,
    "target_path" VARCHAR(500) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "slug_redirects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "destinations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(180) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "region" VARCHAR(160),
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "experience_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "experience_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_products" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "current_draft_revision_id" UUID,
    "published_revision_id" UUID,
    "slug" VARCHAR(180) NOT NULL,
    "participation_type" VARCHAR(24) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "travel_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_product_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "content_snapshot" JSONB NOT NULL,
    "publication_state" VARCHAR(24) NOT NULL,
    "edited_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),

    CONSTRAINT "travel_product_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_destinations" (
    "travel_product_id" UUID NOT NULL,
    "destination_id" UUID NOT NULL,

    CONSTRAINT "product_destinations_pkey" PRIMARY KEY ("travel_product_id","destination_id")
);

-- CreateTable
CREATE TABLE "product_experiences" (
    "travel_product_id" UUID NOT NULL,
    "experience_category_id" UUID NOT NULL,

    CONSTRAINT "product_experiences_pkey" PRIMARY KEY ("travel_product_id","experience_category_id")
);

-- CreateTable
CREATE TABLE "product_media" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "media_asset_id" UUID NOT NULL,
    "usage_role" VARCHAR(16) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "caption" VARCHAR(500),
    "alt_text" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itinerary_variants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "price_package_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "summary" TEXT,
    "duration_days" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "itinerary_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itinerary_days" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "itinerary_variant_id" UUID NOT NULL,
    "day_number" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,

    CONSTRAINT "itinerary_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itinerary_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "itinerary_day_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "time_label" VARCHAR(80),
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,

    CONSTRAINT "itinerary_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_facilities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "is_included" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "product_facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_requirements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "product_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_safety_notices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "content" TEXT NOT NULL,
    "severity" VARCHAR(24) NOT NULL,

    CONSTRAINT "product_safety_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "price_packages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "code" VARCHAR(1) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "terms" TEXT,
    "pricing_mode" VARCHAR(24) NOT NULL,
    "pricing_unit" VARCHAR(24) NOT NULL,
    "min_participants" INTEGER NOT NULL,
    "max_participants" INTEGER,
    "base_amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "valid_from" TIMESTAMPTZ(6) NOT NULL,
    "valid_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "price_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_inclusions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "price_package_id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "package_inclusions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_points" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "address" TEXT NOT NULL,
    "latitude" DECIMAL(9,6),
    "longitude" DECIMAL(9,6),
    "map_url" VARCHAR(1000),
    "meeting_instructions" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_meeting_point_prices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "price_package_id" UUID NOT NULL,
    "meeting_point_id" UUID NOT NULL,
    "amount" DECIMAL(14,2),
    "currency" CHAR(3) NOT NULL,

    CONSTRAINT "package_meeting_point_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "add_ons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "pricing_unit" VARCHAR(24) NOT NULL,
    "base_amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "add_ons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_add_ons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "travel_product_id" UUID NOT NULL,
    "add_on_id" UUID NOT NULL,
    "price_override" DECIMAL(14,2),
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "min_quantity" INTEGER NOT NULL DEFAULT 0,
    "max_quantity" INTEGER,

    CONSTRAINT "product_add_ons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departures" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_reference" VARCHAR(40) NOT NULL,
    "travel_product_id" UUID NOT NULL,
    "price_package_id" UUID,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "booking_opens_at" TIMESTAMPTZ(6) NOT NULL,
    "booking_closes_at" TIMESTAMPTZ(6) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "capacity_unit" VARCHAR(24) NOT NULL,
    "capacity_total" INTEGER NOT NULL,
    "capacity_allocated" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "departures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure_meeting_points" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_id" UUID NOT NULL,
    "meeting_point_id" UUID NOT NULL,
    "travel_product_id" UUID NOT NULL,
    "price_package_id" UUID NOT NULL,
    "itinerary_variant_id" UUID,
    "price_adjustment" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "currency" CHAR(3) NOT NULL,

    CONSTRAINT "departure_meeting_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure_cancellation_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_id" UUID NOT NULL,
    "event_reference" VARCHAR(64) NOT NULL,
    "reason_category" VARCHAR(40) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "cancelled_at" TIMESTAMPTZ(6),
    "cancelled_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "departure_cancellation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure_cancellation_resolutions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_cancellation_event_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "customer_choice" VARCHAR(24) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "target_departure_id" UUID,
    "target_schedule_snapshot" JSONB,
    "resolved_by_user_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "no_additional_charge" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "departure_cancellation_resolutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capacity_allocations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_id" UUID NOT NULL,
    "booking_id" UUID NOT NULL,
    "allocation_sequence" INTEGER NOT NULL,
    "capacity_units" INTEGER NOT NULL,
    "participant_count" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "allocated_at" TIMESTAMPTZ(6) NOT NULL,
    "released_at" TIMESTAMPTZ(6),

    CONSTRAINT "capacity_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "full_name" VARCHAR(180) NOT NULL,
    "email" VARCHAR(320),
    "phone" VARCHAR(40),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_trip_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booker_id" UUID NOT NULL,
    "travel_product_id" UUID NOT NULL,
    "requested_start_date" DATE NOT NULL,
    "requested_end_date" DATE,
    "participant_count" INTEGER NOT NULL,
    "requirements" JSONB NOT NULL DEFAULT '{}',
    "status" VARCHAR(24) NOT NULL,
    "reviewed_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_trip_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_trip_offers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "private_trip_request_id" UUID NOT NULL,
    "travel_product_id" UUID NOT NULL,
    "participant_count" INTEGER NOT NULL,
    "offer_code" VARCHAR(64) NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount_total" DECIMAL(14,2) NOT NULL,
    "grand_total" DECIMAL(14,2) NOT NULL,
    "terms" TEXT NOT NULL,
    "proposed_start_at" TIMESTAMPTZ(6),
    "proposed_end_at" TIMESTAMPTZ(6),
    "meeting_point_id" UUID,
    "meeting_point_snapshot" JSONB,
    "itinerary_snapshot" JSONB NOT NULL,
    "valid_until" TIMESTAMPTZ(6) NOT NULL,
    "accepted_at" TIMESTAMPTZ(6),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "private_trip_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "private_trip_offer_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "private_trip_offer_id" UUID NOT NULL,
    "line_category" VARCHAR(32) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_amount" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "private_trip_offer_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_reference" VARCHAR(40) NOT NULL,
    "booker_id" UUID NOT NULL,
    "travel_product_id" UUID NOT NULL,
    "departure_id" UUID NOT NULL,
    "price_package_id" UUID,
    "private_trip_offer_id" UUID,
    "meeting_point_id" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "participation_type_snapshot" VARCHAR(24) NOT NULL,
    "participant_count" INTEGER NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "grand_total" DECIMAL(14,2) NOT NULL,
    "confirmed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_participants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "participant_reference" VARCHAR(40) NOT NULL,
    "booking_id" UUID NOT NULL,
    "full_name" VARCHAR(180) NOT NULL,
    "identity_reference_ciphertext" BYTEA,
    "phone" VARCHAR(40),
    "emergency_contact_name" VARCHAR(180),
    "emergency_contact_phone" VARCHAR(40),
    "special_notes" TEXT,
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_add_ons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "add_on_id" UUID NOT NULL,
    "description_snapshot" VARCHAR(240) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_amount" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,

    CONSTRAINT "booking_add_ons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_price_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "subtotal" DECIMAL(14,2) NOT NULL,
    "discount_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "fee_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "tax_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "grand_total" DECIMAL(14,2) NOT NULL,
    "snapshot_data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_price_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_price_snapshot_lines" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "price_snapshot_id" UUID NOT NULL,
    "line_type" VARCHAR(32) NOT NULL,
    "source_reference_id" UUID,
    "description" VARCHAR(500) NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_amount" DECIMAL(14,2) NOT NULL,
    "line_total" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "booking_price_snapshot_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_refund_policy_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "refund_policy_id" UUID,
    "policy_code_snapshot" VARCHAR(64) NOT NULL,
    "policy_version_snapshot" INTEGER NOT NULL,
    "rules_snapshot" JSONB NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "booking_refund_policy_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_status_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "from_status" VARCHAR(24),
    "to_status" VARCHAR(24) NOT NULL,
    "reason" TEXT NOT NULL,
    "changed_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_cancellation_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "requested_by_type" VARCHAR(24) NOT NULL,
    "requested_by_user_id" UUID,
    "reason_category" VARCHAR(40),
    "reason" TEXT,
    "status" VARCHAR(24) NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "decision_reason" TEXT,
    "policy_evaluation_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "booking_cancellation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scope" VARCHAR(160) NOT NULL,
    "idempotency_key" VARCHAR(200) NOT NULL,
    "request_hash" VARCHAR(128) NOT NULL,
    "response_reference" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_obligations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "obligation_code" VARCHAR(64) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "amount_due" DECIMAL(14,2) NOT NULL,
    "payment_plan" VARCHAR(32) NOT NULL,
    "deposit_amount" DECIMAL(14,2),
    "deposit_due_at" TIMESTAMPTZ(6),
    "balance_due_at" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_obligations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_instructions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_obligation_id" UUID NOT NULL,
    "payment_stage" VARCHAR(16) NOT NULL,
    "amount_expected" DECIMAL(14,2) NOT NULL,
    "destination_name" VARCHAR(180) NOT NULL,
    "destination_account" VARCHAR(120) NOT NULL,
    "valid_until" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_instructions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_submissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_obligation_id" UUID NOT NULL,
    "payment_stage" VARCHAR(16) NOT NULL,
    "submitted_amount" DECIMAL(14,2) NOT NULL,
    "transfer_reference" VARCHAR(160),
    "transferred_at" TIMESTAMPTZ(6),
    "proof_media_asset_id" UUID,
    "status" VARCHAR(24) NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_verifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_submission_id" UUID NOT NULL,
    "decision" VARCHAR(24) NOT NULL,
    "verified_amount" DECIMAL(14,2),
    "reason" TEXT NOT NULL,
    "verified_by_user_id" UUID NOT NULL,
    "verified_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "transaction_reference" VARCHAR(40) NOT NULL,
    "payment_obligation_id" UUID NOT NULL,
    "payment_submission_id" UUID,
    "payment_stage" VARCHAR(16) NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "provider_reference" VARCHAR(180),
    "received_at" TIMESTAMPTZ(6) NOT NULL,
    "recorded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refunds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "payment_obligation_id" UUID NOT NULL,
    "payment_transaction_id" UUID NOT NULL,
    "booking_cancellation_request_id" UUID,
    "departure_cancellation_resolution_id" UUID,
    "requested_by_type" VARCHAR(24) NOT NULL,
    "requested_by_user_id" UUID,
    "requested_amount" DECIMAL(14,2) NOT NULL,
    "approved_amount" DECIMAL(14,2),
    "currency" CHAR(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "requested_at" TIMESTAMPTZ(6) NOT NULL,
    "decided_by_user_id" UUID,
    "decided_at" TIMESTAMPTZ(6),
    "decision_reason" TEXT,

    CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_payouts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "refund_id" UUID NOT NULL,
    "payout_sequence" INTEGER NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "payout_reference" VARCHAR(180) NOT NULL,
    "proof_media_asset_id" UUID NOT NULL,
    "paid_at" TIMESTAMPTZ(6) NOT NULL,
    "recorded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_payout_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "refund_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "intended_amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "attempted_at" TIMESTAMPTZ(6) NOT NULL,
    "external_reference" VARCHAR(180) NOT NULL,
    "failure_code" VARCHAR(80),
    "failure_reason" TEXT,
    "initiated_by_user_id" UUID,
    "payout_id" UUID,

    CONSTRAINT "refund_payout_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "version" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "effective_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_policy_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "refund_policy_id" UUID NOT NULL,
    "min_days_before_departure" INTEGER NOT NULL,
    "max_days_before_departure" INTEGER,
    "refund_percentage" DECIMAL(7,4) NOT NULL,
    "fixed_deduction" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "refund_policy_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "expense_category_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "description" TEXT,
    "status" VARCHAR(24) NOT NULL,
    "attachment_media_asset_id" UUID,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "finance_adjustments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "reference_type" VARCHAR(40) NOT NULL,
    "reference_id" UUID NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "finance_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reconciliation_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "payment_transaction_id" UUID NOT NULL,
    "reconciled_amount" DECIMAL(14,2) NOT NULL,
    "reconciled_at" TIMESTAMPTZ(6) NOT NULL,
    "reference_note" TEXT,
    "reconciled_by_user_id" UUID,

    CONSTRAINT "reconciliation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure_history_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_id" UUID NOT NULL,
    "trip_execution_id" UUID,
    "revision_number" INTEGER NOT NULL,
    "snapshot_data" JSONB NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL,
    "captured_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "departure_history_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departure_history_participants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_history_record_id" UUID NOT NULL,
    "participant_id" UUID,
    "participant_reference_snapshot" VARCHAR(40) NOT NULL,
    "booking_reference_snapshot" VARCHAR(40) NOT NULL,
    "was_present" BOOLEAN,
    "actually_departed" BOOLEAN,
    "attendance_recorded_at" TIMESTAMPTZ(6),

    CONSTRAINT "departure_history_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_retention_policies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "data_category" VARCHAR(80) NOT NULL,
    "policy_version" INTEGER NOT NULL,
    "retention_basis" VARCHAR(500) NOT NULL,
    "retention_days" INTEGER,
    "retention_action" VARCHAR(24) NOT NULL,
    "effective_from" TIMESTAMPTZ(6) NOT NULL,
    "effective_until" TIMESTAMPTZ(6),
    "status" VARCHAR(24) NOT NULL DEFAULT 'DRAFT',
    "approved_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "data_retention_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restricted_evidence_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "participant_id" UUID,
    "booking_id" UUID,
    "evidence_type" VARCHAR(40) NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "encryption_key_reference" VARCHAR(240) NOT NULL,
    "checksum" VARCHAR(128) NOT NULL,
    "retention_policy_id" UUID NOT NULL,
    "retention_basis" VARCHAR(500) NOT NULL,
    "retained_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_user_id" UUID,

    CONSTRAINT "restricted_evidence_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_hold_cases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "case_reference" VARCHAR(100) NOT NULL,
    "reason" TEXT NOT NULL,
    "authority_reference" VARCHAR(240),
    "status" VARCHAR(24) NOT NULL,
    "opened_at" TIMESTAMPTZ(6) NOT NULL,
    "opened_by_user_id" UUID NOT NULL,
    "closed_at" TIMESTAMPTZ(6),
    "closed_by_user_id" UUID,

    CONSTRAINT "legal_hold_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_hold_subjects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "legal_hold_case_id" UUID NOT NULL,
    "subject_type" VARCHAR(40) NOT NULL,
    "subject_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legal_hold_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_executions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "departure_id" UUID NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "started_at" TIMESTAMPTZ(6) NOT NULL,
    "completed_at" TIMESTAMPTZ(6),
    "summary" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operational_checklists" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(160) NOT NULL,
    "scope" VARCHAR(32) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operational_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklist_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "operational_checklist_id" UUID NOT NULL,
    "label" VARCHAR(240) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_required" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "checklist_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklist_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trip_execution_id" UUID NOT NULL,
    "checklist_item_id" UUID NOT NULL,
    "checklist_name_snapshot" VARCHAR(160) NOT NULL,
    "scope_snapshot" VARCHAR(32) NOT NULL,
    "item_label_snapshot" VARCHAR(240) NOT NULL,
    "sort_order_snapshot" INTEGER NOT NULL,
    "is_required_snapshot" BOOLEAN NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "notes" TEXT,
    "completed_by_user_id" UUID,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checklist_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crew_profiles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "full_name" VARCHAR(180) NOT NULL,
    "public_bio" TEXT,
    "phone_private" VARCHAR(40),
    "status" VARCHAR(24) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crew_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crew_assignments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trip_execution_id" UUID NOT NULL,
    "crew_profile_id" UUID NOT NULL,
    "assignment_role" VARCHAR(64) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "crew_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "operational_notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "trip_execution_id" UUID NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "content" TEXT NOT NULL,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "operational_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "deduplication_key" VARCHAR(180) NOT NULL,
    "event_type" VARCHAR(120) NOT NULL,
    "event_version" INTEGER NOT NULL DEFAULT 1,
    "aggregate_type" VARCHAR(80) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_owner" VARCHAR(120),
    "lease_until" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "processed_at" TIMESTAMPTZ(6),
    "dead_lettered_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(80) NOT NULL,
    "channel" VARCHAR(24) NOT NULL,
    "subject_template" TEXT,
    "body_template" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_deliveries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "outbox_message_id" UUID NOT NULL,
    "recipient" VARCHAR(320) NOT NULL,
    "recipient_normalized" VARCHAR(320) NOT NULL,
    "channel" VARCHAR(24) NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "provider_reference" VARCHAR(180),
    "delivered_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_delivery_attempts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "notification_delivery_id" UUID NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "status" VARCHAR(24) NOT NULL,
    "provider_reference" VARCHAR(180),
    "error_code" VARCHAR(120),
    "error_detail" TEXT,
    "attempted_at" TIMESTAMPTZ(6) NOT NULL,
    "next_attempt_at" TIMESTAMPTZ(6),

    CONSTRAINT "notification_delivery_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_user_id" UUID,
    "action" VARCHAR(120) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" UUID NOT NULL,
    "subject_type" VARCHAR(40),
    "subject_id" UUID,
    "request_id" VARCHAR(128),
    "outcome" VARCHAR(16) NOT NULL,
    "reason" TEXT,
    "legal_basis_reference" VARCHAR(240),
    "source_ip" INET,
    "user_agent" TEXT,
    "before_data" JSONB,
    "after_data" JSONB,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "setting_key" VARCHAR(120) NOT NULL,
    "setting_value" JSONB NOT NULL,
    "updated_by_user_id" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_normalized_email_key" ON "users"("normalized_email");

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "recovery_codes_user_id_code_hash_key" ON "recovery_codes"("user_id", "code_hash");

-- CreateIndex
CREATE UNIQUE INDEX "page_revisions_page_id_revision_number_key" ON "page_revisions"("page_id", "revision_number");

-- CreateIndex
CREATE UNIQUE INDEX "page_revisions_id_page_id_key" ON "page_revisions"("id", "page_id");

-- CreateIndex
CREATE UNIQUE INDEX "site_configurations_code_key" ON "site_configurations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "site_configuration_revisions_site_configuration_id_revision_key" ON "site_configuration_revisions"("site_configuration_id", "revision_number");

-- CreateIndex
CREATE UNIQUE INDEX "site_configuration_revisions_id_site_configuration_id_key" ON "site_configuration_revisions"("id", "site_configuration_id");

-- CreateIndex
CREATE UNIQUE INDEX "page_revision_media_page_revision_id_media_asset_id_usage_r_key" ON "page_revision_media"("page_revision_id", "media_asset_id", "usage_role");

-- CreateIndex
CREATE UNIQUE INDEX "travel_product_revision_media_travel_product_revision_id_me_key" ON "travel_product_revision_media"("travel_product_revision_id", "media_asset_id", "usage_role");

-- CreateIndex
CREATE UNIQUE INDEX "site_configuration_revision_media_site_configuration_revisi_key" ON "site_configuration_revision_media"("site_configuration_revision_id", "media_asset_id", "usage_role");

-- CreateIndex
CREATE UNIQUE INDEX "navigation_menus_code_key" ON "navigation_menus"("code");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_storage_key_key" ON "media_assets"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "travel_product_revisions_travel_product_id_revision_number_key" ON "travel_product_revisions"("travel_product_id", "revision_number");

-- CreateIndex
CREATE UNIQUE INDEX "travel_product_revisions_id_travel_product_id_key" ON "travel_product_revisions"("id", "travel_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_media_travel_product_id_media_asset_id_key" ON "product_media"("travel_product_id", "media_asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "itinerary_variants_id_travel_product_id_price_package_id_key" ON "itinerary_variants"("id", "travel_product_id", "price_package_id");

-- CreateIndex
CREATE UNIQUE INDEX "itinerary_days_itinerary_variant_id_day_number_key" ON "itinerary_days"("itinerary_variant_id", "day_number");

-- CreateIndex
CREATE UNIQUE INDEX "price_packages_travel_product_id_code_key" ON "price_packages"("travel_product_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "price_packages_id_currency_key" ON "price_packages"("id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "price_packages_id_travel_product_id_currency_key" ON "price_packages"("id", "travel_product_id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "price_packages_id_travel_product_id_key" ON "price_packages"("id", "travel_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_points_code_key" ON "meeting_points"("code");

-- CreateIndex
CREATE UNIQUE INDEX "package_meeting_point_prices_price_package_id_meeting_point_key" ON "package_meeting_point_prices"("price_package_id", "meeting_point_id");

-- CreateIndex
CREATE UNIQUE INDEX "add_ons_code_key" ON "add_ons"("code");

-- CreateIndex
CREATE UNIQUE INDEX "product_add_ons_travel_product_id_add_on_id_key" ON "product_add_ons"("travel_product_id", "add_on_id");

-- CreateIndex
CREATE UNIQUE INDEX "departures_id_travel_product_id_price_package_id_key" ON "departures"("id", "travel_product_id", "price_package_id");

-- CreateIndex
CREATE UNIQUE INDEX "departures_departure_reference_key" ON "departures"("departure_reference");

-- CreateIndex
CREATE UNIQUE INDEX "departures_id_travel_product_id_key" ON "departures"("id", "travel_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "departure_meeting_points_departure_id_meeting_point_id_key" ON "departure_meeting_points"("departure_id", "meeting_point_id");

-- CreateIndex
CREATE UNIQUE INDEX "departure_cancellation_events_event_reference_key" ON "departure_cancellation_events"("event_reference");

-- CreateIndex
CREATE UNIQUE INDEX "departure_cancellation_events_departure_id_key" ON "departure_cancellation_events"("departure_id");

-- CreateIndex
CREATE UNIQUE INDEX "departure_cancellation_resolutions_departure_cancellation_e_key" ON "departure_cancellation_resolutions"("departure_cancellation_event_id", "booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "departure_cancellation_resolutions_id_booking_id_key" ON "departure_cancellation_resolutions"("id", "booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "capacity_allocations_booking_id_allocation_sequence_key" ON "capacity_allocations"("booking_id", "allocation_sequence");

-- CreateIndex
CREATE UNIQUE INDEX "capacity_allocations_booking_id_key" ON "capacity_allocations"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_requests_id_travel_product_id_key" ON "private_trip_requests"("id", "travel_product_id");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_offers_private_trip_request_id_revision_number_key" ON "private_trip_offers"("private_trip_request_id", "revision_number");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_offers_id_travel_product_id_currency_key" ON "private_trip_offers"("id", "travel_product_id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_offers_id_travel_product_id_currency_grand_tot_key" ON "private_trip_offers"("id", "travel_product_id", "currency", "grand_total");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_offers_id_meeting_point_id_key" ON "private_trip_offers"("id", "meeting_point_id");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_offers_id_participant_count_key" ON "private_trip_offers"("id", "participant_count");

-- CreateIndex
CREATE UNIQUE INDEX "private_trip_offers_offer_code_key" ON "private_trip_offers"("offer_code");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_id_travel_product_id_currency_grand_total_key" ON "bookings"("id", "travel_product_id", "currency", "grand_total");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_reference_key" ON "bookings"("booking_reference");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_id_departure_id_key" ON "bookings"("id", "departure_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_id_currency_grand_total_key" ON "bookings"("id", "currency", "grand_total");

-- CreateIndex
CREATE UNIQUE INDEX "booking_participants_participant_reference_key" ON "booking_participants"("participant_reference");

-- CreateIndex
CREATE UNIQUE INDEX "booking_price_snapshots_booking_id_key" ON "booking_price_snapshots"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_refund_policy_snapshots_booking_id_key" ON "booking_refund_policy_snapshots"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_cancellation_requests_id_booking_id_key" ON "booking_cancellation_requests"("id", "booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "booking_cancellation_requests_booking_id_key" ON "booking_cancellation_requests"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_records_scope_idempotency_key_key" ON "idempotency_records"("scope", "idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payment_obligations_id_booking_id_currency_key" ON "payment_obligations"("id", "booking_id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "payment_obligations_booking_id_key" ON "payment_obligations"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_obligations_obligation_code_key" ON "payment_obligations"("obligation_code");

-- CreateIndex
CREATE UNIQUE INDEX "payment_obligations_id_currency_key" ON "payment_obligations"("id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "payment_submissions_id_payment_obligation_id_payment_stage_key" ON "payment_submissions"("id", "payment_obligation_id", "payment_stage");

-- CreateIndex
CREATE UNIQUE INDEX "payment_verifications_payment_submission_id_key" ON "payment_verifications"("payment_submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_payment_obligation_id_payment_stage_key" ON "payment_transactions"("payment_obligation_id", "payment_stage");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_id_payment_obligation_id_currency_key" ON "payment_transactions"("id", "payment_obligation_id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_transaction_reference_key" ON "payment_transactions"("transaction_reference");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_payment_submission_id_key" ON "payment_transactions"("payment_submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_id_currency_key" ON "refunds"("id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "refund_payouts_refund_id_payout_sequence_key" ON "refund_payouts"("refund_id", "payout_sequence");

-- CreateIndex
CREATE UNIQUE INDEX "refund_payouts_id_refund_id_currency_key" ON "refund_payouts"("id", "refund_id", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "refund_payouts_payout_reference_key" ON "refund_payouts"("payout_reference");

-- CreateIndex
CREATE UNIQUE INDEX "refund_payout_attempts_refund_id_attempt_number_key" ON "refund_payout_attempts"("refund_id", "attempt_number");

-- CreateIndex
CREATE UNIQUE INDEX "refund_payout_attempts_payout_id_key" ON "refund_payout_attempts"("payout_id");

-- CreateIndex
CREATE UNIQUE INDEX "refund_policies_code_version_key" ON "refund_policies"("code", "version");

-- CreateIndex
CREATE UNIQUE INDEX "expense_categories_code_key" ON "expense_categories"("code");

-- CreateIndex
CREATE UNIQUE INDEX "departure_history_records_departure_id_revision_number_key" ON "departure_history_records"("departure_id", "revision_number");

-- CreateIndex
CREATE UNIQUE INDEX "departure_history_participants_departure_history_record_id__key" ON "departure_history_participants"("departure_history_record_id", "participant_reference_snapshot");

-- CreateIndex
CREATE UNIQUE INDEX "data_retention_policies_data_category_policy_version_key" ON "data_retention_policies"("data_category", "policy_version");

-- CreateIndex
CREATE UNIQUE INDEX "data_retention_policies_data_category_key" ON "data_retention_policies"("data_category");

-- CreateIndex
CREATE UNIQUE INDEX "restricted_evidence_records_storage_key_key" ON "restricted_evidence_records"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "legal_hold_cases_case_reference_key" ON "legal_hold_cases"("case_reference");

-- CreateIndex
CREATE UNIQUE INDEX "legal_hold_subjects_legal_hold_case_id_subject_type_subject_key" ON "legal_hold_subjects"("legal_hold_case_id", "subject_type", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_executions_departure_id_key" ON "trip_executions"("departure_id");

-- CreateIndex
CREATE UNIQUE INDEX "checklist_records_trip_execution_id_checklist_item_id_key" ON "checklist_records"("trip_execution_id", "checklist_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_messages_deduplication_key_key" ON "outbox_messages"("deduplication_key");

-- CreateIndex
CREATE UNIQUE INDEX "notification_templates_code_channel_key" ON "notification_templates"("code", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "notification_deliveries_outbox_message_id_recipient_normali_key" ON "notification_deliveries"("outbox_message_id", "recipient_normalized", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "notification_delivery_attempts_notification_delivery_id_att_key" ON "notification_delivery_attempts"("notification_delivery_id", "attempt_number");

-- CreateIndex
CREATE UNIQUE INDEX "app_settings_setting_key_key" ON "app_settings"("setting_key");

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "mfa_credentials" ADD CONSTRAINT "mfa_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_current_draft_revision_id_id_fkey" FOREIGN KEY ("current_draft_revision_id", "id") REFERENCES "page_revisions"("id", "page_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pages" ADD CONSTRAINT "pages_published_revision_id_id_fkey" FOREIGN KEY ("published_revision_id", "id") REFERENCES "page_revisions"("id", "page_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_revisions_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "pages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "page_revisions" ADD CONSTRAINT "page_revisions_edited_by_user_id_fkey" FOREIGN KEY ("edited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "site_configurations" ADD CONSTRAINT "site_configurations_current_draft_revision_id_id_fkey" FOREIGN KEY ("current_draft_revision_id", "id") REFERENCES "site_configuration_revisions"("id", "site_configuration_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "site_configurations" ADD CONSTRAINT "site_configurations_published_revision_id_id_fkey" FOREIGN KEY ("published_revision_id", "id") REFERENCES "site_configuration_revisions"("id", "site_configuration_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "site_configuration_revisions" ADD CONSTRAINT "site_configuration_revisions_site_configuration_id_fkey" FOREIGN KEY ("site_configuration_id") REFERENCES "site_configurations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "site_configuration_revisions" ADD CONSTRAINT "site_configuration_revisions_edited_by_user_id_fkey" FOREIGN KEY ("edited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "page_revision_media" ADD CONSTRAINT "page_revision_media_page_revision_id_fkey" FOREIGN KEY ("page_revision_id") REFERENCES "page_revisions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "page_revision_media" ADD CONSTRAINT "page_revision_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "travel_product_revision_media" ADD CONSTRAINT "travel_product_revision_media_travel_product_revision_id_fkey" FOREIGN KEY ("travel_product_revision_id") REFERENCES "travel_product_revisions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "travel_product_revision_media" ADD CONSTRAINT "travel_product_revision_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "site_configuration_revision_media" ADD CONSTRAINT "site_configuration_revision_media_site_configuration_revis_fkey" FOREIGN KEY ("site_configuration_revision_id") REFERENCES "site_configuration_revisions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "site_configuration_revision_media" ADD CONSTRAINT "site_configuration_revision_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "article_category_assignments" ADD CONSTRAINT "article_category_assignments_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "articles"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "article_category_assignments" ADD CONSTRAINT "article_category_assignments_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "article_categories"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_menu_id_fkey" FOREIGN KEY ("menu_id") REFERENCES "navigation_menus"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "navigation_items" ADD CONSTRAINT "navigation_items_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "navigation_items"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "gallery_items" ADD CONSTRAINT "gallery_items_album_id_fkey" FOREIGN KEY ("album_id") REFERENCES "gallery_albums"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "gallery_items" ADD CONSTRAINT "gallery_items_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "travel_products" ADD CONSTRAINT "travel_products_current_draft_revision_id_id_fkey" FOREIGN KEY ("current_draft_revision_id", "id") REFERENCES "travel_product_revisions"("id", "travel_product_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "travel_products" ADD CONSTRAINT "travel_products_published_revision_id_id_fkey" FOREIGN KEY ("published_revision_id", "id") REFERENCES "travel_product_revisions"("id", "travel_product_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "travel_product_revisions" ADD CONSTRAINT "travel_product_revisions_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "travel_product_revisions" ADD CONSTRAINT "travel_product_revisions_edited_by_user_id_fkey" FOREIGN KEY ("edited_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_destinations" ADD CONSTRAINT "product_destinations_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_destinations" ADD CONSTRAINT "product_destinations_destination_id_fkey" FOREIGN KEY ("destination_id") REFERENCES "destinations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_experiences" ADD CONSTRAINT "product_experiences_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_experiences" ADD CONSTRAINT "product_experiences_experience_category_id_fkey" FOREIGN KEY ("experience_category_id") REFERENCES "experience_categories"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_media" ADD CONSTRAINT "product_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itinerary_variants" ADD CONSTRAINT "itinerary_variants_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itinerary_variants" ADD CONSTRAINT "itinerary_variants_price_package_id_fkey" FOREIGN KEY ("price_package_id") REFERENCES "price_packages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itinerary_days" ADD CONSTRAINT "itinerary_days_itinerary_variant_id_fkey" FOREIGN KEY ("itinerary_variant_id") REFERENCES "itinerary_variants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_itinerary_day_id_fkey" FOREIGN KEY ("itinerary_day_id") REFERENCES "itinerary_days"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_facilities" ADD CONSTRAINT "product_facilities_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_requirements" ADD CONSTRAINT "product_requirements_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_safety_notices" ADD CONSTRAINT "product_safety_notices_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "price_packages" ADD CONSTRAINT "price_packages_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "package_inclusions" ADD CONSTRAINT "package_inclusions_price_package_id_fkey" FOREIGN KEY ("price_package_id") REFERENCES "price_packages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "package_meeting_point_prices" ADD CONSTRAINT "package_meeting_point_prices_price_package_id_fkey" FOREIGN KEY ("price_package_id") REFERENCES "price_packages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "package_meeting_point_prices" ADD CONSTRAINT "package_meeting_point_prices_meeting_point_id_fkey" FOREIGN KEY ("meeting_point_id") REFERENCES "meeting_points"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_add_ons" ADD CONSTRAINT "product_add_ons_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "product_add_ons" ADD CONSTRAINT "product_add_ons_add_on_id_fkey" FOREIGN KEY ("add_on_id") REFERENCES "add_ons"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departures" ADD CONSTRAINT "departures_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departures" ADD CONSTRAINT "departures_price_package_id_fkey" FOREIGN KEY ("price_package_id") REFERENCES "price_packages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_meeting_points" ADD CONSTRAINT "departure_meeting_points_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_meeting_points" ADD CONSTRAINT "departure_meeting_points_meeting_point_id_fkey" FOREIGN KEY ("meeting_point_id") REFERENCES "meeting_points"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_meeting_points" ADD CONSTRAINT "departure_meeting_points_price_package_id_fkey" FOREIGN KEY ("price_package_id") REFERENCES "price_packages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_meeting_points" ADD CONSTRAINT "departure_meeting_points_itinerary_variant_id_fkey" FOREIGN KEY ("itinerary_variant_id") REFERENCES "itinerary_variants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_meeting_points" ADD CONSTRAINT "departure_meeting_points_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_cancellation_events" ADD CONSTRAINT "departure_cancellation_events_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_cancellation_events" ADD CONSTRAINT "departure_cancellation_events_cancelled_by_user_id_fkey" FOREIGN KEY ("cancelled_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_cancellation_resolutions" ADD CONSTRAINT "departure_cancellation_resolutions_departure_cancellation__fkey" FOREIGN KEY ("departure_cancellation_event_id") REFERENCES "departure_cancellation_events"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_cancellation_resolutions" ADD CONSTRAINT "departure_cancellation_resolutions_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_cancellation_resolutions" ADD CONSTRAINT "departure_cancellation_resolutions_target_departure_id_fkey" FOREIGN KEY ("target_departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_cancellation_resolutions" ADD CONSTRAINT "departure_cancellation_resolutions_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "capacity_allocations" ADD CONSTRAINT "capacity_allocations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "capacity_allocations" ADD CONSTRAINT "capacity_allocations_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_requests" ADD CONSTRAINT "private_trip_requests_booker_id_fkey" FOREIGN KEY ("booker_id") REFERENCES "bookers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_requests" ADD CONSTRAINT "private_trip_requests_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_requests" ADD CONSTRAINT "private_trip_requests_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_offers" ADD CONSTRAINT "private_trip_offers_private_trip_request_id_fkey" FOREIGN KEY ("private_trip_request_id") REFERENCES "private_trip_requests"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_offers" ADD CONSTRAINT "private_trip_offers_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_offers" ADD CONSTRAINT "private_trip_offers_meeting_point_id_fkey" FOREIGN KEY ("meeting_point_id") REFERENCES "meeting_points"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_offers" ADD CONSTRAINT "private_trip_offers_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "private_trip_offer_lines" ADD CONSTRAINT "private_trip_offer_lines_private_trip_offer_id_fkey" FOREIGN KEY ("private_trip_offer_id") REFERENCES "private_trip_offers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_booker_id_fkey" FOREIGN KEY ("booker_id") REFERENCES "bookers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_travel_product_id_fkey" FOREIGN KEY ("travel_product_id") REFERENCES "travel_products"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_price_package_id_fkey" FOREIGN KEY ("price_package_id") REFERENCES "price_packages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_private_trip_offer_id_fkey" FOREIGN KEY ("private_trip_offer_id") REFERENCES "private_trip_offers"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_meeting_point_id_fkey" FOREIGN KEY ("meeting_point_id") REFERENCES "meeting_points"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_participants" ADD CONSTRAINT "booking_participants_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_add_ons" ADD CONSTRAINT "booking_add_ons_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_add_ons" ADD CONSTRAINT "booking_add_ons_add_on_id_fkey" FOREIGN KEY ("add_on_id") REFERENCES "add_ons"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_price_snapshots" ADD CONSTRAINT "booking_price_snapshots_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_price_snapshot_lines" ADD CONSTRAINT "booking_price_snapshot_lines_price_snapshot_id_fkey" FOREIGN KEY ("price_snapshot_id") REFERENCES "booking_price_snapshots"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_refund_policy_snapshots" ADD CONSTRAINT "booking_refund_policy_snapshots_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_refund_policy_snapshots" ADD CONSTRAINT "booking_refund_policy_snapshots_refund_policy_id_fkey" FOREIGN KEY ("refund_policy_id") REFERENCES "refund_policies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_status_history" ADD CONSTRAINT "booking_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_cancellation_requests" ADD CONSTRAINT "booking_cancellation_requests_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_cancellation_requests" ADD CONSTRAINT "booking_cancellation_requests_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "booking_cancellation_requests" ADD CONSTRAINT "booking_cancellation_requests_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_obligations" ADD CONSTRAINT "payment_obligations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_instructions" ADD CONSTRAINT "payment_instructions_payment_obligation_id_fkey" FOREIGN KEY ("payment_obligation_id") REFERENCES "payment_obligations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_payment_obligation_id_fkey" FOREIGN KEY ("payment_obligation_id") REFERENCES "payment_obligations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_proof_media_asset_id_fkey" FOREIGN KEY ("proof_media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_verifications" ADD CONSTRAINT "payment_verifications_payment_submission_id_fkey" FOREIGN KEY ("payment_submission_id") REFERENCES "payment_submissions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_verifications" ADD CONSTRAINT "payment_verifications_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_payment_obligation_id_fkey" FOREIGN KEY ("payment_obligation_id") REFERENCES "payment_obligations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_payment_submission_id_fkey" FOREIGN KEY ("payment_submission_id") REFERENCES "payment_submissions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_obligation_id_fkey" FOREIGN KEY ("payment_obligation_id") REFERENCES "payment_obligations"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_booking_cancellation_request_id_fkey" FOREIGN KEY ("booking_cancellation_request_id") REFERENCES "booking_cancellation_requests"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_departure_cancellation_resolution_id_fkey" FOREIGN KEY ("departure_cancellation_resolution_id") REFERENCES "departure_cancellation_resolutions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_decided_by_user_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_payouts" ADD CONSTRAINT "refund_payouts_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_payouts" ADD CONSTRAINT "refund_payouts_proof_media_asset_id_fkey" FOREIGN KEY ("proof_media_asset_id") REFERENCES "media_assets"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_payouts" ADD CONSTRAINT "refund_payouts_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_payout_attempts" ADD CONSTRAINT "refund_payout_attempts_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_payout_attempts" ADD CONSTRAINT "refund_payout_attempts_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "refund_payouts"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_payout_attempts" ADD CONSTRAINT "refund_payout_attempts_initiated_by_user_id_fkey" FOREIGN KEY ("initiated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "refund_policy_rules" ADD CONSTRAINT "refund_policy_rules_refund_policy_id_fkey" FOREIGN KEY ("refund_policy_id") REFERENCES "refund_policies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_expense_category_id_fkey" FOREIGN KEY ("expense_category_id") REFERENCES "expense_categories"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_attachment_media_asset_id_fkey" FOREIGN KEY ("attachment_media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "finance_adjustments" ADD CONSTRAINT "finance_adjustments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_payment_transaction_id_fkey" FOREIGN KEY ("payment_transaction_id") REFERENCES "payment_transactions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reconciliation_records" ADD CONSTRAINT "reconciliation_records_reconciled_by_user_id_fkey" FOREIGN KEY ("reconciled_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_history_records" ADD CONSTRAINT "departure_history_records_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_history_records" ADD CONSTRAINT "departure_history_records_trip_execution_id_fkey" FOREIGN KEY ("trip_execution_id") REFERENCES "trip_executions"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_history_records" ADD CONSTRAINT "departure_history_records_captured_by_user_id_fkey" FOREIGN KEY ("captured_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_history_participants" ADD CONSTRAINT "departure_history_participants_departure_history_record_id_fkey" FOREIGN KEY ("departure_history_record_id") REFERENCES "departure_history_records"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "departure_history_participants" ADD CONSTRAINT "departure_history_participants_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "booking_participants"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "data_retention_policies" ADD CONSTRAINT "data_retention_policies_approved_by_user_id_fkey" FOREIGN KEY ("approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "restricted_evidence_records" ADD CONSTRAINT "restricted_evidence_records_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "booking_participants"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "restricted_evidence_records" ADD CONSTRAINT "restricted_evidence_records_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "restricted_evidence_records" ADD CONSTRAINT "restricted_evidence_records_retention_policy_id_fkey" FOREIGN KEY ("retention_policy_id") REFERENCES "data_retention_policies"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "restricted_evidence_records" ADD CONSTRAINT "restricted_evidence_records_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "legal_hold_cases" ADD CONSTRAINT "legal_hold_cases_opened_by_user_id_fkey" FOREIGN KEY ("opened_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "legal_hold_cases" ADD CONSTRAINT "legal_hold_cases_closed_by_user_id_fkey" FOREIGN KEY ("closed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "legal_hold_subjects" ADD CONSTRAINT "legal_hold_subjects_legal_hold_case_id_fkey" FOREIGN KEY ("legal_hold_case_id") REFERENCES "legal_hold_cases"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trip_executions" ADD CONSTRAINT "trip_executions_departure_id_fkey" FOREIGN KEY ("departure_id") REFERENCES "departures"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklist_items" ADD CONSTRAINT "checklist_items_operational_checklist_id_fkey" FOREIGN KEY ("operational_checklist_id") REFERENCES "operational_checklists"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklist_records" ADD CONSTRAINT "checklist_records_trip_execution_id_fkey" FOREIGN KEY ("trip_execution_id") REFERENCES "trip_executions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklist_records" ADD CONSTRAINT "checklist_records_checklist_item_id_fkey" FOREIGN KEY ("checklist_item_id") REFERENCES "checklist_items"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklist_records" ADD CONSTRAINT "checklist_records_completed_by_user_id_fkey" FOREIGN KEY ("completed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "crew_assignments" ADD CONSTRAINT "crew_assignments_trip_execution_id_fkey" FOREIGN KEY ("trip_execution_id") REFERENCES "trip_executions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "crew_assignments" ADD CONSTRAINT "crew_assignments_crew_profile_id_fkey" FOREIGN KEY ("crew_profile_id") REFERENCES "crew_profiles"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "operational_notes" ADD CONSTRAINT "operational_notes_trip_execution_id_fkey" FOREIGN KEY ("trip_execution_id") REFERENCES "trip_executions"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "operational_notes" ADD CONSTRAINT "operational_notes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_outbox_message_id_fkey" FOREIGN KEY ("outbox_message_id") REFERENCES "outbox_messages"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "notification_delivery_attempts" ADD CONSTRAINT "notification_delivery_attempts_notification_delivery_id_fkey" FOREIGN KEY ("notification_delivery_id") REFERENCES "notification_deliveries"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

