-- M1C: remove the invalid Booking/Departure composite FK from CapacityAllocation.
-- Independent Booking and Departure FKs remain; RELEASED allocations may retain
-- their historical Departure after a Booking is rescheduled.

DO $m1c_preflight$
DECLARE
  target_constraint_oid OID;
  supporting_index_oid OID;
  unexpected_dependents BIGINT;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM capacity_allocations ca
    JOIN bookings b ON b.id = ca.booking_id
    WHERE ca.status = 'ACTIVE'
      AND ca.departure_id IS DISTINCT FROM b.departure_id
  ) THEN
    RAISE EXCEPTION 'M1C preflight: an ACTIVE CapacityAllocation does not match its Booking current Departure';
  END IF;

  SELECT oid INTO target_constraint_oid
  FROM pg_constraint
  WHERE conrelid = 'public.capacity_allocations'::regclass
    AND conname = 'capacity_allocations_booking_departure_fkey'
    AND contype = 'f';

  IF target_constraint_oid IS NULL THEN
    RAISE EXCEPTION 'M1C preflight: expected composite CapacityAllocation FK is missing';
  END IF;

  SELECT indexrelid INTO supporting_index_oid
  FROM pg_index
  WHERE indrelid = 'public.bookings'::regclass
    AND indexrelid = to_regclass('public.bookings_id_departure_id_key')
    AND indisunique;

  IF supporting_index_oid IS NULL THEN
    RAISE EXCEPTION 'M1C preflight: expected supporting Booking unique index is missing';
  END IF;

  SELECT count(*) INTO unexpected_dependents
  FROM pg_constraint
  WHERE conindid = supporting_index_oid
    AND oid <> target_constraint_oid;

  IF unexpected_dependents <> 0 THEN
    RAISE EXCEPTION 'M1C preflight: % other constraints depend on bookings_id_departure_id_key', unexpected_dependents;
  END IF;
END;
$m1c_preflight$;

ALTER TABLE capacity_allocations
  DROP CONSTRAINT capacity_allocations_booking_departure_fkey;

DROP INDEX bookings_id_departure_id_key;
