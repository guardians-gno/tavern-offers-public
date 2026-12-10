// Keep only the local archive between two disposable partner nodes on identical ports.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {randomBytes} from "node:crypto";
import {once} from "node:events";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {query} from "./rpc.mjs";
import {partnerRealms,collectionNames} from "./web/trade.mjs";

const collection=process.argv[2]??"eventix";
assert.ok(Object.hasOwn(partnerRealms,collection));
const origin="http://127.0.0.1:5342",path=partnerRealms[collection],name=collectionNames[collection];
const otherPath=collection==="eventix"?partnerRealms.foo721:partnerRealms.eventix;
const key=randomBytes(32).toString("hex"),home=await mkdtemp(join(tmpdir(),"partner-reviews-"));
let child,exit;
async function start(){
  if(await fetch(origin).then(()=>true,()=>false))throw Error("Partner reset test port in use.");
  child=spawn(process.execPath,["server.mjs"],{cwd:import.meta.dirname,stdio:["ignore","ignore","inherit"],
    env:{...process.env,PORT:"5342",TAVERN_PARTNER_RPC_PORT:"28682",TAVERN_PARTNER_LOCAL:"1",
      TAVERN_OPERATOR_KEY:key,TAVERN_REVIEW_HISTORY_DB:join(home,"reviews.sqlite")}});
  exit=once(child,"exit");
  for(const end=Date.now()+120000;Date.now()<end;){
    if(child.exitCode!==null || child.signalCode)throw Error("Local server exited.");
    const config=await fetch(origin+"/config").then(r=>r.json(),()=>null);
    if(config){assert.equal(config.chain,"tavern-partners-local");return config.accounts;}
    await delay(200);
  }
  throw Error("Local partner node startup timed out.");
}
async function stop(){
  if(!child)return;
  child.kill("SIGTERM");await exit;child=null;
}
async function request(route,body){
  const opts=body?{method:"POST",headers:{origin,"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify(body)}:{};
  const response=await fetch(origin+route,opts);
  const result=await response.json();
  assert.ok(response.ok,JSON.stringify(result));
  return result;
}
const submit=(team,extra={})=>request("/collection-applications",{role:"seller",sample:"1",team,path,...extra});
const decide=(revision,decision,reason)=>request("/collection-decisions",{role:"operator",path,revision,decision,reason});
const history=fields=>"/collection-history?"+new URLSearchParams({path,...fields});
const receipt=(step,session)=>history({session,tx:step.hash,revision:step.revision,stage:step.stage});
try{
  const first=await start();
  const submitted=await submit(name);
  const reason="Identify the sample token.",response="The sample is "+name+" #1.";
  const rejected=await decide("1","reject",reason);
  const resubmitted=await submit(name,{action:"resubmit",revision:"1",response});
  const approved=await decide("2","approve");
  const item="?"+new URLSearchParams({collection,id:"1"});
  async function trade(role,action,amount){
    const state=await request("/state"+item);
    return request("/local-trade"+item,{role,action,amount,seen:JSON.stringify(state)});
  }
  const listing=await trade("seller","list","0.02");
  const listed=await request("/state"+item);
  assert.equal(listed.owner,listed.escrow);
  const offer=await trade("buyer","bid","0.01");
  const sale=await trade("seller","accept");
  const settlement=await request("/receipt"+item+"&hash="+sale.hash+"&recovery=1");
  assert.equal(settlement.status,"confirmed");
  assert.deepEqual(settlement.sales,[{collection,token:"1",buyer:first.buyer,seller:first.seller,gross:"10000",royalty:"0"}]);
  assert.equal((await request("/state"+item)).owner,first.buyer);
  const ownerAtBlock=await query("http://127.0.0.1:28682","vm/qeval",path+'.OwnerOf("1")',settlement.height);
  assert.ok(ownerAtBlock.includes('"'+first.buyer+'"'));
  const confirmed=new Map();
  for(const {hash} of [submitted,rejected,resubmitted,approved]){
    const proof=await request("/receipt?recovery=1&hash="+hash);
    assert.equal(proof.status,"confirmed");confirmed.set(hash,proof);
  }
  // Reset without any review-history reads. A browser visit must not be required for persistence.
  await stop();
  const second=await start();
  assert.notEqual(second.seller,first.seller);
  const directory=await request("/collection-history?view=archive");
  assert.equal(directory.rows.length,1);
  assert.equal(directory.rows[0].path,path);
  const archived=directory.rows[0].session;
  const empty=await request(history({})),current=empty.session;
  assert.notEqual(current,archived);assert.deepEqual(empty.rounds,[]);
  assert.deepEqual(await request("/collection-applications"),[]);
  const old=await request(history({session:archived}));
  assert.equal(old.archived,true);assert.equal(old.currentSession,current);
  const approvalAfterReset=await request(history({session:archived,revision:"2",stage:"Approved",tx:approved.hash}));
  const trades=approvalAfterReset.trades.rows;
  assert.deepEqual(old.rounds[0].trades,approvalAfterReset.trades);
  assert.equal(old.rounds[1].trades,undefined);
  assert.deepEqual(trades.map(t=>[t.method,t.amount,t.hash]),[
    ["List","20000",listing.hash],["Bid","10000",offer.hash],["Accept","10000",sale.hash]]);
  assert.deepEqual(trades.map(t=>t.actor),[first.seller,first.buyer,first.seller]);
  const accepted=trades[2];
  assert.equal(String(accepted.height),String(settlement.height));
  assert.deepEqual(accepted.transfer,{tokenId:collection==="eventix"?"event_1_ticket_1":"1",from:listed.escrow,to:first.buyer});
  assert.equal(accepted.royalty,"0");
  for(const trade of trades){
    const params={session:archived,revision:"2",trade:trade.hash,call:String(trade.callIndex)};
    const restored=await request(history(params));
    assert.equal(restored.archived,true);assert.deepEqual(restored.trade,trade);
    for(const mismatch of [{session:current},{revision:"1"},{path:otherPath},{call:"99"}]){
      assert.equal((await fetch(origin+history({...params,...mismatch}))).status,404);
    }
  }
  const steps=old.rounds.flatMap(r=>r.steps);
  assert.deepEqual(old.rounds.map(r=>[r.revision,r.status]),[["2","Approved"],["1","Rejected"]]);
  assert.deepEqual(steps.map(s=>s.hash),[resubmitted.hash,approved.hash,submitted.hash,rejected.hash]);
  assert.equal(steps[0].note,response);assert.equal(steps[3].note,reason);
  assert.deepEqual(steps.map(s=>s.actor),[first.seller,first.operator,first.seller,first.operator]);
  const fresh=await submit(name+" new application");
  const live=await request(history({}));
  assert.equal(live.archived,false);assert.equal(live.session,current);
  assert.deepEqual(live.sessions.map(s=>s.id),[current,archived]);
  assert.deepEqual(live.rounds.map(r=>[r.revision,r.status,r.steps.length]),[["1","Pending review",1]]);
  const step=live.rounds[0].steps[0];
  assert.equal(step.hash,fresh.hash);assert.equal(step.actor,second.seller);
  assert.deepEqual((await request(receipt(step,current))).step,step);
  assert.equal((await fetch(origin+receipt(step,archived))).status,404);
  assert.deepEqual((await request("/catalog?collection="+collection)).ids,[]);
  assert.deepEqual((await request(history({session:archived,before:"2"}))).rounds,old.rounds.slice(1));
  for(const s of steps){
    const proof=confirmed.get(s.hash);
    assert.equal(String(s.height),String(proof.height));
    assert.equal(s.method,proof.evidence.calls[0].func);
    assert.equal(s.actor,proof.evidence.calls[0].caller);
    assert.deepEqual((await request(receipt(s,archived))).step,s);
    assert.equal((await fetch(origin+receipt(s,current))).status,404);
  }
  console.log(name+" reset passed. Archived approval, listing, funded offer, acceptance and ownership transfer verified on a new local chain.");
}finally{await stop();await rm(home,{recursive:true,force:true});}
