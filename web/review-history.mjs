import {display,partnerRealms,candidateNamespace} from "./trade.mjs";
const params=new URLSearchParams(location.search);
const realm=params.get("path");
const assetLabel=[partnerRealms.eventix,candidateNamespace+"/eventix"].includes(realm)?"Ticket":[partnerRealms.foo721,candidateNamespace+"/foo721"].includes(realm)?"Foo NFT":"Token";
const records=document.querySelector("#records");
const message=document.querySelector("#message");
document.querySelector("#realm").textContent=realm;
function element(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
}
function link(text,fields){
  const a=element("a",text);
  a.href="/collections/history?"+new URLSearchParams(fields);
  return a;
}
async function showSaleWalkthrough(){
  if(realm!==candidateNamespace+"/foo721" || ["tx","trade","view","before"].some(key=>params.has(key)))return;
  try{
    const res=await fetch("/config");
    if(!res.ok)return;
    const config=await res.json();
    if(config.chain!=="onyx-1" || config.release!=="v2" || config.realms?.foo721!==realm)return;
    document.querySelector("#foo-sale").hidden=false;
    if(!config.localFooVideo || !["127.0.0.1","localhost"].includes(location.hostname))return;
    const player=document.querySelector("#sale-film");
    player.querySelector("video").src="/local-demo/foo721.mp4";
    player.hidden=false;
  }catch{ /* Receipt navigation works independently of the optional video. */ }
}
function date(value){
  const time=element("time",new Date(value).toLocaleString("en-GB",{timeZone:"UTC"})+" UTC");
  time.dateTime=value;
  return time;
}
function receipt(scope,step,chain,trades){
  document.title=step.stage+" · Review receipt · Tavern";
  document.querySelector("#title").textContent="Review receipt";
  const heading=element("h2",step.stage+" · Revision "+step.revision);
  const details=element("dl");
  const add=(name,value)=>details.append(element("dt",name),element("dd",value));
  add("Result","Confirmed");add("Network",chain);add("Block",String(step.height));
  add("Time",date(step.time).textContent);add("Transaction hash",step.hash);
  add(["Submitted","Resubmitted"].includes(step.stage)?"Applicant wallet":"Operator wallet",step.actor);
  add("Contract",step.contract);add("Method",step.method);
  if(step.messageIndex!==undefined)add("Message index",String(step.messageIndex));
  if(step.team)add("Team",step.team);
  if(step.sample)add("Sample token","#"+step.sample);
  if(step.note)add(step.stage==="Rejected"?"Reason for rejection":"What changed",step.note);
  records.append(heading);
  tradingHistory(records,scope,step.revision,trades);
  records.append(details);
  document.querySelector("#links").append(link("All review rounds",scope));
}
function tradingHistory(parent,scope,revision,page){
  if(!page?.rows.length)return;
  const section=element("section");section.className="trades";
  section.append(element("h3","Trading receipts"));
  const list=element("ol");
  for(const trade of page.rows){
    const item=element("li");
    const a=link(trade.stage+" · "+display(trade.amount)+" test GNOT",{...scope,revision,trade:trade.hash,call:trade.callIndex});
    item.append(a,element("small",assetLabel+" #"+trade.sample+" · Block "+trade.height));
    if(trade.transfer)item.append(element("p","Ownership transferred to "+trade.transfer.to));
    list.append(item);
  }
  section.append(list);
  if(page.next)section.append(link("More trading receipts",{...scope,revision,view:"trades",after:page.next}));
  parent.append(section);
}
function tradeReceipt(scope,data){
  const t=data.trade;
  document.title=t.stage+" · Trading receipt · Tavern";
  document.querySelector("#title").textContent="Trading receipt";
  const details=element("dl");
  const add=(k,v)=>details.append(element("dt",k),element("dd",v));
  add(assetLabel,"#"+t.sample);add("Approved revision",data.revision);add("Amount",display(t.amount)+" test GNOT");
  if(t.royalty!==undefined)add("Creator royalty",display(t.royalty)+" test GNOT");
  if(t.seller)add("Seller",t.seller);
  if(t.buyer)add("Buyer",t.buyer);
  if(t.transfer){
    add("Ledger token",t.transfer.tokenId);add("Transferred from escrow",t.transfer.from);
    add("Owner after settlement",t.transfer.to);
  }
  add("Network",data.chain);add("Block",String(t.height));add("Confirmed at",date(t.time).textContent);
  add("Transaction hash",t.hash);add("Signer",t.actor);add("Contract",t.contract);add("Method",t.method);
  records.append(element("h2",t.stage),details);
  document.querySelector("#links").append(link("Back to review history",scope));
}
function timeline(data,scope){
  for(const round of data.rounds){
    const section=element("section");section.className="round";
    const header=element("header");
    header.append(element("h2","Revision "+round.revision),element("strong",round.status));
    const steps=element("ol");
    for(const step of round.steps){
      const item=element("li");
      const row=element("div");row.className="stage-heading";
      row.append(element("h3",step.stage),date(step.time));
      item.append(row);
      if(step.team)item.append(element("p",step.team+" · Sample #"+step.sample));
      if(step.note){
        const note=element("p",step.note);note.className="note";item.append(note);
      }
      const a=link("Receipt · Block "+step.height,{...scope,tx:step.hash,revision:step.revision,stage:step.stage,
        ...(step.messageIndex===undefined?{}:{call:step.messageIndex})});
      a.setAttribute("aria-label",step.stage+" receipt for revision "+step.revision+" at block "+step.height);
      item.append(a);steps.append(item);
    }
    section.append(header,steps);tradingHistory(section,scope,round.revision,round.trades);records.append(section);
  }
  const nav=document.querySelector("#links");
  if(params.has("before"))nav.append(link("Latest rounds",scope),document.createTextNode("  "));
  if(data.nextBefore)nav.append(link("Older rounds",{...scope,before:data.nextBefore}));
  if(!data.rounds.length)message.textContent=params.has("before")?"No earlier review rounds.":"No application recorded for this chain yet.";
}
void showSaleWalkthrough();
try{
  const res=await fetch("/collection-history?"+params);
  const data=await res.json();
  if(!res.ok){
    if(res.status===503)document.querySelector("#links").append(link("Retry",params));
    throw Error([data.error||"Review history unavailable.",data.indexedThrough && "Indexed through block "+data.indexedThrough].filter(Boolean).join(" "));
  }
  const scope={path:data.path,session:data.session};
  message.textContent="";
  const origin=data.chain==="onyx-1"?"Onyx testnet":data.archived?"Archived local chain":"Current local chain";
  document.querySelector("#origin").textContent=[origin,data.started && date(data.started).textContent,data.session.slice(0,12),data.indexedThrough && "Indexed through block "+data.indexedThrough,data.warning || (data.indexedThrough<data.indexTip?"Catching up":"")].filter(Boolean).join(" · ");
  const nav=document.querySelector("#sessions");
  if(data.sessions?.length>1){
    const label=element("label","Chain session ");
    const select=element("select");
    const sessions=[...data.sessions];
    if(!sessions.some(s=>s.id===data.session))sessions.push({id:data.session,started:data.started});
    for(const s of sessions){
      const option=element("option",(s.id===data.currentSession?"Current":"Archived")+" · "+date(s.started).textContent+" · "+s.id.slice(0,12));
      option.value=s.id;option.selected=s.id===data.session;select.append(option);
    }
    select.onchange=()=>{location.href=link("",{path:data.path,session:select.value}).href;};
    label.append(select);nav.append(label);
  }
  if(data.trade)tradeReceipt(scope,data);
  else if(data.step){
    receipt(scope,data.step,data.chain,data.trades);
  }else if(data.trades){
    document.querySelector("#title").textContent="Trading receipts · Revision "+data.revision;
    if(!data.trades.rows.length)message.textContent="No more trading receipts.";
    tradingHistory(records,scope,data.revision,data.trades);
    document.querySelector("#links").append(link("Back to review history",scope));
  }
  else timeline(data,scope);
  if(!data.archived && data.hasSteps!==false){
    const review=element("a","Open collection application");
    review.href="/collections?"+new URLSearchParams({path:scope.path})+"#review-panel";
    const back=element("p");back.append(review);document.querySelector("#links").append(back);
  }
}catch(error){
  message.textContent=error.message;
}
