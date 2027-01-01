import {test} from 'node:test';import assert from 'node:assert/strict';
import {prepareRoleRestore} from './role-bootstrap.mjs';
test('preserves bootstrap role attributes and original grantors',()=>{
 const statements='CREATE ROLE supabase_admin;\nALTER ROLE supabase_admin WITH SUPERUSER;\nGRANT pg_monitor TO fixture_role GRANTED BY supabase_admin;';
 assert.equal(prepareRoleRestore(statements),'ALTER ROLE supabase_admin WITH SUPERUSER;\nGRANT pg_monitor TO fixture_role GRANTED BY supabase_admin;');
});
test('refuses missing, duplicate or ambiguous bootstrap definitions',()=>{
 for(const statements of ['', 'CREATE ROLE other;', 'CREATE ROLE supabase_admin;\nCREATE ROLE supabase_admin;'])
  assert.throws(()=>prepareRoleRestore(statements),/^Error: RESTORE_BOOTSTRAP_DEFINITION_UNEXPECTED$/);
});
