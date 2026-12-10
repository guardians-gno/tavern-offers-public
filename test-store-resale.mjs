import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {localChain} from "./local-chain.mjs";
import {localStore} from "./store-rehearsal.mjs";
import {openGuardianArchive} from "./guardian-archive.mjs";
import {collectorAsks,messages} from "./web/trade.mjs";
import {query} from "./rpc.mjs";

const chain=await localChain(28667,true,true);
const directory=await mkdtemp(join(tmpdir(),"tavern-store-test-"));
const archive=openGuardianArchive(chain,join(directory,"history.sqlite"));
try {
  const {buyer,seller,merchant}=chain.accounts,id="559",ask=80000000;
  const store=localStore(chain,async token=>token===id?ask:null);
  await assert.rejects(store.prepare("558"),/no active store listing/);
  await Promise.all([store.prepare(id),store.prepare(id)]);
  const state=()=>store.state("guardians",id);
  const order=await state();
  const buy=messages(chain.realms,"guardians",id,buyer,order,"buy");
  assert.equal(order.storeOrder,true);
  assert.deepEqual(buy[0].value.args,[id,order.listNonce,String(ask)]);
  for(const field of ["nonce","amount"]){
    const stale=structuredClone(buy);
    if(field==="nonce")stale[0].value.args[1]="0";
    else stale[0].value.send="1ugnot";
    await assert.rejects(chain.sign("buyer",stale),/stale order|exact payment required/);
    assert.deepEqual(await state(),order);
  }
  const purchase=await chain.sign("buyer",buy);
  await assert.rejects(chain.sign("buyer",buy),/order not found/);
  const held=await state();assert.equal(held.owner,buyer);assert.ok(!held.storeOrder);
  const holdings=async address=>(await archive.read(new URLSearchParams({wallet:address,view:"holdings"}))).rows;
  const acquired=(await holdings(buyer)).find(row=>row.id===id);
  assert.equal(acquired.cost,String(ask));assert.equal(acquired.proceeds,null);
  await chain.sign("seller",messages(chain.realms,"guardians",id,seller,held,"bid","85"));
  const reviewed=await state();
  const staleAcceptance=messages(chain.realms,"guardians",id,buyer,reviewed,"accept");
  await chain.sign("seller",messages(chain.realms,"guardians",id,seller,reviewed,"cancel"));
  await chain.sign("seller",messages(chain.realms,"guardians",id,seller,await state(),"bid","90"));
  await assert.rejects(chain.sign("buyer",staleAcceptance),/offer changed/);
  assert.equal((await state()).owner,buyer);
  const funded=await state();
  const quoted=await archive.read(new URLSearchParams({wallet:buyer,view:"holdings"}));
  const position=quoted.rows.find(n=>n.id===id);
  assert.equal(position.cost,String(ask));assert.equal(position.estimatedPnl,"6400000");
  const resale=await chain.sign("buyer",messages(chain.realms,"guardians",id,buyer,funded,"accept"));
  assert.equal((await state()).owner,seller);
  assert.equal((await holdings(buyer)).some(row=>row.id===id),false);
  assert.equal((await holdings(seller)).find(row=>row.id===id).cost,"90000000");
  assert.equal(await query(chain.rpc,"vm/qeval",chain.realms.guardians+'.OwnerOf("559").String()'),'("'+seller+'" string)');
  const trades=await archive.read(new URLSearchParams({wallet:buyer}));
  assert.deepEqual(trades.rows.map(t=>t.hash),[resale,purchase]);
  assert.equal(trades.rows[0].realizedPnl,"6400000");
  assert.equal(trades.summary.purchases,String(ask));assert.equal(trades.summary.netProceeds,"86400000");
  for(const [hash,from,to,gross,royalty] of [[purchase,merchant,buyer,"80000000","3200000"],[resale,buyer,seller,"90000000","3600000"]]){
    const receipt=await archive.read(new URLSearchParams({hash,session:trades.currentSession}));
    assert.equal(receipt.sales.length,1);
    const sale=receipt.sales[0];
    assert.equal(sale.token,id);assert.equal(sale.gross,gross);assert.equal(sale.royalty,royalty);
    assert.equal(sale.seller,from);assert.equal(sale.buyer,to);
  }
  // The new owner's 90 GNOT cost follows the token into listing escrow.
  await chain.sign("buyer",messages(chain.realms,"guardians",id,buyer,await state(),"bid","72"));
  await chain.sign("seller",messages(chain.realms,"guardians",id,seller,await state(),"list","100"));
  const oldBuy=messages(chain.realms,"guardians",id,buyer,await state(),"buy");
  await chain.sign("seller",messages(chain.realms,"guardians",id,seller,await state(),"list","105.25"));
  await assert.rejects(chain.sign("buyer",oldBuy),/listing changed/);
  const listed=await state();assert.equal(listed.owner,listed.escrow);assert.equal(listed.seller,seller);
  assert.throws(()=>messages(chain.realms,"guardians",id,seller,listed,"buy"),/Listing unavailable/);
  const positionForSale=(await holdings(seller)).find(n=>n.id===id);
  assert.equal(positionForSale.cost,"90000000");assert.equal(positionForSale.escrowed,true);
  assert.equal(positionForSale.ask,"105250000");
  assert.deepEqual(positionForSale.listingHistory.map(({previous,price})=>[previous,price]),
    [["100000000","105250000"],[null,"100000000"]]);
  for(const action of positionForSale.listingHistory){
    const receipt=await archive.read(new URLSearchParams({session:trades.currentSession,hash:action.hash}));
    assert.deepEqual(receipt.listings,[{id,seller,...action}]);
    assert.deepEqual(receipt.sales,[]);
  }
  const purchaseCall=messages(chain.realms,"guardians",id,buyer,listed,"buy");
  assert.throws(()=>messages(chain.realms,"guardians",id,buyer,listed,"withdraw"),/No deposit to withdraw/);
  const withdrawal=messages(chain.realms,"guardians",id,seller,listed,"withdraw");
  const cancelled=await chain.sign("seller",withdrawal);
  await assert.rejects(chain.sign("buyer",purchaseCall),/listing changed/);
  await assert.rejects(chain.sign("seller",withdrawal),/seller deposit required/);
  const returned=await state();
  assert.equal(returned.owner,seller);assert.equal(returned.price,"0");assert.equal(returned.seller,"");
  assert.equal(returned.bid,"72000000");assert.equal(returned.buyer,buyer);assert.equal(returned.bidNonce,listed.bidNonce);
  assert.equal(await query(chain.rpc,"vm/qeval",chain.realms.guardians+'.OwnerOf("559").String()'),'("'+seller+'" string)');
  assert.throws(()=>messages(chain.realms,"guardians",id,buyer,returned,"buy"),/Listing unavailable/);
  const afterCancel=await archive.read(new URLSearchParams());
  assert.ok(afterCancel.rows.some(row=>row.hash===cancelled && row.type==="Withdrawal" && row.id===id));
  assert.equal(collectorAsks(afterCancel.rows)[id],undefined);
  const returnedHolding=(await holdings(seller)).find(row=>row.id===id);
  assert.equal(returnedHolding.escrowed,false);assert.equal(returnedHolding.cost,"90000000");
  assert.equal(returnedHolding.ask,null);
  assert.equal(returnedHolding.listingHistory[0].price,null);
  assert.equal(returnedHolding.listingHistory[0].previous,"105250000");
  assert.equal((await archive.read(new URLSearchParams({wallet:seller}))).summary.sales,0);
  await chain.sign("seller",messages(chain.realms,"guardians",id,seller,returned,"list","105.25"));
  await assert.rejects(chain.sign("buyer",purchaseCall),/listing changed/);
  const freshBuy=messages(chain.realms,"guardians",id,buyer,await state(),"buy");
  const fixed=await chain.sign("buyer",freshBuy);
  assert.equal((await state()).owner,buyer);assert.equal((await state()).price,"0");
  await assert.rejects(chain.sign("buyer",freshBuy),/listing changed/);
  const receipt=await archive.read(new URLSearchParams({hash:fixed}));
  assert.deepEqual(receipt.sales,[{collection:"guardians",token:id,gross:"105250000",royalty:"4210000",buyer,seller}]);
  const sellerTrades=await archive.read(new URLSearchParams({wallet:seller}));
  assert.equal(sellerTrades.rows.find(r=>r.hash===fixed).realizedPnl,"11040000");
  assert.equal(sellerTrades.summary.netProceeds,"101040000");
  const newOwner=(await holdings(buyer)).find(n=>n.id===id);
  assert.equal(newOwner.cost,"105250000");assert.deepEqual(newOwner.listingHistory,[]);
  const listings=(wallet,before)=>archive.read(new URLSearchParams({wallet,view:"listings",...(before?{before}:{})}));
  const sellerActions=await listings(seller);
  assert.deepEqual(sellerActions.rows.map(a=>[a.previous,a.price]),[
    [null,"105250000"],["105250000",null],["100000000","105250000"],[null,"100000000"]]);
  assert.equal(sellerActions.next,null);
  // Cross a page boundary within a block. Multiple updates may share the same transaction hash.
  await chain.sign("buyer",messages(chain.realms,"guardians",id,buyer,await state(),"list","100"));
  const escrowed=await state();
  for(let start=101;start<=126;start+=5){
    const updates=Array.from({length:Math.min(5,127-start)},(_,i)=>messages(chain.realms,"guardians",id,buyer,escrowed,"list",String(start+i))).flat();
    await chain.sign("buyer",updates);
  }
  const page1=await listings(buyer);
  assert.equal(page1.rows.length,25);assert.ok(page1.next);
  await chain.sign("buyer",messages(chain.realms,"guardians",id,buyer,escrowed,"list","127"));
  const page2=await listings(buyer,page1.next);
  assert.equal(page2.next,null);
  assert.deepEqual([...page1.rows,...page2.rows].map(a=>a.price),Array.from({length:27},(_,i)=>String((126-i)*1000000)));
  console.log("Guardians #559: repricing, cancellation, NFT return and same-price relisting verified. Stale purchases were rejected and the final sale matched its receipt and realized P&L.");
} finally {archive.close();chain.close();await rm(directory,{recursive:true,force:true});}
