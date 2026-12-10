import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {connectReviewWallet,requestReview} from "./web/collection-wallet.mjs";
import {messages,supportsCollection} from "./web/trade.mjs";
import {collectionReviewer,readRegistry} from "./collection-registry.mjs";
import {candidateRealms,demoWallets} from "./scripts/candidate-network.mjs";
import measurement from "./releases/onyx-v2/demo-measurement.json" with {type:"json"};
import worker from "./hosting/worker.mjs";

const {sampleOwner,reviewer}=demoWallets;
const config={chain:"onyx-1",release:"v2",realms:candidateRealms,reviewWallet:reviewer};
const path=config.realms.foo721;
const form={team:"Foo team",path,sample:"1",revision:"2",response:"Verified sample"};
const row={...form,applicant:sampleOwner,status:"Pending review"};
test("the approved candidate Foo checkout prepares escrow and settles a funded bid", () => {
  const id = "1";
  const state = {owner: sampleOwner, seller: "", escrow: "escrow", bid: "0", bidNonce: "0"};
  const list = messages(candidateRealms, "foo721", id, sampleOwner, state, "list", "0.02");
  assert.deepEqual(list.map(m => m.value.func), ["Prepare", "TransferFrom", "List"]);
  assert.equal(list[1].value.pkg_path, candidateRealms.foo721);
  assert.deepEqual(list[2].value.args, ["foo721", id, "20000"]);
  const listed = {...state, owner: state.escrow, seller: sampleOwner};
  const [bid] = messages(candidateRealms, "foo721", id, reviewer, listed, "bid", "0.01");
  assert.equal(bid.value.send, "10000ugnot");
  const funded = {...listed, buyer: reviewer, bid: "10000", bidNonce: "3", royalty: "0"};
  const [accept] = messages(candidateRealms, "foo721", id, sampleOwner, funded, "accept");
  assert.deepEqual(accept.value.args, ["foo721", id, "3", "10000"]);
  assert.equal(accept.value.func, "Accept");
  assert.throws(() => messages(candidateRealms, "foo721", id, reviewer, funded, "accept"), /owner/);
  assert.equal(supportsCollection({...candidateRealms, book: "other"}, "foo721"), false);
});
test("an established Adena connection reads the selected account and chain again", async () => {
  const chain = "tavern-v2-local";
  let account = {address: sampleOwner, network: {chainId: chain}};
  const adena = {
    AddEstablish: async () => ({status: "failure", code: 4001, type: "ALREADY_CONNECTED"}),
    GetAccount: async () => ({data: account})
  };
  assert.equal(await connectReviewWallet(adena, chain), sampleOwner);
  account = {...account, address: reviewer};
  assert.equal(await connectReviewWallet(adena, chain), reviewer);
  account.network = {chainId: "onyx-1"};
  await assert.rejects(connectReviewWallet(adena, chain), /Switch Adena/);
  adena.AddEstablish = async () => ({status: "failure", type: "CONNECTION_REJECTED"});
  await assert.rejects(connectReviewWallet(adena, chain), /CONNECTION_REJECTED/);
});
function fixture(action,{wallet=sampleOwner,account=wallet,chain=config.chain,rows=[],owner=sampleOwner,known=true,fields=form}={}) {
  const calls=[];
  const state={chain:config.chain,book:config.realms.book,rows,owner,known};
  const adena={
    GetAccount:async()=>({data:{address:account,network:{chainId:chain}}}),
    DoContract:async payload=>{calls.push(payload);return {data:{hash:"a".repeat(64)}};}
  };
  return {calls,run:()=>requestReview({adena,config,wallet,action,fields,read:async()=>state})};
}

