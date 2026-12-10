// The two reviewed GRC-721 ledgers use different identifiers for the same Tavern serial.
import {supportsCollection,validItemId} from "./web/trade.mjs";

const stages={List:"Listed",Bid:"Offer placed",Accept:"Offer accepted",Buy:"Purchased"};
const ledgers={
  foo721:{suffix:".FNFT.0000000",tokenPrefix:""},
  eventix:{suffix:".EVTIX.0000000",tokenPrefix:"event_1_ticket_"}
};
export function partnerTradeReceipts(realms,block,events,calls,escrow){
  const trades=[];
  const decoded=events.map(event=>({...event,fields:Object.fromEntries((event.attrs??[]).map(a=>[a.key,a.value]))}));
  let cursor=0;
  for(const [callIndex,call] of calls.entries()){
    const [collection,sample,amount]=call.args;
    if(call.pkg_path!==realms.book || !Object.hasOwn(ledgers,collection) || !Object.hasOwn(stages,call.func))continue;
    const path=realms[collection],ledger=ledgers[collection];
    if(!supportsCollection(realms,collection) || !validItemId(collection,sample))continue;
    const row={...block,callIndex:call.messageIndex??callIndex,path,sample,method:call.func,stage:stages[call.func],actor:call.caller,contract:realms.book};
    if(call.func==="List"){
      trades.push({...row,amount,seller:call.caller});continue;
    }
    const bid=call.func==="Bid",type=bid?"OfferPlaced":"Sale";
    const end=decoded.findIndex((e,i)=>i>=cursor && e.pkg_path===realms.book && e.type===type &&
      e.fields.collection===collection && e.fields.token===sample);
    if(end<0)throw Error("Missing partner settlement or funded offer event.");
    const fields=decoded[end].fields;
    if(bid){
      if(call.send!==amount+"ugnot" || fields.amount!==amount)throw Error("Partner offer amount mismatch.");
      trades.push({...row,amount,buyer:call.caller});
    }else{
      const {seller,buyer,gross,royalty}=fields;
      const tokenId=ledger.tokenPrefix+sample;
      const transfer=decoded.slice(cursor,end).findLast(e=>e.type==="Transfer" && e.pkg_path==="gno.land/p/nt/grc721/v0" &&
        e.fields.token===path+ledger.suffix && e.fields.tokenId===tokenId && e.fields.from===escrow && e.fields.to===buyer);
      if(!transfer || (call.func==="Accept"?seller:buyer)!==call.caller)throw Error("Missing matching partner ownership transfer.");
      trades.push({...row,seller,buyer,amount:gross,royalty,transfer:{tokenId,from:escrow,to:buyer}});
    }
    cursor=end+1;
  }
  return trades;
}
