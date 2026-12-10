import {amountUgnot,collectionNames as collections,display,guardianListingActions} from "./trade.mjs";
import {gnot,itemPath} from "./item-view.mjs";

export async function readData(path){
  const response=await fetch(path,{cache:"no-store"});
  if(!response.ok)throw Error("Data unavailable");
  return response.json();
}
// Older live rehearsals can attach a read-only history reader without resetting their chain.
export async function readGuardianHistory(onLocalCheckout=false,params={}){
  if(!["localhost","127.0.0.1"].includes(location.hostname))throw Error("Local history unavailable.");
  const local=onLocalCheckout?location.origin:"http://127.0.0.1:5302";
  const inventory=await readData(local+"/local-inventory");
  if(inventory.chain!=="tavern-guardians-local")throw Error("Unexpected local inventory.");
  const walletSupport=params.view==="holdings"?inventory.walletHoldings:inventory.walletTrades;
  const supported=inventory.activityPath==="/activity" && (!params.wallet || walletSupport);
  const endpoint=supported?local+"/activity":"http://127.0.0.1:5303/activity";
  if(params.view==="listings" && !inventory.walletListings){
    // Older checkout processes keep their wallets alive while serving the newer UI.
    const query=params.session?"?"+new URLSearchParams({session:params.session}):"";
    const tape=await readData(endpoint+query);
    if(tape.chain!==inventory.chain || !tape.session || (params.session && tape.session!==params.session))
      throw Error("Unexpected listing history.");
    const actions=[];
    for(const action of guardianListingActions(tape.rows))if(action.seller===params.wallet)actions.push(action);
    const end=params.before===undefined?actions.length:Number(params.before);
    if(!Number.isSafeInteger(end) || end<0 || end>actions.length)throw Error("Refresh listing history.");
    const start=Math.max(0,end-25);
    return {chain:tape.chain,view:"listings",wallet:params.wallet,session:tape.session,currentSession:tape.currentSession,
      sessions:tape.sessions,rows:actions.slice(start,end).reverse(),next:start?String(start):null};
  }
  const data=await readData(endpoint+"?"+new URLSearchParams(params));
  if(data.chain!=="tavern-guardians-local" || (!params.hash && !Array.isArray(data.rows)))throw Error("Unexpected local history.");
  if(params.wallet && (data.wallet!==params.wallet || data.side!==params.side || data.view!==params.view))throw Error("Wallet history unavailable.");
  if(params.view==="listings" && params.session && data.session!==params.session)throw Error("Unexpected listing history.");
  // Running local nodes may serve the earlier archive response until their next restart.
  const missingHashes=params.view==="holdings" && data.rows.some(n=>n.listingHistory?.some(a=>!a.hash));
  const missingReceipt=params.hash && !data.listings && data.events?.some(e=>["Listing","Withdrawal"].includes(e.type));
  if(missingHashes || missingReceipt){
    const tape=await readData(endpoint+"?"+new URLSearchParams({session:data.session}));
    if(tape.session!==data.session || tape.chain!==data.chain)throw Error("Local history session changed.");
    const actions=[...guardianListingActions(tape.rows.filter(e=>e.height<=data.height))].reverse();
    if(missingReceipt)data.listings=actions.filter(a=>a.hash===params.hash);
    if(missingHashes){
      for(const nft of data.rows){
        if(nft.listingHistory?.length)nft.listingHistory=actions.filter(a=>a.id===nft.id && a.seller===data.wallet).slice(0,5);
      }
    }
  }
  return {...data,endpoint};
}
const date=new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"});
const compactDate=new Intl.DateTimeFormat("en-GB",{timeZone:"UTC",day:"2-digit",month:"short"});
function el(tag,text){
  const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;
}
function svg(tag,attrs,text){
  const n=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));
  if(text)n.textContent=text;
  return n;
}
function plot(container,points){
  container.replaceChildren();
  if(!points.length){container.append(el("p","No confirmed sales in this period."));return;}
  const values=points.map(p=>Number(p.amount)),times=points.map(p=>Date.parse(p.time));
  const min=Math.min(...values),max=Math.max(...values);
  const first=Math.min(...times),last=Math.max(...times);
  const graph=svg("svg",{viewBox:"0 0 560 154",role:"group","aria-label":"Executed sale prices in GNOT over time"});
  const start=65,end=532;
  const x=t=>first===last?(start+end)/2:start+(end-start)*(t-first)/(last-first);
  const y=v=>min===max?65:108-88*(v-min)/(max-min);
  for(const v of new Set([max,min])){
    graph.append(svg("line",{x1:start,x2:end,y1:y(v),y2:y(v),class:"chart-rule"}),svg("text",{x:start-8,y:y(v)+4,"text-anchor":"end"},gnot(v).split(" ")[0]));
  }
  if(points.length>1) graph.append(svg("polyline",{points:points.map((p,i)=>x(times[i])+","+y(values[i])).join(" "),class:"sale-line"}));
  const detail=el("p");detail.className="point-info"; detail.setAttribute("aria-live","polite");
  function select(p){detail.textContent=date.format(Date.parse(p.time))+" UTC · "+collections[p.collection]+" #"+p.id+" · "+gnot(p.amount);}
  points.forEach((p,i)=>{
    const label=date.format(times[i])+" UTC · "+gnot(p.amount);
    const dot=svg("circle",{cx:x(times[i]),cy:y(values[i]),r:5,tabindex:0,"aria-label":label,class:"sale-dot"});
    dot.append(svg("title",{},label));
    for(const event of ["focus","pointerenter","click"])dot.addEventListener(event,()=>select(p));
    graph.append(dot);
  });
  select(points.at(-1));
  const axisDate=last>first && last-first<86400000
    ? new Intl.DateTimeFormat("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"}):compactDate;
  graph.append(svg("text",{x:first===last?x(first):start,y:140,"text-anchor":first===last?"middle":"start"},axisDate.format(first)));
  if(last>first)graph.append(svg("text",{x:end,y:140,"text-anchor":"end"},axisDate.format(last)));
  container.append(graph,detail);
}

