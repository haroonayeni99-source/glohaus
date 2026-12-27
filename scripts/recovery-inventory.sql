-- Optional recovery comparison, NOT a backup, restore, authorisation or migration.
-- Run privately on a consistent source snapshot and an isolated pre-upgrade restore.
-- One read-only statement; no row values, role credentials, paths or grant bodies leave the DB.
WITH objects AS (
  SELECT c.oid,c.relname,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity
  FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='beauty' AND c.relkind IN ('r','p')
), inventory AS (
  SELECT 'tables' AS section,
    jsonb_build_array(o.relname,pg_get_userbyid(o.relowner),o.relrowsecurity,o.relforcerowsecurity,
      (SELECT jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),
       a.attnotnull,a.attidentity,a.attgenerated,pg_get_expr(d.adbin,d.adrelid)) ORDER BY a.attnum)
       FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
       WHERE a.attrelid=o.oid AND a.attnum>0 AND NOT a.attisdropped)) AS item FROM objects o
  UNION ALL
  SELECT 'constraints',jsonb_build_array(o.relname,c.conname,c.convalidated,pg_get_constraintdef(c.oid))
    FROM objects o JOIN pg_constraint c ON c.conrelid=o.oid
  UNION ALL
  SELECT 'policies',jsonb_build_array(tablename,policyname,permissive,roles,cmd,qual,with_check)
    FROM pg_policies WHERE schemaname='beauty'
  UNION ALL
  SELECT 'relation_grants',jsonb_build_array(o.relname,pg_get_userbyid(g.grantor),
       CASE WHEN g.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(g.grantee) END,g.privilege_type,g.is_grantable)
    FROM objects o CROSS JOIN LATERAL aclexplode(coalesce(o.relacl,acldefault('r',o.relowner))) g
  UNION ALL
  SELECT 'routines',jsonb_build_array(p.proname,pg_get_function_identity_arguments(p.oid),
       pg_get_userbyid(p.proowner),p.prosecdef,p.proacl,pg_get_functiondef(p.oid))
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='beauty' AND p.prokind IN ('f','p')
  UNION ALL
  SELECT 'memberships',jsonb_build_array(granted.rolname,member_role.rolname,m.admin_option)
    FROM pg_auth_members m JOIN pg_roles granted ON granted.oid=m.roleid
    JOIN pg_roles member_role ON member_role.oid=m.member
    WHERE granted.rolname ~ '^(beauty_|glohaus_)' OR member_role.rolname ~ '^(beauty_|glohaus_)'
  UNION ALL
  SELECT 'extensions',jsonb_build_array(extname,extversion) FROM pg_extension
)
SELECT section,count(*) AS objects,
       encode(sha256(convert_to(string_agg(item::text,E'\n' ORDER BY item::text COLLATE "C"),'UTF8')),'hex') AS fingerprint
FROM inventory GROUP BY section
UNION ALL SELECT 'app_users',count(*),null FROM beauty.users
UNION ALL SELECT 'app_roles',count(*),null FROM beauty.user_roles
UNION ALL SELECT 'auth_users',count(*),null FROM auth.users
UNION ALL SELECT 'support_intake',count(*),null FROM beauty.support_requests
UNION ALL SELECT 'course_schema_tables',count(*),null FROM objects WHERE relname ~ '^academy_'
ORDER BY 1;
