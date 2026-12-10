import {collectorAsks} from "./web/trade.mjs";
import {trackedAsk,watchlistFile,readWatchlistFile,watchlistImportPlan,applyWatchlistImport} from "./web/item-view.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {guardianIndex,guardianListings,guardianOwned,guardianStoreOrder} from "./guardian-catalog.mjs";
import {matchingGuardians,collectionRows} from "./web/guardian-browser.mjs";

const wallet="g1a72vne647vcw9uv0gy7wn8sw8ffc66agl4jdr3";
const rows=collectionRows(guardianIndex);
test("portable watchlists merge missing targets, preserve conflicts and retry a failed write",()=>{
  const file=watchlistFile(new Set(["3333","1"]),{store:new Map([["1",1]]),collector:new Map([["3333",97500000]])});
  const entries=readWatchlistFile(JSON.stringify(file));
  assert.deepEqual(entries,[{id:"1",storeTargetUgnot:1},{id:"3333",collectorTargetUgnot:97500000}]);
  const prefix="tavern.watchlist.gnoland-1.guardians.";
  const saved=new Map([[prefix+"1","1"],[prefix+"target.store.1","2"],[prefix+"42","1"]]);
  let fail=true;
  const db={getItem:key=>saved.get(key)??null,removeItem:key=>saved.delete(key),setItem:(key,value)=>{
    if(fail && key===prefix+"target.collector.3333")throw Error("quota");
    saved.set(key,value);
  }};
  const plan=watchlistImportPlan(db,entries);
  assert.deepEqual(plan.newIds,["3333"]);assert.equal(plan.targets,1);assert.equal(plan.conflicts,1);
  const original=new Map(saved);
  assert.throws(()=>applyWatchlistImport(db,plan),/quota/);assert.deepEqual(saved,original);
  fail=false;applyWatchlistImport(db,plan);
  assert.equal(saved.get(prefix+"target.store.1"),"2");
  assert.equal(saved.get(prefix+"target.collector.3333"),"97500000");
  assert.deepEqual(watchlistImportPlan(db,entries).writes,[]);
  for(const items of [[{id:"3334"}],[{id:"01"}],[{id:"2"},{id:"2"}],[{id:"2",storeTargetUgnot:0}],
    [{id:"2",collectorTargetUgnot:0.01}],[{id:"2",storeTargetUgnot:900000000000001}],[{id:"2",unknown:1}]]){
    assert.throws(()=>readWatchlistFile(JSON.stringify({...file,items})));
  }
  assert.throws(()=>readWatchlistFile(JSON.stringify({...file,format:"other"})));
  const all=rows.map(row=>row.id),limits=new Map(all.map(id=>[id,900000000000000]));
  const largest=JSON.stringify(watchlistFile(all,{store:limits,collector:limits}),null,2);
  assert.ok(Buffer.byteLength(largest)<=512*1024);assert.equal(readWatchlistFile(largest).length,3333);
});
const filter={view:"all",prices:{558:66000000,559:80000000},owned:new Set(["3333","559"]),
  query:"",tier:"",trait:"",min:null,max:null,sort:""};
