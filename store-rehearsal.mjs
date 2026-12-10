// Only the loopback Node server imports this module. No public-network signer.
import {guardianIndex,guardianStoreOrder} from "./guardian-catalog.mjs";
import {query,snapshot} from "./rpc.mjs";
import fixtures from "./assets/guardians-local.json" with {type:"json"};

export function storeArtwork(id){
  if(!/^[1-9]\d{0,3}$/.test(id) || Number(id)>guardianIndex.rows.length)throw Error("Unknown Guardian.");
  const [edition,...traits]=guardianIndex.rows[Number(id)-1],serial=String(edition).padStart(4,"0");
  const [tier,rank]=guardianIndex.ranks[edition];
  const tokenURI=guardianIndex.imageBase.replace(/images\/$/,"metadata/")+serial+".json";
  return {collection:"guardians",id,serial,tier,rank,rankedSupply:guardianIndex.rankedSupply,tokenURI,
    image:guardianIndex.imageBase+serial+".png",traits:traits.map(i=>{
      const [trait_type,value]=guardianIndex.traits[i].split(" · ");return {trait_type,value};
    })};
}

export function localStore(config, readPrice=guardianStoreOrder) {
  if(config.chain!=="tavern-guardians-local" || !config.realms.store)throw Error("Local store required.");
  const {store,guardians}=config.realms,merchant=config.accounts.merchant;
  const items=new Map(),initial=new Map(fixtures.map(n=>[n.id,n]));
  const evaluate=async expression=>{
    const raw=await query(config.rpc,"vm/qeval",store+"."+expression);
    if(raw.endsWith(" string)"))return JSON.parse(raw.slice(1,-8));
    if(/^\(\d+ int64\)$/.test(raw))return raw.slice(1,-7);
    throw Error("Unexpected local store response.");
  };
  let pending=Promise.resolve();
  function prepare(id){
    if(!/^[1-9]\d{0,3}$/.test(id) || Number(id)>3333)throw Error("Invalid Guardians token ID.");
    const task=pending.then(async()=>{
      if(items.has(id))return;
      const price=await readPrice(id);
      if(!Number.isSafeInteger(price)||price<=0)throw Error("This Guardian has no active store listing.");
      const item=storeArtwork(id);
      const escrow=await evaluate("Address().String()"),nonce=await evaluate("NextNonce()");
      const call=(pkg_path,func,args)=>({type:"/vm.m_call",value:{caller:merchant,pkg_path,func,args,send:"",max_deposit:"3000000ugnot"}});
      const calls=initial.has(id)?[]:[call(guardians,"SeedLocalStoreItem",[id,item.tokenURI])];
      calls.push(call(store,"Register",[id]),call(guardians,"TransferFrom",[merchant,escrow,id]),call(store,"List",[id,String(price),nonce]));
      await config.sign("merchant",calls);
      items.set(id,item);
    });
    pending=task.catch(()=>{});
    return task;
  }
  async function state(collection,id){
    const book=await snapshot(config,collection,id);
    if(!items.has(id))return book;
    const order=JSON.parse(await evaluate("Snapshot("+JSON.stringify(id)+")"));
    if(!order.active || order.paused)return book;
    if(order.owner!==book.owner || order.owner!==await evaluate("Address().String()"))throw Error("Store custody changed.");
    return {...book,storeOrder:true,listNonce:String(order.nonce),price:String(order.priceUgnot),
      listFee:String(BigInt(order.priceUgnot)*400n/10000n)};
  }
  return {prepare,state,items};
}
