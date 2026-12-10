// Two disposable ledgers on the same ports and database, each with a real signed sale.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";

const origin="http://127.0.0.1:5312",item="?collection=guardians&id=7";
const home=await mkdtemp(join(tmpdir(),"guardians-reset-"));
let child,exit;
async function request(path,options){
  const response=await fetch(origin+path,options);
  if(!response.ok)throw Error(path+" "+response.status+" "+await response.text());
  return response.json();
}
async function start(){
  child=spawn(process.execPath,["scripts/guardians-local.mjs"],{cwd:import.meta.dirname,stdio:["ignore","ignore","inherit"],
    env:{...process.env,PORT:"5312",TAVERN_GUARDIANS_RPC_PORT:"28663",TAVERN_HISTORY_DB:join(home,"history.sqlite")}});
  exit=once(child,"exit");
  const startupDeadline=Date.now()+180_000;
  while(Date.now()<startupDeadline){
    if(child.exitCode!==null || child.signalCode)throw Error("Local checkout exited.");
    const config=await request("/config").catch(()=>null);
    if(config){assert.equal(config.chain,"tavern-guardians-local");return config.accounts;}
    await delay(200);
  }
  throw Error("Timed out starting disposable checkout.");
}
async function stop(){
  if(!child)return;
  child.kill("SIGTERM");await exit;child=null;
}
async function trade(role,action,amount){
  const state=await request("/state"+item);
  return request("/local-trade"+item,{method:"POST",headers:{origin,"Content-Type":"application/json"},
    body:JSON.stringify({role,action,amount,seen:JSON.stringify(state)})});
}
try{
  if(await fetch(origin+"/config").then(()=>true,()=>false))throw Error("Test HTTP port is in use.");
  const first=await start();
  const listedTx=await trade("seller","list","0.06");
  const repricedTx=await trade("seller","list","0.075");
  const cancelledTx=await trade("seller","withdraw");
  await trade("buyer","bid","0.025");
  const oldTx=await trade("seller","accept");
  // Stop before ever requesting /activity: persistence cannot depend on a browser visit.
  await stop();
  const second=await start();
  const fresh=await request("/activity");
  assert.equal(fresh.rows.length,0);
  assert.equal(fresh.sessions.length,2);
  assert.notEqual(first.buyer,second.buyer);
  assert.equal((await request("/state"+item)).owner,second.seller);
  const old=fresh.sessions.find(s=>s.id!==fresh.session).id;
  const listingHistory=(wallet,session)=>request("/activity?"+new URLSearchParams({view:"listings",wallet,session}));
  const archivedListings=await listingHistory(first.seller,old);
  assert.equal(archivedListings.currentSession,fresh.session);
  assert.equal(archivedListings.session,old);
  assert.deepEqual(archivedListings.rows.map(a=>a.hash),[cancelledTx.hash,repricedTx.hash,listedTx.hash]);
  assert.deepEqual((await listingHistory(first.seller,fresh.session)).rows,[]);
  assert.deepEqual((await listingHistory(first.buyer,old)).rows,[]);
  for(const [tx,previous,price] of [[listedTx,null,"60000"],[repricedTx,"60000","75000"],[cancelledTx,"75000",null]]){
    const receipt=await request("/activity?session="+old+"&hash="+tx.hash);
    assert.equal(receipt.archived,true);assert.equal(receipt.sales.length,0);
    assert.equal(receipt.listings.length,1);
    const [action]=receipt.listings;
    assert.deepEqual([action.hash,action.id,action.seller,action.previous,action.price],[tx.hash,"7",first.seller,previous,price]);
    assert.equal((await fetch(origin+"/activity?session="+fresh.session+"&hash="+tx.hash)).status,404);
  }
  const trades=(wallet,side)=>request("/activity?"+new URLSearchParams({wallet,side}));
  const holdings=async wallet=>(await request("/activity?"+new URLSearchParams({wallet,view:"holdings"}))).rows;
  const position=async wallet=>(await holdings(wallet)).find(nft=>nft.id==="7");
  assert.deepEqual(await holdings(first.buyer),[]);
  assert.equal((await holdings(second.seller)).length,8);
  assert.equal((await position(second.seller)).cost,null);
  await trade("buyer","bid","0.04");
  assert.deepEqual((await trades(second.buyer,"all")).rows,[]);
  const newTx=await trade("seller","accept");
  assert.deepEqual(await position(second.buyer),{id:"7",escrowed:false,ownOffer:false,cost:"40000",
    bid:null,royalty:null,proceeds:null,estimatedPnl:null,ask:null,listingHistory:[]});
  assert.equal(await position(second.seller),undefined);
  const current=await request("/activity");
  const previous=await request("/activity?session="+old);
  assert.deepEqual(current.rows.filter(e=>e.type==="Sale").map(e=>[e.id,e.amount,e.hash]),[["7","40000",newTx.hash]]);
  assert.deepEqual(previous.rows.filter(e=>e.type==="Sale").map(e=>[e.id,e.amount,e.hash]),[["7","25000",oldTx.hash]]);
  for(const [session,hash,archived,royalty,buyer] of [[old,oldTx.hash,true,"1000",first.buyer],[fresh.session,newTx.hash,false,"1600",second.buyer]]){
    const receipt=await request("/activity?session="+session+"&hash="+hash);
    assert.equal(receipt.archived,archived);assert.equal(receipt.sales[0].royalty,royalty);assert.equal(receipt.sales[0].buyer,buyer);
  }
  for(const [accounts,session,tx] of [[first,old,oldTx],[second,fresh.session,newTx]]){
    for(const [address,side,opposite] of [[accounts.buyer,"bought","sold"],[accounts.seller,"sold","bought"]]){
      for(const filter of ["all",side]){
        const page=await trades(address,filter);
        assert.deepEqual(page.rows.map(r=>[r.id,r.hash,r.session]),[["7",tx.hash,session]]);
        assert.equal(page.currentSession,fresh.session);assert.equal(page.next,null);
      }
      assert.deepEqual((await trades(address,opposite)).rows,[]);
    }
  }
  assert.equal((await request("/activity?hash="+oldTx.hash)).session,old);
  assert.equal((await fetch(origin+"/activity?session="+fresh.session+"&hash="+oldTx.hash)).status,404);
  const currentList=await trade("buyer","list","0.08");
  await trade("seller","bid","0.05");
  const listed=await position(second.buyer);
  assert.equal(listed.listingHistory[0].hash,currentList.hash);
  assert.equal(listed.escrowed,true);
  assert.equal(listed.estimatedPnl,"8000");
  await trade("seller","cancel");
  assert.equal((await position(second.buyer)).estimatedPnl,null);
  await trade("seller","bid","0.0325");
  const estimate=await position(second.buyer);
  assert.deepEqual(estimate,{id:"7",escrowed:true,ownOffer:false,cost:"40000",
    bid:"32500",royalty:"1300",proceeds:"31200",estimatedPnl:"-8800",ask:"80000",listingHistory:listed.listingHistory});
  const resale=await trade("buyer","accept");
  assert.equal(await position(second.buyer),undefined);
  assert.equal((await position(second.seller)).cost,"32500");
  for(const side of ["all","bought","sold"]){
    const page=await trades(second.buyer,side);
    assert.deepEqual(page.summary,{purchases:"40000",netProceeds:"31200",realizedPnl:"-8800",sales:1,matched:1});
    if(side!=="bought")assert.equal(page.rows.find(r=>r.hash===resale.hash).realizedPnl,estimate.estimatedPnl);
  }
  assert.deepEqual((await trades(second.seller,"all")).summary,
    {purchases:"32500",netProceeds:"38400",realizedPnl:null,sales:1,matched:0});
  assert.deepEqual((await trades(first.buyer,"all")).summary,
    {purchases:"25000",netProceeds:"0",realizedPnl:"0",sales:0,matched:0});
  console.log("Guardians #7: old 0.025 and current 0.04 GNOT sales and receipts survived a complete node reset.");
}finally{await stop();await rm(home,{recursive:true,force:true});}
