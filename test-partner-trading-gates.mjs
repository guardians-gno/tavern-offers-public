// Call the realm directly so checkout validation cannot mask a missing trading gate.
import assert from "node:assert/strict";
import {localChain} from "./local-chain.mjs";
import {applications,decideApplication,submitApplication} from "./partner-applications.mjs";
import {query} from "./rpc.mjs";

const chain=await localChain(28677,false,false,null,true);
try{
  const path=chain.realms.eventix;
  const token=["eventix","1"];
  const application={role:"seller",team:"Eventix rehearsal",path,sample:"1"};
  const book=chain.realms.book;
  function sign(role,func,args,send=""){
    return chain.sign(role,[{type:"/vm.m_call",value:{
      caller:chain.accounts[role],pkg_path:book,func,args,send,max_deposit:"1000000ugnot"
    }}]);
  }
  const balance=async address=>JSON.parse(await query(chain.rpc,"auth/accounts/"+address)).BaseAccount.coins;
  const address=(await query(chain.rpc,"vm/qeval",book+".Address()")).match(/"(g1[a-z0-9]+)"/)[1];
  // Establish a bank account for the book; unrelated bids must keep their escrow.
  await sign("buyer","Bid",["stamps","1","25000","0"],"25000ugnot");
  const escrow=await balance(address);
  async function blocked(status){
    assert.equal((await applications(chain))[0].status,status);
    await assert.rejects(()=>sign("seller","Prepare",token),/collection application required/);
    await assert.rejects(()=>sign("buyer","Bid",[...token,"10000","0"],"10000ugnot"),/collection application required/);
    assert.equal(await balance(address),escrow);
    assert.ok((await query(chain.rpc,"vm/qeval",path+'.OwnerOf("1")')).includes(chain.accounts.seller));
  }
  await submitApplication(chain,application);
  await decideApplication(chain,{decision:"reject",path,revision:"1",reason:"Identify the event."});
  await blocked("Rejected");
  await assert.rejects(()=>sign("operator","ApproveCollection",[path]),/pending application revision required/);
  await submitApplication(chain,{...application,action:"resubmit",revision:"1",response:"Event 1, general admission."});
  await blocked("Pending review");
  await assert.rejects(()=>sign("operator","ApproveCollection",[path]),/pending application revision required/);
  await sign("operator","ApproveRevision",[path,"2"]);
  await sign("buyer","Bid",[...token,"10000","0"],"10000ugnot");
  assert.notEqual(await balance(address),escrow);
  await assert.rejects(()=>sign("operator","RejectCollection",[path,"2","Late decision"]),/pending application revision required/);
  console.log("Direct wallet calls confirmed blocked listings and funded bids in both states, preserved escrow and a funded bid after approval.");
}finally{
  chain.close();
}
