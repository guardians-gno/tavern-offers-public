import {guardianBrowser} from "./guardian-browser.mjs";
import {analytics,readData,readGuardianHistory,walletTradeHistory} from './analytics.mjs';
import {collections as pilotCollections,collectionNames as collections,partnerRealms} from './trade.mjs';
import {art,gnot,itemPath,stampsShowcase,firstOnyxSalePath,localCandidateMarket,localGuardianIds,localGuardianPath,localWalletOffersPath,hasWalletOffer} from './item-view.mjs';
const $=id=>document.getElementById(id);
const entries=[];
const pages=new Map();
const params=new URLSearchParams(location.search);
const requestedScope=params.get('market');
let scope=Object.hasOwn(collections,requestedScope)?requestedScope:'', tab='items';
let portfolio=false;
let pendingRefresh=false,loading=false,metadata=[],mixed=true;
const showActivity=analytics($('market-analytics'));
const showLocalGuardians=analytics($('guardian-analytics'),'http://127.0.0.1:5302');
let guardianActivity,loadTrades;
let accounts,activity,metadataFailed=false,localGuardians=false,availableLocal=new Set();
let partnerMarket=false;
const collectionKeys=()=>localGuardians?['guardians']:Object.keys(partnerMarket?collections:pilotCollections);
const fullCatalog=()=>mixed && scope==='guardians' && tab==='items';
let storeCheckout=null;
const guardians=guardianBrowser(draw,bound,()=>storeCheckout);
const basisHint=$('basis-hint').textContent;
const catalogLink=(key,id)=>mixed && key==='guardians' && availableLocal.has(id)?localGuardianPath(id):itemPath(key,id);
function bound(id){
  const value=$(id).value.trim();
  if(!value)return null;
  if(!/^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/.test(value))return NaN;
  const [whole,fraction='']=value.split('.');
  return Number(whole)*1e6+Number(fraction.padEnd(6,'0'));
}
function price(x,basis){
  if(basis==='last')return x.last?Number(x.last.amount):null;
  if(!x.state)return null;
  if(basis==='ask' && x.state.owner!==x.state.escrow)return null;
  return Number(basis==='ask'?x.state.price:x.state.bid)||null;
}
function drawWallet(){
  const role=$('wallet-role').value, side=$('wallet-side').value;
  const wallet=accounts[role];
  const orders=entries.filter(x=>hasWalletOffer(x.state,wallet,side))
    .sort((a,b)=>Number(b.state.bid)-Number(a.state.bid));
  const missing=entries.some(x=>!x.state) || pages.get('guardians')?.error;
  $('inventory-note').textContent=loading?'Reading active offers…':missing?'Some Guardians could not be checked. Refresh to retry.':
    orders.length+' active '+(orders.length===1?'offer':'offers')+' · '+wallet.slice(0,8)+'…'+wallet.slice(-5);
  const results=$('results');
  results.className='';
  results.replaceChildren();
  for(const x of orders){
    const link=document.createElement('a');
    link.className='offerline wallet-order';
    link.href=itemPath(x.collection,x.id)+'&'+new URLSearchParams({wallet:role,offers:side});
    const preview=document.createElement('span');
    preview.className='mini';
    preview.innerHTML=art(x.collection,x.id,x.artwork);
    const title=document.createElement('b');
    title.textContent=x.name;preview.append(title);
    const details=document.createElement('span');
    const amount=document.createElement('b'),action=document.createElement('small');
    amount.className='bid-color';amount.textContent=gnot(x.state.bid);
    action.textContent=side==='received'?'Review offer →':'Manage offer →';
    details.append(amount,action);link.append(preview,details);results.append(link);
  }
  if(!orders.length && !missing && !loading){
    const empty=document.createElement('p');
    empty.className='empty';
    empty.textContent=side==='received'?'No active offers on this wallet’s Guardians.':'This wallet has no active offers.';
    results.append(empty);
  }
}
function draw(){
  if(portfolio)return;
  const trades=tab==='trades',walletView=tab==='wallet'||trades;
  $('wallet-trades').hidden=!trades;
  $('results').hidden=$('inventory-note').hidden=trades;
  $('wallet-tools').hidden=tab!=='wallet';
  document.querySelector('.market-filters').hidden=walletView;
  document.querySelector('.bar').hidden=walletView;
  $('filter-note').hidden=walletView;
  const full=fullCatalog();
  $('guardian-views').hidden=!full;
  $('basis').parentElement.hidden=full;
  $('basis-hint').textContent=full?'Price filters use mainnet store asking prices in GNOT.':basisHint;
  $('status').hidden=full || tab==='offers';
  if(full){guardians.draw(availableLocal,guardianActivity);return;}
  if(walletView){
    $('load-more').hidden=true;$('lookup-links').hidden=true;
    if(!trades)drawWallet();
    return;
  }
  const offers=tab==='offers', query=$('search').value.trim().toLowerCase();
  const rows=entries.filter(x=>(!scope||scope===x.collection)&&x.name.toLowerCase().includes(query));
  const filter=offers?'bid':$('status').value;
  const min=bound('min'),max=bound('max'),basis=$('basis').value,sort=$('sort').value,tier=$('tier').value,trait=$('trait').value;
  const invalid=Number.isNaN(min)||Number.isNaN(max)||(min!==null&&max!==null&&min>max);
  $('filter-note').textContent=invalid?'Enter a valid GNOT range with up to six decimal places.':metadataFailed?'Artwork metadata unavailable.':basis==='last'&&activity?.error?'Last sale prices are unavailable.':'';
  const visible=rows.filter(x=>{
    if(invalid || (tier && x.tier!==tier) || (trait && !x.traits?.includes(trait)))return false;
    if(filter && !(x.state && (filter==='bid'?x.state.bid!=='0':x.state.price!=='0' && x.state.owner===x.state.escrow)))return false;
    const value=price(x,basis);
    return (min===null&&max===null) || (value!==null && (min===null||value>=min) && (max===null||value<=max));
  });
  if(sort==='rare')visible.sort((a,b)=>(a.rank??Infinity)-(b.rank??Infinity));
  else if(sort){
    visible.sort((a,b)=>{
      const left=price(a,basis),right=price(b,basis);
      if(left===null||right===null)return Number(left===null)-Number(right===null);
      return sort==='asc'?left-right:right-left;
    });
  }else if(offers)visible.sort((a,b)=> Number(BigInt(b.state.bid)-BigInt(a.state.bid)));
  $('results').className=offers?'':'grid';
  const cards=visible.map(x=>{
    const s=x.state, title=x.name, url=catalogLink(x.collection,x.id);
    if(x.mainnet) {
      const artwork=x.record;
      return '<a class="card" href="'+url+'">'+art(x.collection,x.id,artwork || {})+
        '<div class="copy"><small class="kind">Guardians · Mainnet'+(x.tier?' · '+x.tier:'')+'</small><h3>'+title+'</h3>'+
        '<div class="pair-flat"><span>Artwork</span><b>'+(artwork?'#'+artwork.serial:'Unavailable')+'</b></div>'+
        (artwork?'<div class="pair-flat"><span>Owner</span><b>'+artwork.owner.slice(0,8)+'…'+artwork.owner.slice(-5)+'</b></div>':'')+(x.last?'<div class="pair-flat"><span>Last local sale</span><b>'+gnot(x.last.amount)+'</b></div>':'')+(availableLocal.has(x.id)?'<span class="hint">Trade with local GNOT →</span>':'')+'</div></a>';
    }
    if(offers) return '<a class="offerline" href="'+url+'"><span class="mini">'+art(x.collection,x.id,x.artwork)+'<b>'+title+'</b></span><b class="bid-color">'+gnot(s.bid)+'</b></a>';
    return '<a class="card" href="'+url+'">'+art(x.collection,x.id,x.artwork)+'<div class="copy"><small class="kind">'+(Object.hasOwn(partnerRealms,x.collection)?"Partner collection":x.collection==="stamps"?"Trading test NFT":(localGuardians?"Guardians · Local GNOT":"Guardians test collection"))+(x.tier?' · '+x.tier:'')+'</small><h3>'+title+'</h3>'+(s?'<div class="pair-flat"><span>Buy now price</span><b>'+(s.price==='0'||s.owner!==s.escrow?'Unlisted':gnot(s.price))+'</b></div><div class="pair-flat"><span>Highest offer</span><b class="bid-color">'+(s.bid==='0'?'None':gnot(s.bid))+'</b></div>':'<span class="hint">'+x.message+'</span>')+(x.last?'<div class="pair-flat"><span>Last sale</span><b>'+gnot(x.last.amount)+'</b></div>':'')+'</div></a>';
  });
  const scopes=scope?[scope]:collectionKeys();
  const failed=scopes.filter(key=>pages.get(key)?.error);
  const more=scopes.some(key=>pages.get(key)?.nextAfter!=null);
  const pageButton=$('load-more');
  pageButton.hidden=!(more || failed.length);
  pageButton.disabled=loading;
  pageButton.textContent=failed.length?'Retry inventory':'Load more NFTs';
  const count=entries.filter(x=>scopes.includes(x.collection)).length;
  const guardiansTotal=pages.get('guardians')?.total;
  if(mixed && guardiansTotal!=null)$('catalog-networks').textContent='Guardians · '+guardiansTotal.toLocaleString('en-US')+' minted on mainnet / Tavern Stamps · Onyx testnet';
  $('inventory-note').textContent=failed.length?'Inventory unavailable for '+failed.map(key=>collections[key]).join(', ')+'.':
    loading?'Reading collection inventory…':count+' minted NFT'+(count===1?'':'s')+' loaded.'+(more?' Filters apply to loaded items.':'');
  if(!cards.length && !loading && (!failed.length || count)) {
    const empty=count?'No loaded NFTs match these filters.':
      mixed && Object.hasOwn(partnerRealms,scope)?'No approved sample is available for this collection.':'No NFTs have been minted in this collection.';
    cards.push('<p class="empty">'+empty+'</p>');
  }
  const token=/^#?([1-9]\d{0,8})$/.exec(query)?.[1];
  const links=$('lookup-links');
  links.replaceChildren();
  if(token)for(const key of scopes){
    if(mixed && Object.hasOwn(partnerRealms,key) && !entries.some(x=>x.collection===key && x.id===token))continue;
    const a=document.createElement('a');
    a.href=catalogLink(key,token);
    a.textContent='Look up '+collections[key]+' #'+token;
    links.append(a);
  }
  links.hidden=!links.childElementCount;
  if(filter && rows.some(x=>!x.mainnet && !x.state && x.message!=='Not minted')) cards.push('<p class="hint">Some NFTs could not be loaded. Their orders are excluded.</p>');
  $('results').innerHTML=cards.join('');
}
function applyMetadata(x) {
  const meta=x.mainnet?x.record:metadata.find(m=>m.collection===x.collection && m.id===x.id);
  if(localGuardians)x.artwork=meta ?? {};
  x.tier=meta?.tier ?? (x.collection==='stamps'?'Unranked':null);
  x.rank=meta?.rank;
  x.traits=meta?.traits.map(t=>t.trait_type+' · '+t.value) ?? [];
}
function updateOptions() {
  for(const [id,values] of [['tier',entries.map(x=>x.tier)],['trait',entries.flatMap(x=>x.traits)]]) {
    const select=$(id),selected=select.value;select.length=1;
    for(const value of [...new Set(values.filter(Boolean))].sort())select.add(new Option(value,value));
    select.value=selected;
  }
}
async function loadPage(collection,after) {
  const partnerTab=mixed && Object.hasOwn(partnerRealms,collection)
    ? document.querySelector('[data-collection="'+collection+'"]') : null;
  try {
    const page=await readData('/catalog?'+new URLSearchParams({collection,after}));
    if(partnerTab && Number(after)===0)partnerTab.hidden=page.ids.length===0;
    const loadItem=async id=>{
      const x={collection,id,mainnet:page.chain==='gnoland-1',name:collections[collection]+' #'+id};
      try {
        const record=await readData('/state'+itemPath(collection,id).slice(1));
        if(x.mainnet)x.record=record;else x.state=record;
      }
      catch {x.message='Order data unavailable';}
      return x;
    };
    // The disposable node executes VM reads serially. Keep its request queue short.
    const batchSize=localGuardians?2:8;
    const items=[];
    for(let i=0;i<page.ids.length;i+=batchSize){
      items.push(...await Promise.all(page.ids.slice(i,i+batchSize).map(loadItem)));
    }
    entries.push(...items);
    pages.set(collection,{nextAfter:page.nextAfter,total:page.total});
  } catch {
    if(partnerTab)partnerTab.hidden=true;
    pages.set(collection,{nextAfter:after,error:true});
  }
}
async function load(refresh=true){
  if(portfolio || tab==='trades'){await loadTrades();return;}
  if(loading){if(refresh)pendingRefresh=true;return;}
  loading=true;
  $('refresh').disabled=true;
  if(refresh){entries.length=0;pages.clear();}
  draw();
  let keys=refresh?collectionKeys():scope?[scope]:collectionKeys();
  if(mixed){
    keys=refresh && partnerMarket?Object.keys(partnerRealms):[];
    if(scope==='stamps' || (!refresh && Object.hasOwn(partnerRealms,scope)))keys.push(scope);
  }
  const tasks=keys.filter(key=>refresh || pages.get(key)?.nextAfter!=null)
    .map(key=>loadPage(key,pages.get(key)?.nextAfter ?? 0));
  if(refresh){
    if(mixed && scope==='guardians')tasks.push(guardians.refresh());
    if(tab!=='wallet'){
      if(localGuardians || availableLocal.size)tasks.push(readGuardianHistory(localGuardians).catch(()=>({error:true})).then(data=>{guardianActivity=data;chart();}));
      if(!localGuardians)tasks.push(readData('/activity').catch(()=>({error:true})).then(data=>{activity=data;chart();}));
    }
    tasks.push(readData('/pilot-metadata').then(data=>{metadata=data;metadataFailed=false;})
      .catch(()=>{metadata=[];metadataFailed=true;}));
  }
  try {
    await Promise.all(tasks);
    for(const x of entries){
      applyMetadata(x);
      const source=localGuardians || (x.mainnet && availableLocal.has(x.id))?guardianActivity:activity;
      x.last=x.mainnet && !availableLocal.has(x.id)?null:source?.rows?.find(r=>r.type==='Sale'&&r.collection===x.collection&&r.id===x.id);
    }
    entries.sort((a,b)=>a.collection.localeCompare(b.collection)||Number(a.id)-Number(b.id));
    if(!fullCatalog())updateOptions();
  } finally {loading=false;$('refresh').disabled=false;draw();if(pendingRefresh){pendingRefresh=false;load();}}
}
$('load-more').onclick=()=>fullCatalog()?guardians.more():load(false);
document.querySelectorAll('[data-collection],[data-tab]').forEach(b=>b.onclick=()=>{
  if('collection' in b.dataset) {
    scope=b.dataset.collection;
    if(mixed && scope==='guardians')tab='items';
  } else tab=b.dataset.tab;
  for(const a of document.querySelectorAll('[data-collection]')) a.setAttribute('aria-pressed',a.dataset.collection===scope);
  for(const a of document.querySelectorAll('[data-tab]')) a.setAttribute('aria-pressed',a.dataset.tab===tab);
  $('status').hidden=tab==='offers'; updateWalletUrl(); chart(); draw();
  if(!fullCatalog())updateOptions();
  if(mixed && (scope==='guardians' || !pages.has(scope)) || tab==='wallet' || tab==='trades' || !(localGuardians?guardianActivity:activity) || !entries.length)load(true);
});
function updateWalletUrl(){
  if(!localGuardians || tab==='trades')return;
  const url=new URL(location.href);
  url.searchParams.delete('trades');
  if(tab==='wallet'){
    url.searchParams.set('wallet',$('wallet-role').value);
    url.searchParams.set('offers',$('wallet-side').value);
    url.hash='market-views';
  }else{
    url.searchParams.delete('wallet');url.searchParams.delete('offers');
  }
  history.replaceState(null,'',url);
}
for(const id of ['wallet-role','wallet-side'])$(id).onchange=()=>{updateWalletUrl();draw();};
function refreshLocalMarket(){
  if(partnerMarket || localGuardians || availableLocal.size || fullCatalog())load(true);
}
window.addEventListener('pageshow',event=>{if(event.persisted)refreshLocalMarket();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLocalMarket();});
function chart(){
  const mainnetOnly=mixed && scope==='guardians';
  const walletView=tab==='wallet' || tab==='trades';
  const localPanel=mainnetOnly && availableLocal.size>0 && !walletView;
  $('guardian-analytics').hidden=!localPanel;
  if(localPanel)showLocalGuardians(guardianActivity,r=>r.collection==='guardians','Guardians · Local test GNOT');
  $('market-analytics').hidden=mainnetOnly || walletView;
  document.querySelector('[data-tab="offers"]').hidden=mainnetOnly;
  if(localGuardians)showActivity(guardianActivity,r=>r.collection==='guardians','Guardians · Local test GNOT');
  else if(!mainnetOnly)showActivity(activity,r=>!scope || r.collection===scope,
    mixed?(collections[scope]??'Tavern')+' · Onyx testnet':scope?collections[scope]+' collection':'All pilot collections');
}
for(const a of document.querySelectorAll('[data-collection]')) a.setAttribute('aria-pressed',a.dataset.collection===scope);
chart();
for(const id of ['basis','sort','tier','trait'])$(id).onchange=draw;
for(const id of ['min','max'])$(id).oninput=draw;
$('clear-filters').onclick=()=>{
  if(fullCatalog())guardians.clearWatchFilter();
  for(const id of ['search','min','max','tier','trait','sort','status'])$(id).value='';
  $('basis').value='ask'; draw();
};
$('search').oninput=draw; $('status').onchange=draw; $('refresh').onclick=()=>load(true);
readData('/config').then(async c=>{
  if(c.reviewWallet || location.hostname==="127.0.0.1" || location.hostname==="localhost"){
    const partner=$('partner-applications');
    partner.href=(c.reviewWallet || c.chain==="tavern-partners-local")?"/collections":"http://127.0.0.1:5334/collections";
    partner.hidden=false;
  }
  mixed=c.chain==='onyx-1';
  partnerMarket=c.chain==="tavern-partners-local" || Boolean(c.reviewWallet);
  for(const key of Object.keys(partnerRealms))document.querySelector('[data-collection="'+key+'"]').hidden=mixed || !partnerMarket;
  if(!partnerMarket && Object.hasOwn(partnerRealms,scope))scope="";
  storeCheckout=c.storeCheckout===true?(c.storeOrigin??"http://127.0.0.1:5304"):null;
  $('network').textContent=mixed?'Guardians · Mainnet / Stamps · Onyx':c.chain+' · test GNOT';
  if(!mixed)$('catalog-networks').textContent='Disposable local test collections';
  localGuardians=c.chain==='tavern-guardians-local';
  if(c.chain==="tavern-v2-local"){
    scope=scope || "stamps";
    for(const button of document.querySelectorAll("[data-collection]"))
      button.setAttribute("aria-pressed",String(button.dataset.collection===scope));
    $("catalog-networks").textContent="Tavern v2 · Local test GNOT";
    $("explore-stamps").textContent="Open Stamps #1";
    $("explore-stamps").href=itemPath("stamps","1");
    $("explore-stamps").hidden=false;
    document.querySelector(".hero-deck").textContent="Trade Tavern Stamps with two local wallets or connect Adena to the local v2 chain.";
  }
  if(localGuardians) {
    accounts=c.accounts;
    $("store-wallet-link").hidden=!c.marketOrigin;
    if(c.marketOrigin && params.get("view")==="mine"){
      portfolio=true;
      document.title="My Guardians · Tavern";
      $('catalog').querySelector('h2').textContent='My Guardians';
      $('catalog-networks').textContent="Local collectors · Test GNOT";
      for(const selector of [".hero",".bar",".market-filters","#market-views","#market-analytics","#guardian-analytics","#results","#inventory-note"])
        document.querySelector(selector).hidden=true;
      $('wallet-trades').hidden=false;$('portfolio-nav').hidden=false;
      $('portfolio-listings').href=c.marketOrigin+"/?view=collectors#catalog";
      $('portfolio-market').href=c.marketOrigin+"/?view=store#catalog";
      $('portfolio-mainnet').href=c.marketOrigin+"/?view=mine&network=mainnet#catalog";
      loadTrades=walletTradeHistory($('wallet-trades'),accounts,params,true);
      return;
    }
    const walletTab=document.querySelector('[data-tab="wallet"]');
    const tradesTab=document.querySelector('[data-tab="trades"]');
    walletTab.hidden=false;
    tradesTab.hidden=false;
    loadTrades=walletTradeHistory($('wallet-trades'),accounts,params);
    if(params.has('trades')){
      tab='trades';tradesTab.setAttribute('aria-pressed',true);
      document.querySelector('[data-tab="items"]').setAttribute('aria-pressed',false);
      draw();
    }else if(['buyer','seller'].includes(params.get('wallet')) && ['received','sent'].includes(params.get('offers'))){
      $('wallet-role').value=params.get('wallet');$('wallet-side').value=params.get('offers');
      tab='wallet';walletTab.setAttribute('aria-pressed',true);
      document.querySelector('[data-tab="items"]').setAttribute('aria-pressed',false);
    }
    scope='guardians';
    for(const button of document.querySelectorAll('[data-collection]')){
      button.hidden=button.dataset.collection!=='guardians';
      button.setAttribute('aria-pressed',!button.hidden);
    }
    $('catalog-networks').textContent='Original Guardians contract · Local ownership and test GNOT';
    document.querySelector('.hero-deck').textContent='Pick a Guardian to make or accept a funded offer with local test GNOT.';
  }
  if(mixed){
    scope=scope || 'guardians';
    if (scope==='guardians' && matchMedia('(max-width:640px)').matches)
      document.querySelector('.market-filters').open=false;
    for(const button of document.querySelectorAll('[data-collection]')){
      button.hidden=!button.dataset.collection || Object.hasOwn(partnerRealms,button.dataset.collection);
      button.setAttribute('aria-pressed',String(button.dataset.collection===scope));
    }
    $('catalog-networks').textContent='Guardians · Mainnet / Tavern Stamps · Onyx testnet';
    const explore=$('explore-catalog');
    explore.textContent='Explore Guardians';
    explore.href='/?market=guardians#catalog';
    const demo=stampsShowcase(c);
    if(demo){
      document.querySelector('.hero-deck').textContent='Browse 3,333 mainnet Guardians. Try trading on Onyx with test GNOT.';
      $('explore-stamps').href=demo.item;
      $('explore-stamps').hidden=false;
      $('first-sale').href=demo.receipt;
      $('first-sale').hidden=false;
    }
    if(c.release==="v2"){
      $("foo-sale").href=c.reviewWalkthrough ? "/review" : "/collections/history?"+new URLSearchParams({path:c.realms.foo721});
      $("foo-sale").hidden=false;
      $("network").textContent="Guardians · Mainnet / Tavern · Onyx v2";
      $("catalog-networks").textContent="Guardians on mainnet · Stamps and approved collections on Onyx v2";
      $("explore-stamps").href=itemPath("stamps","1");
      $("explore-stamps").textContent="Open Onyx v2 Stamps #1";
      $("explore-stamps").hidden=false;
      $("first-sale").href=firstOnyxSalePath;
      $("first-sale").textContent="View the Onyx v1 sale receipt →";
      $("first-sale").hidden=false;
    }
    void localCandidateMarket(c).then(origin=>{
      if(!origin)return;
      const link=$("candidate-market");
      link.href=origin+"/";link.hidden=false;
      const stamps=$("explore-stamps");
      stamps.href=new URL(itemPath("stamps","1"),origin);
      stamps.textContent="Open local v2 Stamps #1";stamps.hidden=false;
      $("first-sale").textContent="View the Onyx v1 sale receipt →";
      document.querySelector(".hero-deck").textContent="Browse 3,333 mainnet Guardians. Try funded offers with local v2 Stamps.";
    });
    availableLocal=await localGuardianIds();
    if(availableLocal.size){
      $('local-wallet-link').hidden=false;$('local-wallet-link').href=localWalletOffersPath;
      $('local-trades-link').hidden=false;
    }
  }
  chart();
}).catch(()=>{$('network').textContent='Network unavailable';}).finally(()=>load());
