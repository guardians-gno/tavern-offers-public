import {localActivityReader} from "./local-history.mjs";
import {collectionNames as collections,supportsCollection,validItemId} from "./web/trade.mjs";
const endpoint="https://indexer.onyx.testnets.gno.land/graphql/query";
const limit=100;
async function graphql(query,variables={}){
  const url=new URL(endpoint);url.searchParams.set("query",query);url.searchParams.set("variables",JSON.stringify(variables));
  const res=await fetch(url,{signal:AbortSignal.timeout(12000)});
  if(!res.ok) throw Error("History index unavailable.");
  const result=await res.json();
  if(result.errors?.length || !result.data) throw Error("History index could not complete the query.");
  return result.data;
}

export function storeSettlement(realms,events,calls,merchant){
  if(!realms.store || !merchant)return [];
  const result=[];
  for(const e of events.filter(e=>e.pkg_path===realms.store && e.type==="StorePurchased")){
    const a=Object.fromEntries(e.attrs.map(a=>[a.key,a.value]));
    if(!calls.some(c=>c.pkg_path===realms.store && c.func==="Buy" && c.caller===a.buyer &&
      c.args[0]===a.tokenId && c.args[1]===a.nonce && c.args[2]===a.price))throw Error("Unmatched store settlement.");
    result.push({collection:"guardians",token:a.tokenId,gross:a.price,royalty:a.royalty,buyer:a.buyer,seller:merchant,venue:"Store"});
  }
  return result;
}
export function activityRows(realms,tx,events,calls,merchant){
  const rows=[];
  function add(type,collection,id,fields={}){
    if(!supportsCollection(realms,collection)|| !validItemId(collection,id))return;
    rows.push({...tx,type,collection,id,...fields});
  }
  const attrs=e=>Object.fromEntries(e.attrs.map(a=>[a.key,a.value]));
  for(const sale of storeSettlement(realms,events,calls,merchant)){
    add("Sale",sale.collection,sale.token,{amount:sale.gross,royalty:sale.royalty,buyer:sale.buyer,seller:sale.seller,venue:sale.venue});
  }
  const bookCalls=calls.filter(c=>c?.pkg_path===realms.book);
  for(const e of events.filter(e=>e.pkg_path===realms.book && e.attrs)){
    const a=attrs(e);
    if(e.type==="Sale") add("Sale",a.collection,a.token,{amount:a.gross,royalty:a.royalty,buyer:a.buyer,seller:a.seller});
    if(e.type==="OfferPlaced" || e.type==="OfferCancelled"){
      const call=bookCalls.find(c=>c.func===(e.type==="OfferPlaced"?"Bid":"Cancel")&&c.args[0]===a.collection&&c.args[1]===a.token);
      add(e.type==="OfferPlaced"?"Offer":"Cancellation",a.collection,a.token,{amount:a.amount,buyer:call?.caller});
    }
  }
  for(const c of bookCalls){
    if(c.func==="List") add("Listing",c.args[0],c.args[1],{amount:c.args[2],seller:c.caller});
    if(c.func==="Withdraw") add("Withdrawal",c.args[0],c.args[1],{seller:c.caller});
  }
  for(const e of events.filter(e=>e.type==="Transfer" && e.attrs)){
    const a=attrs(e);
    const collection=Object.keys(collections).find(k=>a.token?.startsWith(realms[k]+"."));
    if(!collection)continue;
    if(a.from && rows.some(r=>r.collection===collection && r.id===a.tokenId && ["Sale","Listing","Withdrawal"].includes(r.type)))continue;
    add(a.from?"Transfer":"Mint",collection,a.tokenId,{from:a.from,to:a.to});
  }
  return rows;
}

export async function onyxHistory(config){
  const where={block_height:{gt:1368146},success:{eq:true},
    _or:Object.values(config.realms).map(path=>({messages:{value:{MsgCall:{pkg_path:{eq:path}}}}}))};
  const result=await graphql(`query MarketHistory($where:FilterTransaction!, $limit:Int!){
    latestBlockHeight getTransactions(limit:$limit,order:{heightAndIndex:DESC},where:$where) {
    hash index block_height messages{value{... on MsgCall{caller pkg_path func args}}}
    response{events{... on GnoEvent{type pkg_path attrs{key value}}}}}}`,{where,limit});
  const txs=result.getTransactions;
  const heights=[...new Set([result.latestBlockHeight,...txs.map(tx=>tx.block_height)])];
  const blocks={};
  for(let i=0;i<heights.length;i+=20){
    const fields=heights.slice(i,i+20).map(h=>'h'+Number(h)+': getBlocks(where:{height:{eq:'+Number(h)+'}}){height chain_id time}');
    Object.assign(blocks,await graphql("{"+fields.join(" ")+"}"));
  }
  const times=new Map(heights.map(h=>{
    const b=blocks["h"+h]?.[0];
    if(b?.chain_id!==config.chain||b.height!==h||!Number.isFinite(Date.parse(b.time)))throw Error("History block unavailable.");
    return [h,b.time];
  }));
  return {height:result.latestBlockHeight,scope:"Latest 100 indexed pilot contract transactions",rows:txs.flatMap(tx=>{
    const hash=Buffer.from(tx.hash,"base64").toString("hex");if(hash.length!==64)throw Error("Invalid transaction hash.");
    return activityRows(config.realms,{hash,height:tx.block_height,index:tx.index,time:times.get(tx.block_height)},
      tx.response.events,tx.messages.map(m=>m.value));
  })};
}

export function createHistory(config){
  const load=config.chain==="onyx-1"?()=>onyxHistory(config):localActivityReader(config,activityRows);
  let request=null,expires=0;
  return ()=>{
    if(!request || Date.now()>=expires){
      expires=Infinity;
      request=load().then(data=>{
        expires=Date.now()+(config.chain==="onyx-1"?8000:0);return data;
      },error=>{request=null;throw error;});
    }
    return request;
  };
}
