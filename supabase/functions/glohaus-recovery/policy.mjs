export const AUDIENCE = 'glohaus-private-recovery-v1';
export const REPOSITORY = 'haroonayeni99-source/glohaus';
export const WORKFLOW = REPOSITORY+'/.github/workflows/hosted-recovery-backup.yml@refs/heads/main';
// Call only after signature/issuer/audience/time verification.
export function principal(claims) {
 const expected={repository:REPOSITORY,repository_id:'1378925522',repository_owner_id:'328868478',
 repository_owner:'haroonayeni99-source',ref:'refs/heads/main',environment:'production-recovery',
 workflow_ref:WORKFLOW,runner_environment:'github-hosted'};
 if(!claims || Object.entries(expected).some(([k,v])=>claims[k]!==v) ||
 !['workflow_dispatch','schedule'].includes(claims.event_name) ||
 (claims.job_workflow_ref!==undefined && (claims.job_workflow_ref!==WORKFLOW ||
 typeof claims.job_workflow_sha!=='string' || !/^[a-f0-9]{40}$/.test(claims.job_workflow_sha) ||
 claims.job_workflow_sha!==claims.workflow_sha)) ||
 typeof claims.run_id!=='string' || typeof claims.run_attempt!=='string' ||
 !/^[1-9][0-9]{0,19}$/.test(claims.run_id) || !/^[1-9][0-9]{0,2}$/.test(claims.run_attempt))
 throw new Error('RECOVERY_PRINCIPAL_DENIED');
 return {job:claims.run_id+'-'+claims.run_attempt,event:claims.event_name};
}
export const PART_BYTES=25*1024*1024;
export function request(value,actor){
 if(!value || typeof value!=='object' || Array.isArray(value))throw new Error('INVALID_REQUEST');
 const {action}=value;
 if(['key-info','key-read','status'].includes(action))return {action,job:actor.job};
 if(action==='key-install'){
  if(actor.event!=='workflow_dispatch' || !/^[A-F0-9]{40}$/.test(value.fingerprint??'') ||
  typeof value.privateKey!=='string' || value.privateKey.length>16000 ||
  !value.privateKey.startsWith('-----BEGIN PGP PRIVATE KEY BLOCK-----') ||
  typeof value.publicKey!=='string' || value.publicKey.length>12000 ||
  !value.publicKey.startsWith('-----BEGIN PGP PUBLIC KEY BLOCK-----'))throw new Error('INVALID_REQUEST');
  return {action,job:actor.job,privateKey:value.privateKey,publicKey:value.publicKey,fingerprint:value.fingerprint};
 }
 if(['upload','download'].includes(action)){
  if(!Number.isSafeInteger(value.part)||value.part<0||value.part>=10)throw new Error('INVALID_REQUEST');
  return {action,job:actor.job,path:actor.job+'/part-'+String(value.part).padStart(2,'0')+'.gpg',part:value.part};
 }
 throw new Error('INVALID_REQUEST');
}
export function verifier(jwtVerify,keys){
 return async(header)=>{
  if(typeof header!=='string'||!header.startsWith('Bearer ')||header.length>16384)throw new Error('IDENTITY_DENIED');
  const {payload}=await jwtVerify(header.slice(7),keys,{
   issuer:'https://token.actions.githubusercontent.com',audience:AUDIENCE,algorithms:['RS256'],
   maxTokenAge:'5m',clockTolerance:5,requiredClaims:['exp','iat','nbf','repository_id','repository_owner_id']});
  return principal(payload);
 };
}
