export const RESTORE_BOOTSTRAP_ROLE='supabase_admin';
// pg_dumpall includes CREATE for the source bootstrap role. The isolated
// cluster already owns that exact bootstrap identity (OID10). Retain every
// ALTER and GRANTED BY statement; never substitute grantors or skip an error.
export function prepareRoleRestore(sql){
 const lines=sql.split(/\r?\n/),creation=`CREATE ROLE ${RESTORE_BOOTSTRAP_ROLE};`;
 if(lines.filter(line=>line===creation).length!==1)throw new Error('RESTORE_BOOTSTRAP_DEFINITION_UNEXPECTED');
 return lines.filter(line=>line!==creation).join('\n');
}
