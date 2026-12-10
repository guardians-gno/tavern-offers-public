import {createHash} from "node:crypto";
import {rpc,query} from "./rpc.mjs";
import {callsIn} from "./local-history.mjs";
import {reviewSteps} from "./review-history.mjs";
import {partnerTradeReceipts} from "./partner-trade-receipts.mjs";
import {reviewStorage} from "./review-storage.mjs";
import {collectionReviewer} from "./collection-registry.mjs";

export function historyStart(value){
  if(!/^[1-9]\d{0,12}$/.test(value??""))throw Error("Set the first confirmed Offers deployment block to enable receipt indexing.");
  return Number(value);
}

function blockHash(value){
  const bytes=Buffer.from(value??"","base64");
  if(bytes.length!==32)throw Error("Missing block identity.");
  return bytes.toString("hex");
}

async function receipts(config,meta,escrow,read){
  const height=Number(meta.header.height);
  const [{block,block_meta},result]=await Promise.all([
    read(config.rpc,"/block",{height}),read(config.rpc,"/block_results",{height})
  ]);
  const txs=block.data.txs??[],results=result.results.deliver_tx??[];
  if(block_meta.block_id.hash!==meta.block_id.hash || block.header.chain_id!==config.chain ||
    Number(block.header.height)!==height || Number(result.height)!==height ||
    txs.length!==Number(meta.header.num_txs) || results.length!==txs.length)throw Error("Incomplete receipt block.");
  const rows=[];
  for(const [index,tx] of txs.entries()){
    const base=results[index].ResponseBase;
    if(!base || !Object.hasOwn(base,"Error"))throw Error("Missing transaction result.");
    if(base.Error)continue;
    const bytes=Buffer.from(tx,"base64");
    const calls=callsIn(bytes,false,true);
    if(!calls.some(c=>c.pkg_path===config.realms.book))continue;
    const info={height,index,time:meta.header.time,hash:createHash("sha256").update(bytes).digest("hex")};
    const events=base.Events??[];
    const steps=reviewSteps(config.realms,info,events,calls);
    const trades=partnerTradeReceipts(config.realms,info,events,calls,escrow);
    rows.push(...steps.concat(trades).sort((a,b)=>(a.messageIndex??a.callIndex)-(b.messageIndex??b.callIndex)));
  }
  return rows;
}

// Each batch commits its receipts and cursor together. The caller can safely replay a failed batch.
export function candidateHistory(config,start,db,transaction,read=rpc,get=query){
  start=historyStart(start);
  if(!collectionReviewer(config))throw Error("Select the reviewed v2 order book.");
  const store=reviewStorage(db,config.chain);
  db.exec(`CREATE TABLE IF NOT EXISTS history_cursor(
    id INTEGER PRIMARY KEY CHECK(id=1),chain TEXT,book TEXT,start INTEGER,session TEXT,started TEXT,
    height INTEGER,hash TEXT,tip INTEGER,escrow TEXT)`);
  const cursor=()=>db.prepare("SELECT * FROM history_cursor WHERE id=1").get();
  const previous=cursor();
  if(previous && (previous.chain!==config.chain || previous.book!==config.realms.book || previous.start!==start))
    throw Error("This receipt archive belongs to a different network, contract or starting block.");
  let pending;
  async function batch(){
    const prior=cursor();
    const status=await read(config.rpc,"/status");
    const tip=Number(status.sync_info.latest_block_height), next=prior?prior.height+1:start;
    if(status.node_info.network!==config.chain || status.sync_info.catching_up || !Number.isSafeInteger(tip) || tip<next-1)
      throw Error("Receipt node is behind or on a different chain.");
    if(tip<next){
      if(prior){
        const {block_metas}=await read(config.rpc,"/blockchain",{minHeight:tip,maxHeight:tip});
        if(blockHash(block_metas[0]?.block_id.hash)!==prior.hash)throw Error("Receipt checkpoint belongs to a different chain.");
      }
      return prior;
    }
    const end=Math.min(tip,next+19);
    const {block_metas:metas}=await read(config.rpc,"/blockchain",{minHeight:next,maxHeight:end});
    if(metas.length!==end-next+1)throw Error("Missing block headers.");
    metas.sort((a,b)=>Number(a.header.height)-Number(b.header.height));
    let escrow=prior?.escrow;
    if(!escrow){
      const result=await get(config.rpc,"vm/qeval",config.realms.book+".Address()");
      escrow=/^\("(g1[a-z0-9]{38})" [^)]*\)$/.exec(result)?.[1];
      if(!escrow)throw Error("The order book is awaiting activation.");
    }
    const session=prior?.session??blockHash(metas[0].block_id.hash), started=prior?.started??metas[0].header.time;
    let hash=prior?.hash, height=next-1, occupied=0;
    const rows=[];
    for(const meta of metas){
      const header=meta.header;
      if(header.chain_id!==config.chain || Number(header.height)!==height+1 ||
        (hash && blockHash(header.last_block_id?.hash)!==hash) || !/^\d+$/.test(header.num_txs))
        throw Error("Receipt chain continuity check failed.");
      if(Number(header.num_txs)>0){
        if(occupied===5)break;
        rows.push(...await receipts(config,meta,escrow,read));
        occupied++;
      }
      height++;
      hash=blockHash(meta.block_id.hash);
    }
    transaction(()=>{
      // Another process can finish the same range while this instance awaits the RPC.
      if((cursor()?.height??start-1)!==next-1)return;
      store.session(session,started);
      for(const row of rows)store.record(session,row,true);
      db.prepare("INSERT OR REPLACE INTO history_cursor VALUES(1,?,?,?,?,?,?,?,?,?)")
        .run(config.chain,config.realms.book,start,session,started,height,hash,tip,escrow);
    });
    return cursor();
  }
  function sync(){
    pending??=batch().finally(()=>{pending=null;});
    return pending;
  }
  async function response(params){
    const path=params.get("path");
    if(!path || path.length>160 || !/^gno\.land\/r\/[a-z0-9_]+(?:\/[a-z0-9_]+)*$/.test(path))
      return Response.json({error:"Select a collection realm."},{status:400});
    if((params.has("after") && !/^(0|[1-9]\d{0,14})$/.test(params.get("after"))) ||
       (params.has("before") && !/^[1-9]\d{0,18}$/.test(params.get("before"))))
      return Response.json({error:"Invalid receipt page cursor."},{status:400});
    let head,warning;
    try{head=await sync();}catch(error){head=cursor();warning=error.message;}
    const headers={"Cache-Control":"no-store"};
    if(!head)return Response.json({error:warning??"Waiting for the deployment block."},{status:503,headers});
    const result=store.read(params,head);
    if(!result){
      if(warning || head.height<head.tip)return Response.json({error:warning??"Receipt indexing is catching up.",indexedThrough:head.height},{status:503,headers});
      return Response.json({error:"No matching receipt in this deployment."},{status:404,headers});
    }
    return Response.json({...result,indexedThrough:head.height,indexTip:head.tip,warning},{headers});
  }
  return {sync,response};
}
