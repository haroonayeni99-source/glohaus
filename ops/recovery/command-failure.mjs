// Only fixed categories leave the private child-process boundary.
export function commandFailure(result){
 const text=result.stderr?.toString()??'';
 if(result.error?.code==='ETIMEDOUT'||/statement timeout|canceling statement|timeout expired/i.test(text))return 'TIMEOUT';
 if(result.error?.code==='ENOBUFS')return 'OUTPUT_LIMIT';
 if(/permission denied|row-level security|must be owner|must be superuser/i.test(text))return 'PERMISSION';
 if(/invalid snapshot|snapshot.*does not exist|cannot import.*snapshot/i.test(text))return 'SNAPSHOT';
 if(/certificate|SSL error|SSL connection/i.test(text))return 'TLS';
 if(/password authentication|SASL authentication/i.test(text))return 'CREDENTIAL';
 if(/server version.*pg_dump|version mismatch/i.test(text))return 'VERSION';
 return 'UNCLASSIFIED';
}
