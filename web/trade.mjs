// Shared by the Adena checkout and the loopback-only demo signer.
export const localRealms = {book:"gno.land/r/tavern_offers",guardians:"gno.land/r/guardians",stamps:"gno.land/r/tavern_stamps"};
export const collections = {guardians:"Guardians",stamps:"Tavern Stamps"};
export const partnerRealms = {foo721:"gno.land/r/demo/foo721",eventix:"gno.land/r/jjoptimist/eventix"};
export const candidateNamespace = "gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2";
export const collectionNames = {...collections,foo721:"Foo NFT",eventix:"Eventix Tickets"};
export const supportsCollection = (realms,key) => Object.hasOwn(collections,key) ||
  (Object.hasOwn(partnerRealms,key) && (realms?.[key]===partnerRealms[key] ||
    (realms?.book===candidateNamespace+"/tavern_offers" && realms[key]===candidateNamespace+"/"+key)));
export const validItemId = (key,id) => (key==="foo721" && id==="0") || /^[1-9]\d{0,8}$/.test(id);
export const maxAmount = 900000000000000n;
export function amountUgnot(value) {
  if (!/^(0|[1-9]\d{0,8})(\.\d{1,6})?$/.test(value)) throw Error("Enter a positive amount with up to six decimal places.");
  const [whole, fraction=""] = value.split(".");
  const amount = BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,"0"));
  if (amount < 1n || amount > maxAmount) throw Error("Amount outside the supported range.");
  return String(amount);
}
export function display(amount) {
  const n = BigInt(amount);
  const fraction = String(n % 1000000n).padStart(6,"0").replace(/0+$/,"");
  return String(n/1000000n) + (fraction ? "."+fraction : "");
}
export function decodeSnapshot(raw) {
  const fields = raw.split("|");
  const [owner,seller,price,listNonce,buyer,bid,bidNonce,royalty,escrow,listFee] = fields;
  if (fields.length !== 10 || ![owner,escrow].every(a=>/^g1[a-z0-9]{38}$/.test(a)) ||
      ![seller,buyer].every(a=>a==="" || /^g1[a-z0-9]{38}$/.test(a)) ||
      ![price,listNonce,bid,bidNonce,royalty,listFee].every(s=>/^\d+$/.test(s)) || BigInt(royalty)>BigInt(bid) || BigInt(listFee)>BigInt(price)) throw Error("Unrecognized market response.");
  return {owner,seller,price,listNonce,buyer,bid,bidNonce,royalty,escrow,listFee};
}
export function messages(config, collection, id, wallet, state, action, amount) {
  if (!supportsCollection(config,collection) || !validItemId(collection,id)) throw Error("Unknown item.");
  if(state?.chain==="gnoland-1") throw Error("Mainnet Guardians are view-only in Tavern.");
  const item = [collection,id], book = config.book;
  const call = (pkg_path,func,args,send="")=>({type:"/vm.m_call",value:{caller:wallet,pkg_path,func,args,send,max_deposit:"1000000ugnot"}});
  if(state.claimAvailable){
    if(action!=="claim" || collection!=="stamps" || id!=="1")throw Error("Claim the first stamp before trading.");
    return [call(config.stamps,"Claim",[])];
  }
  const mine = state.owner===wallet, deposited = state.owner===state.escrow && state.seller===wallet;
  if(state.storeOrder){
    if(action!=="buy" || !config.store || collection!=="guardians" || mine || state.price==="0")
      throw Error("Choose the store purchase before making a resale offer.");
    return [call(config.store,"Buy",[id,state.listNonce,state.price],state.price+"ugnot")];
  }
  switch(action) {
    case "bid": {
      if (mine || deposited) throw Error("You own this item.");
      const price = amountUgnot(amount);
      if (BigInt(price)<=BigInt(state.bid)) throw Error("Enter more than the current offer.");
      return [call(book,"Bid",[...item,price,state.bidNonce],price+"ugnot")];
    }
    case "cancel":
      if (wallet!==state.buyer) throw Error("Only the bidder can cancel.");
      return [call(book,"Cancel",[...item,state.bidNonce])];
    case "buy":
      if (state.price==="0" || mine || deposited || state.owner!==state.escrow) throw Error("Listing unavailable.");
      return [call(book,"Buy",[...item,state.listNonce,state.price],state.price+"ugnot")];
    case "withdraw":
      if (!deposited) throw Error("No deposit to withdraw.");
      return [call(book,"Withdraw",item)];
    case "list":
    case "accept": {
      if (!mine && !deposited) throw Error("Only the owner can sell.");
      if (action==="accept" && (state.bid==="0" || state.buyer===wallet)) throw Error("No eligible offer.");
      const deposit = mine ? [call(book,"Prepare",item),call(config[collection],"TransferFrom",[wallet,state.escrow,id])] : [];
      return [...deposit,action==="list" ? call(book,"List",[...item,amountUgnot(amount)]) :
        call(book,"Accept",[...item,state.bidNonce,String(BigInt(state.bid)-BigInt(state.royalty))])];
    }
    default: throw Error("Unknown action.");
  }
}

