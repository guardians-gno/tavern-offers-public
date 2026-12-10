import assert from "node:assert/strict";
import {catalogPage, pageSize} from "./catalog.mjs";
import {localChain} from "./local-chain.mjs";
import {snapshot,query,rpc} from "./rpc.mjs";
import {messages} from "./web/trade.mjs";

const chain=await localChain(28657);
try {
  const {buyer,seller}=chain.accounts;
  for(const collection of ["guardians","stamps"]){
    const read=()=>snapshot(chain,collection,"1");
    const trade=async(role,action,amount)=>{
      const before=await read();
      const tx=messages(chain.realms,collection,"1",chain.accounts[role],before,action,amount);
      const hash=await chain.sign(role,tx);
      const receipt=await rpc(chain.rpc,"/tx",{hash:"0x"+hash});
      assert.equal(receipt.tx_result.ResponseBase.Error,null);
      return receipt.tx_result.ResponseBase.Events || [];
    };
    assert.equal((await read()).owner,seller);
    await trade("buyer","bid","5");
    assert.equal((await read()).bid,"5000000");
    const balance=async address=>BigInt(/(\d+)ugnot/.exec(JSON.parse(await query(chain.rpc,"auth/accounts/"+address)).BaseAccount.coins)?.[1]??0);
    const escrow=(await read()).escrow, funded=await balance(escrow);
    const activeOffer = await read();
    async function expectRejected(role, realm, func, args, reason, send="") {
      const before = await read();
      const escrowBefore = await balance(escrow);
      const message = {type:"/vm.m_call",value:{
        caller:chain.accounts[role],pkg_path:realm,func,args,send,max_deposit:"1000000ugnot"
      }};
      await assert.rejects(() => chain.sign(role,[message]), {message:new RegExp(reason)});
      assert.deepEqual(await read(), before, func+" rejection changed the order or owner");
      assert.equal(await balance(escrow), escrowBefore, func+" rejection changed escrow funds");
    }
    await expectRejected("seller", chain.realms.book, "Cancel", [collection,"1",activeOffer.bidNonce], "offer changed or not yours");
    await expectRejected("buyer", chain.realms.book, "Prepare", [collection,"1"], "token owner required");
    await expectRejected("buyer", chain.realms.book, "Bid", [collection,"1","6000000",activeOffer.bidNonce], "exact GNOT payment required", "5999999ugnot");
    if (collection === "stamps") {
      await expectRejected("buyer", chain.realms.stamps, "Claim", [], "unexpected payment", "1ugnot");
      await expectRejected("seller", chain.realms.stamps, "TransferFrom", [seller,buyer,"1"], "unexpected payment", "1ugnot");
    }
    await trade("buyer","cancel");
    assert.equal((await read()).bid,"0");
    assert.equal(await balance(escrow),funded-5000000n);
    await trade("buyer","bid","10");
    const previous=await read();
    const stale=messages(chain.realms,collection,"1",seller,previous,"accept","");
    await trade("buyer","bid","11");
    assert.equal(await balance(escrow),funded+6000000n);
    await assert.rejects(()=>chain.sign("seller",stale));
    assert.equal((await read()).owner,seller,"failed settlement must roll back the preceding deposit");
    assert.equal((await read()).bid,"11000000");
    const quote=await read(),fee=collection==="guardians"?"440000":"0";
    assert.equal(quote.royalty,fee);
    const before=await balance(seller);
    const creator="g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
    const creatorBefore=await balance(creator);
    const events=await trade("seller","accept");
    assert.ok(events.some(e=>e.type==="Sale" && e.attrs.some(a=>a.key==="royalty" && a.value===fee)));
    assert.equal((await read()).owner,buyer);
    assert.equal((await read()).bid,"0");
    assert.ok(await balance(seller)>before);
    assert.equal(await balance(creator)-creatorBefore,BigInt(fee));
    assert.equal(await balance(escrow),funded-5000000n);
    await trade("buyer","list","12");
    await expectRejected("seller", chain.realms.book, "Withdraw", [collection,"1"], "seller deposit required");
    await trade("buyer","withdraw");
    assert.equal((await read()).owner,buyer);
    await trade("buyer","list","12");
    await trade("seller","buy");
    assert.equal((await read()).owner,seller);
    console.log(collection+": signed offer, cancellation, acceptance, royalty, withdrawal and fixed-price sale passed");
  }
  // Seeded Stamps #1 and #2 already exist. Cross the first catalog page with real claims.
  const claim={type:"/vm.m_call",value:{caller:buyer,pkg_path:chain.realms.stamps,func:"Claim",args:[],send:"",max_deposit:"1000000ugnot"}};
  await chain.sign("buyer",Array(pageSize-1).fill(claim));
  const first=await catalogPage(chain,"stamps",0);
  assert.equal(first.nextAfter,pageSize);
  const last=await catalogPage(chain,"stamps",first.nextAfter);
  assert.deepEqual(last.ids,[String(pageSize+1)]);
  assert.equal(last.nextAfter,null);
  assert.equal((await snapshot(chain,"stamps",last.ids[0])).owner,buyer);
  assert.deepEqual((await catalogPage(chain,"guardians",0)).ids,["1","2"]);
  console.log("Discovered minted tokens beyond the first page and verified their ownership");

  // At supply 99 a two-claim transaction must fail atomically. A single claim still fits.
  for(let minted=pageSize+1; minted<99;){
    const count=Math.min(pageSize,99-minted);
    await chain.sign("buyer",Array(count).fill(claim));
    minted+=count;
  }
  const lastPage=()=>catalogPage(chain,"stamps",96);
  await assert.rejects(()=>chain.sign("buyer",[claim,claim]),/pilot supply exhausted/);
  assert.deepEqual((await lastPage()).ids,["97","98","99"]);
  await chain.sign("buyer",[claim]);
  await assert.rejects(()=>chain.sign("buyer",[claim]),/pilot supply exhausted/);
  assert.deepEqual((await lastPage()).ids,["97","98","99","100"]);
  assert.equal((await snapshot(chain,"stamps","100")).owner,buyer);
  console.log("Signed claims verified the 100-Stamp cap, batch rollback and final owner.");

} finally { chain.close(); }
