-- No automatic expiry for lower-risk platform approval. Existing supplied
-- expirations and all higher-risk category restrictions remain effective.
ALTER TABLE beauty.academy_instructors DROP CONSTRAINT academy_instructors_check;
DO $$ DECLARE old text; updated text; item record; BEGIN
 FOR item IN SELECT * FROM (VALUES
 ('academy_manage_base(jsonb,boolean,boolean)', '(p->>''verified_until'')::timestamptz>now()', '((p->>''verified_until'') IS NULL OR (p->>''verified_until'')::timestamptz>now())'),
 ('academy_manage_operations_base(jsonb,boolean,boolean)', 'verified_until>c.ends_at', '(verified_until IS NULL OR verified_until>c.ends_at)'),
 ('academy_unreviewed_catalogue(boolean)', 'i.verified_until>c.ends_at', '(i.verified_until IS NULL OR i.verified_until>c.ends_at)'),
 ('academy_overview(boolean,boolean,boolean)', 'i.verified_until>(course->>''ends_at'')::timestamptz', '(i.verified_until IS NULL OR i.verified_until>(course->>''ends_at'')::timestamptz)'),
 ('academy_publish_own_course(uuid,integer,boolean)', 'i.verified_until>c.ends_at', '(i.verified_until IS NULL OR i.verified_until>c.ends_at)')
 ) AS patches(signature,before_text,after_text) LOOP
  SELECT pg_get_functiondef(('beauty.'||item.signature)::regprocedure) INTO old;
  updated:=replace(old,item.before_text,item.after_text);
  IF old=updated THEN RAISE EXCEPTION 'OPTIONAL_PLATFORM_EXPIRY_PATCH_MISMATCH: %',item.signature;END IF;
  EXECUTE updated;
 END LOOP;
END $$;