export function analytics(host,origin=""){
  host.innerHTML=`<header class="analytics-head"><div><p class="eyebrow">Market activity</p><h2>Sale prices</h2></div><div class="time-range" aria-label="Chart period"><button data-days="7">7D</button><button data-days="30">30D</button><button data-days="0" aria-pressed="true">All</button></div></header>
    <p class="analytics-scope hint"></p><label class="chain-history" hidden>Chain history <select aria-label="Chain history"></select></label><div class="chart-summary"></div><div class="price-plot"></div>
    <div class="tape-head"><h3>Transaction history</h3><select aria-label="Event type"><option value="">All events</option><option>Sale</option><option>Offer</option><option>Cancellation</option><option>Listing</option><option>Withdrawal</option><option>Mint</option><option>Transfer</option></select></div><div class="history-tape"></div><p class="coverage hint"></p>`;
  let data,scope=()=>true,label="",days=0,stale=false;
  const picker=host.querySelector(".chain-history select"),pickerLabel=picker.parentElement;
  const eventType=host.querySelector(".tape-head select");
  let live,request=0,selected=new URLSearchParams(location.search).get("session")||"";
  async function choose(){
    const version=++request;
    if(!live?.sessions || !selected || selected===live.session){
      data=live;draw();return;
    }
    const source=live;
    const displayed=data?.session===selected && data.endpoint===source.endpoint ? data : null;
    data=displayed;draw();
    try{
      const archived=await readData(source.endpoint+"?"+new URLSearchParams({session:selected}));
      if(archived.session!==selected || archived.chain!==source.chain)throw Error("Unexpected archived chain.");
      if(version===request)data={...archived,endpoint:source.endpoint};
    }catch{
      if(version===request){data=displayed || {error:true};stale=Boolean(displayed);}
    }
    if(version===request)draw();
  }
  picker.onchange=()=>{
    selected=picker.value;
    const url=new URL(location.href);
    if(selected)url.searchParams.set("session",selected);else url.searchParams.delete("session");
    // An open receipt identifies its original chain independently of the chart filter.
    if(!url.searchParams.has("tx"))history.replaceState(null,"",url);
    void choose();
  };
  function draw(){
    const find=s=>host.querySelector(s);
    find(".analytics-scope").textContent=label;
    const plotArea=find(".price-plot"),tape=find(".history-tape");
    plotArea.replaceChildren();tape.replaceChildren();find(".coverage").textContent="";find(".chart-summary").textContent="";
    if(!data || data.error){
      const text=data?"History unavailable. Refresh to try again.":"Loading trading history…";
      plotArea.textContent=text;tape.textContent=text;return;
    }
    const cutoff=days?Date.now()-days*86400000:-Infinity;
    const rows=data.rows.filter(p=>scope(p)&&Date.parse(p.time)>=cutoff).sort((a,b)=>b.height-a.height||b.index-a.index);
    const sales=rows.filter(p=>p.type==="Sale");
    find(".chart-summary").textContent=sales.length?"Last sale in period   "+gnot(sales[0].amount)+"   ·   "+sales.length+(sales.length===1?" sale":" sales"):"";
    plot(plotArea,[...sales].reverse());
    const type=eventType.value;
    const events=rows.filter(p=>!type||p.type===type);
    if(!events.length)tape.textContent="No matching events in this period.";
    else {
      const table=el("table"),head=table.createTHead().insertRow(),body=table.createTBody();
      for(const title of ["Event / NFT","Amount","Wallet","Time (UTC)","Transaction"])head.append(el("th",title));
      for(const p of events){
        const tr=body.insertRow(),first=tr.insertCell(),name=el("a",collections[p.collection]+" #"+p.id);const session=data.session?"&session="+data.session:"";
        name.href=origin+itemPath(p.collection,p.id)+session;
        first.append(el("b",p.type),name);tr.insertCell().textContent=p.amount?gnot(p.amount):"—";
        const cell=tr.insertCell();
        for(const [role,address] of [["Buyer",p.buyer],["Seller",p.seller],["From",p.from],["To",p.to]]){
          if(!address)continue;
          const v=el("span",role+" "+address.slice(0,7)+"…"+address.slice(-5));v.title=address;cell.append(v);
        }
        if(!cell.childNodes.length)cell.textContent="—";
        tr.insertCell().textContent=date.format(Date.parse(p.time));
        const listing=data.session && p.collection==="guardians" && ["Listing","Withdrawal"].includes(p.type);
        const receipt=el("a","Block "+p.height);receipt.href=p.type==="Sale" || listing?name.href+"&tx="+p.hash+"#history":
          data.endpoint?data.endpoint+"?hash="+p.hash+session:origin+"/receipt?hash="+p.hash;
        tr.insertCell().append(receipt);
      }
      tape.append(table);
    }
    find(".coverage").textContent=data.scope+" · Indexed through block "+data.height+(stale?" · Refresh failed. Showing the last verified history.":"");
  }
  eventType.onchange=draw;
  for(const b of host.querySelectorAll("[data-days]")){
    b.setAttribute("aria-pressed",String(Number(b.dataset.days)===days));
    b.onclick=()=>{days=Number(b.dataset.days);for(const t of host.querySelectorAll("[data-days]"))t.setAttribute("aria-pressed",String(t===b));draw();};
  }
  return (next,filter,name)=>{
    scope=filter;label=name;
    stale=Boolean(next?.error && data?.rows);
    if(stale){draw();return;}
    live=next;
    pickerLabel.hidden=!live?.sessions;
    if(live?.sessions){
      picker.replaceChildren(...live.sessions.map(s=>{
        const current=s.id===live.session;
        const title=(current?"Current chain":"Previous chain")+" · "+date.format(Date.parse(s.started))+" UTC · "+s.id.slice(0,8);
        return new Option(title,current?"":s.id);
      }));
      if(selected===live.session)selected="";
      picker.value=selected;
    }
    void choose();
  };
}

