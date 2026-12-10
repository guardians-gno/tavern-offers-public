import {guardiansNetwork, guardianItem} from "./mainnet-guardians.mjs";
import {guardianIndex,guardianListings,guardianOwned} from "./guardian-catalog.mjs";
import {catalogPage} from "./catalog.mjs";
import {snapshot, checkoutSnapshot, rpc, query} from "./rpc.mjs";
import {collections,partnerRealms,supportsCollection,validItemId,maxAmount} from "./web/trade.mjs";
import {onyx} from "./releases/onyx-v1/network.mjs";
import {recoveryEvidence} from "./local-history.mjs";

import {approvedSamplePage,collectionReviewer,readRegistry} from "./collection-registry.mjs";

export function json(value, status=200) {
  return Response.json(value, {status, headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}

// Shared read API for the desktop preview and public Onyx checkout.
export async function marketRead(url, config) {
  const p=url.searchParams, collection=p.get("collection"), id=p.get("id");
  if (["/state","/quote"].includes(url.pathname) && p.has("book") && p.get("book")!==config.realms.book) {
    return json({error:"The market release changed. Reload before reviewing an order."},409);
  }
  if (config.chain==="onyx-1" && url.pathname.startsWith("/guardian-")) {
    try {
      if (url.pathname==="/guardian-index") return json(guardianIndex);
      if (url.pathname==="/guardian-listings") return json(await guardianListings());
      if (url.pathname==="/guardian-owned") {
        const offset=p.get("offset") ?? "0";
        if (!/^(0|[1-9]\d{0,3})$/.test(offset)) return json({error:"Invalid offset."},400);
        return json(await guardianOwned(p.get("wallet"),Number(offset),p.get("height")));
      }
    } catch (error) {
      return error instanceof RangeError ? json({error:"Invalid wallet page."},400) : json({error:"Mainnet inventory is temporarily unavailable."},503);
    }
  }
  if (config.chain === "tavern-guardians-local" && ["/catalog", "/state", "/quote"].includes(url.pathname) && collection !== "guardians") {
    return json({error:"This local chain supports the original Guardians collection."},400);
  }
  const mainnet = config.chain==="onyx-1" && collection==="guardians";
  if (url.pathname === "/catalog") {
    const after = p.get("after") ?? "0";
    if(Object.hasOwn(partnerRealms,collection) && collectionReviewer(config)){
      if(!/^(0|[1-9]\d{0,8})$/.test(after))return json({error:"Invalid catalog page."},400);
      try {
        return json(await approvedSamplePage(config,collection,after));
      } catch(error) {
        return json({error:error.message},503);
      }
    }
    if (!Object.hasOwn(collections, collection) || !/^(0|[1-9]\d{0,8})$/.test(after)) return json({error:"Invalid catalog page."},400);
    try {
      const source=mainnet?guardiansNetwork:config;
      const page=await catalogPage(source,collection,Number(after));
      return json({...page,chain:source.chain});
    }
    catch { return json({error:"Collection inventory is temporarily unavailable."},503); }
  }
  if(url.pathname==="/collection-registry" && collectionReviewer(config)){
    try{return json(await readRegistry(config,p));}catch(error){return json({error:error.message},503);}
  }
  if(url.pathname==="/config") return json({chain:config.chain,session:config.session,release:config.release,realms:config.realms,accounts:config.accounts,...(collectionReviewer(config)?{reviewWallet:collectionReviewer(config)}:{})});
  if(url.pathname==="/state"){
    if(!supportsCollection(config.realms,collection) || !validItemId(collection,id)) return json({error:"Unknown item."},400);
    if(mainnet){
      try {
        const item=await guardianItem(id);
        return item?json(item):json({code:"unminted",error:"This Guardians token does not exist on mainnet."},404);
      } catch {return json({error:"Mainnet ownership or artwork could not be verified. Please refresh."},503);}
    }
    const read=p.get("checkout")==="1"?checkoutSnapshot:snapshot;
    try{return json(await read(config,collection,id));}
    catch(e){
      if(config.chain==="onyx-1" && Object.hasOwn(collections,collection)){
        const states=await Promise.all([config.realms[collection],config.realms.book].map(async realm=>
          JSON.parse(await query(config.rpc,"vm/qpkgmeta_json",realm))));
        if(states.some(s=>s.status!=="live")){
          const pending=states.filter(s=>s.status!=="live").map(s=>s.path.split("/").at(-1)+" ("+s.status+")");
          return json({error:"Onyx checkout opens after contract activation: "+pending.join(", ")+". Refresh to check again."},503);
        }
      }
      if(/invalid token id|token (?:does not exist|not found)|unknown token/i.test(e.message)) return json({code:"unminted",error:"This NFT has not been minted on this chain."},404);
      throw e;
    }
  }
  if(url.pathname==="/quote"){
    if(mainnet) return json({error:"Tavern offers are unavailable for mainnet Guardians."},409);
    const gross=p.get("gross");
    if(!supportsCollection(config.realms,collection) || !validItemId(collection,id) || !/^[1-9]\d{0,14}$/.test(gross) || BigInt(gross)>maxAmount) return json({error:"Invalid quote request."},400);
    let fee=0n;
    if(collection==="guardians"){
      const raw=await query(config.rpc,"vm/qeval",config.realms.guardians+".RoyaltyInfo("+JSON.stringify(id)+","+gross+")");
      const match=/\((\d+) int64\)\s*$/.exec(raw);
      if(!match || BigInt(match[1])>BigInt(gross)) throw Error("The creator royalty could not be verified.");
      fee=BigInt(match[1]);
    }
    return json({gross,royalty:String(fee),net:String(BigInt(gross)-fee)});
  }
  if(url.pathname==="/receipt"){
    const hash=p.get("hash");if(!/^[a-f0-9]{64}$/i.test(hash)) return json({error:"Invalid hash."},400);
    const result=await rpc(config.rpc,"/tx",{hash:"0x"+hash});
    const receipt=result.tx_result?.ResponseBase;
    if(!receipt || !Object.hasOwn(receipt,"Error") || Buffer.from(result.hash,"base64").toString("hex")!==hash.toLowerCase() || Number(result.height)<1) throw Error("Transaction is not confirmed yet.");
    let book=config.realms.book;
    let receiptRelease;
    if(config.chain==="onyx-1" && config.release==="v2" && p.get("view")==="permalink" && p.get("recovery")!=="1"){
      const matches=(receipt.Events||[]).filter(e=>e.type==="Sale" && [book,onyx.realms.book].includes(e.pkg_path) &&
        e.attrs?.some(a=>a.key==="collection" && a.value===collection) && e.attrs?.some(a=>a.key==="token" && a.value===id));
      if(receipt.Error || !matches.length)return json({error:"No confirmed Tavern sale for this NFT."},404);
      if(new Set(matches.map(e=>e.pkg_path)).size!==1)return json({error:"Multiple releases recorded a sale for this NFT in this transaction."},409);
      book=matches[0].pkg_path;
      receiptRelease=book===onyx.realms.book?"v1":"v2";
    }
    const sales=(receipt.Events||[]).filter(e=>e.type==="Sale" && e.pkg_path===book && Array.isArray(e.attrs))
      .map(e=>Object.fromEntries(e.attrs.map(a=>[a.key,a.value])));
    let evidence;
    if(p.get("recovery")==="1"){
      const block=await rpc(config.rpc,"/blockchain",{minHeight:result.height,maxHeight:result.height});
      const header=block.block_metas?.[0]?.header;
      if(header?.chain_id!==config.chain || String(header.height)!==String(result.height))throw Error("Receipt network mismatch.");
      evidence={chain:config.chain,...recoveryEvidence(result,hash)};
    }
    let mint;
    if(!receipt.Error && config.realms.stamps && (config.chain==="tavern-v2-local" || config.release==="v2")){
      const transfers=(receipt.Events??[]).filter(e=>e.type==="Transfer" && e.pkg_path==="gno.land/p/nt/grc721/v0" && Array.isArray(e.attrs))
        .map(e=>Object.fromEntries(e.attrs.map(a=>[a.key,a.value])))
        .filter(a=>a.token===config.realms.stamps+".STAMP.0000000" && a.from==="" && /^g1[a-z0-9]{38}$/.test(a.to) &&
          /^(?:[1-9]\d?|100)$/.test(a.tokenId));
      if(transfers.length===1){
        let calls=evidence?.calls;
        if(!calls){
          // Mixed-message transactions can carry other receipts but are never checkout claims.
          try{calls=recoveryEvidence(result,hash).calls;}catch{calls=[];}
        }
        const [call]=calls;
        if(calls.length===1 && call.pkg_path===config.realms.stamps && call.func==="Claim" && !call.args.length &&
          call.send==="" && call.caller===transfers[0].to)mint={id:transfers[0].tokenId,owner:call.caller};
      }
    }
    return json({mint,status:receipt.Error?"failed":"confirmed",height:result.height,hash:hash.toLowerCase(),sales,evidence,receiptRelease});
  }
  return null;
}
