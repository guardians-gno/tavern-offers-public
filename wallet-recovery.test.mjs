import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {recoveryEvidence} from "./local-history.mjs";
import {matchesInterruptedTrade} from "./web/trade.mjs";

const context={chain:"onyx-1",book:"book",collection:"stamps",id:"1",wallet:"buyer"};
const call={caller:"buyer",pkg_path:"book",func:"Bid",args:["stamps","1","10000","0"],send:"10000ugnot"};
const oldMemo="Tavern Offers · stamps #1",memo=oldMemo+" · unique-attempt";
const marker=JSON.stringify({memo,calls:[{type:"/vm.m_call",value:call}]});
function field(number,value){
  const bytes=Buffer.from(value);
  assert.ok(bytes.length<128);
  return Buffer.concat([Buffer.from([number*8+2,bytes.length]),bytes]);
}
function txBytes(type){
  const message=Buffer.concat([field(1,call.caller),field(2,call.send),field(4,call.pkg_path),field(5,call.func),
    ...call.args.map(arg=>field(6,arg))]);
  return Buffer.concat([field(1,Buffer.concat([field(1,type),field(2,message)])),field(4,memo)]);
}
test("recovery verifies receipt bytes and decodes the exact calls and memo",()=>{
  const bytes=txBytes("/vm.m_call"),hash=createHash("sha256").update(bytes).digest("hex");
  const result={tx:bytes.toString("base64")};
  assert.deepEqual(recoveryEvidence(result,hash),{memo,calls:[call]});
  assert.throws(()=>recoveryEvidence(result,"0".repeat(64)),/hash mismatch/);
  const other=txBytes("/bank.MsgSend");
  assert.throws(()=>recoveryEvidence({tx:other.toString("base64")},createHash("sha256").update(other).digest("hex")),/Unexpected message/);
});
test("only the original wallet request can use its committed success or failure to unlock",()=>{
  const hash="a".repeat(64);
  const proof={chain:"onyx-1",memo,calls:[call]};
  const match=(evidence,status="confirmed",pending=marker)=>matchesInterruptedTrade({hash,status,evidence},hash,pending,context);
  assert.ok(match(proof));assert.ok(match(proof,"failed"));assert.equal(match(proof,"pending"),false);
  for(const evidence of [{...proof,chain:"gnoland-1"},{...proof,memo:oldMemo},{...proof,memo:memo+"2"},
    ...[{caller:"seller"},{pkg_path:"other"},{func:"Cancel"},{args:["stamps","2","10000","0"]},
      {args:["stamps","1","10000","1"]},{send:"1ugnot"}].map(change=>({...proof,calls:[{...call,...change}]})),
    {...proof,calls:[call,call]}])assert.equal(match(evidence),false);
  assert.ok(match({...proof,memo:oldMemo},"confirmed","unknown"));
  assert.equal(match(proof,"confirmed","unknown"),false);
  assert.equal(match({...proof,memo:oldMemo,calls:[{...call,caller:"seller"}]},"confirmed","unknown"),false);
});

test("a free Stamps claim can only recover its own single signed call",async()=>{
  const {messages}=await import("./web/trade.mjs");
  const realms={stamps:"test/stamps",book:"test/book"};
  const state={claimAvailable:true};
  const calls=messages(realms,"stamps","1","seller",state,"claim","");
  const [entry]=calls;
  assert.deepEqual(entry.value,{caller:"seller",pkg_path:realms.stamps,func:"Claim",args:[],send:"",max_deposit:"1000000ugnot"});
  for(const [collection,id,action] of [["guardians","1","claim"],["stamps","2","claim"],["stamps","1","bid"]]){
    assert.throws(()=>messages(realms,collection,id,"seller",state,action,"0.01"));
  }
  const hash="a".repeat(64),pending=JSON.stringify({memo,calls});
  const ctx={...context,book:realms.book,realms,wallet:"seller"};
  const proof={chain:ctx.chain,memo,calls:[entry.value]};
  const match=(evidence,attempt=pending)=>matchesInterruptedTrade({hash,status:"confirmed",evidence},hash,attempt,ctx);
  assert.ok(match(proof));
  assert.equal(match(proof,"unknown"),false);
  for(const change of [{send:"1ugnot"},{caller:"buyer"},{pkg_path:"old/stamps"},{args:["1"]}]){
    assert.equal(match({...proof,calls:[{...entry.value,...change}]}),false);
  }
  assert.equal(match({...proof,calls:[entry.value,entry.value]}),false);
  assert.equal(match({...proof,memo:memo+"2"}),false);
});
