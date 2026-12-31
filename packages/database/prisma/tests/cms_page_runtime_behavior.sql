BEGIN;

DO $$
DECLARE
  page_id UUID := gen_random_uuid();
  first_revision_id UUID := gen_random_uuid();
BEGIN
  INSERT INTO pages (id,slug,template_key,status)
  VALUES (page_id,'cms-page-runtime-sql-test','TEAM_DIRECTORY','DRAFT');

  BEGIN
    INSERT INTO pages (id,slug,template_key,status)
    VALUES (gen_random_uuid(),'CMS-PAGE-RUNTIME-SQL-TEST','TEAM_DIRECTORY','DRAFT');
    RAISE EXCEPTION 'Expected case-insensitive Page slug uniqueness';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  INSERT INTO page_revisions (id,page_id,revision_number,content_snapshot,publication_state)
  VALUES (first_revision_id,page_id,1,'{"schemaVersion":1,"templateVersion":1,"content":{"title":"Test"},"mediaSlots":{}}'::jsonb,'DRAFT');

  BEGIN
    INSERT INTO page_revisions (id,page_id,revision_number,content_snapshot,publication_state)
    VALUES (gen_random_uuid(),page_id,2,'{"schemaVersion":1,"templateVersion":1,"content":{"title":"Test 2"},"mediaSlots":{}}'::jsonb,'DRAFT');
    RAISE EXCEPTION 'Expected one active draft per Page';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  INSERT INTO slug_redirects (entity_type,old_slug,target_path)
  VALUES ('PAGE','cms-page-old-test','/public/pages/cms-page-runtime-sql-test');

  BEGIN
    INSERT INTO slug_redirects (entity_type,old_slug,target_path)
    VALUES ('PAGE','CMS-PAGE-OLD-TEST','/public/pages/another-page');
    RAISE EXCEPTION 'Expected case-insensitive Page redirect uniqueness';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
END $$;

ROLLBACK;
