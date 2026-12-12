-- M2A: hash-only public capability grants for Booking and PrivateTripRequest.
-- Raw 256-bit bearer tokens are generated in the API and never persisted.

CREATE TABLE public_booking_access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL,
  access_token_hash BYTEA NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT public_booking_access_grants_booking_id_key UNIQUE (booking_id),
  CONSTRAINT public_booking_access_grants_access_token_hash_key UNIQUE (access_token_hash),
  CONSTRAINT public_booking_access_grants_booking_fkey FOREIGN KEY (booking_id) REFERENCES bookings(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT public_booking_access_grants_token_hash_length_ck CHECK (octet_length(access_token_hash) = 32),
  CONSTRAINT public_booking_access_grants_expiry_ck CHECK (expires_at > created_at)
);

CREATE INDEX public_booking_access_grants_expiry_revocation_idx ON public_booking_access_grants (expires_at, revoked_at);

CREATE TABLE public_private_trip_request_access_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  private_trip_request_id UUID NOT NULL,
  access_token_hash BYTEA NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT public_private_trip_request_access_grants_access_token_hash_key UNIQUE (access_token_hash),
  CONSTRAINT public_private_trip_request_access_grants_request_fkey FOREIGN KEY (private_trip_request_id) REFERENCES private_trip_requests(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT public_private_trip_request_access_grants_token_hash_length_ck CHECK (octet_length(access_token_hash) = 32),
  CONSTRAINT public_private_trip_request_access_grants_expiry_ck CHECK (expires_at > created_at),
  CONSTRAINT public_private_trip_request_access_grants_maximum_lifetime_ck CHECK (expires_at <= created_at + INTERVAL '180 days')
);

CREATE UNIQUE INDEX public_private_trip_request_access_grants_one_active_per_request_uq ON public_private_trip_request_access_grants (private_trip_request_id) WHERE revoked_at IS NULL;
CREATE INDEX public_private_trip_request_access_grants_expiry_revocation_idx ON public_private_trip_request_access_grants (expires_at, revoked_at);

CREATE OR REPLACE FUNCTION enforce_private_trip_request_access_grant_open()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.revoked_at IS NULL AND EXISTS (SELECT 1 FROM private_trip_requests r WHERE r.id = NEW.private_trip_request_id AND r.status IN ('CLOSED', 'CONVERTED')) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Closed or converted PrivateTripRequest cannot receive a public access grant';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER public_private_trip_request_access_grants_open_guard
BEFORE INSERT OR UPDATE OF revoked_at, expires_at ON public_private_trip_request_access_grants
FOR EACH ROW EXECUTE FUNCTION enforce_private_trip_request_access_grant_open();

CREATE OR REPLACE FUNCTION revoke_private_trip_request_access_grants_on_terminal_status()
RETURNS trigger LANGUAGE plpgsql AS $function$
BEGIN
  IF NEW.status IN ('CLOSED', 'CONVERTED') AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public_private_trip_request_access_grants SET revoked_at = COALESCE(revoked_at, NOW()), updated_at = NOW() WHERE private_trip_request_id = NEW.id AND revoked_at IS NULL;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER private_trip_requests_revoke_public_access_grant
AFTER UPDATE OF status ON private_trip_requests
FOR EACH ROW EXECUTE FUNCTION revoke_private_trip_request_access_grants_on_terminal_status();
