import {identifier} from './snapshot.mjs';

// Sequences are not MVCC snapshots. Preserve the final observed high-water mark
// while requiring an unchanged definition and a bounded, forward-only capture.
const definition=sequence=>Object.fromEntries(Object.entries(sequence).filter(([key])=>!['last_value','is_called'].includes(key)));
const state=sequence=>{
 if(!/^-?\d+$/.test(sequence.last_value??'')||typeof sequence.is_called!=='boolean'||
    !/^\d+$/.test(sequence.seqincrement??'')||BigInt(sequence.seqincrement)<=0n||sequence.seqcycle!==false)
  throw new Error('SEQUENCE_STATE_UNSUPPORTED');
 const value=BigInt(sequence.last_value);
 if(value<BigInt(sequence.seqmin)||value>BigInt(sequence.seqmax))throw new Error('SEQUENCE_STATE_UNSUPPORTED');
 return value;
};
export function assertSequenceWindow(before,captured,after){
 if(before.length!==captured.length||before.length!==after.length)throw new Error('SEQUENCE_DEFINITION_CHANGED');
 for(let index=0;index<before.length;index++){
  const first=before[index],middle=captured[index],last=after[index];
  if(JSON.stringify(definition(first))!==JSON.stringify(definition(middle))||
     JSON.stringify(definition(first))!==JSON.stringify(definition(last))){
   const error=new Error('SEQUENCE_DEFINITION_CHANGED');
   error.category=first.owner!==middle.owner||first.owner!==last.owner?'SEQUENCE_OWNER':first.acl!==middle.acl||first.acl!==last.acl?'SEQUENCE_ACL':'SEQUENCE_DEFINITION';
   throw error;
  }
  const low=state(first),actual=state(middle),high=state(last),increment=BigInt(first.seqincrement);
  if(high<low||(first.is_called&&!last.is_called)||(high>low&&!last.is_called)||(high-low)%increment!==0n)
   throw new Error('SEQUENCE_STATE_REGRESSED');
  if(actual<low||actual>high||(actual-low)%increment!==0n||
     (first.is_called&&!middle.is_called)||(actual>low&&!middle.is_called)||(middle.is_called&&!last.is_called))
   throw new Error('SEQUENCE_CAPTURE_OUTSIDE_WINDOW');
 }
}
export function sequenceHighWaterSql(sequences){
 return sequences.map(sequence=>{
  const value=state(sequence),name=`${identifier(sequence.schema)}.${identifier(sequence.name)}`;
  return `select pg_catalog.setval('${name.replaceAll("'","''")}'::regclass,${value},${sequence.is_called});`;
 }).join('\n');
}
