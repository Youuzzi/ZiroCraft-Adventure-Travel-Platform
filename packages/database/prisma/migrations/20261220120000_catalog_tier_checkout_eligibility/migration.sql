-- Catalog pricing/eligibility and direct Private Trip catalog checkout.
-- Forward-only, additive. Existing NULL Meeting Point amounts are not interpreted as zero.
DO $preflight$
BEGIN
  IF EXISTS (SELECT 1 FROM package_meeting_point_prices WHERE amount IS NULL) THEN
    RAISE EXCEPTION 'Catalog tier preflight: package_meeting_point_prices contains NULL amounts; classify and resolve them explicitly before enforcing a required fee';
  END IF;
  IF EXISTS (
    SELECT 1 FROM bookings
    WHERE checkout_intake_version = 1
      AND private_trip_offer_id IS NULL
      AND price_package_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Catalog tier preflight: a V1 non-Offer Booking has no selected PricePackage';
  END IF;
END;
$preflight$;

-- A PricePackage remains the stable A/B/C identity. Each tier is a per-participant
-- price range; legacy package summary fields are maintained from the tier rows.
CREATE TABLE price_package_tiers (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  price_package_id UUID NOT NULL,
  min_participants INTEGER NOT NULL,
  max_participants INTEGER,
  base_amount DECIMAL(14,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT price_package_tiers_pkey PRIMARY KEY (id),
  CONSTRAINT price_package_tiers_min_participants_ck CHECK (min_participants > 0),
  CONSTRAINT price_package_tiers_max_participants_ck CHECK (max_participants IS NULL OR max_participants >= min_participants),
  CONSTRAINT price_package_tiers_base_amount_ck CHECK (base_amount >= 0),
  CONSTRAINT price_package_tiers_price_package_id_currency_fkey
    FOREIGN KEY (price_package_id, currency)
    REFERENCES price_packages (id, currency)
    ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE UNIQUE INDEX price_package_tiers_price_package_id_min_participants_key
  ON price_package_tiers (price_package_id, min_participants);
CREATE UNIQUE INDEX price_package_tiers_id_price_package_id_currency_key
  ON price_package_tiers (id, price_package_id, currency);
CREATE INDEX price_package_tiers_price_package_id_max_participants_idx
  ON price_package_tiers (price_package_id, max_participants);

INSERT INTO price_package_tiers (
  price_package_id, min_participants, max_participants, base_amount, currency, created_at, updated_at
)
SELECT id, min_participants, max_participants, base_amount, currency, created_at, updated_at
FROM price_packages;

-- A package must always retain at least one tier. Ranges are inclusive and may
-- have gaps, but may never overlap; the parent row lock serializes concurrent edits.
CREATE OR REPLACE FUNCTION guard_price_package_tier_overlap()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  PERFORM id FROM price_packages WHERE id = NEW.price_package_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'PricePackage tier references an unknown package';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.price_package_id IS DISTINCT FROM NEW.price_package_id THEN
    RAISE EXCEPTION 'PricePackageTier cannot be moved between packages';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM price_package_tiers t
    WHERE t.price_package_id = NEW.price_package_id
      AND t.id IS DISTINCT FROM NEW.id
      AND (t.max_participants IS NULL OR NEW.min_participants <= t.max_participants)
      AND (NEW.max_participants IS NULL OR t.min_participants <= NEW.max_participants)
  ) THEN
    RAISE EXCEPTION 'PricePackage participant tiers cannot overlap';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER price_package_tiers_overlap_guard
  BEFORE INSERT OR UPDATE ON price_package_tiers
  FOR EACH ROW EXECUTE FUNCTION guard_price_package_tier_overlap();

CREATE OR REPLACE FUNCTION prevent_deleting_last_price_package_tier()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  tier_count BIGINT;
BEGIN
  PERFORM id FROM price_packages WHERE id = OLD.price_package_id FOR UPDATE;
  SELECT count(*) INTO tier_count
  FROM price_package_tiers
  WHERE price_package_id = OLD.price_package_id;
  IF tier_count <= 1 THEN
    RAISE EXCEPTION 'A PricePackage must retain at least one participant tier';
  END IF;
  RETURN OLD;
END;
$function$;

CREATE TRIGGER price_package_tiers_last_row_guard
  BEFORE DELETE ON price_package_tiers
  FOR EACH ROW EXECUTE FUNCTION prevent_deleting_last_price_package_tier();

CREATE OR REPLACE FUNCTION sync_price_package_tier_summary()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  target_package_id UUID;
  tier_min INTEGER;
  tier_max INTEGER;
  starting_amount DECIMAL(14,2);
  tier_count BIGINT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_package_id := OLD.price_package_id;
  ELSE
    target_package_id := NEW.price_package_id;
  END IF;

  SELECT
    count(*),
    min(min_participants),
    CASE WHEN bool_or(max_participants IS NULL) THEN NULL ELSE max(max_participants) END,
    (SELECT base_amount FROM price_package_tiers
     WHERE price_package_id = target_package_id
     ORDER BY min_participants, id LIMIT 1)
  INTO tier_count, tier_min, tier_max, starting_amount
  FROM price_package_tiers
  WHERE price_package_id = target_package_id;

  IF tier_count = 0 THEN
    RAISE EXCEPTION 'A PricePackage must retain at least one participant tier';
  END IF;

  UPDATE price_packages
  SET min_participants = tier_min,
      max_participants = tier_max,
      base_amount = starting_amount,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = target_package_id;

  RETURN NULL;
END;
$function$;

CREATE TRIGGER price_package_tiers_sync_package_summary
  AFTER INSERT OR UPDATE OR DELETE ON price_package_tiers
  FOR EACH ROW EXECUTE FUNCTION sync_price_package_tier_summary();

CREATE OR REPLACE FUNCTION create_default_price_package_tier()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  INSERT INTO price_package_tiers (
    price_package_id, min_participants, max_participants, base_amount, currency
  ) VALUES (
    NEW.id, NEW.min_participants, NEW.max_participants, NEW.base_amount, NEW.currency
  );
  RETURN NEW;
END;
$function$;

CREATE TRIGGER price_packages_create_default_tier
  AFTER INSERT ON price_packages
  FOR EACH ROW EXECUTE FUNCTION create_default_price_package_tier();

CREATE OR REPLACE FUNCTION protect_derived_price_package_summary()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF pg_trigger_depth() = 1
     AND ROW(OLD.min_participants, OLD.max_participants, OLD.base_amount)
         IS DISTINCT FROM
         ROW(NEW.min_participants, NEW.max_participants, NEW.base_amount)
     AND EXISTS (SELECT 1 FROM price_package_tiers WHERE price_package_id = OLD.id) THEN
    RAISE EXCEPTION 'PricePackage min/max participant range and starting price are derived from PricePackageTier';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER price_packages_derived_tier_summary_guard
  BEFORE UPDATE OF min_participants, max_participants, base_amount ON price_packages
  FOR EACH ROW EXECUTE FUNCTION protect_derived_price_package_summary();

-- Existing V1 package-based Bookings are bound to the backfilled tier. Offer-backed
-- historical Private Trip Bookings remain intact and are not rewritten.
ALTER TABLE bookings
  ADD COLUMN price_package_tier_id UUID;

UPDATE bookings b
SET price_package_tier_id = t.id
FROM price_package_tiers t
WHERE b.checkout_intake_version = 1
  AND b.private_trip_offer_id IS NULL
  AND b.price_package_id = t.price_package_id
  AND b.participant_count >= t.min_participants
  AND (t.max_participants IS NULL OR b.participant_count <= t.max_participants);

DO $booking_tier_preflight$
BEGIN
  IF EXISTS (
    SELECT 1 FROM bookings
    WHERE checkout_intake_version = 1
      AND private_trip_offer_id IS NULL
      AND (price_package_id IS NULL OR price_package_tier_id IS NULL)
  ) THEN
    RAISE EXCEPTION 'Catalog tier preflight: a V1 package-based Booking has no participant tier matching its participant count';
  END IF;
END;
$booking_tier_preflight$;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_price_package_tier_id_fkey
    FOREIGN KEY (price_package_tier_id)
    REFERENCES price_package_tiers (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_price_package_tier_package_currency_fkey
    FOREIGN KEY (price_package_tier_id, price_package_id, currency)
    REFERENCES price_package_tiers (id, price_package_id, currency)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  ADD CONSTRAINT bookings_price_package_tier_source_ck
    CHECK (price_package_tier_id IS NULL OR price_package_id IS NOT NULL),
  ADD CONSTRAINT bookings_v1_price_package_tier_ck
    CHECK (
      checkout_intake_version <> 1
      OR
      (
        (private_trip_offer_id IS NOT NULL AND price_package_id IS NULL AND price_package_tier_id IS NULL)
        OR
        (private_trip_offer_id IS NULL AND price_package_id IS NOT NULL AND price_package_tier_id IS NOT NULL)
      )
    );

ALTER TABLE bookings
  DROP CONSTRAINT bookings_source_exclusive_ck,
  ADD CONSTRAINT bookings_source_exclusive_ck CHECK (
    (participation_type_snapshot = 'OPEN_TRIP'
      AND price_package_id IS NOT NULL AND private_trip_offer_id IS NULL)
    OR
    (participation_type_snapshot = 'PRIVATE_TRIP'
      AND (
        (price_package_id IS NULL AND price_package_tier_id IS NULL AND private_trip_offer_id IS NOT NULL)
        OR
        (checkout_intake_version = 1
          AND price_package_id IS NOT NULL
          AND price_package_tier_id IS NOT NULL
          AND private_trip_offer_id IS NULL)
      ))
  );

-- Meeting Point is required and its configured amount is explicit: zero is a
-- valid no-fee amount; NULL is not a price.
ALTER TABLE package_meeting_point_prices
  ALTER COLUMN amount SET NOT NULL;

-- A Departure may expose the same Meeting Point under more than one package.
DROP INDEX departure_meeting_points_departure_id_meeting_point_id_key;
CREATE UNIQUE INDEX departure_meeting_points_departure_id_meeting_point_id_price_package_id_key
  ON departure_meeting_points (departure_id, meeting_point_id, price_package_id);

-- Add-on eligibility is explicit per ProductAddOn + PricePackage + Departure.
-- No legacy product-level mapping is automatically expanded into eligible trips.
CREATE UNIQUE INDEX product_add_ons_id_travel_product_id_key
  ON product_add_ons (id, travel_product_id);

CREATE TABLE product_add_on_eligibilities (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  product_add_on_id UUID NOT NULL,
  travel_product_id UUID NOT NULL,
  price_package_id UUID NOT NULL,
  departure_id UUID NOT NULL,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT product_add_on_eligibilities_pkey PRIMARY KEY (id),
  CONSTRAINT product_add_on_eligibilities_product_add_on_id_fkey
    FOREIGN KEY (product_add_on_id) REFERENCES product_add_ons (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT product_add_on_eligibilities_price_package_id_fkey
    FOREIGN KEY (price_package_id) REFERENCES price_packages (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT product_add_on_eligibilities_departure_id_fkey
    FOREIGN KEY (departure_id) REFERENCES departures (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT product_add_on_eligibilities_product_add_on_product_fkey
    FOREIGN KEY (product_add_on_id, travel_product_id)
    REFERENCES product_add_ons (id, travel_product_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT product_add_on_eligibilities_package_product_fkey
    FOREIGN KEY (price_package_id, travel_product_id)
    REFERENCES price_packages (id, travel_product_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT product_add_on_eligibilities_departure_product_fkey
    FOREIGN KEY (departure_id, travel_product_id)
    REFERENCES departures (id, travel_product_id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT product_add_on_eligibilities_unique
    UNIQUE (product_add_on_id, price_package_id, departure_id)
);

CREATE INDEX product_add_on_eligibilities_departure_id_price_package_id_idx
  ON product_add_on_eligibilities (departure_id, price_package_id);
CREATE INDEX product_add_on_eligibilities_product_add_on_id_idx
  ON product_add_on_eligibilities (product_add_on_id);

-- Direct catalog Private Trip checkout uses its Departure; Offer acceptance remains
-- supported only for legacy records and is not the V1 catalog path.
ALTER TABLE public_checkout_contexts
  DROP CONSTRAINT public_checkout_contexts_kind_target_ck,
  ADD CONSTRAINT public_checkout_contexts_kind_target_ck CHECK (
    (checkout_kind = 'OPEN_TRIP_BOOKING' AND departure_id IS NOT NULL AND private_trip_offer_id IS NULL)
    OR
    (checkout_kind = 'PRIVATE_TRIP_BOOKING' AND departure_id IS NOT NULL AND private_trip_offer_id IS NULL)
    OR
    (checkout_kind = 'PRIVATE_TRIP_OFFER_ACCEPTANCE' AND departure_id IS NULL AND private_trip_offer_id IS NOT NULL)
  );

CREATE OR REPLACE FUNCTION enforce_public_checkout_context_completion()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  booking_departure_id UUID;
  booking_offer_id UUID;
  booking_package_id UUID;
  booking_package_tier_id UUID;
  booking_participation_type VARCHAR(24);
  booking_participant_count INTEGER;
  booking_intake_version SMALLINT;
  slot_count INTEGER;
  participant_count INTEGER;
BEGIN
  IF NEW.status <> 'COMPLETED' THEN
    RETURN NULL;
  END IF;

  SELECT departure_id, private_trip_offer_id, price_package_id, price_package_tier_id,
         participation_type_snapshot, participant_count, checkout_intake_version
    INTO booking_departure_id, booking_offer_id, booking_package_id, booking_package_tier_id,
         booking_participation_type, booking_participant_count, booking_intake_version
    FROM bookings WHERE id = NEW.booking_id;

  IF NOT FOUND OR booking_intake_version <> 1 OR booking_participant_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context must reference a matching V1 Booking';
  END IF;

  IF NEW.checkout_kind = 'OPEN_TRIP_BOOKING' THEN
    IF booking_departure_id IS DISTINCT FROM NEW.departure_id
       OR booking_offer_id IS NOT NULL
       OR booking_participation_type <> 'OPEN_TRIP'
       OR booking_package_id IS NULL
       OR booking_package_tier_id IS NULL THEN
      RAISE EXCEPTION 'Completed Open Trip checkout context target does not match Booking';
    END IF;
  ELSIF NEW.checkout_kind = 'PRIVATE_TRIP_BOOKING' THEN
    IF booking_departure_id IS DISTINCT FROM NEW.departure_id
       OR booking_offer_id IS NOT NULL
       OR booking_participation_type <> 'PRIVATE_TRIP'
       OR booking_package_id IS NULL
       OR booking_package_tier_id IS NULL THEN
      RAISE EXCEPTION 'Completed Private Trip catalog checkout context target does not match Booking';
    END IF;
  ELSIF NEW.checkout_kind = 'PRIVATE_TRIP_OFFER_ACCEPTANCE' THEN
    IF booking_offer_id IS DISTINCT FROM NEW.private_trip_offer_id
       OR booking_departure_id IS NOT NULL
       OR booking_participation_type <> 'PRIVATE_TRIP'
       OR booking_package_id IS NOT NULL
       OR booking_package_tier_id IS NOT NULL THEN
      RAISE EXCEPTION 'Completed legacy Private Trip Offer context target does not match Booking';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported public checkout context kind';
  END IF;

  SELECT count(*) INTO slot_count
  FROM checkout_participant_slots
  WHERE checkout_context_id = NEW.id;
  IF slot_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context requires exactly one slot per participant';
  END IF;

  SELECT count(*) INTO participant_count
  FROM booking_participants
  WHERE booking_id = NEW.booking_id
    AND intake_schema_version = 1;
  IF participant_count <> NEW.participant_count THEN
    RAISE EXCEPTION 'Completed checkout context requires exactly one V1 participant per slot';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM booking_participants bp
    LEFT JOIN checkout_participant_slots s
      ON s.id = bp.checkout_participant_slot_id
    WHERE bp.booking_id = NEW.booking_id
      AND (s.id IS NULL OR s.checkout_context_id IS DISTINCT FROM NEW.id)
  ) THEN
    RAISE EXCEPTION 'Every V1 participant must bind to a slot from the completed checkout context';
  END IF;

  RETURN NULL;
END;
$function$;