test("Adena requests all four registry calls with the reviewed path, role and revision",async()=>{
  for(const [action,opts,func,args] of [
    ["apply",{},"ApplyCollection",[form.team,path,"1"]],
    ["resubmit",{rows:[{...row,status:"Rejected"}]},"ResubmitCollection",[path,"2",form.team,"1",form.response]],
    ["approve",{wallet:reviewer,rows:[row]},"ApproveRevision",[path,"2"]],
    ["reject",{wallet:reviewer,rows:[row],fields:{...form,reason:"Update the sample"}},"RejectCollection",[path,"2","Update the sample"]]
  ]){
    const f=fixture(action,opts);
    assert.equal((await f.run()).hash,"a".repeat(64));
    assert.equal(f.calls.length,1);
    assert.deepEqual(f.calls[0].messages,[{type:"/vm.m_call",value:{caller:opts.wallet??sampleOwner,pkg_path:candidateRealms.book,
      func,args,send:"",max_deposit:"1000000ugnot"}}]);
  }
});
test("network, wallet, ownership, revision and adapter mismatches never reach DoContract",async()=>{
  for(const [action,opts,reason] of [
    ["apply",{chain:"gnoland-1"},/Switch Adena/], ["apply",{account:reviewer},/wallet changed/],
    ["apply",{owner:reviewer},/owns the sample/],["apply",{rows:[row]},/already/],
    ["approve",{rows:[row]},/reviewer wallet/],["approve",{rows:[row],wallet:reviewer,known:false},/verified adapter/],
    ["approve",{rows:[{...row,revision:"3"}],wallet:reviewer},/revision changed/],
    ["resubmit",{rows:[{...row,status:"Rejected"}],wallet:reviewer},/original applicant/],
    ["reject",{rows:[row],wallet:reviewer,fields:{...form,reason:"가".repeat(129)}},/384 bytes/]
  ]){
    const f=fixture(action,opts);await assert.rejects(f.run(),reason);assert.equal(f.calls.length,0);
  }
});
test("review source manifest and network selection are bound to the verified four-realm build",async()=>{
  const bytes=await readFile(new URL("./releases/onyx-v2/demo-manifest.json",import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),measurement.manifestSha256);
  assert.equal(collectionReviewer(config),reviewer);
  for(const change of [{release:"v1"},{chain:"gnoland-1"},{realms:{...config.realms,book:"other"}}]){
    assert.equal(collectionReviewer({...config,...change}),null);
  }
});
test("inactive or unexpected book sources block registry access",async t=>{
  let status="absent", lookups=[];
  t.mock.method(globalThis,"fetch",async input=>{
    const u=new URL(input);
    if(u.pathname==="/status")return Response.json({result:{node_info:{network:"onyx-1"},sync_info:{latest_block_height:"8",catching_up:false}}});
    const key=JSON.parse(u.searchParams.get("path"));lookups.push(key);
    assert.equal(u.searchParams.get("height"),"8");
    const value=key==="vm/qpkgmeta_json"?JSON.stringify({path:candidateRealms.book,status}):"extra.gno";
    return Response.json({result:{response:{ResponseBase:{Data:Buffer.from(value).toString("base64")}}}});
  });
  await assert.rejects(readRegistry({...config,rpc:"https://fixture.invalid"},new URLSearchParams),/activation/);
  status="live";
  await assert.rejects(readRegistry({...config,rpc:"https://fixture.invalid"},new URLSearchParams),/deployed package files differ/);
  assert.ok(!lookups.includes("vm/qeval"));
});
test("Worker exposes the v2 review screen and provides only read methods",async()=>{
  const url="https://fixture.invalid/collections", request=new Request(url);
  const env={TAVERN_ONYX_RELEASE:"v2",ASSETS:{fetch:url=>new Response(new URL(url).pathname)}};
  assert.equal(await (await worker.fetch(request,env)).text(),"/applications.html");
  assert.equal((await worker.fetch(request,{...env,TAVERN_ONYX_RELEASE:"v1"})).status,404);
  assert.equal((await worker.fetch(new Request(url,{method:"POST"}),env)).status,405);
});
