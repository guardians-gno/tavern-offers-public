// Apply a single ownership event to the wallet's known purchase costs.
export function updatePurchaseCost(cost,wallet,event){
  if(event.type==="Sale"){
    if(event.buyer===wallet)cost.set(event.id,BigInt(event.amount));
    else if(event.seller===wallet)cost.delete(event.id);
  }else if((event.type==="Mint" || event.type==="Transfer") && event.to===wallet && event.from!==wallet){
    cost.delete(event.id);
  }
}

// Input is the wallet's sales and incoming transfers in ledger order. The archive
// stores events within each block newest first, so callers reverse its ordinal.
export function walletPerformance(wallet,events,visibleSales){
  let purchases=0n,proceeds=0n,profit=0n,sales=0,matched=0,missingRoyalty=0;
  let session;
  const cost=new Map();
  for(const record of events){
    if(session!==record.session){
      cost.clear();
      session=record.session;
    }
    const event=JSON.parse(record.payload);
    const basis=cost.get(event.id);
    updatePurchaseCost(cost,wallet,event);
    if(event.type!=="Sale")continue;
    const gross=BigInt(event.amount);
    if(event.buyer===wallet){
      purchases+=gross;
      continue;
    }
    sales++;
    const row=visibleSales.get(record.rowid);
    const fee=typeof event.royalty==="string" && /^\d+$/.test(event.royalty)?BigInt(event.royalty):null;
    if(fee===null || fee>gross){
      missingRoyalty++;
      if(row)row.pnlUnavailable="royalty";
      continue;
    }
    const net=gross-fee;
    proceeds+=net;
    if(basis===undefined){
      if(row)row.pnlUnavailable="cost";
      continue;
    }
    const gain=net-basis;
    profit+=gain;
    matched++;
    if(row)row.realizedPnl=String(gain);
  }
  return {purchases:String(purchases),netProceeds:missingRoyalty?null:String(proceeds),
    realizedPnl:sales && !matched?null:String(profit),sales,matched};
}
