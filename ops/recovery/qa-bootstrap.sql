-- Only for existing QA rqsyakggwmpkqzzogvll. NOT a production migration.
CREATE SCHEMA glohaus_recovery;
REVOKE ALL ON SCHEMA glohaus_recovery FROM PUBLIC,anon,authenticated,beauty_app;
CREATE TABLE glohaus_recovery.custody(
 singleton boolean PRIMARY KEY CHECK(singleton),secret_id uuid NOT NULL,
 public_key text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint ~ '^[A-F0-9]{40}$'),
 independent_custody_verified boolean NOT NULL DEFAULT false
);
CREATE TABLE glohaus_recovery.parts(
 job text NOT NULL CHECK(job ~ '^[1-9][0-9]{0,19}-[1-9][0-9]{0,2}$'),
 part smallint NOT NULL CHECK(part BETWEEN 0 AND 9),PRIMARY KEY(job,part)
);
ALTER TABLE glohaus_recovery.custody ENABLE ROW LEVEL SECURITY;
ALTER TABLE glohaus_recovery.custody FORCE ROW LEVEL SECURITY;
ALTER TABLE glohaus_recovery.parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE glohaus_recovery.parts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA glohaus_recovery FROM PUBLIC,anon,authenticated,beauty_app,service_role;
-- Fixed-scope server-only RPC. Definer access is needed to the single Vault
-- secret; no application role gets Vault/table access or arbitrary SQL.
CREATE FUNCTION public.glohaus_recovery_control(operation text,request jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE state glohaus_recovery.custody;key_id uuid;job_key text;part_number integer;
BEGIN
 IF (coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb->>'role') IS DISTINCT FROM 'service_role'
 THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501';END IF;
 job_key:=request->>'job';
 IF job_key IS NULL OR job_key !~ '^[1-9][0-9]{0,19}-[1-9][0-9]{0,2}$' THEN RAISE EXCEPTION 'INVALID_JOB';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('glohaus-private-recovery',0));
 SELECT * INTO state FROM glohaus_recovery.custody WHERE singleton;
 IF operation='key-install' THEN
  IF state.secret_id IS NOT NULL THEN RAISE EXCEPTION 'KEY_ALREADY_INSTALLED';END IF;
  IF coalesce(request->>'fingerprint','') !~ '^[A-F0-9]{40}$'
   OR length(coalesce(request->>'privateKey','')) NOT BETWEEN 40 AND 16000
   OR left(request->>'privateKey',37)<>'-----BEGIN PGP PRIVATE KEY BLOCK-----'
   OR length(coalesce(request->>'publicKey','')) NOT BETWEEN 39 AND 12000
   OR left(request->>'publicKey',36)<>'-----BEGIN PGP PUBLIC KEY BLOCK-----'
  THEN RAISE EXCEPTION 'INVALID_KEY';END IF;
  SELECT vault.create_secret(request->>'privateKey','glohaus-hosted-recovery-v1','Dedicated key; independent custody required before capture') INTO key_id;
  INSERT INTO glohaus_recovery.custody(singleton,secret_id,public_key,fingerprint)
   VALUES(true,key_id,request->>'publicKey',request->>'fingerprint');
  RETURN jsonb_build_object('installed',true,'fingerprint',request->>'fingerprint');
 END IF;
 IF operation='status' THEN RETURN jsonb_build_object('key_installed',state.secret_id IS NOT NULL,
  'independent_custody_verified',coalesce(state.independent_custody_verified,false),
  'reserved_parts',(SELECT count(*) FROM glohaus_recovery.parts),'maximum_parts',30,'part_bytes',26214400);END IF;
 IF state.secret_id IS NULL THEN RAISE EXCEPTION 'KEY_NOT_INSTALLED';END IF;
 IF operation='key-info' THEN RETURN jsonb_build_object('publicKey',state.public_key,'fingerprint',state.fingerprint);END IF;
 IF NOT state.independent_custody_verified THEN RAISE EXCEPTION 'INDEPENDENT_CUSTODY_NOT_VERIFIED';END IF;
 IF operation='key-read' THEN RETURN (SELECT jsonb_build_object('privateKey',decrypted_secret,'fingerprint',state.fingerprint)
  FROM vault.decrypted_secrets WHERE id=state.secret_id);END IF;
 IF operation IN('upload','download') THEN
  IF coalesce(request->>'part','') !~ '^[0-9]$' THEN RAISE EXCEPTION 'INVALID_PART';END IF;
  part_number:=(request->>'part')::integer;
  IF operation='upload' AND NOT EXISTS(SELECT FROM glohaus_recovery.parts p WHERE p.job=job_key AND p.part=part_number) THEN
   -- Reserve the full bucket-enforced maximum even for failed/unfinished jobs.
   IF (SELECT count(*) FROM glohaus_recovery.parts)>=30 THEN RAISE EXCEPTION 'QUOTA_LIMIT';END IF;
   INSERT INTO glohaus_recovery.parts(job,part) VALUES(job_key,part_number);
  END IF;
  IF NOT EXISTS(SELECT FROM glohaus_recovery.parts p WHERE p.job=job_key AND p.part=part_number) THEN RAISE EXCEPTION 'PART_NOT_RESERVED';END IF;
  RETURN jsonb_build_object('allowed',true);
 END IF;
 RAISE EXCEPTION 'INVALID_OPERATION';
END $$;
REVOKE ALL ON FUNCTION public.glohaus_recovery_control(text,jsonb) FROM PUBLIC,anon,authenticated,beauty_app;
GRANT EXECUTE ON FUNCTION public.glohaus_recovery_control(text,jsonb) TO service_role;
