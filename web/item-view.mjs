import {collections, collectionNames, partnerRealms, display, maxAmount} from './trade.mjs';
export function art(collection,id,mainnet) {
  if(Object.hasOwn(partnerRealms,collection) && /^(0|[1-9]\d{0,8})$/.test(id))
    return `<div class="art token-preview ${collection}">
      <div class="token-ticket">
        <div class="token-name">${collectionNames[collection]}</div>
        <strong>#${id}</strong>
        <span>GRC-721 · Token ID</span>
      </div>
    </div>`;
  // Only registry collection keys and validated numeric token IDs reach this renderer.
  if (!Object.hasOwn(collections,collection) || !/^[1-9]\d{0,8}$/.test(id)) return '';
  if (collection==='guardians' && mainnet) {
    if (!mainnet.image) return '<div class="art placeholder">Artwork unavailable</div>';
    return '<div class="art guardian-mainnet"><img src="'+mainnet.image+'" alt="Guardians token #'+id+', artwork #'+mainnet.serial+'"></div>';
  }
  if (collection==='guardians' && ['1','2'].includes(id))
    return '<div class="art guard'+id+'"><img src="/art/'+id+'" alt="Guardians #'+id+' test artwork"></div>';
  if (collection!=='stamps') return '<div class="art placeholder">Artwork unavailable</div>';
  return `<div class="art stamp s${id}" role="img" aria-label="Tavern Stamps #${id} stamp illustration">
    <div class="post" aria-hidden="true"><div class="post-inner">
      <div class="post-head"><strong>GNO POST</strong><span>№ ${id.padStart(3,'0')}</span></div>
      <div class="stamp-print"></div><div class="post-foot"><span>TAVERN STAMPS</span><b>#${id}</b></div>
    </div></div></div>`;

}
export const gnot=n=>display(n)+' GNOT';
export const itemPath=(collection,id)=>'/?'+new URLSearchParams({collection,id});

// This permalink belongs to the first sale in the published Onyx v1 order book.
export const firstOnyxSalePath=itemPath('stamps','1')+'&tx=1268051abffd25b0abd4e6eec166e18a11d93ef1eadda60b35f6561924673bbe#history';
export function stampsShowcase(config) {
  const namespace = 'gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v1';
  if (config.chain !== 'onyx-1' || config.realms?.book !== namespace+'/tavern_offers' ||
      config.realms.stamps !== namespace+'/tavern_stamps') return null;
  const item = itemPath('stamps','1');
  return {item,receipt:firstOnyxSalePath};
}

// Only the combined loopback preview can offer the disposable v2 checkout.
export async function localCandidateMarket(config, browser=globalThis) {
  if (config.release === 'v2' || config.storeCheckout !== true || config.chain !== 'onyx-1' ||
      !['localhost','127.0.0.1'].includes(browser.location?.hostname)) return null;
  const origin = 'http://127.0.0.1:5318';
  const prefix = 'gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/';
  try {
    const response = await browser.fetch(origin+'/config', {signal:AbortSignal.timeout(2500),redirect:'error'});
    if (!response.ok) return null;
    const candidate = await response.json();
    if (candidate.chain === 'tavern-v2-local' && candidate.realms?.book === prefix+'tavern_offers' &&
        candidate.realms?.stamps === prefix+'tavern_stamps') return origin;
  } catch {
    // The optional local market may be offline.
  }
  return null;
}

const watchPrefix="tavern.watchlist.gnoland-1.guardians.";
const askKey=(venue,id)=>watchPrefix+"ask."+venue+"."+id;
const targetKey=(venue,id)=>watchPrefix+"target."+venue+"."+id;
const fileFormat="tavern.guardians.watchlist.v1";
const venues=["store","collector"];

export function watchlistFile(ids,targets){
  const items=Array.from(ids).sort((a,b)=>Number(a)-Number(b)).map(id=>{
    const item={id};
    for(const venue of venues){
      if(targets[venue].has(id))item[venue+"TargetUgnot"]=targets[venue].get(id);
    }
    return item;
  });
  return {format:fileFormat,items};
}

export function readWatchlistFile(text){
  let file;
  try{file=JSON.parse(text);}catch{throw Error("Choose a valid JSON file.");}
  if(file?.format!==fileFormat || !Array.isArray(file.items) || file.items.length>3333)
    throw Error("Choose a Tavern Guardians watchlist export.");
  const seen=new Set();
  for(const item of file.items){
    const id=item?.id;
    if(typeof id!=="string" || !/^[1-9]\d{0,3}$/.test(id) || Number(id)>3333 || seen.has(id))
      throw Error("The file contains an invalid or repeated Guardian ID.");
    seen.add(id);
    for(const [field,value] of Object.entries(item)){
      if(field==="id")continue;
      if(!["storeTargetUgnot","collectorTargetUgnot"].includes(field) || !Number.isSafeInteger(value) || value<=0 || value>Number(maxAmount))
        throw Error("Invalid target data for Guardians #"+id+".");
    }
  }
  return file.items;
}

export function watchlistImportPlan(storage,items){
  const writes=[],newIds=[];
  let targets=0,conflicts=0;
  for(const item of items){
    const member=storage.getItem(watchPrefix+item.id);
    if(member!==null && member!=="1")throw Error("Unreadable local watch entry for Guardians #"+item.id+".");
    if(member===null){
      writes.push([watchPrefix+item.id,"1"]);
      newIds.push(item.id);
    }
    for(const venue of venues){
      const amount=item[venue+"TargetUgnot"];
      if(amount===undefined)continue;
      const key=targetKey(venue,item.id),saved=storage.getItem(key);
      if(saved===null){writes.push([key,String(amount)]);targets++;}
      else if(saved!==String(amount))conflicts++;
    }
  }
  return {writes,newIds,targets,conflicts};
}

