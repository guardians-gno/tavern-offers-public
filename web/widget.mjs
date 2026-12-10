import {analytics,readData,readGuardianHistory} from "./analytics.mjs";
import {art,gnot,itemPath,stampsShowcase,localCandidateMarket,localGuardianIds,localGuardianPath,walletOffersPath,guardianWatchlist} from "./item-view.mjs";
import {collectionNames as collections,supportsCollection,validItemId,display,messages,amountUgnot,matchesInterruptedTrade} from "./trade.mjs";
const $=id=>document.getElementById(id);
const p=new URLSearchParams(location.search),collection=p.get("collection")??"guardians",id=p.get("id")??"1";
const embed=location.pathname==="/widget" || window!==window.top;
document.body.classList.toggle("embed",embed);
const activityHost=$("item-analytics");
let showActivity=embed?null:analytics(activityHost);
activityHost.hidden=embed;
let feedRequest=0;
function refreshVisibleHistory(){
  if(config?.chain==="tavern-guardians-local" || (config?.chain==="onyx-1" && collection==="guardians" && !activityHost.hidden))void refreshActivity(true);
}
window.addEventListener("pageshow",event=>{if(event.persisted)refreshVisibleHistory();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshVisibleHistory();});
async function refreshActivity(local=config?.chain==="tavern-guardians-local"){
  if(embed)return;
  const request=++feedRequest;
  const data=await (local?readGuardianHistory(config.chain==="tavern-guardians-local"):readData("/activity")).catch(()=>({error:true}));
  if(request===feedRequest)showActivity(data,row=>row.collection===collection && row.id===id,collections[collection]+" #"+id+(local?" · Local test GNOT":""));
}
const item=new URL("/",location.origin);
item.search=new URLSearchParams({collection,id});
$("open").href=item;
$("share").href=item;
async function copyLink(event,feedback,message){
  const url=event.currentTarget.href;
  event.preventDefault();
  if(!navigator.clipboard?.writeText){feedback("Copy this link: "+url);return;}
  try{await navigator.clipboard.writeText(url);feedback(message);}
  catch{feedback("Copy this link: "+url);}
}
$("share").onclick=event=>copyLink(event,note,"Item link copied.");
let suffix="?"+item.searchParams+"&checkout=1";
let config,state,wallet="",busy=false,receiptTimer;
const usesAdena=()=>!config.accounts || $("role").value==="adena";
const pendingKey=()=>["tavern-tx",config.chain,config.realms.book,collection,id,wallet].join("/");
const hashPattern=/^[a-f0-9]{64}$/i;
let recoveryKey="",recoveryRecord="";
function drawRecovery(){
  const key=!embed && wallet && usesAdena()?pendingKey():"";
  const raw=key?localStorage.getItem(key):null;
  $("recover").hidden=!raw || hashPattern.test(raw) || busy;
  if(key!==recoveryKey || raw!==recoveryRecord){
    recoveryKey=key;recoveryRecord=raw;
    $("recover-form").reset();$("recover-cancelled").checked=false;$("recover-release").disabled=true;
    $("recover").querySelector("details").open=false;$("recover-note").textContent="";
  }
  $("legacy-review").hidden=raw!=="unknown";
  $("legacy-match").required=raw==="unknown";
}
async function reconcile(cancelled){
  const key=recoveryKey,raw=recoveryRecord;
  if(!key || !raw || hashPattern.test(raw) || busy || (cancelled && !$("recover-cancelled").checked))return;
  if(!cancelled && raw==="unknown" && !$("legacy-match").checked)return;
  const hash=$("recover-hash").value.trim().replace(/^0x/i,"").toLowerCase();
  if(!cancelled && !hashPattern.test(hash)){$("recover-note").textContent="Enter the 64-character transaction hash from Adena.";return;}
  try{
    await navigator.locks.request(key,{ifAvailable:true},async lock=>{
      if(!lock)throw Error("This request is open in another tab. Finish the wallet prompt there first.");
      const current=()=>wallet && pendingKey()===key && localStorage.getItem(key)===raw;
      if(!current() || await account()!==wallet)throw Error("Reconnect the original signing wallet and check again.");
      let receipt;
      if(!cancelled){
        try{receipt=await get("/receipt?recovery=1&hash="+hash);}catch{throw Error("No verifiable receipt yet. Check the hash in Adena and try again.");}
        if(!matchesInterruptedTrade(receipt,hash,raw,{...config,book:config.realms.book,collection,id,wallet}))
          throw Error("This receipt does not match the interrupted trade.");
      }
      if(!current())throw Error("The wallet or pending request changed. Refresh to check its status.");
      if(receipt)showReceipts(receipt);
      localStorage.removeItem(key);
      note(receipt?"Recovered transaction "+receipt.status+" · Block "+receipt.height:"Cancelled request cleared. You can review a new trade.",receipt?.status==="failed");
      await refresh();
    });
  }catch(error){$("recover-note").textContent=error.message;}
}
$("recover-form").onsubmit=event=>{event.preventDefault();void reconcile(false);};
$("recover-cancelled").onchange=()=>{$("recover-release").disabled=!$("recover-cancelled").checked;};
$("recover-release").onclick=()=>void reconcile(true);
window.addEventListener("storage",event=>{
  if(wallet && config && (event.key===pendingKey() || event.key===null))void refresh();
});
for(const event of ["changedAccount","changedNetwork"])window.addEventListener(event,()=>{
  if(!wallet || !config || !usesAdena())return;
  wallet="";note("Wallet changed. Reconnect to see requests for this account.");draw();
});
async function get(path,options){
  const result=await fetch(path,{cache:"no-store",...options});
  const body=await result.json();
  if(!result.ok) throw Error(body.error || "Request failed.");
  return body;
}
function note(text,error=false){$("status").textContent=text;$("status").toggleAttribute("data-error",error);}
function short(address){return address.slice(0,8)+"…"+address.slice(-5);}
function draw(){
  drawRecovery();
  $("actions").replaceChildren();
  const mine=$("my-purchase");
  mine.hidden=embed || !config.marketOrigin || !state || !wallet ||
    (state.owner===state.escrow?state.seller:state.owner)!==wallet;
  if(!mine.hidden)mine.href="/?"+new URLSearchParams({view:"mine",wallet})+"#catalog";
  $("controls").hidden=embed || !state;
  $("open").hidden=!embed || !state;
  $("amount-label").hidden=true;
  $("role-label").hidden=!config.accounts;
  $("role").disabled=busy;
  $("refresh").disabled=busy;
  $("connect").hidden=!usesAdena();
  $("connect").textContent=wallet?"Disconnect "+short(wallet):"Connect Adena";
  $("connect").disabled=busy;
  if(!state){
    $("ownership").textContent=""; $("ownership").removeAttribute("title");
    $("price").textContent="—";
    $("offer").textContent="—";
    $("split").textContent="";
    return;
  }
  const actions=[];
  if(state.claimAvailable){
    $("ownership").textContent="Not yet minted";
    $("ownership").removeAttribute("title");
    $("price").textContent="Free claim";
    $("offer").textContent="—";
    $("split").textContent="The first stamp can be claimed with test GNOT for network fees and storage.";
    if(embed || !wallet)return;
    actions.push(["claim","Claim a test stamp"]);
  }else{
    const deposited=state.owner===state.escrow,owner=deposited?state.seller:state.owner;
    $("ownership").title=owner;
    $("ownership").textContent=owner+(deposited?" · Held in escrow":"");
    if(state.storeOrder)$("ownership").textContent=owner+" · Store escrow";
    $("price").textContent=state.price==="0"?"Unlisted":display(state.price)+" GNOT";
    $("offer").textContent=state.bid==="0"?"No offers":display(state.bid)+" GNOT";
    $("split").textContent=state.bid==="0"?"":"Seller receives "+gnot(BigInt(state.bid)-BigInt(state.royalty))+" · Creator royalty "+gnot(state.royalty);
    if(state.price!=="0") $("split").textContent+=" Listing royalty included in price: "+gnot(state.listFee);
    if(embed || !wallet) return;
    if(owner===wallet){
      if(state.bid!=="0" && state.buyer!==wallet) actions.push(["accept","Accept "+gnot(state.bid)+" offer"]);
      actions.push(["list",deposited?"Update price":"List for sale"]);
      if(deposited) actions.push(["withdraw","Withdraw listing"]);
    }else{
      if(state.price!=="0") actions.push(["buy","Buy for "+gnot(state.price)]);
      if(!state.storeOrder)actions.push(["bid","Make an offer"]);
    }
    if(state.bid!=="0" && state.buyer===wallet) actions.push(["cancel","Cancel offer and reclaim funds"]);
    $("amount").disabled=busy;
    $("amount-label").hidden=!actions.some(([a])=>a==="list" || a==="bid");
  }
  for(const [key,label] of actions){
    const b=document.createElement("button"); b.textContent=label;b.disabled=busy || !!localStorage.getItem(pendingKey());
    b.className=actions[0][0]===key?"primary":"plain";
    b.onclick=()=>navigator.locks.request(pendingKey(),{ifAvailable:true},lock=>{
      if(!lock){note("This item is being reviewed in another tab.");return;}
      return submit(key);
    });$("actions").append(b);
  }
}
async function account(){
  if(!window.adena) throw Error("Open this checkout in a browser with Adena.");
  const result=await window.adena.GetAccount(),data=result.data??result,a=data.account??data,n=data.network??a.network??{};
  if((n.chainId??n.chain_id??data.chainId??data.chain_id)!==config.chain || !/^g1[a-z0-9]{38}$/.test(a.address)) throw Error("Switch Adena to "+config.chain+" and reconnect.");
  return a.address;
}
async function refresh(){
  try{
    state=await get("/state"+suffix);
    if(!embed && wallet){
      const key=pendingKey(),tx=localStorage.getItem(key);
      if(tx && hashPattern.test(tx)){
        try{
          let r=await get("/receipt?hash="+tx);
          if(config.chain==="tavern-guardians-local" && r.status==="confirmed" && r.sales?.length){
            // Keep the confirmed RPC receipt usable while the local archive catches up.
            try{r=await readGuardianHistory(true,{hash:r.hash});}catch{}
          }
          if(key!==pendingKey() || localStorage.getItem(key)!==tx)return;
          if(config.marketOrigin && r.sales?.some(s=>s.buyer===wallet && s.token===id)){
            localStorage.setItem("tavern-store-collector",wallet);
          }
          showReceipts(r);localStorage.removeItem(key);
          note((r.status==="confirmed"?"Transaction confirmed":"Transaction failed")+" · Block "+r.height,r.status==="failed");
          state=await get("/state"+suffix);
        }catch{note("Awaiting confirmation · "+tx); clearTimeout(receiptTimer); receiptTimer=setTimeout(()=>{if(!busy)refresh();},4000);}
      }else if(tx) note("Adena did not return a transaction hash. Check your wallet history.",true);
    }
  }catch(e){state=null;note(e.message,true);}
  draw();
  void refreshActivity();
}
function historyKey(){return ["tavern-receipts",config.chain,config.realms.book,...(["tavern-guardians-local","tavern-v2-local"].includes(config.chain)?[config.accounts?.seller??config.session]:[]),collection,id].join("/");}
function showReceipts(receipt,isolated=false){
  let rows=[];
  if(!isolated)try { rows=JSON.parse(localStorage.getItem(historyKey())||"[]"); } catch {}
  if(!Array.isArray(rows)) rows=[];
  if(receipt){
    rows=[receipt,...rows.filter(r=>r.hash!==receipt.hash)].slice(0,25);
    if(!isolated)localStorage.setItem(historyKey(),JSON.stringify(rows));
  }
  $("history").hidden=embed || !rows.length;
  $("receipts").replaceChildren(...rows.map(r=>{
    const el=document.createElement("article");
    el.className="receipt";
    const heading=document.createElement("h3"),block=document.createElement("span");
    const sale=r.sales?.find(s=>s.collection===collection && s.token===id);
    const listings=collection==="guardians"?(r.listings??[]).filter(a=>a.id===id && a.hash===r.hash):[];
    const mint=collection==="stamps"?r.mint:null;
    let title=mint?"Test stamp claimed":sale?"Sale completed":"Transaction confirmed";
    if(!sale && listings.length){
      const [action]=listings;
      if(listings.length>1)title="Listing activity";
      else if(action.price===null)title=action.previous?"Listing cancelled":"Escrow withdrawal";
      else title=action.previous?"Listing price changed":"Listed for sale";
    }
    if(r.archived)title=sale?"Archived sale":"Archived · "+title;
    heading.textContent=r.status==="confirmed"?title:"Transaction failed";
    block.textContent=collections[collection]+" #"+(mint?.id??id)+" · Block "+r.height;
    heading.append(block);el.append(heading);
    const fields=document.createElement("dl");
    function field(label,value) {
      const row=document.createElement("div"),term=document.createElement("dt"),data=document.createElement("dd");
      term.textContent=label;data.textContent=value;row.append(term,data);fields.append(row);
    }
    if(mint){
      field("Minted to",mint.owner);
      const link=document.createElement("a");link.className="receipt-link";
      link.href=itemPath("stamps",mint.id)+(config.accounts && usesAdena()?"&signer=adena":"");link.textContent="Open Stamps #"+mint.id+" checkout";el.append(link);
    }
    if(sale){
      if(config.realms.store)field("Marketplace",sale.venue??"Tavern");
      field("Sale price",gnot(sale.gross));
      if(typeof sale.royalty==="string" && /^\d+$/.test(sale.royalty) && BigInt(sale.royalty)<=BigInt(sale.gross)){
        field("Creator royalty",gnot(sale.royalty));
        field("Seller proceeds before network fees",gnot(BigInt(sale.gross)-BigInt(sale.royalty)));
      }else{
        field("Creator royalty","Unavailable");field("Seller proceeds before network fees","Unavailable");
      }
      field("Buyer",sale.buyer);field("Seller",sale.seller);
    }
    for(const action of listings){
      field("Seller",action.seller);
      if(action.previous!==null)field(action.price===null?"Withdrawn asking price":"Previous asking price",gnot(action.previous));
      if(action.price!==null)field(action.previous===null?"Asking price":"New asking price",gnot(action.price));
      else field("NFT returned to",action.seller);
    }
    if(r.session)field("Local chain",r.session);
    field("Transaction hash",r.hash);el.append(fields);
    if(sale || listings.length){
      const link=document.createElement("a"),url=new URL(item);
      if(r.session)url.searchParams.set("session",r.session);
      url.searchParams.set("tx",r.hash);url.hash="history";
      link.href=url;link.className="receipt-link";link.textContent=sale?"View sale receipt":"View listing receipt";
      const copy=link.cloneNode(false),feedback=document.createElement("span");
      copy.textContent="Copy receipt link";
      feedback.className="receipt-feedback";feedback.setAttribute("role","status");
      copy.onclick=event=>copyLink(event,text=>{feedback.textContent=text;},"Receipt link copied.");
      el.append(link,copy,feedback);
    }
    return el;
  }));
}
async function review(action,amount,actor,order){
  const dialog=$("review");
  const title={claim:"Claim a test stamp",bid:"Make an offer",accept:"Accept offer",buy:"Buy now",withdraw:"Withdraw listing",list:"List for sale",cancel:"Cancel offer"}[action];

  const info=$("review-info");
  info.replaceChildren();
  function line(label,value){
    const row=document.createElement("div"), heading=document.createElement("span");
    row.className="review-line";heading.textContent=label;row.append(heading,document.createTextNode(value));info.append(row);
  }
  if(action==="claim"){
    line("Collection",collections.stamps+" · "+config.chain);
    line("Mint to",actor);
    line("Stamps realm",config.realms.stamps);
    line("Mint price","0 GNOT");
    line("Token number","The contract assigns the next available number when your transaction executes.");
  }else{
    const gross=["bid","list"].includes(action)?amountUgnot(amount):["buy","withdraw"].includes(action)?order.price:order.bid;
    line("NFT · Network",collections[collection]+" #"+id+" · "+config.chain);line("Signing wallet",actor);
    if(config.chain==="tavern-v2-local" || config.chain==="onyx-1")line("Order book",config.realms.book);
    line({bid:"Escrow deposit",list:"Listing price",buy:"Purchase price",accept:"Funded offer",cancel:"Refund amount",withdraw:"Listing price to withdraw"}[action],gnot(gross));
    if(action!=="cancel" && action!=="withdraw"){
      const fee=["bid","list"].includes(action)?(await get("/quote"+suffix+"&gross="+gross)).royalty:action==="buy"?order.listFee:order.royalty;
      line("Creator royalty on sale",gnot(fee));line("Seller proceeds on sale",gnot(BigInt(gross)-BigInt(fee)));
      if(action==="buy" && order.storeOrder)line("Marketplace","Guardians Store · Local checkout");
      if(action==="accept")line("NFT recipient",order.buyer);
    }
  }
  $("review-title").textContent=title;
  $("sign").textContent=usesAdena()?"Review in Adena":"Sign local test transaction";
  dialog.returnValue="";dialog.showModal();
  return new Promise(resolve=>dialog.addEventListener("close",()=>resolve(dialog.returnValue==="sign"),{once:true}));
}
async function submit(action){
  if(busy || !wallet || !state || localStorage.getItem(pendingKey())) return;
  const actor=wallet,key=pendingKey();
  busy=true;draw();
  try{
    const seen=JSON.stringify(state),amount=$("amount").value.trim();
    const calls=messages(config.realms,collection,id,wallet,state,action,amount);
    if(!await review(action,amount,wallet,state)) return;
    if(usesAdena() && await account()!==actor) throw Error("Wallet changed. Reconnect before signing.");
    const latest=await get("/state"+suffix);
    if(action==="buy" && latest.price==="0")throw Error("This NFT is no longer listed for sale.");
    if(JSON.stringify(latest)!==seen) throw Error(action==="claim"?"The first stamp has already been claimed.":"Order changed. Review the refreshed amount.");
    if(wallet!==actor || localStorage.getItem(key))throw Error("The wallet or pending request changed. Review again.");
    let hash;
    if(!usesAdena()){
      const r=await get("/local-trade"+suffix,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({role:$("role").value,action,amount,seen})});
      hash=r.hash;
    }else{
      const memo="Tavern Offers · "+collection+" #"+id+" · "+crypto.randomUUID();
      localStorage.setItem(key,JSON.stringify({memo,calls}));
      note("Review the item, price and network in Adena.");
      let r;
      try{r=await window.adena.DoContract({messages:calls,memo});}
      catch(error){
        if(error?.code===4001 || ["TRANSACTION_REJECTED","SIGN_REJECTED"].includes(error?.type)){
          localStorage.removeItem(key);throw Error("Signing declined.");
        }
        throw error;
      }
      if((r?.status==="failure" && ["TRANSACTION_REJECTED","SIGN_REJECTED"].includes(r.type)) || r?.code===4001){localStorage.removeItem(key);throw Error("Signing declined.");}
      hash=r?.data?.hash;
    }
    if(!/^[a-f0-9]{64}$/i.test(hash??"")) throw Error("Transaction hash unavailable.");
    localStorage.setItem(key,hash);note("Transaction submitted.");
    if(config.marketOrigin && typeof BroadcastChannel==="function"){
      const channel=new BroadcastChannel("tavern-store-holdings");channel.postMessage("changed");channel.close();
    }
  }catch(e){note(e.message,true);}
  finally{await refresh();busy=false;draw();}
}
function showArtworkRecord(nft){
  const details=$("mainnet-info");
  details.replaceChildren();
  for(const trait of nft.traits){
    const term=document.createElement("dt"),value=document.createElement("dd");
    term.textContent=trait.trait_type;value.textContent=trait.value;details.append(term,value);
  }
  $("collection-link").href="https://guardians.family/collection/token/"+id;
  $("metadata-link").href=nft.tokenURI;
  $("mainnet-record").hidden=embed;
}
async function showMainnetGuardian(){
  const storeLink=$("local-store-link");
  storeLink.hidden=true;
  document.title="Guardians #"+id+" · Tavern";
  $("network").textContent="gnoland-1 · Mainnet";
  $("title").textContent="Guardians #"+id;
  $("crumb-name").textContent=$("title").textContent;
  $("collection-type").textContent="Guardians · Mainnet";
  $("purpose").textContent="Ownership and artwork from the Guardians mainnet collection. Tavern trading is available on Onyx for Tavern Stamps.";
  document.querySelector(".price-split").hidden=true;
  activityHost.hidden=true;
  $("other").href="/?market=guardians#catalog";
  $("other").textContent="Browse Guardians";
  $("open").textContent="View Guardian";
  $("refresh").onclick=showMainnetGuardian;
  $("refresh").disabled=true;
  try {
    const nft=await get("/state"+suffix);
    if(nft.chain!=="gnoland-1")throw Error("Unexpected collection network.");
    $("ownership").textContent=nft.owner;
    $("art").innerHTML=art(collection,id,nft);
    $("rarity-info").textContent="Artwork #"+nft.serial+" · "+nft.tier+(nft.rank?" · Rank #"+nft.rank+" of "+nft.rankedSupply:"");
    showArtworkRecord(nft);
    if(!embed && (await localGuardianIds()).has(id)){
      $("local-offer-link").href=localGuardianPath(id);
      $("local-offer-link").hidden=false;
      activityHost.hidden=false;
      void refreshActivity(true);
    }
    if(!embed && config.storeCheckout && ["localhost","127.0.0.1"].includes(location.hostname)){
      try{
        const listings=await get("/guardian-listings");
        if(listings.paused===false && Number.isSafeInteger(listings.prices?.[id]) && listings.prices[id]>0){
          storeLink.href="/?"+new URLSearchParams({collection,id,store:"local"});
          storeLink.hidden=false;
        }
      }catch{/* The collection record stays readable if store prices are unavailable. */}
    }
    $("open").hidden=!embed;
    note("");
  } catch(e){
    $("art").replaceChildren();$("rarity-info").textContent="";$("ownership").textContent="Unavailable";
    $("local-offer-link").hidden=true;$("mainnet-record").hidden=true;$("open").hidden=true;note(e.message,true);
  } finally {$("refresh").disabled=false;}
}
async function start(){
  if(!Object.hasOwn(collections,collection)||!validItemId(collection,id)) throw Error("Unknown NFT.");
  config=await get("/config");
  if(!supportsCollection(config.realms,collection))throw Error("Collection unavailable on this network.");
  if(config.chain==="onyx-1")suffix+="&book="+encodeURIComponent(config.realms.book);
  if(!embed && config.release==="v2" && p.has("tx") && collection==="stamps"){
    const hash=p.get("tx");
    if(!hashPattern.test(hash))throw Error("Enter a valid transaction hash.");
    const receipt=await get("/receipt"+suffix+"&view=permalink&hash="+hash);
    const sale=receipt.sales.find(s=>s.collection===collection && s.token===id);
    if(!sale || receipt.status!=="confirmed" || receipt.hash!==hash.toLowerCase() || !["v1","v2"].includes(receipt.receiptRelease))
      throw Error("A receipt for this NFT could not be verified.");
    const release="Onyx "+receipt.receiptRelease;
    document.title=$("title").textContent="Tavern Stamps #"+id;
    $("network").textContent=release+" · test GNOT";
    $("crumb-name").textContent="Sale receipt";
    $("collection-type").textContent=release+" settlement";
    $("purpose").textContent="Ownership and proceeds shown at the settlement block.";
    document.querySelector(".owner-line span").textContent="Owner after sale";
    $("ownership").textContent=sale.buyer;
    $("art").innerHTML=art(collection,id);
    document.querySelector(".price-split").hidden=true;
    $("refresh").hidden=true;activityHost.hidden=true;
    $("other").href="/?market=stamps#catalog";$("other").textContent="Browse Stamps";
    showReceipts(receipt,true);
    $("share").href=$("receipts").querySelector(".receipt-link").href;
    $("share").textContent="Copy receipt link";
    $("share").onclick=event=>copyLink(event,note,"Receipt link copied.");
    if(location.hash==="#history")$("history").scrollIntoView();
    return;
  }
  if(!embed && config.storeCheckout && collection==="guardians" && p.get("store")==="local"){
    $("title").textContent="Guardians #"+id;
    $("network").textContent="Local test GNOT";
    const openStore=async()=>{
      $("refresh").disabled=true;note("Opening the local store checkout…");
      try {
        const {url}=await get("/open-store?id="+id,{method:"POST"});
        if(!/^http:\/\/127\.0\.0\.1:\d+\//.test(url))throw Error("Invalid local checkout.");
        location.replace(url);
      }catch(error){note(error.message,true);$("refresh").disabled=false;}
    };
    $("refresh").onclick=openStore;await openStore();return;
  }
  const demo=stampsShowcase(config);
  if(!embed && demo && (collection==="guardians" || (id==="1" && !p.has("tx")))){
    const link=$("demo-step").querySelector("a");
    const guardian=collection==="guardians";
    link.href=guardian?demo.item:demo.receipt;
    link.textContent=guardian?"Try Tavern Stamps #1 on Onyx →":"View the first sale receipt · 0.01 test GNOT →";
    $("demo-step").hidden=false;
    if(guardian)void localCandidateMarket(config).then(origin=>{
      if(!origin)return;
      const local=$("local-stamps-step");
      local.href=new URL(itemPath("stamps","1"),origin);
      local.hidden=false;
    });
  }
  if(config.chain==="onyx-1" && collection==="guardians"){
    if(!embed && config.release==="v2"){
      const link=$("demo-step").querySelector("a");
      link.href=itemPath("stamps","1");
      link.textContent="Open Onyx v2 Stamps #1 →";
      $("demo-step").hidden=false;
    }
    if(!embed && Number(id)<=3333){
      const controls=$("item-watchlist");
      const watch=guardianWatchlist(render,message=>{$("item-watch-feedback").textContent=message;});
      function render(){
        const old=controls.querySelector("button"),button=watch.button(id);
        const focused=old && old===document.activeElement;
        if(old)old.replaceWith(button);else controls.prepend(button);
        if(focused)button.focus();
      }
      render();controls.hidden=false;
    }
    if(!embed)showActivity=analytics(activityHost,"http://127.0.0.1:5302");
    await showMainnetGuardian();
    return;
  }
  $("network").textContent=(config.release==="v2"?"Onyx v2":config.chain)+" · test GNOT";
  $("title").textContent=collections[collection]+" #"+id;
  $("crumb-name").textContent=$("title").textContent;
  $("collection-type").textContent=collection==="stamps"?"Test collection / Tavern Stamps":"Test collection / Guardians";
  const network=config.accounts?"the local development chain":"the Onyx testnet";
  $("purpose").textContent=collection==="stamps"
    ? "A test NFT issued on "+network+". Offers and ownership transfers are recorded on this chain."
    : "This Guardians test collection runs on "+network+".";
  document.title=$("title").textContent+" · Tavern Offers";
  const rehearsal=config.chain==="tavern-guardians-local";
  let artwork;
  if(rehearsal){
    artwork=(await get("/pilot-metadata")).find(nft=>nft.collection===collection && nft.id===id);
    if(!artwork && config.marketOrigin && p.has("tx"))artwork=await get("/store-artwork?id="+id);
    if(!artwork)throw Error("This NFT is outside the local inventory. Choose a Guardian from the market.");
    showArtworkRecord(artwork);
    document.querySelector(".owner-line span").textContent="Current chain owner";
    $("collection-type").textContent="Guardians · Local settlement rehearsal";
    $("purpose").textContent="Make or accept an offer with local test GNOT. Ownership and settlement are recorded on this local chain.";
    $("rarity-info").textContent="Artwork #"+artwork.serial+" · "+artwork.tier+" · Rank #"+artwork.rank+" of "+artwork.rankedSupply;
  }
  $("art").innerHTML=art(collection,id,artwork);
  $("other").href="/?market="+collection+"#catalog";
  $("other").textContent="Browse "+collections[collection];
  if(collection==="foo721" || collection==="eventix"){
    $("collection-type").textContent="GRC-721 reference collection";
    $("purpose").textContent=collection==="eventix"?"Event 1 ticket with the resale extension. Creator royalty: 0%.":"List Foo NFT or accept a funded offer. Creator royalty: 0%.";
    $("other").href="/collections";$("other").textContent="Collection applications";
  }
  if(config.marketOrigin){
    $("other").href=config.marketOrigin+"/?market=guardians&view=store#catalog";$("other").textContent="Back to Guardians";
    document.querySelector(".crumb a").href=$("other").href;
    $("purpose").textContent="Buy at the store price with local test GNOT, then accept a funded offer to resell.";
    $("role").options[0].textContent="Collector A";$("role").options[1].textContent="Collector B";
    const link=document.createElement("a");link.href="/?trades=all&wallet="+config.accounts.buyer+"#market-views";
    link.textContent="Wallet trades and P&L";$("other").after(link);
  }
  $("open").hidden=true;$("controls").hidden=true;
  const walletRole=p.get("wallet"),side=p.get("offers");
  if(rehearsal && !embed && ["seller","buyer"].includes(walletRole) && ["sent","received"].includes(side)){
    $("role").value=walletRole;
    $("other").href=walletOffersPath(walletRole,side);
    $("other").textContent="Back to "+side+" offers";
  }
  if(config.marketOrigin && ["buyer","seller"].includes(p.get("collector"))) $("role").value=p.get("collector");
  if(config.chain==="tavern-v2-local"){
    $("role").add(new Option("Adena wallet","adena"));
    if(p.get("signer")==="adena")$("role").value="adena";
  }
  if(!usesAdena()) wallet=config.accounts[$("role").value];
  $("role").onchange=()=>{wallet=usesAdena()?"":config.accounts[$("role").value];note("");draw();refresh();};
  $("connect").onclick=async()=>{try{
    if(wallet){wallet="";note("");draw();return;}
    if(!window.adena) throw Error("Install Adena to connect your wallet.");
    await window.adena.AddEstablish("Tavern Offers",config.chain);
    const connected=await account();
    if(!usesAdena())return;
    wallet=connected;draw();note("Connected "+short(wallet));await refresh();
  }catch(e){note(e.message,true);}};
  $("refresh").onclick=()=>{if(!busy){note("");refresh();}};
  if(!embed && !rehearsal){
    $("rarity-info").textContent=collection==="stamps"?"Rarity · Unranked":"";
    if(collection==="guardians")readData("/pilot-metadata").then(items=>{
      const m=items.find(x=>x.id===id && x.collection===collection);
      $("rarity-info").textContent=m?"Source artwork · "+m.tier+" · Rank #"+m.rank+" of "+m.rankedSupply+" layered Guardians":"Artwork rank unavailable";
    }).catch(()=>{$("rarity-info").textContent="Artwork rank unavailable";});
  }
  const hash=p.get("tx");
  showReceipts(null,!!hash);await refresh();
  if(!embed && hash){
    showReceipts(null,true);
    if(!/^[a-f0-9]{64}$/i.test(hash)) throw Error("Enter a valid transaction hash.");
    const session=p.get("session");
    const normalized=hash.toLowerCase();
    const receipt=rehearsal?await readGuardianHistory(true,session?{hash:normalized,session}:{hash:normalized}):await get("/receipt?hash="+normalized);
    const sale=receipt.sales?.some(s=>s.collection===collection && s.token===id);
    const listing=rehearsal && collection==="guardians" && receipt.listings?.some(a=>a.id===id && a.hash===normalized);
    if(receipt.hash?.toLowerCase()!==normalized || (rehearsal && session && receipt.session!==session) ||
       receipt.status!=="confirmed" || (!sale && !listing)){
      showReceipts(null,true);
      throw Error("A receipt for this NFT could not be verified.");
    }
    if(receipt.archived && !session){
      const archived=new URL(location.href);
      archived.searchParams.set("session",receipt.session);location.replace(archived);return;
    }
    showReceipts(receipt,!!receipt.archived);
    const permalink=$("receipts").querySelector(".receipt-link");
    $("share").href=permalink.href;
    $("share").textContent="Copy receipt link";
    $("share").onclick=event=>copyLink(event,note,"Receipt link copied.");
    if(location.hash==="#history")$("history").scrollIntoView();
  }
}
start().catch(e=>note(e.message,true));
