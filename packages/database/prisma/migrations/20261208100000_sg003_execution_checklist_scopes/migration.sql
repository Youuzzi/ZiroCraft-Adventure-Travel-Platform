-- SG-003 V1 scope closure: PRE_TRIP checklist templates are not part of the approved operating model.
-- Fail closed if an environment contains legacy or unknown scopes; never silently delete/reclassify templates.

DO $sg003_scope_preflight$
DECLARE
  v_invalid_scopes text[];
BEGIN
  SELECT array_agg(DISTINCT scope ORDER BY scope)
    INTO v_invalid_scopes
  FROM operational_checklists
  WHERE scope NOT IN ('ON_TRIP', 'POST_TRIP');

  IF v_invalid_scopes IS NOT NULL THEN
    RAISE EXCEPTION
      'SG-003 scope migration blocked: operational_checklists contains unsupported scopes: %',
      v_invalid_scopes;
  END IF;
END;
$sg003_scope_preflight$;

ALTER TABLE operational_checklists
  ADD CONSTRAINT operational_checklists_scope_v1_ck
  CHECK (scope IN ('ON_TRIP', 'POST_TRIP')) NOT VALID;

ALTER TABLE operational_checklists
  VALIDATE CONSTRAINT operational_checklists_scope_v1_ck;
