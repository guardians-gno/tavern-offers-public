import test from "node:test";
import assert from "node:assert/strict";
import {catalogPage, maxTokenId, pageSize} from "./catalog.mjs";
import {marketRead} from "./market-api.mjs";
import {approvedSamplePage} from "./collection-registry.mjs";
import {localCandidateMarket,stampsShowcase} from "./web/item-view.mjs";
import {onyx} from "./releases/onyx-v1/network.mjs";
import worker from "./hosting/worker.mjs";
import {messages} from "./web/trade.mjs";
import {onyxNetwork} from "./releases/onyx-network.mjs";
import {candidateRealms,demoWallets} from "./scripts/candidate-network.mjs";
import firstTrade from "./onyx-stamps-1-trade.json" with {type:"json"};

test("the walkthrough links to the recorded sale only in the matching Onyx release",()=>{
  const demo=stampsShowcase(onyx);
  const receipt=new URL(demo.receipt,"http://localhost");
  const settlement=firstTrade.transactions.find(tx=>tx.events.some(event=>event.type==="Sale"));
  assert.equal(receipt.searchParams.get("tx"),settlement.hash);
  assert.equal(receipt.searchParams.get("collection"),"stamps");
  assert.equal(receipt.searchParams.get("id"),firstTrade.token);
  assert.equal(receipt.hash,"#history");
  for(const config of [
    {...onyx,chain:"tavern-dev"},
    {...onyx,realms:{...onyx.realms,book:"another-book"}},
    {...onyx,realms:{...onyx.realms,stamps:"another-collection"}}
  ])assert.equal(stampsShowcase(config),null);
});

test("only a combined loopback market can link to the matching v2 checkout",async()=>{
  const combined={...onyx,storeCheckout:true};
  let reply={chain:"tavern-v2-local",realms:candidateRealms};
  const browser={location:{hostname:"localhost"},fetch:async url=>{
    assert.equal(url,"http://127.0.0.1:5318/config");
    return Response.json(reply);
  }};
  assert.equal(await localCandidateMarket(combined,browser),"http://127.0.0.1:5318");
  reply={...reply,realms:onyx.realms};
  assert.equal(await localCandidateMarket(combined,browser),null);
  reply={chain:"onyx-1",realms:candidateRealms};
  assert.equal(await localCandidateMarket(combined,browser),null);
  browser.fetch=async()=>{throw Error("Preview offline");};
  assert.equal(await localCandidateMarket(combined,browser),null);
  let probed=false;
  browser.fetch=async()=>{probed=true;return Response.json(reply);};
  assert.equal(await localCandidateMarket(onyx,browser),null);
  browser.location.hostname="tavern.example";
  assert.equal(await localCandidateMarket(combined,browser),null);
  assert.equal(probed,false);
});

test("Node and Worker select the same Stamps and Adena order book",async()=>{
  assert.equal(onyxNetwork(),onyx);
  assert.throws(()=>onyxNetwork("other"));
  const selected=onyxNetwork("v2");
  const request=new Request("https://market.example/config");
  const response=await worker.fetch(request,{TAVERN_ONYX_RELEASE:"v2"});
  assert.deepEqual(await response.json(),{chain:"onyx-1",release:"v2",realms:candidateRealms,reviewWallet:demoWallets.reviewer});
  const v1=await worker.fetch(request,{});
  assert.deepEqual(await v1.json(),{chain:"onyx-1",realms:onyx.realms});
  assert.equal((await worker.fetch(request,{TAVERN_ONYX_RELEASE:"other"})).status,503);
  const {seller,buyer}=firstTrade;
  const state={owner:seller,buyer,bid:"10000",bidNonce:"1",escrow:"escrow",royalty:"0"};
  const bid=messages(selected.realms,"stamps","1",buyer,{...state,bid:"0"},"bid","0.01");
  assert.equal(bid[0].value.send,"10000ugnot");
  assert.equal(bid[0].value.pkg_path,candidateRealms.book);
  const accept=messages(selected.realms,"stamps","1",seller,state,"accept");
  assert.deepEqual(accept.map(m=>m.value.pkg_path),[candidateRealms.book,candidateRealms.stamps,candidateRealms.book]);
  for(const route of ["state","quote"]){
    const stale=new URL("http://localhost/"+route);
    stale.searchParams.set("book",onyx.realms.book);
    assert.equal((await marketRead(stale,selected)).status,409);
  }
});

test("sale permalinks identify the emitting release without mixing order books",async t=>{
  const sale=firstTrade.transactions.find(tx=>tx.events.some(e=>e.type==="Sale"));
  const attributes=sale.events.find(e=>e.type==="Sale").attributes;
  const event={type:"Sale",pkg_path:onyx.realms.book,attrs:Object.entries(attributes).map(([key,value])=>({key,value}))};
  const base={Error:null,Events:[event]};
  t.mock.method(globalThis,"fetch",async()=>Response.json({result:{
    hash:Buffer.from(sale.hash,"hex").toString("base64"),height:sale.height,tx_result:{ResponseBase:base}
  }}));
  const url=new URL("http://localhost/receipt?collection=stamps&id=1&hash="+sale.hash);
  const network=onyxNetwork("v2");
  assert.deepEqual((await (await marketRead(url,network)).json()).sales,[]);
  url.searchParams.set("view","permalink");
  for(const [book,release] of [[onyx.realms.book,"v1"],[candidateRealms.book,"v2"]]){
    event.pkg_path=book;
    const receipt=await (await marketRead(url,network)).json();
    assert.equal(receipt.receiptRelease,release);
    assert.deepEqual(receipt.sales,[attributes]);
  }
  base.Events.push({...event,pkg_path:onyx.realms.book});
  assert.equal((await marketRead(url,network)).status,409);
  base.Events=[event];base.Error="failed";
  assert.equal((await marketRead(url,network)).status,404);
  base.Error=null;url.searchParams.set("id","2");
  assert.equal((await marketRead(url,network)).status,404);
  url.searchParams.set("id","1");event.pkg_path="another/order_book";
  assert.equal((await marketRead(url,network)).status,404);
});

