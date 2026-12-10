import inventory from "./assets/guardians-local.json" with {type:"json"};
import {snapshot,rpc} from "./rpc.mjs";
import {updatePurchaseCost} from "./wallet-performance.mjs";
import {guardianListingActions} from "./web/trade.mjs";

export function holdingQuote(id,state,wallet,cost){
  const escrowed=state.owner===state.escrow;
  if((escrowed?state.seller:state.owner)!==wallet)return null;
  const bid=BigInt(state.bid);
  const ownOffer=bid>0n && state.buyer===wallet;
  const executable=bid>0n && !ownOffer;
  const proceeds=executable?bid-BigInt(state.royalty):null;
  return {id,escrowed,ownOffer,cost:cost===undefined?null:String(cost),
    bid:bid>0n?state.bid:null,royalty:executable?state.royalty:null,
    proceeds:proceeds===null?null:String(proceeds),
    estimatedPnl:proceeds!==null && cost!==undefined?String(proceeds-cost):null};
}

async function readPositions(config,wallet,live,readState){
  const costs=new Map();
  const recent=new Map();
  // Genesis seeds may have no transfer row. Also include Guardians received
  // after genesis, even when they have never traded through the order book.
  const candidates=new Set(inventory.map(nft=>nft.id));
  for(let i=live.rows.length-1;i>=0;i--){
    const event=live.rows[i];
    if(event.collection!=="guardians")continue;
    updatePurchaseCost(costs,wallet,event);
    if(event.buyer===wallet || event.to===wallet || event.seller===wallet)candidates.add(event.id);
  }
  for(const {id,seller,...action} of guardianListingActions(live.rows)){
    if(seller!==wallet)continue;
    const actions=recent.get(id)??[];
    actions.unshift(action);
    if(actions.length>5)actions.pop();
    recent.set(id,actions);
  }
  const ids=[...candidates].sort((a,b)=>Number(a)-Number(b)),rows=[];
  for(let i=0;i<ids.length;i+=2){
    const batch=await Promise.all(ids.slice(i,i+2).map(async id=>{
      const state=await readState(config,"guardians",id);
      const row=holdingQuote(id,state,wallet,costs.get(id));
      if(!row)return null;
      return {...row,ask:row.escrowed && state.price!=="0"?state.price:null,listingHistory:recent.get(id)??[]};
    }));
    rows.push(...batch.filter(Boolean));
  }
  return rows;
}

export async function walletHoldings(config,wallet,readHistory,readState=snapshot,readRpc=rpc){
  // gnodev can evaluate VM queries against the tip even with a historical
  // height. Only publish quotes if no transactions committed during the read.
  for(let attempt=0;attempt<3;attempt++){
    const live=await readHistory();
    const rows=await readPositions(config,wallet,live,readState);
    const [head,genesis]=await Promise.all([
      readRpc(config.rpc,"/blockchain"),readRpc(config.rpc,"/blockchain",{minHeight:1,maxHeight:1})
    ]);
    const tip=head.block_metas[0].header;
    const session=Buffer.from(genesis.block_metas[0].block_id.hash,"base64").toString("hex");
    if(session===live.session && tip.chain_id===config.chain && Number(tip.height)>=live.height &&
      Number(tip.total_txs)===live.totalTransactions){
      return {chain:config.chain,view:"holdings",wallet,session,height:live.height,rows};
    }
  }
  throw Error("Local chain changed while reading holdings. Refresh to retry.");
}