export function applyWatchlistImport(storage,plan){
  const added=[];
  try{
    for(const [key,value] of plan.writes){
      if(storage.getItem(key)!==null)continue;
      storage.setItem(key,value);added.push([key,value]);
    }
  }catch(error){
    for(const [key,value] of added.reverse()){
      if(storage.getItem(key)===value)storage.removeItem(key);
    }
    throw error;
  }
}

// Keep one original ask per venue and watched token. A new local chain starts its own comparison.
export function trackedAsk(storage,id,venue,session,started,amount){
  if(!Number.isSafeInteger(amount) || amount<=0 || !session || !Number.isFinite(started))return null;
  if(storage.getItem(watchPrefix+id)!=="1")return null;
  const key=askKey(venue,id);
  let saved;
  try{saved=JSON.parse(storage.getItem(key));}catch{/* Replace a damaged price record. */}
  if(saved?.session===session && Number.isSafeInteger(saved.amount) && saved.amount>0)return saved.amount;
  if(saved?.started>started)return null; // A tab still displaying the previous chain.
  storage.setItem(key,JSON.stringify({session,started,amount}));
  return amount;
}

// Each token has its own key so two tabs saving different Guardians cannot overwrite each other.
export function guardianWatchlist(changed,report){
  const prefix=watchPrefix;
  const ids=new Set();
  const targets={store:new Map(),collector:new Map()};
  function read(){
    const saved=new Set();
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key?.startsWith(prefix))continue;
        const id=key.slice(prefix.length);
        if(/^[1-9]\d{0,3}$/.test(id) && Number(id)<=3333 && localStorage.getItem(key)==="1")saved.add(id);
      }
      for(const [venue,targetsById] of Object.entries(targets)){
        targetsById.clear();
        for(const id of saved){
          const amount=Number(localStorage.getItem(targetKey(venue,id)));
          if(Number.isSafeInteger(amount) && amount>0 && amount<=Number(maxAmount))targetsById.set(id,amount);
        }
      }
    }catch{return false;}
    ids.clear();for(const id of saved)ids.add(id);
    return true;
  }
  function sync(){read();changed();}
  read();
  let pendingSync;
  window.addEventListener("storage",event=>{
    if(event.key===null || (event.key.startsWith(prefix) && !event.key.startsWith(prefix+"ask."))){
      clearTimeout(pendingSync);pendingSync=setTimeout(sync,25);
    }
  });
  window.addEventListener("pageshow",event=>{if(event.persisted)sync();});
  function button(id,compact=false){
    const saved=ids.has(id),label=saved?"Remove from watchlist":"Add to watchlist";
    const node=document.createElement("button");
    node.type="button";node.dataset.watch=id;node.className=compact?"watch-star":"watch-detail";
    node.setAttribute("aria-label","Watch Guardians #"+id);
    node.setAttribute("aria-pressed",String(saved));node.title=label;
    node.textContent=compact?(saved?"★":"☆"):(saved?"★ Watching":"☆ Watch");
    node.onclick=()=>{
      try{
        if(saved){
          for(const [venue,targetsById] of Object.entries(targets)){
            localStorage.removeItem(askKey(venue,id));
            localStorage.removeItem(targetKey(venue,id));
            targetsById.delete(id);
          }
          localStorage.removeItem(prefix+id);
        }
        else localStorage.setItem(prefix+id,"1");
      }catch{report("Could not update your watchlist. Check this browser’s storage settings.");return;}
      if(saved)ids.delete(id);else ids.add(id);
      report("Guardians #"+id+(saved?" removed from":" added to")+" your watchlist.");
      changed();
    };
    return node;
  }
  function saveTarget(id,venue,amount){
    if(localStorage.getItem(prefix+id)!=="1")throw Error("This Guardian is no longer on your watchlist.");
    const key=targetKey(venue,id);
    if(amount===null){localStorage.removeItem(key);targets[venue].delete(id);}
    else {localStorage.setItem(key,String(amount));targets[venue].set(id,amount);}
  }
  return {ids,button,targets,saveTarget,sync,exportFile(){
    if(!read())throw Error("Allow browser storage to export your watchlist.");
    return watchlistFile(ids,targets);
  }};
}

// The combined market only links to a running, verified loopback inventory.
const localOrigin="http://127.0.0.1:5302";
export async function localGuardianIds() {
  if(!["127.0.0.1","localhost"].includes(location.hostname)) return new Set();
  try {
    const response=await fetch(localOrigin+"/local-inventory",{signal:AbortSignal.timeout(1800),credentials:"omit",redirect:"error"});
    if(!response.ok) return new Set();
    const inventory=await response.json();
    if(inventory.chain==="tavern-guardians-local" && Array.isArray(inventory.ids))
      return new Set(inventory.ids.filter(id=>typeof id==="string" && /^[1-9]\d{0,3}$/.test(id)));
  } catch { /* The mainnet collection remains available when local trading is offline. */ }
  return new Set();
}
export const localGuardianPath=id=>localOrigin+itemPath("guardians",id);

export function walletOffersPath(role,side){
  return "/?"+new URLSearchParams({market:"guardians",wallet:role,offers:side})+"#market-views";
}
export const localWalletOffersPath=localOrigin+walletOffersPath("seller","received");

export function hasWalletOffer(state,address,side){
  if(!address || !state || state.bid==="0" || !state.buyer)return false;
  if(side==="sent")return state.buyer===address;
  const owner=state.owner===state.escrow?state.seller:state.owner;
  return side==="received" && owner===address && state.buyer!==address;
}
