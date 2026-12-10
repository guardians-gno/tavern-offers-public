import assert from "node:assert/strict";
import test from "node:test";
import {guardianItem,guardiansNetwork} from "./mainnet-guardians.mjs";
import {marketRead} from "./market-api.mjs";
import {messages} from "./web/trade.mjs";

const base="https://guardians-genesis-assets.moonsu0706.workers.dev/release/6e6cda0e2e9de25b/";
const owner="g1xvunup2m747gu6yr5qpmpehal5tr654cl0qtmk";
function read(rpc,method,expression){
  assert.equal(rpc,guardiansNetwork.rpc);
  assert.equal(method,"vm/qeval");
  if(expression===guardiansNetwork.realms.guardians+'.OwnerOf("1")')return '("'+owner+'" .uverse.address)';
  assert.equal(expression,guardiansNetwork.realms.guardians+'.TokenURI("1")');
  return '("'+base+'metadata/1067.json" string)';
}
test("token #1 uses its assigned artwork and rejects testnet signing",async()=>{
  const item=await guardianItem("1",read,async url=>{
    assert.equal(url,base+"metadata/1067.json");
    return Response.json({edition:1067,image:base+"images/1067.png",attributes:[]});
  });
  assert.equal(item.artId,1067);assert.equal(item.owner,owner);
  assert.equal(item.rank,165);assert.equal(item.chain,"gnoland-1");
  assert.throws(()=>messages({},"guardians","1",owner,item,"list","1"),/view-only/);
});
test("unexpected artwork and invalid IDs cannot become mainnet records",async()=>{
  assert.equal(await guardianItem("3334",()=>assert.fail()),null);
  await assert.rejects(guardianItem("1",read,async()=>Response.json({edition:1})),/mismatch/);
});
test("mainnet item cannot request an Onyx quote",async()=>{
  const res=await marketRead(new URL("http://localhost/quote?collection=guardians&id=1&gross=10000"),{chain:"onyx-1"});
  assert.equal(res.status,409);
});

test("redirects do not substitute metadata from another release",async()=>{
  await assert.rejects(guardianItem("1",read,async(_,options)=>{
    assert.equal(options.redirect,"manual");
    return new Response(null,{status:302});
  }),/Metadata unavailable/);
});
