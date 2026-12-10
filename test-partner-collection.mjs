// Exercise the same application and checkout endpoints as the partner UI.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as delay} from "node:timers/promises";
import {partnerRealms} from "./web/trade.mjs";
import {randomBytes} from "node:crypto";
import {query,rpc} from "./rpc.mjs";

const existing=process.argv.includes("--demo");
const port=existing?Number(process.env.PORT||5334):5332;
const rpcPort=existing?Number(process.env.TAVERN_PARTNER_RPC_PORT||28674):28672;
const operatorKey=existing?process.env.TAVERN_OPERATOR_KEY:randomBytes(32).toString("hex");
const origin="http://127.0.0.1:"+port, node="http://127.0.0.1:"+rpcPort;
async function request(path,body,credential){
  const options=body===undefined?{}:{method:"POST",headers:{origin,"Content-Type":"application/json",...(credential?{Authorization:"Bearer "+credential}:{})},body:JSON.stringify(body)};
  const response=await fetch(origin+path,options);
  const data=await response.json();
  if(!response.ok)throw Error(data.error);
  return data;
}
let server,exited;
try {
  if(!existing){
    if(await fetch(origin+"/config").then(()=>true,()=>false))throw Error("Test HTTP port in use.");
    server=spawn(process.execPath,["server.mjs"],{stdio:["ignore","ignore","inherit"],env:{...process.env,
      TAVERN_REVIEW_HISTORY_DB:":memory:",TAVERN_OPERATOR_KEY:operatorKey,TAVERN_PARTNER_LOCAL:"1",PORT:String(port),TAVERN_PARTNER_RPC_PORT:String(rpcPort)}});
    exited=once(server,"exit");
    const end=Date.now()+120000;
    while(!(await fetch(origin+"/config").then(r=>r.ok,()=>false))){
      if(server.exitCode!==null || server.signalCode || Date.now()>=end)throw Error("Partner server failed to start.");
      await delay(200);
    }
  }
  const config=await request("/config");
  assert.equal(config.chain,"tavern-partners-local");
  const {buyer,seller}=config.accounts;
  assert.notEqual(buyer,seller);
  assert.deepEqual(await request("/collection-applications"),[]);
  const apply=(role,path,sample="1")=>request("/collection-applications",{team:"External NFT demo",role,path,sample});
  await apply("buyer","gno.land/r/another_team/art");
  assert.equal((await request("/collection-applications"))[0].status,"Pending review");
  await assert.rejects(()=>request("/state?collection=art&id=1"),/Unknown item/);
  const approve=(path,credential,role="operator",revision="1")=>request("/collection-decisions",{path,role,revision},credential);
  await assert.rejects(()=>approve("gno.land/r/another_team/art",operatorKey),/No reviewed resale adapter/);
  const runs=[];
  for(const [collection,partnerPath] of Object.entries(partnerRealms)){
    const item="?collection="+collection+"&id=1";
    const state=()=>request("/state"+item);
    async function trade(role,action,amount){
      const seen=JSON.stringify(await state());
      return (await request("/local-trade"+item,{role,action,amount,seen})).hash;
    }
    await assert.rejects(state,/application required/);
    await assert.rejects(()=>apply("buyer",partnerPath),/sample token owner required/);
    const application=(await apply("seller",partnerPath)).hash;
    const review=await request("/collection-review?"+new URLSearchParams({path:partnerPath}));
    assert.equal(review.eligible,true);assert.equal(review.owner,seller);assert.equal(review.status,"Pending review");
    assert.deepEqual((await request("/catalog"+item)).ids,[]);
    await assert.rejects(state,/application required/);
    await assert.rejects(()=>approve(partnerPath),/operator key/);
    await assert.rejects(()=>approve(partnerPath,operatorKey,"seller"),/operator wallet required/);
    assert.equal((await request("/collection-review?"+new URLSearchParams({path:partnerPath}))).status,"Pending review");
    let revision="1", changes;
    if(collection==="eventix"){
      const reason="Please confirm the event number | include its 0% royalty policy.";
      const response="Event 1 uses the local resale extension.\nCreator royalty is 0%.";
      const getReview=()=>request("/collection-review?"+new URLSearchParams({path:partnerPath}));
      const reject=(role,reasonText,expected="1")=>request("/collection-decisions",{path:partnerPath,
        decision:"reject",revision:expected,role,reason:reasonText},operatorKey);
      const revise=(role,note,sample="1",expected="1")=>request("/collection-applications",{path:partnerPath,action:"resubmit",
        role,revision:expected,response:note,team:"Eventix local ticket team",sample});
      async function checkTradingBlocked(){
        assert.deepEqual((await request("/catalog"+item)).ids,[]);
        for(const [role,action] of [["seller","list"],["buyer","bid"],["seller","accept"]]){
          await assert.rejects(()=>request("/local-trade"+item,{role,action,amount:"0.01",seen:"{}"}),/application required/);
        }
        assert.ok((await query(node,"vm/qeval",partnerPath+'.OwnerOf("1")')).includes(seller));
      }
      await assert.rejects(()=>revise("seller",response),/rejected application revision required/);
      await assert.rejects(()=>reject("buyer",reason),/operator wallet required/);
      await assert.rejects(()=>reject("operator","   "),/note of 1 to 384 bytes/);
      const rejection=(await reject("operator",reason)).hash;
      let row=await getReview();
      assert.equal(row.status,"Rejected");assert.equal(row.rejection,reason);assert.equal(row.eligible,false);
      await checkTradingBlocked();
      await assert.rejects(()=>approve(partnerPath,operatorKey),/Awaiting changes/);
      await assert.rejects(()=>revise("buyer",response),/original applicant wallet required/);
      await assert.rejects(()=>revise("seller",""),/note of 1 to 384 bytes/);
      const resubmission=(await revise("seller",response)).hash;
      row=await getReview();
      assert.equal(row.status,"Pending review");assert.equal(row.revision,"2");assert.equal(row.rejection,reason);
      assert.equal(row.applicant,seller);assert.equal(row.response,response);assert.equal(row.team,"Eventix local ticket team");
      await assert.rejects(()=>revise("seller",response),/rejected application revision required/);
      await assert.rejects(()=>approve(partnerPath,operatorKey),/pending application revision required/);
      await assert.rejects(()=>reject("operator",reason),/pending application revision required/);
      await checkTradingBlocked();
      revision=row.revision;
      const secondReason="Specify which ticket is included.";
      const secondResponse="Ticket event_1_ticket_1 is included in this application.";
      const secondRejection=(await reject("operator",secondReason,revision)).hash;
      const secondResubmission=(await revise("seller",secondResponse,"1",revision)).hash;
      revision=(await getReview()).revision;
      assert.equal(revision,"3");
      const pending=await request("/collection-history?"+new URLSearchParams({path:partnerPath}));
      assert.equal(pending.rounds[0].status,"Pending review");
      assert.equal(pending.rounds[0].steps[0].hash,secondResubmission);
      changes={rejection,resubmission,reason,response,secondRejection,secondResubmission,secondReason,secondResponse,revision};
    }
    const approval=(await approve(partnerPath,operatorKey,"operator",revision)).hash;
    const approvalTx=await rpc(node,"/tx",{hash:"0x"+approval});
    assert.ok(approvalTx.tx_result.ResponseBase.Events.some(e=>e.type==="CollectionApproved" &&
      e.attrs.some(a=>a.key==="operator" && a.value===config.accounts.operator)));
    await assert.rejects(()=>approve(partnerPath,operatorKey),/Approved for trading/);
    assert.deepEqual((await request("/catalog"+item)).ids,["1"]);
    const accepted=(await request("/collection-applications")).find(row=>row.path===partnerPath);
    assert.equal(accepted.status,"Approved");assert.equal(accepted.applicant,seller);
    await assert.rejects(()=>apply("seller",partnerPath),/already submitted/);
    assert.equal((await state()).owner,seller);
    const listing=await trade("seller","list","0.02");
    const listed=await state();
    assert.equal(listed.owner,listed.escrow);assert.equal(listed.seller,seller);assert.equal(listed.price,"20000");
    const offer=await trade("buyer","bid","0.01");
    const funded=await state();
    assert.equal(funded.buyer,buyer);assert.equal(funded.bid,"10000");
    const balance=async address=>BigInt(/(\d+)ugnot/.exec(JSON.parse(await query(node,"auth/accounts/"+address)).BaseAccount.coins)?.[1]??0);
    const escrowBefore=await balance(funded.escrow);
    const sale=await trade("seller","accept");
    const receipt=await request("/receipt"+item+"&hash="+sale+"&recovery=1");
    assert.equal(receipt.status,"confirmed");assert.equal(receipt.hash,sale);
    assert.equal(receipt.evidence.chain,config.chain);
    assert.deepEqual(receipt.sales,[{collection,token:"1",buyer,seller,gross:"10000",royalty:"0"}]);
    const after=await state();
    assert.equal(after.owner,buyer);assert.equal(after.bid,"0");assert.equal(after.price,"0");
    assert.equal(escrowBefore-await balance(funded.escrow),10000n);
    const owner=await query(node,"vm/qeval",partnerPath+'.OwnerOf("1")',receipt.height);
    assert.ok(owner.includes('"'+buyer+'"'));
    const raw=await rpc(node,"/tx",{hash:"0x"+sale});
    assert.equal(raw.tx_result.ResponseBase.Error,null);
    const events=raw.tx_result.ResponseBase.Events;
    assert.ok(events.some(e=>e.type==="Transfer" && e.attrs.some(a=>a.key==="to" && a.value===buyer)));
    const historyQuery=(extra={})=>request("/collection-history?"+new URLSearchParams({path:partnerPath,...extra}));
    const history=await historyQuery();
    const expected=changes?[
      ["3","Approved",[changes.secondResubmission,approval]],
      ["2","Rejected",[changes.resubmission,changes.secondRejection]],
      ["1","Rejected",[application,changes.rejection]]
    ]:[["1","Approved",[application,approval]]];
    assert.deepEqual(history.rounds.map(r=>[r.revision,r.status,r.steps.map(s=>s.hash)]),expected);
    const trading=history.rounds.find(r=>r.status==="Approved").trades.rows;
    assert.deepEqual(trading.map(t=>t.hash),[listing,offer,sale]);
    assert.ok(trading.every(t=>t.path===partnerPath && t.sample==="1"));
    assert.deepEqual(trading.at(-1).transfer,{tokenId:collection==="eventix"?"event_1_ticket_1":"1",from:listed.escrow,to:buyer});
    if(changes){
      assert.deepEqual(history.rounds.flatMap(r=>r.steps.map(s=>s.note??null)),
        [changes.secondResponse,null,changes.response,changes.secondReason,null,changes.reason]);
      assert.deepEqual((await historyQuery({before:"3"})).rounds,history.rounds.slice(1));
    }
    for(const round of history.rounds){
      for(const step of round.steps){
        const lookup={tx:step.hash,stage:step.stage,revision:round.revision,session:history.session};
        const receipt=await historyQuery(lookup);
        assert.deepEqual(receipt.step,step);
        const proof=await request("/receipt?recovery=1&hash="+step.hash);
        assert.equal(proof.status,"confirmed");assert.equal(String(step.height),String(proof.height));
        assert.equal(proof.evidence.chain,history.chain);assert.equal(proof.evidence.calls[0].func,step.method);
        assert.equal(proof.evidence.calls[0].caller,step.actor);assert.equal(proof.evidence.calls[0].pkg_path,config.realms.book);
      }
    }
    const scope={tx:approval,revision,stage:"Approved",session:history.session};
    for(const invalid of [{...scope,tx:sale},{...scope,stage:"Rejected"},{...scope,path:"gno.land/r/another_team/art"},
      {...scope,session:"00".repeat(32)}])await assert.rejects(()=>historyQuery(invalid),/No matching review record/);
    runs.push({chain:config.chain,collection:partnerPath,id:"1",seller,buyer,operator:config.accounts.operator,application,...changes,approval,listing,offer,sale,
      height:receipt.height,grossUgnot:"10000",royaltyUgnot:"0",ownerAfterSale:buyer,
      history:origin+"/collections/history?"+new URLSearchParams({path:partnerPath,session:history.session}),
      receipt:origin+"/"+item+"&tx="+sale+"#history"});
  }
  console.log(JSON.stringify(runs,null,2));
}finally{
  if(server && server.exitCode===null && !server.signalCode){server.kill("SIGTERM");await exited;}
}
