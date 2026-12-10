// A MsgCall stores strings in length-delimited Amino protobuf fields.
import {createHash} from "node:crypto";
import {rpc} from "./rpc.mjs";

function byteFields(bytes) {
  let offset=0;
  const result=new Map();
  function integer(){
    let value=0;
    for(let shift=0;shift<53 && offset<bytes.length;shift+=7){
      const byte=bytes[offset++];
      value+=(byte & 127)*2**shift;
      if(byte<128 && Number.isSafeInteger(value))return value;
    }
    throw Error("Invalid transaction integer.");
  }
  while(offset<bytes.length){
    const key=integer(), field=Math.floor(key/8);
    if(key%8===0){integer();continue;}
    if(!field || key%8!==2)throw Error("Unexpected transaction field.");
    const length=integer();
    if(length>bytes.length-offset)throw Error("Incomplete transaction.");
    if(!result.has(field))result.set(field,[]);
    result.get(field).push(bytes.subarray(offset,offset+length));
    offset+=length;
  }
  return result;
}
export function callsIn(bytes,strict=false,withIndex=false){
  const calls=[];
  for(const [index,message] of (byteFields(bytes).get(1) ?? []).entries()){
    const envelope=byteFields(message);
    if(envelope.get(1)?.[0].toString()!=="/vm.m_call"){
      if(strict)throw Error("Unexpected message in this transaction.");
      continue;
    }
    const call=byteFields(envelope.get(2)[0]);
    calls.push({...(withIndex?{messageIndex:index}:{}),caller:call.get(1)[0].toString(),send:call.get(2)?.[0].toString()??"",pkg_path:call.get(4)[0].toString(),
      func:call.get(5)[0].toString(),args:(call.get(6)??[]).map(arg=>arg.toString())});
  }
  return calls;
}

export function recoveryEvidence(result,hash){
  if(typeof result.tx!=="string" || result.tx.length>1400000)throw Error("Receipt bytes unavailable.");
  const bytes=Buffer.from(result.tx,"base64");
  if(createHash("sha256").update(bytes).digest("hex")!==hash.toLowerCase())throw Error("Receipt hash mismatch.");
  return {memo:byteFields(bytes).get(4)?.[0].toString()??"",calls:callsIn(bytes,true)};
}

// Empty blocks advance height but leave total_txs unchanged. Search for the
// first height containing the next transaction, including across long idle gaps.
export function localActivityReader(config,activityRows,read=rpc){
  const request=(method,args)=>read(config.rpc,method,args);
  let indexed={genesis:null,height:0,total:0,rows:[]};
  async function headerAt(height){
    const {block_metas}=await request("/blockchain",{minHeight:height,maxHeight:height});
    const meta=block_metas[0];
    if(meta?.header?.chain_id!==config.chain || Number(meta.header.height)!==height)throw Error("Unexpected local block.");
    const total=Number(meta.header.total_txs);
    if(!Number.isSafeInteger(total)||total<0)throw Error("Invalid transaction count.");
    return {total,hash:meta.block_id.hash,time:meta.header.time};
  }
  return async function load(){
    const status=await request("/status");
    const tip=Number(status.sync_info.latest_block_height);
    if(status.node_info.network!==config.chain || !Number.isSafeInteger(tip)||tip<1)throw Error("Unexpected local network.");
    const [genesis,head]=await Promise.all([headerAt(1),headerAt(tip)]);
    const previous=indexed.genesis===genesis.hash && indexed.height<=tip && indexed.total<=head.total
      ? indexed : {height:0,total:0,rows:[]};
    let cursor=previous.height,total=previous.total;
    const added=[];
    while(total<head.total){
      let low=cursor+1,high=tip;
      while(low<high){
        const mid=low+Math.floor((high-low)/2);
        if((await headerAt(mid)).total>total)high=mid;
        else low=mid+1;
      }
      const height=low;
      const [{block},{results}]=await Promise.all([request("/block",{height}),request("/block_results",{height})]);
      const txs=block.data.txs ?? [];
      if(block.header.chain_id!==config.chain || Number(block.header.height)!==height || !txs.length ||
        Number(block.header.total_txs)!==total+txs.length || txs.length!==results.deliver_tx?.length)throw Error("Incomplete local block.");
      for(const [index,raw] of txs.entries()){
        const receipt=results.deliver_tx[index].ResponseBase;
        if(receipt.Error)continue;
        const bytes=Buffer.from(raw,"base64"),hash=createHash("sha256").update(bytes).digest("hex");
        added.push(...activityRows(config.realms,{height,index,hash,time:block.header.time},receipt.Events??[],callsIn(bytes),config.accounts?.merchant));
      }
      cursor=height;total+=txs.length;
    }
    // Publish only a complete scan. A failed RPC read can be retried at the same cursor.
    const rows=added.length?[...added.reverse(),...previous.rows]:previous.rows;
    if(added.length && (await headerAt(1)).hash!==genesis.hash)throw Error("Local chain changed during indexing.");
    indexed={genesis:genesis.hash,height:tip,total,rows};
    return {chain:config.chain,session:Buffer.from(genesis.hash,"base64").toString("hex"),started:genesis.time,height:tip,totalTransactions:head.total,scope:"Confirmed activity since local genesis",rows};
  };
}