// The archive matches settlement addresses across runs. A buyer or seller label
// only selects a current signing address; historical roles do not identify a wallet.
export function walletTradeHistory(host,accounts,params,portfolio=false){
  const wallet=host.querySelector("#trade-wallet"),input=host.querySelector("#trade-address");
  const side=host.querySelector("#trade-side"),list=host.querySelector("#trade-list");
  const chainPicker=host.querySelector("#listing-chain");
  const status=host.querySelector("#trade-status"),more=host.querySelector("#more-trades");
  const valid=address=>/^g1[0-9a-z]{38}$/.test(address);
  const short=address=>address.slice(0,8)+"…"+address.slice(-5);
  for(const role of ["buyer","seller"]){
    const address=accounts[role];
    const label=portfolio?(role==="buyer"?"Collector A":"Collector B"):(role==="buyer"?"Buyer":"Seller");
    wallet.add(new Option(label+" · "+short(address),address));
  }
  if(!portfolio)wallet.add(new Option("Other address","other"));
  if(portfolio){
    const saved=params.get("wallet")??localStorage.getItem("tavern-store-collector");
    if(Object.values(accounts).includes(saved))wallet.value=saved;
  }
  if(!portfolio && params.has("trades")){
    const saved=params.get("wallet");
    if(saved==="other")wallet.value="other";
    else if(saved && valid(saved)){
      wallet.value=Object.values(accounts).includes(saved)?saved:"other";
      if(wallet.value==="other")input.value=saved;
    }
    if(["bought","sold","listings"].includes(params.get("trades")))side.value=params.get("trades");
  }
  let generation=0,cursor=null,count=0;
  let listingSession=params.get("listingSession")||"",pageSession="";
  const performance=host.querySelector("#wallet-performance");
  const holdings=host.querySelector("#held-guardians"),positions=host.querySelector("#holding-list");
  const holdingsStatus=host.querySelector("#holding-status");
  const filter=host.querySelector("#holding-filter"),emptyListings=host.querySelector("#no-listed-holdings");
  function filterHoldings(){
    const onlyListed=filter.value==="listed";
    let listed=0;
    for(const entry of positions.children){
      const active=entry.dataset.listed==="true";
      if(active)listed++;
      entry.hidden=onlyListed && !active;
    }
    filter.options[0].textContent="All holdings ("+positions.childElementCount+")";
    filter.options[1].textContent="Listed for sale ("+listed+")";
    emptyListings.hidden=!onlyListed || listed>0;
  }
  let holdingsRequest=0;
  function pnlAmount(value){
    const number=BigInt(value);
    if(number<0n)return "−"+gnot(-number);
    return (number>0n?"+":"")+gnot(number);
  }
  let reviewing=false,lastRows="",reading=false;
  const feedback=host.querySelector("#holding-feedback");
  function report(message){
    feedback.hidden=false;feedback.textContent=message;
  }
  function amountsFor(nft){
    return [
      ["Purchase cost",nft.cost===null?"Unknown":gnot(nft.cost)],
      ["Highest offer",nft.bid===null?"No offer":gnot(nft.bid)+(nft.ownOffer?" · Own offer":"")],
      ["Creator royalty",nft.royalty===null?"—":gnot(nft.royalty)],
      ["Net proceeds",nft.proceeds===null?"—":gnot(nft.proceeds)],
      ["Estimated P&L",nft.estimatedPnl===null?"—":pnlAmount(nft.estimatedPnl)]
    ];
  }
  const dialog=host.querySelector("#holding-review"),terms=host.querySelector("#holding-terms");
  const inputPrice=host.querySelector("#holding-ask"),askLabel=host.querySelector("#ask-label");
  const confirm=dialog.querySelector('button[value="accept"]');
  function openReview(title,button,fields,editPrice=false){
    host.querySelector("#holding-review-title").textContent=title;
    confirm.textContent=button;askLabel.hidden=!editPrice;inputPrice.disabled=!editPrice;
    terms.replaceChildren();
    for(const [label,value] of fields)terms.append(el("dt",label),el("dd",value));
    dialog.returnValue="";dialog.showModal();
    if(editPrice)inputPrice.focus();
    return new Promise(resolve=>dialog.addEventListener("close",()=>resolve(dialog.returnValue==="accept"),{once:true}));
  }
  dialog.querySelector("form").onsubmit=event=>{
    if(inputPrice.disabled || event.submitter!==confirm)return;
    try{amountUgnot(inputPrice.value.trim());}
    catch(error){event.preventDefault();inputPrice.setCustomValidity(error.message);inputPrice.reportValidity();}
  };
  inputPrice.oninput=()=>inputPrice.setCustomValidity("");
  async function tradeHolding(page,nft,action,shownPrice){
    if(reviewing || wallet.value!==page.wallet)return;
    reviewing=true;wallet.disabled=true;
    const suffix=itemPath("guardians",nft.id).slice(1);
    const role=["buyer","seller"].find(key=>accounts[key]===page.wallet);
    const listing=action==="list";
    try{
      if(!role)throw Error("Select a current collector wallet.");
      const [fresh,state]=await Promise.all([
        readGuardianHistory(true,{wallet:page.wallet,view:"holdings"}),readData("/state"+suffix)
      ]);
      const current=fresh.rows.find(r=>r.id===nft.id);
      if(!current || fresh.session!==page.session || current.cost!==nft.cost || state.storeOrder ||
          (state.owner===state.escrow?state.seller:state.owner)!==page.wallet)
        throw Error("The holding changed. Review its updated terms.");
      if(shownPrice!==undefined && String(shownPrice)!==state.price)
        throw Error("The listing changed. Review its current price.");
      let amount,fields,title,button;
      if(listing){
        const editing=state.price!=="0";
        const previous=editing?[["Current asking price",gnot(state.price)]]:[];
        inputPrice.value=editing?display(state.price):"";inputPrice.setCustomValidity("");
        if(!await openReview((editing?"Change price for Guardians #":"Set a price for Guardians #")+nft.id,"Review listing",previous,true))return;
        amount=inputPrice.value.trim();
        const gross=amountUgnot(amount);
        if(editing && gross===state.price){report("Asking price unchanged.");return;}
        const quote=await readData("/quote"+suffix+"&gross="+gross);
        if(quote.gross!==gross || BigInt(quote.net)+BigInt(quote.royalty)!==BigInt(gross))throw Error("Royalty quote unavailable.");
        title=(editing?"Change price for Guardians #":"List Guardians #")+nft.id+"?";
        button=editing?"Confirm price change":"Confirm listing";
        fields=[["Seller",page.wallet],...previous,[editing?"New asking price":"Asking price",gnot(gross)],["Purchase cost",nft.cost===null?"Unknown":gnot(nft.cost)],
          ["Creator royalty",gnot(quote.royalty)],["Net if sold",gnot(quote.net)],
          ["P&L if sold",nft.cost===null?"Unknown":pnlAmount(BigInt(quote.net)-BigInt(nft.cost))]];
      }else if(action==="withdraw"){
        if(state.owner!==state.escrow || state.price==="0")throw Error("This listing is no longer active.");
        title="Cancel listing for Guardians #"+nft.id+"?";
        button="Confirm cancellation";
        fields=[["Current asking price",gnot(state.price)],["Return NFT to",page.wallet]];
        if(state.bid!=="0")fields.push(["Offer still open",gnot(state.bid)]);
      }else{
        if(current.proceeds===null || current.ownOffer || state.buyer===page.wallet ||
            ["bid","royalty","proceeds","estimatedPnl"].some(k=>current[k]!==nft[k]) ||
            state.bid!==nft.bid || state.royalty!==nft.royalty)throw Error("The offer changed. Review its updated terms.");
        fields=[["Seller",page.wallet],["Buyer",state.buyer],...amountsFor(nft)];
        title="Accept offer for Guardians #"+nft.id+"?";
        button="Accept offer";
      }
      if(!await openReview(title,button,fields))return;
      const config=await readData("/config");
      if(!config.marketOrigin || config.chain!=="tavern-guardians-local" || config.accounts?.[role]!==page.wallet)
        throw Error("The local wallet changed. Refresh before signing.");
      const res=await fetch("/local-trade"+suffix,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({role,action,amount,seen:JSON.stringify(state)})});
      const receipt=await res.json();
      if(!res.ok)throw Error(receipt.error||"Transaction could not be completed.");
      if(!/^[a-f0-9]{64}$/.test(receipt.hash))throw Error("Refresh to check the transaction result.");
      if(listing){
        report("Guardians #"+nft.id+" listed for "+gnot(amountUgnot(amount))+". ");
        const link=el("a","View collector listings");link.href=config.marketOrigin+"/?view=collectors#catalog";feedback.append(link);
      }else if(action==="withdraw"){
        report("Listing cancelled. Guardians #"+nft.id+" was returned to your wallet.");
      }else{
        report("Offer accepted for Guardians #"+nft.id+". ");
      }
      const link=el("a",action==="accept"?"View sale receipt":"View listing receipt");
      link.href=itemPath("guardians",nft.id)+"&"+new URLSearchParams({session:page.session,tx:receipt.hash})+"#history";
      feedback.append(" ",link);
      if(typeof BroadcastChannel==="function"){
        const channel=new BroadcastChannel("tavern-store-holdings");channel.postMessage("changed");channel.close();
      }
    }catch(error){report(error.message || "Could not verify this order. Refresh to retry.");}
    finally{reviewing=false;wallet.disabled=false;await loadHoldings(wallet.value);}
  }
  async function loadHoldings(address,quiet=false){
    if(portfolio && (reviewing || (quiet && reading)))return;
    reading=true;
    const request=++holdingsRequest;
    holdings.hidden=!valid(address);
    if(!quiet){
      positions.replaceChildren();lastRows="";host.querySelector("#holdings-title").textContent="Held Guardians";
      emptyListings.hidden=true;filter.disabled=true;
      filter.options[0].textContent="All holdings";filter.options[1].textContent="Listed for sale";
    }
    if(holdings.hidden){reading=false;return;}
    if(!quiet)holdingsStatus.textContent="Checking current ownership and funded offers…";
    try{
      const page=await readGuardianHistory(true,{wallet:address,view:"holdings"});
      if(request!==holdingsRequest)return;
      host.querySelector("#holdings-title").textContent="Held Guardians ("+page.rows.length+")";
      holdingsStatus.textContent=page.rows.length?"At local block "+page.height+" · Estimates exclude network fees.":
        "This wallet holds no Guardians on the current local chain.";
      const signature=JSON.stringify([address,page.session,page.rows]);
      if(quiet && signature===lastRows)return;
      lastRows=signature;positions.replaceChildren();
      const offeredFirst=page.rows.sort((a,b)=>Number(b.proceeds!==null)-Number(a.proceeds!==null));
      for(const nft of offeredFirst){
        const entry=el("li"),name=el("a","Guardians #"+nft.id);
        name.href=itemPath("guardians",nft.id);
        if(portfolio)name.href+="&collector="+(address===accounts.buyer?"buyer":"seller");
        entry.append(name);
        entry.dataset.listed=String(!!nft.ask);
        if(nft.escrowed)entry.append(el("small",nft.ask?"Listed for "+gnot(nft.ask):"Held in escrow"));
        const fields=el("dl");
        for(const [label,value] of amountsFor(nft)){
          const pair=el("div");pair.append(el("dt",label),el("dd",value));fields.append(pair);
        }
        entry.append(fields);
        if(portfolio){
          const ask=nft.ask??0;
          const button=el("button",ask?"Change price":"List for sale");
          button.className="list-held";button.onclick=()=>tradeHolding(page,nft,"list",ask);entry.append(button);
          if(ask){
            const cancel=el("button","Cancel listing");
            cancel.className="cancel-listing";cancel.onclick=()=>tradeHolding(page,nft,"withdraw",ask);entry.append(cancel);
          }
        }
        if(portfolio && nft.proceeds!==null && !nft.ownOffer){
          const button=el("button","Review & accept");button.className="review-held";
          button.onclick=()=>tradeHolding(page,nft,"accept");entry.append(button);
        }
        if(portfolio && nft.listingHistory?.length){
          const log=el("details");log.className="holding-log";
          log.append(el("summary","Recent listing activity"));
          for(const action of nft.listingHistory){
            let label;
            if(action.price===null)label=action.previous?"Listing cancelled · "+gnot(action.previous):"Withdrawn from escrow";
            else if(action.previous)label="Price updated · "+gnot(action.previous)+" → "+gnot(action.price);
            else label="Listed · "+gnot(action.price);
            const line=el("p",label);
            line.append(el("small","Block "+action.height+" · "+date.format(Date.parse(action.time))+" UTC"));
            const receipt=el("a","View receipt");
            receipt.href=itemPath("guardians",nft.id)+"&"+new URLSearchParams({session:page.session,tx:action.hash})+"#history";
            receipt.setAttribute("aria-label","View listing receipt for Guardians #"+nft.id+" at block "+action.height);
            line.append(receipt);
            log.append(line);
          }
          entry.append(log);
        }
        positions.append(entry);
      }
      if(portfolio){filter.disabled=false;filterHoldings();}
    }catch{
      if(request===holdingsRequest){lastRows="";positions.replaceChildren();emptyListings.hidden=true;filter.disabled=true;holdingsStatus.textContent="Holdings unavailable. Use Refresh to retry.";}
    }finally{if(request===holdingsRequest)reading=false;}
  }
  function showTotals(summary){
    performance.hidden=false;
    host.querySelector("#purchase-total").textContent=summary?gnot(summary.purchases):"—";
    host.querySelector("#proceeds-total").textContent=summary?.netProceeds!=null?gnot(summary.netProceeds):"—";
    host.querySelector("#pnl-total").textContent=summary?.realizedPnl!=null?pnlAmount(summary.realizedPnl):"—";
    const note=host.querySelector("#performance-note");
    if(!summary){note.textContent="Wallet totals unavailable.";return;}
    note.textContent="All recorded local trades · Network fees excluded.";
    if(summary.sales)note.textContent+=" Realized P&L covers "+summary.matched+" of "+summary.sales+
      (summary.sales===1?" sale":" sales")+" with a verified purchase cost and royalty.";
  }
  function row(sale,current,address,listing=false){
    const entry=el("div");entry.className="wallet-sale";
    let direction,price;
    if(listing){
      if(sale.price===null)direction=sale.previous?"Listing cancelled":"Withdrawn from escrow";
      else direction=sale.previous?"Price changed":"Listed";
      const ask=sale.price??sale.previous;
      price=sale.previous && sale.price?gnot(sale.previous)+" → "+gnot(sale.price):ask?gnot(ask):"—";
    }else{
      direction=sale.buyer===address?"Bought":"Sold";
      price=gnot(sale.amount);
    }
    const title=el("b",direction+" · Guardians #"+sale.id),amount=el("strong",price);
    const chain=sale.session===current?"Current chain":"Previous chain";
    const when=el("small",date.format(Date.parse(sale.time))+" UTC · "+chain+" · "+(listing?"Block "+sale.height:(sale.venue??"Tavern")));
    const link=el("a","View receipt");link.className="trade-receipt";
    link.href=itemPath("guardians",sale.id)+"&"+new URLSearchParams({session:sale.session,tx:sale.hash})+"#history";
    link.setAttribute("aria-label","View receipt for Guardians #"+sale.id+" at block "+sale.height);
    entry.append(title,amount,when,link);
    if(direction==="Sold"){
      const reason={cost:" · Purchase cost unknown",royalty:" · Royalty unknown"}[sale.pnlUnavailable]??"";
      const info=el("small",sale.realizedPnl!=null?"Realized P&L "+pnlAmount(sale.realizedPnl):"Realized P&L unavailable"+reason);
      info.className="sale-pnl";entry.append(info);
    }
    return entry;
  }
  async function load(append=false){
    const request=++generation,address=wallet.value==="other"?input.value.trim():wallet.value;
    const listings=side.value==="listings";
    chainPicker.parentElement.hidden=!listings;
    more.textContent=listings?"Load more listing actions":"Load more trades";
    host.querySelector("#address-label").hidden=wallet.value!=="other";
    if(!append){
      if(listings){++holdingsRequest;holdings.hidden=true;reading=false;}
      else void loadHoldings(address);
      performance.hidden=true;
      list.replaceChildren();count=0;cursor=null;
      const url=new URL(location.href);url.searchParams.delete("offers");
      url.searchParams.set("trades",side.value);
      if(listings && listingSession)url.searchParams.set("listingSession",listingSession);
      else url.searchParams.delete("listingSession");
      url.searchParams.set("wallet",valid(address)?address:"other");
      url.hash="market-views";history.replaceState(null,"",url);
    }
    more.hidden=true;
    status.title=valid(address)?address:"";
    if(!valid(address)){status.textContent="Enter a public g1 wallet address to find its trades.";return;}
    status.textContent=listings?"Reading confirmed listing actions…":"Reading confirmed Guardians trades…";
    const search=listings?{wallet:address,view:"listings"}:{wallet:address,side:side.value};
    if(listings && (append || listingSession))search.session=append?pageSession:listingSession;
    if(append && cursor)search.before=cursor;
    try{
      const page=await readGuardianHistory(true,search);
      if(request!==generation)return;
      if(listings){
        if(append && !listingSession && page.session!==page.currentSession)return load();
        pageSession=page.session;
        chainPicker.replaceChildren(new Option("Current chain",""),...page.sessions.filter(s=>s.id!==page.currentSession)
          .map(s=>new Option("Previous · "+date.format(Date.parse(s.started))+" UTC · "+s.id.slice(0,8),s.id)));
        chainPicker.value=page.session===page.currentSession?"":page.session;
        list.append(...page.rows.map(action=>row({...action,session:page.session},page.currentSession,address,true)));
      }else{
        showTotals(page.summary);
        list.append(...page.rows.map(sale=>row(sale,page.currentSession,address)));
      }
      count+=page.rows.length;cursor=page.next;
      const unit=listings?"listing action":"trade";
      status.textContent=count?count+" confirmed "+unit+(count===1?"":"s")+" shown · "+short(address):
        "No confirmed Guardians "+({bought:"purchases",sold:"sales",all:"trades",listings:"listing actions on this chain"}[side.value])+" for "+short(address)+".";
      more.hidden=!cursor;
    }catch{
      if(request!==generation)return;
      status.textContent="Wallet history unavailable. "+(append?"Use Load more to retry.":"Use Refresh to retry.");
      if(listings && listingSession){
        const current=el("button","Show current chain");
        current.onclick=()=>{listingSession="";load();};
        status.append(" ",current);
      }
      more.hidden=!append;
    }
  }
  if(portfolio){
    filter.parentElement.hidden=false;
    filter.value=params.get("holdings")==="listed"?"listed":"all";
    filter.onchange=()=>{
      const url=new URL(location.href);
      if(filter.value==="listed")url.searchParams.set("holdings","listed");
      else url.searchParams.delete("holdings");
      history.replaceState(null,"",url);filterHoldings();
    };
    side.parentElement.hidden=true;more.hidden=true;list.hidden=true;status.hidden=true;
    function refreshWallet(){
      const address=wallet.value,url=new URL(location.href);
      url.searchParams.set("wallet",address);history.replaceState(null,"",url);
      host.ownerDocument.getElementById("portfolio-trades").href="/?"+new URLSearchParams({trades:"all",wallet:address})+"#market-views";
      host.ownerDocument.getElementById("portfolio-listing-history").href="/?"+new URLSearchParams({trades:"listings",wallet:address})+"#market-views";
      localStorage.setItem("tavern-store-collector",address);
      return loadHoldings(address);
    }
    wallet.onchange=()=>{feedback.hidden=true;refreshWallet();};
    const update=()=>{if(!document.hidden)void loadHoldings(wallet.value,true);};
    const timer=setInterval(update,10000);
    const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("tavern-store-holdings"):null;
    if(channel)channel.onmessage=update;
    window.addEventListener("pagehide",e=>{if(!e.persisted){clearInterval(timer);channel?.close();}},{once:true});
    return refreshWallet;
  }
  wallet.onchange=side.onchange=input.oninput=()=>load();
  chainPicker.onchange=()=>{listingSession=chainPicker.value;load();};
  more.onclick=()=>load(true);
  return ()=>load();
}
