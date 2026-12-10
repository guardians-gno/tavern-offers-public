import {amountUgnot,collectorAsks,display} from "./trade.mjs";
import {readData} from "./analytics.mjs";
import {art,gnot,itemPath,localGuardianPath,guardianWatchlist,trackedAsk,readWatchlistFile,watchlistImportPlan,applyWatchlistImport} from "./item-view.mjs";

const $=id=>document.getElementById(id);
const walletPattern=/^g1[a-z0-9]{38}$/;
const pageSize=24;
export function collectionRows(index) {
  return index.rows.map(([edition,...traits],i)=>{
    const id=String(i+1),serial=String(edition).padStart(4,"0");
    const [tier,rank]=index.ranks[edition];
    return {id,serial,tier,rank,name:index.names[id] ?? "",traits:traits.map(t=>index.traits[t]),
      image:index.imageBase+serial+".png"};
  });
}
function atTarget(ask,target){
  return Number.isSafeInteger(ask) && ask>0 && ask<=target;
}
export function matchingGuardians(rows,{view,owned,watched,targets,prices,query,tier,trait,min,max,sort}) {
  const exact=/^#?(\d+)$/.exec(query)?.[1];
  const result=rows.filter(row=>{
    if(watched && !watched.has(row.id))return false;
    const ask=prices?.[row.id];
    if(targets && !atTarget(ask,targets.get(row.id)))return false;
    if ((view==="store" || view==="collectors") && ask==null || view==="mine" && !owned?.has(row.id)) return false;
    if (tier && row.tier!==tier || trait && !row.traits.includes(trait)) return false;
    if (exact ? row.id!==exact : query && !("guardians #"+row.id+" "+row.name).toLowerCase().includes(query)) return false;
    return (min===null && max===null) || (ask!=null && (min===null || ask>=min) && (max===null || ask<=max));
  });
  if (sort==="rare") result.sort((a,b)=>(a.rank??0)-(b.rank??0));
  if (sort==="asc" || sort==="desc") result.sort((a,b)=>{
    const x=prices?.[a.id],y=prices?.[b.id];
    if (x==null || y==null) return Number(x==null)-Number(y==null);
    return sort==="asc"?x-y:y-x;
  });
  return result;
}

function watchlistTransfer(watch){
  const dialog=$("watch-import-review"),input=$("watch-file"),preview=$("watch-preview"),merge=$("watch-merge");
  const report=message=>{$("watch-feedback").textContent=message;};
  let items=null,plan=null;
  const count=(n,noun)=>n+" "+noun+(n===1?"":"s");
  $("watch-export").onclick=()=>{
    try{
      const data=watch.exportFile();
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
      const link=document.createElement("a");
      link.href=url;link.download="tavern-guardians-watchlist.json";
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      report("Export prepared with "+count(data.items.length,"saved Guardian")+".");
    }catch(error){report(error.message);}
  };
  function review(next){
    plan=next;
    const sample=plan.newIds.slice(0,5).map(id=>"#"+id).join(", ");
    const examples=sample?" ("+sample+(plan.newIds.length>5?", …":"")+")":"";
    preview.textContent=count(plan.newIds.length,"new Guardian")+examples+" · "+count(plan.targets,"new buy target")+".";
    if(plan.conflicts)preview.textContent+=" Keeping "+count(plan.conflicts,"existing target")+" with a different price.";
    if(!plan.writes.length)preview.textContent+=" Nothing to add.";
    merge.disabled=!plan.writes.length;
  }
  $("watch-import").onclick=()=>{
    items=plan=null;input.value="";merge.disabled=true;
    $("watch-filename").textContent="No file selected";
    preview.textContent="Choose a file to preview additions. Your existing targets take priority.";
    dialog.showModal();
  };
  input.onchange=async()=>{
    const file=input.files[0];
    $("watch-filename").textContent=file?.name??"No file selected";
    items=plan=null;merge.disabled=true;preview.textContent="";
    if(!file)return;
    try{
      if(file.size>512*1024)throw Error("Choose a watchlist file up to 512 KB.");
      const text=await file.text();
      if(input.files[0]!==file || !dialog.open)return;
      items=readWatchlistFile(text);
      review(watchlistImportPlan(localStorage,items));
    }catch(error){if(input.files[0]===file)preview.textContent=error.message;}
  };
  $("watch-import-cancel").onclick=()=>dialog.close();
  merge.onclick=()=>{
    if(!items || !plan)return;
    try{
      const fresh=watchlistImportPlan(localStorage,items);
      if(JSON.stringify(fresh)!==JSON.stringify(plan)){
        review(fresh);preview.textContent="Your watchlist changed. "+preview.textContent;return;
      }
      applyWatchlistImport(localStorage,fresh);
      watch.sync();dialog.close();
      report("Added "+count(fresh.newIds.length,"Guardian")+" and "+count(fresh.targets,"buy target")+" to your watchlist.");
    }catch{watch.sync();preview.textContent="Import failed. Check available browser storage and try again.";}
  };
}

