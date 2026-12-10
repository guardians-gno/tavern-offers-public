import test from "node:test";
import assert from "node:assert/strict";
import {walletPerformance} from "./wallet-performance.mjs";
import {holdingQuote,walletHoldings} from "./wallet-holdings.mjs";

const wallet="buyer";
const buy=amount=>({type:"Sale",id:"7",amount,seller:"seller",buyer:wallet,royalty:"0"});
const sell=(amount,royalty)=>({type:"Sale",id:"7",amount,seller:wallet,buyer:"next",royalty});
function record(rowid,event,session="a"){
  return {rowid,payload:JSON.stringify(event),session};
}

test("unknown acquisition cost still allows a net quote; the owner's bid cannot be accepted",()=>{
  const state={owner:wallet,escrow:"book",seller:"",bid:"301",royalty:"12",buyer:"other"};
  assert.deepEqual(holdingQuote("1",state,wallet,undefined),{id:"1",cost:null,escrowed:false,ownOffer:false,
    bid:"301",royalty:"12",proceeds:"289",estimatedPnl:null});
  assert.deepEqual(holdingQuote("1",{...state,buyer:wallet},wallet,289n),{id:"1",cost:"289",escrowed:false,ownOffer:true,
    bid:"301",royalty:null,proceeds:null,estimatedPnl:null});
  assert.equal(holdingQuote("1",state,wallet,289n).estimatedPnl,"0");
  assert.equal(holdingQuote("1",state,"other",100n),null);
});

test("a transaction during the ownership scan requires a fresh history and quote",async()=>{
  let reads=0;
  const config={chain:"tavern-guardians-local"};
  const hash=Buffer.alloc(32,1);
  const history=async()=>({session:hash.toString("hex"),height:++reads,totalTransactions:reads,
    rows:[{...buy(reads===1?"100":"400"),collection:"guardians"}]});
  const state=async(_,collection,id)=>({owner:id==="7"?wallet:"other",escrow:"book",bid:"500",royalty:"20",buyer:"other"});
  const rpc=async(_,path,params)=>({block_metas:[params?{block_id:{hash:hash.toString("base64")}}:
    {header:{chain_id:config.chain,height:3,total_txs:2}}]});
  const result=await walletHoldings(config,wallet,history,state,rpc);
  assert.equal(reads,2);assert.equal(result.height,2);assert.equal(result.rows[0].estimatedPnl,"80");
});

test("holdings use the live ask and keep the wallet's five latest listing actions",async()=>{
  const journal=[
    {type:"Listing",seller:"other",amount:"12"},buy("20"),
    ...["30","40","50","60","70"].map(amount=>({type:"Listing",seller:wallet,amount})),
    {type:"Withdrawal",seller:wallet},{type:"Listing",seller:wallet,amount:"70"}
  ].map((row,i)=>({...row,id:"7",collection:"guardians",height:i+1}));
  const hash=Buffer.alloc(32,2),height=journal.length;
  const history=async()=>({session:hash.toString("hex"),height,totalTransactions:height,rows:journal.toReversed()});
  const state=async(_,collection,id)=>({owner:id==="7"?"book":"other",escrow:"book",seller:wallet,bid:"0",price:"70",royalty:"0"});
  const rpc=async(_,path,params)=>({block_metas:[params?{block_id:{hash:hash.toString("base64")}}:
    {header:{chain_id:"local",height,total_txs:height}}]});
  const {rows:[held]}=await walletHoldings({chain:"local"},wallet,history,state,rpc);
  assert.equal(held.ask,"70");
  assert.deepEqual(held.listingHistory.map(x=>[x.previous,x.price]),
    [[null,"70"],["70",null],["60","70"],["50","60"],["40","50"]]);
});

test("each resale consumes its own purchase price, including losses and break-even",()=>{
  const visible=new Map([[2,{}],[4,{}],[6,{}]]);
  const events=[buy("25000"),sell("30000","1200"),buy("40000"),sell("32500","1300"),buy("50"),sell("51","1")];
  const totals=walletPerformance(wallet,events.map((e,i)=>record(i+1,e)),visible);
  assert.deepEqual(totals,{purchases:"65050",netProceeds:"60050",realizedPnl:"-5000",sales:3,matched:3});
  assert.deepEqual([...visible.values()].map(row=>row.realizedPnl),["3800","-8800","0"]);
});

test("a gift back and a new chain have unknown costs; a self-transfer preserves cost",()=>{
  const transfer=from=>({type:"Transfer",id:"7",from,to:wallet});
  const events=[record(1,buy("100")),record(2,transfer(wallet)),record(3,sell("120","5")),
    record(4,buy("120")),record(5,transfer("donor")),record(6,sell("200","10")),
    record(7,buy("150")),record(8,sell("100","0"),"b")];
  assert.deepEqual(walletPerformance(wallet,events,new Map()),
    {purchases:"370",netProceeds:"405",realizedPnl:"15",sales:3,matched:1});
});

test("missing historical royalties do not manufacture a payout or profit",()=>{
  for(const royalty of [undefined,"101"]){
    const result=walletPerformance(wallet,[record(1,buy("90")),record(2,sell("100",royalty))],new Map());
    assert.deepEqual(result,{purchases:"90",netProceeds:null,realizedPnl:null,sales:1,matched:0});
  }
});

test("full-history totals stay exact beyond a page and beyond Number precision",()=>{
  const records=Array.from({length:52},(_,i)=>record(i+1,i%2?sell("900000000000000","1"):buy("900000000000000")));
  const visible=new Map([[52,{}]]);
  assert.deepEqual(walletPerformance(wallet,records,visible),
    {purchases:"23400000000000000",netProceeds:"23399999999999974",realizedPnl:"-26",sales:26,matched:26});
  assert.equal(visible.get(52).realizedPnl,"-1");
  assert.deepEqual(walletPerformance(wallet,[],new Map()),{purchases:"0",netProceeds:"0",realizedPnl:"0",sales:0,matched:0});
});