const config={rpc:"local",realms:{stamps:"r/stamps",guardians:"r/guardians"}};
test("Onyx v2 exposes only the approved adapter sample, including after a sale",async()=>{
  const network=onyxNetwork("v2");
  for(const key of ["foo721","eventix"]){
    const path=network.realms[key];
    const other=key==="foo721"?network.realms.eventix:network.realms.foo721;
    const row={path,sample:"1",applicant:demoWallets.sampleOwner};
    const registry={rows:[{...row,path:other,status:"Approved"}],sample:"1",owner:demoWallets.reviewer};
    const read=async(_,params)=>{assert.equal(params.get("path"),path);return registry;};
    const ids=async(after="0")=>(await approvedSamplePage(network,key,after,read)).ids;
    assert.deepEqual(await ids(),[]);
    registry.rows.push(row);
    for(const status of ["Pending review","Rejected","Pending review","Approved"]){
      row.status=status;
      assert.deepEqual(await ids(),status==="Approved"?["1"]:[]);
    }
    assert.deepEqual(await ids("1"),[]);
    registry.owner=null;
    assert.deepEqual(await ids(),[]);
  }
});
test("Onyx partner catalogs require v2, a valid cursor and a verified active book",async t=>{
  let reads=0;
  t.mock.method(globalThis,"fetch",async input=>{
    reads++;
    const url=new URL(input);
    if(url.pathname==="/status")return Response.json({result:{node_info:{network:"onyx-1"},sync_info:{latest_block_height:"9",catching_up:false}}});
    assert.equal(JSON.parse(url.searchParams.get("path")),"vm/qpkgmeta_json");
    assert.equal(url.searchParams.get("height"),"9");
    return Response.json({result:{response:{ResponseBase:{Data:Buffer.from(JSON.stringify({path:candidateRealms.book,status:"absent"})).toString("base64")}}}});
  });
  for(const key of ["foo721","eventix"]){
    const request=new Request("https://market.example/catalog?collection="+key);
    const env={TAVERN_ONYX_RELEASE:"v2"};
    const before=reads;
    assert.equal((await worker.fetch(request,{})).status,400);
    assert.equal((await worker.fetch(new Request(request.url+"&after=-1"),env)).status,400);
    assert.equal(reads,before);
    const pending=await worker.fetch(request,env);
    assert.equal(pending.status,503);
    assert.match((await pending.json()).error,/activation/);
  }
});
const owner='("g1kwrn9m9v748qwdfqqqvhed43xrek6hwuw3slsz" .uverse.address)';

for(const collection of Object.keys(config.realms)) {
  for(const supply of [0,1,pageSize,pageSize+1,2*pageSize,2*pageSize+1]) {
    test(collection+" pages at supply "+supply, async()=>{
      const ids=[];
      let cursor=0, calls=0;
      const read=async(_,method,expr)=>{
        assert.equal(method,"vm/qeval");
        calls++;
        if(collection==="guardians"){
          assert.equal(expr,"r/guardians.TotalSupply()");
          return "("+supply+" int64)";
        }
        const match=/^r\/stamps\.OwnerOf\("(\d+)"\)$/.exec(expr);
        assert.ok(match);
        if(Number(match[1])>supply)throw Error("VM panic: invalid token id");
        return owner;
      };
      do {
        calls=0;
        const page=await catalogPage(config,collection,cursor,read);
        assert.ok(calls<=4 && page.ids.length<=pageSize);
        if(page.nextAfter!==null)assert.equal(page.nextAfter,cursor+pageSize);
        ids.push(...page.ids);
        cursor=page.nextAfter;
      } while(cursor!==null);
      assert.deepEqual(ids,Array.from({length:supply},(_,i)=>String(i+1)));
    });
  }
}
test("RPC failure and malformed data remain errors", async()=>{
  await assert.rejects(catalogPage(config,"stamps",0,async()=>{throw Error("timeout");}),/timeout/);
  await assert.rejects(catalogPage(config,"stamps",0,async()=>"unexpected"),/owner/);
  await assert.rejects(catalogPage(config,"guardians",0,async()=>"unexpected"),/supply/);
});
test("invalid cursors and collections are rejected before querying",async()=>{
  for(const search of ["collection=stamps&after=-1","collection=guardians&after=01","collection=other","collection=stamps&after=1000000000"]){
    assert.equal((await marketRead(new URL("http://localhost/catalog?"+search),config)).status,400);
  }
  const last=await catalogPage(config,"stamps",maxTokenId,()=>assert.fail("unexpected read"));
  assert.deepEqual(last.ids,[]);
  assert.equal(last.nextAfter,null);
});