export function guardianBrowser(redraw,bound,canCheckout) {
  const requested=new URLSearchParams(location.search).get("view");
  let view=["store","mine","collectors"].includes(requested)?requested:"all",limit=pageSize;
  let rows,prices,paused=false,indexError=false,pricesError=false;
  let localSales=new Set(),storeOnline=false,asks=null,asksError=false,activityRequest=0;
  let collectorSession="",collectorStarted=NaN;
  const mainnetWallet=new URLSearchParams(location.search).get("network")==="mainnet";
  function localPortfolio(){
    const origin=canCheckout();
    return origin && storeOnline ? origin+"/?view=mine#catalog" : null;
  }
  let address="",owned=null,walletNote="",walletRequest=0,connected=false,revision=0;
  let lastOptions,filters="";
  const watchOnly=$("watch-only"),targetOnly=$("target-only"),editor=$("target-editor");
  const params=new URLSearchParams(location.search);
  targetOnly.checked=params.get("target")==="1";
  watchOnly.checked=targetOnly.checked || params.get("watchlist")==="1";
  const watch=guardianWatchlist(()=>{
    const focused=document.activeElement?.dataset.watch;
    redraw();
    if(focused)($("results").querySelector('[data-watch="'+focused+'"]')??watchOnly).focus();
  },message=>{$("watch-feedback").textContent=message;});
  watchlistTransfer(watch);
  function editTarget(id,venue){
    const amount=watch.targets[venue].get(id);
    editor.dataset.id=id;editor.dataset.venue=venue;
    $("target-title").textContent="Buy target · Guardians #"+id;
    $("target-venue").textContent=venue==="collector"?"Collector listings · test GNOT":"Store listings · GNOT";
    $("target-price").value=amount==null?"":display(amount);
    $("target-error").textContent="";
    $("target-remove").hidden=amount==null;
    editor.showModal();
    $("target-price").select();
  }
  function writeTarget(amount){
    const {id,venue}=editor.dataset;
    try{watch.saveTarget(id,venue,amount);}
    catch(error){$("target-error").textContent=error instanceof DOMException?"Could not save changes. Check this browser’s storage settings.":error.message;return;}
    $("watch-feedback").textContent="Buy target "+(amount===null?"removed":"saved")+" for Guardians #"+id+".";
    editor.close();redraw();
  }
  $("target-form").onsubmit=event=>{
    event.preventDefault();
    let amount;
    try{amount=Number(amountUgnot($("target-price").value.trim()));}
    catch(error){$("target-error").textContent=error.message;$("target-price").focus();return;}
    writeTarget(amount);
  };
  $("target-remove").onclick=()=>writeTarget(null);
  $("target-cancel").onclick=()=>editor.close();
  editor.onclose=()=>($("results").querySelector('[data-target-id="'+editor.dataset.id+'"]')??targetOnly).focus();
  function baseline(id,collector){
    const amount=(collector?asks:prices)?.[id];
    if(amount==null || !watch.ids.has(id))return null;
    try{
      return collector?trackedAsk(localStorage,id,"collector",collectorSession,collectorStarted,amount)
        :trackedAsk(localStorage,id,"store","gnoland-1",0,amount);
    }catch{return null;} // Browsing still works when the browser blocks storage.
  }
  function capturePrices(collector){
    for(const id of watch.ids)baseline(id,collector);
  }
  function saveView(){
    const url=new URL(location.href);
    url.searchParams.set("market","guardians");
    url.searchParams.set("view",view);
    if(watchOnly.checked)url.searchParams.set("watchlist","1");
    else url.searchParams.delete("watchlist");
    if(targetOnly.checked)url.searchParams.set("target","1");
    else url.searchParams.delete("target");
    window.history.replaceState(null,"",url);
  }
  watchOnly.onchange=()=>{if(!watchOnly.checked)targetOnly.checked=false;saveView();redraw();};
  targetOnly.onchange=()=>{if(targetOnly.checked)watchOnly.checked=true;saveView();redraw();};
  function setView(next) {
    view=next;limit=pageSize;
    if(next==="collectors")void refreshCollectorAsks().then(redraw);
    if(next==="mine" && localPortfolio() && !mainnetWallet && !address){
      location.assign(localPortfolio());return;
    }
    saveView();
    if (view==="mine" && connected) useAdena(false);
    for (const button of document.querySelectorAll("[data-guardian-view]"))
      button.setAttribute("aria-pressed",String(button.dataset.guardianView===view));
    redraw();
  }
  for (const b of document.querySelectorAll("[data-guardian-view]")) b.onclick=()=>setView(b.dataset.guardianView);
  async function loadWallet(value,fromAdena=false) {
    const request=++walletRequest;
    connected=fromAdena; address=value; owned=null;
    if (!walletPattern.test(address)) {walletNote="Enter a mainnet wallet address.";redraw();return;}
    walletNote="Reading wallet holdings…";redraw();
    try {
      const ids=new Set(),params=new URLSearchParams({wallet:value});
      let total,height;
      for (;;) {
        const page=await readData("/guardian-owned?"+params);
        if (request!==walletRequest) return;
        if (page.wallet!==value || (height && (page.height!==height || page.total!==total))) throw Error();
        height=page.height;total=page.total;
        for (const id of page.ids) ids.add(id);
        if (page.next===null) break;
        if (page.next!==ids.size || page.next<=Number(params.get("offset")) || page.next>=total) throw Error();
        params.set("offset",page.next);params.set("height",height);
      }
      if (ids.size!==total) throw Error();
      owned=ids;walletNote=value.slice(0,10)+"…"+value.slice(-6)+" · Block "+Number(height).toLocaleString("en-US");
    } catch {if (request===walletRequest) walletNote="Could not verify wallet holdings. Refresh to retry.";}
    if (request===walletRequest) redraw();
  }
  for(const b of document.querySelectorAll("[data-guardian-view]")) b.setAttribute("aria-pressed",String(b.dataset.guardianView===view));
  $("guardian-address-form").onsubmit=e=>{e.preventDefault();loadWallet($("guardian-address").value.trim());};
  $("guardian-address").oninput=()=>{
    ++walletRequest;address="";owned=null;connected=false;walletNote="";redraw();
  };
  async function useAdena(establish) {
    const request=++walletRequest;
    owned=null;address="";connected=true;$("guardian-address").value="";
    walletNote="Reading Adena account…";redraw();
    try {
      const adena=window.adena;
      if (!adena) throw Error("Open Adena or enter a public wallet address.");
      if (establish) await adena.AddEstablish("Tavern Offers","gnoland-1");
      const result=await adena.GetAccount(),data=result.data??result,a=data.account??data,n=data.network??a.network??{};
      if (!walletPattern.test(a.address) || (n.chainId??n.chain_id??data.chainId??data.chain_id)!=="gnoland-1")
        throw Error("Switch Adena to gnoland-1 and reconnect.");
      if (request!==walletRequest) return;
      $("guardian-address").value=a.address;
      await loadWallet(a.address,true);
    } catch(error) {
      if (request===walletRequest) {walletNote=error.message || "Could not connect to Adena.";redraw();}
    }
  }
  $("guardian-connect").onclick=()=>useAdena(true);
  for (const type of ["changedAccount","changedNetwork"]) window.addEventListener(type,()=>{if (connected) useAdena(false);});
  async function refreshCollectorAsks(){
    const request=++activityRequest,origin=canCheckout();
    if(!origin)return;
    try{
      const res=await fetch(origin+"/activity",{cache:"no-store",signal:AbortSignal.timeout(8000)});
      if(!res.ok)throw Error();
      const data=await res.json();
      if(data.chain!=="tavern-guardians-local" || !data.session || data.session!==data.currentSession)throw Error();
      if(request!==activityRequest)return;
      asks=collectorAsks(data.rows);asksError=false;storeOnline=true;
      collectorSession=data.session;
      collectorStarted=Date.parse(data.sessions?.find(s=>s.id===data.session)?.started);
      capturePrices(true);
      localSales=new Set(data.rows.filter(e=>e.type==="Sale" && e.venue==="Store").map(e=>e.id));
      if(view==="mine" && !mainnetWallet && !address)location.replace(localPortfolio());
    } catch {
      if(request===activityRequest){asks=null;asksError=true;storeOnline=false;}
    }
  }
  const poll=setInterval(async()=>{
    if(view!=="collectors" || document.hidden || !canCheckout())return;
    const before=JSON.stringify(asks),error=asksError,session=collectorSession;
    await refreshCollectorAsks();
    if(before!==JSON.stringify(asks) || error!==asksError || session!==collectorSession)redraw();
  },10000);
  window.addEventListener("pagehide",event=>{if(!event.persisted)clearInterval(poll);});
  async function refresh() {
    const request=++revision;
    prices=null;pricesError=false;indexError=false;
    if (view==="mine" && connected) useAdena(false);
    else if (address) loadWallet(address);
    redraw();
    const tasks=[readData("/guardian-listings").then(data=>{
      if (request===revision) {prices=data.prices;paused=data.paused;capturePrices(false);}
    }).catch(()=>{if (request===revision) pricesError=true;})];
    if(canCheckout())tasks.push(refreshCollectorAsks());
    if (!rows) tasks.push(readData("/guardian-index").then(index=>{
      if (request===revision) rows=collectionRows(index);
    }).catch(()=>{if (request===revision) indexError=true;}));
    await Promise.all(tasks.map(task=>task.finally(redraw)));
  }
  function options() {
    if (lastOptions===$("tier").lastElementChild && rows) return;
    for (const [id,values] of [["tier",rows.map(x=>x.tier)],["trait",rows.flatMap(x=>x.traits)]]) {
      const select=$(id),current=select.value;
      select.length=1;
      for (const value of [...new Set(values)].sort()) select.add(new Option(value,value));
      select.value=current;
    }
    lastOptions=$("tier").lastElementChild;
  }
  function draw(localIds,history) {
    const collectors=view==="collectors";
    $("watch-count").textContent="("+watch.ids.size+")";
    document.querySelector('[data-guardian-view="collectors"]').hidden=!canCheckout();
    $("basis-hint").textContent=collectors?"Prices are collector asking prices in local test GNOT.":"Price filters use mainnet store asking prices in GNOT.";
    $("guardian-address-form").hidden=view!=="mine";
    const localLink=$("local-holdings-link");localLink.hidden=view!=="mine" || !localPortfolio();
    if(!localLink.hidden)localLink.href=localPortfolio();
    $("guardian-wallet-note").textContent=view==="mine"?walletNote:"";
    $("lookup-links").hidden=true;
    $("load-more").hidden=true;
    const results=$("results");
    results.className="grid";results.replaceChildren();
    const note=$("inventory-note");
    const min=bound("min"),max=bound("max");
    const invalid=Number.isNaN(min)||Number.isNaN(max)||(min!==null && max!==null && min>max);
    $("filter-note").textContent=invalid?"Enter a valid GNOT range with up to six decimal places.":!collectors && pricesError?"Store prices are unavailable. Refresh to retry.":"";
    if (!rows) {note.textContent=indexError?"Collection unavailable. Refresh to retry.":"Loading Guardians…";return;}
    options();
    const sort=$("sort").value,query=$("search").value.trim().toLowerCase(),tier=$("tier").value,trait=$("trait").value;
    const key=JSON.stringify([view,address,min,max,sort,query,tier,trait,watchOnly.checked,targetOnly.checked]);
    if (key!==filters) {limit=pageSize;filters=key;}
    if (invalid) {note.textContent="";return;}
    if (view==="mine" && !owned) {note.textContent=walletNote?"":"Connect Adena or look up your public address.";return;}
    if(collectors && !canCheckout()){note.textContent="Collector listings are available in the local store preview.";return;}
    if(collectors && !asks){
      note.textContent=asksError?"Local collector listings are unavailable. Refresh to retry.":"Reading collector listings…";return;
    }
    if (!collectors && !prices && (view==="store" || targetOnly.checked || min!==null || max!==null || ["asc","desc"].includes(sort))) {
      note.textContent=pricesError?"Store listings could not be verified.":"Reading store listings…";return;
    }
    const venue=collectors?"collector":"store",targets=watch.targets[venue];
    const candidates=!collectors && (view==="store" || targetOnly.checked) && localSales.size?rows.filter(x=>!localSales.has(x.id)):rows;
    const matches=matchingGuardians(candidates,{view,owned,watched:watchOnly.checked?watch.ids:null,targets:targetOnly.checked?targets:null,prices:collectors?asks:prices,query,tier,trait,min,max,sort});
    const shown=matches.slice(0,limit);
    note.textContent=matches.length ? shown.length+" of "+matches.length.toLocaleString("en-US")+(matches.length===1?" Guardian":" Guardians") :
      watchOnly.checked && !watch.ids.size?"Your watchlist is empty. Turn off Watchlist only and select a star to save a Guardian.":
      targetOnly.checked && !targets.size?"No buy targets for this market yet. Turn off At or below target and set a target on a watched card.":
      targetOnly.checked?"No listings meet your buy targets and current filters.":
      collectors && !Object.keys(asks).length?"No Guardians are listed by collectors.":view==="store" && paused?"Store sales are paused.":view==="mine" && !owned.size?"This wallet holds no Guardians.":"No Guardians match these filters.";
    for (const x of shown) {
      const card=document.createElement("article"),link=document.createElement("a");
      card.className="card";link.href=itemPath("guardians",x.id);
      if(canCheckout() && (view==="store" || localSales.has(x.id)))link.href+="&store=local";
      if(collectors)link.href=canCheckout()+itemPath("guardians",x.id);
      link.innerHTML=art("guardians",x.id,x);
      const copy=document.createElement("div");copy.className="copy";
      const kind=document.createElement("small");kind.className="kind";kind.textContent=x.rank===null?x.tier+" · 1/1":x.tier+" · Rank #"+x.rank;
      const title=document.createElement("h3");title.textContent="Guardians #"+x.id;
      const ask=document.createElement("p");ask.className="pair-flat";
      const label=document.createElement("span");label.textContent="Store ask";
      const value=document.createElement("b");value.textContent=prices ? (prices[x.id]?gnot(prices[x.id]):"Unlisted") : (pricesError?"Unavailable":"Loading…");
      if(view==="store" && canCheckout())label.textContent="Local buy price";
      if(localSales.has(x.id)){label.textContent="Local store";value.textContent="Sold";}
      if(collectors){label.textContent="Collector ask";value.textContent=gnot(asks[x.id]);}
      ask.append(label,value);copy.append(kind,title,ask);link.append(copy);card.append(link);
      const original=(collectors || !localSales.has(x.id))?baseline(x.id,collectors):null;
      if(original!==null){
        const current=(collectors?asks:prices)[x.id],delta=current-original;
        const line=document.createElement("p");line.className="tracked-ask";
        line.textContent=delta===0?"At tracked price":(delta<0?"Down ":"Up ")+gnot(Math.abs(delta))+" from "+gnot(original);
        copy.append(line);
      }
      card.append(watch.button(x.id,true));
      if(watch.ids.has(x.id)){
        const target=targets.get(x.id),edit=document.createElement("button");
        edit.type="button";edit.className="edit-target";edit.dataset.targetId=x.id;
        edit.textContent=target==null?"Set buy target":"Edit target · "+gnot(target);
        edit.setAttribute("aria-label",edit.textContent+" for Guardians #"+x.id);
        edit.onclick=()=>editTarget(x.id,venue);
        if((collectors || !localSales.has(x.id)) && atTarget((collectors?asks:prices)?.[x.id],target)){
          const met=document.createElement("p");met.className="target-met";met.textContent="Within buy target";copy.append(met);
        }
        card.append(edit);
      }
      if (localIds.has(x.id)) {
        const local=document.createElement("a");local.className="local-item";local.href=localGuardianPath(x.id);
        const sale=history?.rows?.find(r=>r.type==="Sale" && r.collection==="guardians" && r.id===x.id);
        local.textContent="Local checkout ↗"+(sale?" · Last local sale "+gnot(sale.amount):"");card.append(local);
      }
      results.append(card);
    }
    $("load-more").hidden=shown.length>=matches.length;
    $("load-more").disabled=false;$("load-more").textContent="Load more Guardians";
  }
  return {draw,refresh,clearWatchFilter(){watchOnly.checked=false;targetOnly.checked=false;saveView();},more(){limit+=pageSize;redraw();}};
}