export function guardianListingAction(event,prior){
  const {id,seller,height,hash,time}=event;
  const previous=prior?.type==="Listing" && prior.seller===seller?prior.amount:null;
  return {id,seller,height,hash,time,previous,price:event.type==="Listing"?event.amount:null};
}

export function matchesInterruptedTrade(receipt,hash,pending,{chain,book,realms,collection,id,wallet}){
  const proof=receipt.evidence;
  if(receipt.hash!==hash || !["confirmed","failed"].includes(receipt.status) || proof?.chain!==chain ||
    !Array.isArray(proof.calls) || !proof.calls.length || !proof.calls.every(call=>call.caller===wallet))return false;
  const last=proof.calls.at(-1);
  const claim=realms?.stamps && collection==="stamps" && id==="1" && proof.calls.length===1 && last.pkg_path===realms.stamps &&
    last.func==="Claim" && last.send==="" && last.args?.length===0 && pending!=="unknown";
  if(!claim && (last.pkg_path!==book || !["Bid","Buy","Accept","List","Withdraw","Cancel"].includes(last.func) ||
    last.args?.[0]!==collection || last.args?.[1]!==id))return false;
  const prefix="Tavern Offers · "+collection+" #"+id;
  if(pending==="unknown")return proof.memo===prefix;
  let attempt;
  try{attempt=JSON.parse(pending);}catch{return false;}
  if(!attempt || typeof attempt.memo!=="string" || !attempt.memo.startsWith(prefix+" · ") ||
    proof.memo!==attempt.memo || attempt.calls?.length!==proof.calls.length)return false;
  return proof.calls.every((call,i)=>{
    const expected=attempt.calls[i]?.value;
    return expected && expected.pkg_path===call.pkg_path && expected.caller===call.caller && expected.func===call.func &&
      expected.send===call.send && JSON.stringify(expected.args)===JSON.stringify(call.args);
  });
}

// The local archive returns confirmed events newest first, including transactions in the same block.
// Replay that order backwards so the previous price belongs to this listing and seller.
export function* guardianListingActions(events){
  const active=new Map();
  for(let i=events.length-1;i>=0;i--){
    const event=events[i];
    if(event.collection!=="guardians")continue;
    const {id}=event;
    if(event.type==="Listing" || event.type==="Withdrawal"){
      yield guardianListingAction(event,active.get(id));
      if(event.type==="Listing")active.set(id,event);
      else active.delete(id);
    }else if(event.type==="Transfer" || event.type==="Sale")active.delete(id);
  }
}

export function collectorAsks(events,seller) {
  const asks={},seen=new Set();
  for(const event of events){
    if(event.collection!=="guardians" || seen.has(event.id) ||
       !["Listing","Sale","Withdrawal","Transfer"].includes(event.type))continue;
    seen.add(event.id);
    if(event.type==="Listing" && (!seller || event.seller===seller))asks[event.id]=Number(event.amount);
  }
  return asks;
}
