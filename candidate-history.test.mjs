import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {candidateHistory} from "./candidate-history.mjs";
import {onyxNetwork} from "./releases/onyx-network.mjs";
import review from "./evidence/foo721-adena-review-local.json" with {type:"json"};
import sale from "./evidence/foo721-adena-sale-local.json" with {type:"json"};
import worker from "./hosting/worker.mjs";

// Synthetic Amino messages use the same calls and events as the saved local receipts.
function field(tag,bytes){
  bytes=Buffer.from(bytes);
  const length=[];let size=bytes.length;
  while(size>=128){length.push(128+size%128);size=Math.floor(size/128);}
  return Buffer.concat([Buffer.from([tag*8+2,...length,size]),bytes]);
}
function encode(calls){
  const unrelated=field(1,field(1,"/bank.MsgSend"));
  const frames=calls.map(c=>field(1,Buffer.concat([field(1,"/vm.m_call"),field(2,Buffer.concat([
    field(1,c.caller),field(2,c.send??""),field(4,c.pkg_path),field(5,c.func),...c.args.map(arg=>field(6,arg))
  ]))])));
  return Buffer.concat([unrelated,...frames]).toString("base64");
}
const hash=id=>createHash("sha256").update(String(id)).digest("base64");
const config=onyxNetwork("v2");
function fixture(){
  const events=(type,realm,fields)=>({type,pkg_path:realm,attrs:Object.entries(fields).map(([key,value])=>({key,value}))});
  const blocks=new Map();
  function add(height,calls,emitted){
    blocks.set(height,{tx:encode(calls),events:emitted});
  }
  for(const step of review.receipts)add(step.height,[{...step,pkg_path:review.book}],
    [events(step.event,review.book,step.attributes)]);
  for(const tx of sale.receipts)add(tx.height,tx.calls,tx.events.filter(e=>e.type).map(({type,realm,...fields})=>events(type,realm,fields)));
  const chain=config.chain;
  const meta=h=>({header:{chain_id:chain,height:String(h),time:"2026-12-09T00:00:00Z",num_txs:blocks.has(h)?"1":"0",last_block_id:{hash:hash(h-1)}},block_id:{hash:hash(h)}});
  let fail=0,offline=false,reads=[];
  const rpc=async(_,method,args)=>{
    if(offline)throw Error("RPC offline");
    if(method==="/status")return {node_info:{network:chain},sync_info:{latest_block_height:"1118"}};
    if(method==="/blockchain"){
      reads.push(args.minHeight);
      return {block_metas:Array.from({length:args.maxHeight-args.minHeight+1},(_,i)=>meta(args.maxHeight-i))};
    }
    const h=args.height,tx=blocks.get(h);
    if(method==="/block")return {block_meta:meta(h),block:{header:meta(h).header,data:{txs:[tx.tx]}}};
    if(h===fail)throw Error("Missing block results");
    return {height:String(h),results:{deliver_tx:[{ResponseBase:{Error:null,Events:tx.events}}]}};
  };
  return {rpc,reads,fail:h=>{fail=h;},offline:()=>{offline=true;}};
}
test("Onyx checkpoint replays atomically, resumes after restart and serves isolated receipts offline",async()=>{
  const directory=await mkdtemp(join(tmpdir(),"tavern-receipts-test-"));
  const chain=fixture(),start=477;
  let db;
  const open=()=>{
    db=new DatabaseSync(join(directory,"index.sqlite"));
    return candidateHistory(config,start,db,work=>{
      db.exec("BEGIN");try{work();db.exec("COMMIT");}catch(error){db.exec("ROLLBACK");throw error;}
    },chain.rpc,async()=>'("'+sale.finalSnapshot.escrow+'" address)');
  };
  try{
    let index=open(),head;
    do{head=await index.sync();}while(head.height<1040);
    chain.fail(1092);
    while(head.height+20<1092)head=await index.sync();
    await assert.rejects(index.sync(),/Missing block results/);
    assert.equal(db.prepare("SELECT height FROM history_cursor").get().height,head.height);
    db.close();index=open();chain.fail(0);
    const resume=head.height+1;
    do{head=await index.sync();}while(head.height<1118);
    assert.ok(chain.reads.includes(resume));
    const scope={path:sale.collection,session:head.session},read=async extra=>index.response(new URLSearchParams({...scope,...extra}));
    const rounds=(await (await read({})).json()).rounds;
    assert.deepEqual(rounds.map(r=>r.status),["Approved","Rejected"]);
    const [list,bid,accept]=rounds[0].trades.rows;
    assert.deepEqual([list.method,bid.method,accept.method],["List","Bid","Accept"]);
    assert.equal(list.callIndex,3);
    assert.equal(accept.transfer.to,sale.buyer);
    assert.equal(accept.amount,"10000");
    assert.deepEqual(rounds[1].steps.map(s=>s.stage),["Submitted","Rejected"]);
    const approval=rounds[0].steps[1];
    const approvalLink={revision:"2",stage:"Approved",tx:approval.hash,call:String(approval.messageIndex)};
    assert.equal((await (await read(approvalLink)).json()).trades.rows.length,3);
    assert.equal((await read({...approvalLink,call:"7"})).status,404);
    const link={revision:"2",trade:accept.hash,call:String(accept.callIndex)};
    for(const wrong of [{revision:"1"},{path:config.realms.eventix},{session:"other"},{call:"8"}])
      assert.equal((await read({...link,...wrong})).status,404);
    db.close();index=open();chain.offline();
    const saved=await (await read(link)).json();
    assert.equal(saved.warning,"RPC offline");assert.deepEqual(saved.trade,accept);
  }finally{db?.close();await rm(directory,{recursive:true,force:true});}
});
test("Worker history requires a configured v2 deployment and forwards only reads",async()=>{
  const req=new Request("https://market.example/collection-history?path="+sale.collection);
  assert.equal((await worker.fetch(req,{})).status,404);
  assert.equal((await worker.fetch(req,{TAVERN_ONYX_RELEASE:"v2"})).status,503);
  let key,received;
  const env={TAVERN_ONYX_RELEASE:"v2",TAVERN_HISTORY_START_HEIGHT:"477",RECEIPT_ARCHIVE:{
    idFromName:n=>(key=n),get:()=>({fetch:request=>{received=request.url;return Response.json({});}})
  }};
  assert.equal((await worker.fetch(req,env)).status,200);
  assert.equal(received,req.url);assert.equal(key,config.chain+"/"+config.realms.book);
  assert.equal((await worker.fetch(new Request(req.url,{method:"POST"}),env)).status,405);
});