test("filters use all token IDs and revealed artwork before pagination",()=>{
  assert.equal(rows.length,3333);
  assert.equal(new Set(rows.map(r=>r.serial)).size,3333);
  assert.ok(rows.every(r=>r.tier && r.traits.length));
  assert.equal(rows[2229].serial,"1883");
  const ids=options=>matchingGuardians(rows,{...filter,...options}).map(r=>r.id);
  assert.deepEqual(ids({query:"#2230"}),["2230"]);
  assert.deepEqual(ids({view:"store",min:66000000,max:66000000,tier:"Common"}),["558"]);
  assert.deepEqual(ids({view:"mine",tier:rows[3332].tier,query:"3333"}),["3333"]);
  assert.deepEqual(ids({view:"mine",min:0}),["559"]);
  assert.deepEqual(ids({view:"store",sort:"desc"}),["559","558"]);
  assert.ok(ids({tier:"Legendary"}).includes("2307"));
});
test("watchlist intersects each inventory, price range and artwork filter before pagination",()=>{
  const watched=new Set(["558","559","3333"]);
  const ids=options=>matchingGuardians(rows,{...filter,watched,...options}).map(x=>x.id);
  assert.deepEqual(ids({}),["558","559","3333"]);
  assert.deepEqual(ids({view:"store",tier:"Common",max:66000000}),["558"]);
  assert.deepEqual(ids({view:"collectors",prices:{558:97500000,3332:97500000},min:97000000}),["558"]);
  assert.deepEqual(ids({view:"mine",query:"#3333"}),["3333"]);
  assert.deepEqual(ids({watched:new Set()}),[]);
});
test("buy targets include an equal or lower active ask and intersect the other inventory filters",()=>{
  const targets=new Map([["558",66000000],["559",79999999],["3333",1000000]]);
  const ids=options=>matchingGuardians(rows,{...filter,targets,...options}).map(row=>row.id);
  assert.deepEqual(ids({}),["558"]);
  assert.deepEqual(ids({min:66000001}),[]);
  assert.deepEqual(ids({view:"mine"}),[]);
  assert.deepEqual(ids({view:"collectors",prices:{558:66000001,559:79999999,3333:1,100:1}}),["559","3333"]);
  assert.deepEqual(ids({prices:{558:0,559:null}}),[]);
});
test("watched asks retain the first active quote per venue and local chain",()=>{
  const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const store=price=>trackedAsk(storage,"558","store","gnoland-1",0,price);
  const collector=(session,start,price)=>trackedAsk(storage,"558","collector",session,start,price);
  assert.equal(store(66000000),null);
  values.set("tavern.watchlist.gnoland-1.guardians.558","1");
  assert.equal(store(undefined),null);
  assert.equal(store(66000000),66000000);
  assert.equal(store(60000001),66000000);
  assert.equal(collector("a",1,94000000),94000000);
  assert.equal(collector("a",1,97500000),94000000);
  assert.equal(collector("b",2,80000000),80000000);
  assert.equal(collector("a",1,97500000),null);
  assert.equal(collector("b",2,79000000),80000000);
  assert.equal(store(70000000),66000000);
});
test("store orders honor pause, reject duplicates and read at one height",async()=>{
  const order={tokenId:558,priceUgnot:66000000,nonce:2};
  const read=(paused,orders)=>(realm,expr,height)=>{
    assert.equal(height,"123"); return expr==="Paused()"?paused:JSON.stringify(orders);
  };
  assert.deepEqual((await guardianListings(read(false,[order]),()=>"123")).prices,{558:66000000});
  assert.deepEqual((await guardianListings(read(true,[order]),()=>"123")).prices,{});
  await assert.rejects(guardianListings(read(false,[order,order]),()=>"123"));
});
test("wallet pages share a block and reject invalid or incomplete enumeration",async()=>{
  const read=(realm,expr,height)=>{
    assert.equal(height,"99");
    if (expr.startsWith("BalanceOf")) return 101;
    return [...expr.matchAll(/,(\d+)\)/g)].map(m=>String(1+Number(m[1]))).join(",");
  };
  const first=await guardianOwned(wallet,0,null,read,()=>"99");
  const second=await guardianOwned(wallet,first.next,first.height,read,()=>assert.fail("unexpected new block"));
  assert.equal(first.next,96);assert.equal(second.next,null);
  assert.equal(new Set([...first.ids,...second.ids]).size,101);
  await assert.rejects(guardianOwned(wallet,96,null,read));
  await assert.rejects(guardianOwned("bad",0,null,read));
  await assert.rejects(guardianOwned(wallet,0,"99",(_r,e)=>e.startsWith("BalanceOf")?2:"1,1"));
});

test("a store checkout requires live escrow and an active price at one block",async()=>{
  const info={version:"guardians.selected-store.v1",address:wallet,paused:false};
  const order={tokenId:558,owner:wallet,active:true,registered:true,paused:false,priceUgnot:66000000,nonce:2};
  const price=patch=>guardianStoreOrder("558",(_realm,expr,height)=>{
    assert.equal(height,"71");
    return JSON.stringify(expr==="Identity()"?info:{...order,...patch});
  },()=>"71");
  assert.equal(await price({}),66000000);
  for(const patch of [{owner:""},{paused:true},{nonce:0},{active:false},{priceUgnot:0},{tokenId:559}]){
    await assert.rejects(price(patch),/no active store listing/);
  }
});

test("collector listings use the latest confirmed price until a sale or withdrawal",()=>{
  const event=(id,type,amount,seller="a")=>({id,collection:"guardians",type,amount,seller});
  const events=[event("1","Listing","300","b"),event("1","Sale"),event("1","Listing","400"),
    event("2","Withdrawal"),event("2","Listing","900"),event("3","Offer","800"),
    event("3","Listing","700"),event("3","Listing","600")];
  const prices=collectorAsks(events);
  assert.deepEqual(prices,{1:300,3:700});assert.deepEqual(collectorAsks(events,"a"),{3:700});
  assert.deepEqual(matchingGuardians(rows,{...filter,prices,view:"collectors",min:690}).map(x=>x.id),["3"]);
});
