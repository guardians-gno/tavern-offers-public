import {partnerRealms,collectionNames} from "./trade.mjs";
import {connectReviewWallet,requestReview} from "./collection-wallet.mjs";
let config,wallet="",paths=partnerRealms,busy=false;
const walletMode=()=>Boolean(config?.reviewWallet);
async function registry(path,sample) {
  const params=new URLSearchParams();
  if(path)params.set("path",path);
  if(sample!=null)params.set("sample",sample);
  return read("/collection-registry?"+params);
}
async function walletRequest(action,fields) {
  if(busy)throw Error("Finish the open Adena request first.");
  busy=true;
  try{return await requestReview({adena:window.adena,config,wallet,action,fields,read:registry});}
  finally{busy=false;}
}
const form=document.querySelector("#application");
let accounts={};
const notice=document.querySelector("#notice");
async function read(url,options){
  const response=await fetch(url,options), data=await response.json();
  if(!response.ok)throw Error(data.error||"Request failed.");
  return data;
}
async function refresh(){
  const rows=walletMode()?(await registry()).rows:await read("/collection-applications");
  document.querySelector("#empty").textContent=rows.length?"":"No applications on this chain yet.";
  const list=document.querySelector("#requests");
  list.replaceChildren();
  for(const row of rows.reverse()){
    const item=document.createElement("li");
    const title=document.createElement("strong");
    title.textContent=row.team+" · "+row.status;
    const detail=document.createElement("span");
    detail.textContent=row.path+" · Token #"+row.sample;
    item.append(title,detail);
    {
      const button=document.createElement("button");
      button.type="button";button.textContent=row.status==="Rejected"?"View reason and revise":row.status==="Approved"?"View review":"Review application";
      button.onclick=()=>openReview(row.path);
      item.append(button);
    }
    const key=Object.keys(partnerRealms).find(key=>paths[key]===row.path);
    if(key && row.status==="Approved"){
      const link=document.createElement("a");
      link.className="inline-link";link.href="/?collection="+key+"&id="+encodeURIComponent(row.sample)+(walletMode()?"&signer=adena":"");
      link.textContent="Open "+collectionNames[key]+" #"+row.sample+" checkout";item.append(link);
    }
    const historyLink=document.createElement("a");
    historyLink.className="inline-link";
    historyLink.textContent="Review history";
    historyLink.href="/collections/history?"+new URLSearchParams({path:row.path});
    item.append(historyLink);
    list.append(item);
  }
}
async function loadArchives(cursor={}){
  const button=document.querySelector("#more-archives");
  const message=document.querySelector("#archive-status");
  button.disabled=true;
  try{
    const page=await read("/collection-history?"+new URLSearchParams({view:"archive",...cursor}));
    const list=document.querySelector("#past-list");
    for(const row of page.rows){
      const item=document.createElement("li"),a=document.createElement("a");
      a.className="inline-link";
      a.href="/collections/history?"+new URLSearchParams({path:row.path,session:row.session});
      const key=Object.keys(partnerRealms).find(key=>partnerRealms[key]===row.path);
      a.textContent=(collectionNames[key]??row.path)+" · Review history";
      const detail=document.createElement("span");
      detail.textContent=row.path+" · "+new Date(row.started).toLocaleString("en-GB",{timeZone:"UTC"})+" UTC · "+row.session.slice(0,12);
      item.append(a,detail);list.append(item);
    }
    message.textContent=list.children.length?"Read-only records from previous local chains.":"No archived applications yet.";
    button.hidden=!page.next;
    if(page.next)button.onclick=()=>loadArchives(page.next);
  }catch(error){message.textContent="Archive unavailable. "+error.message;}
  finally{button.disabled=false;}
}
document.querySelector("#example").onclick=()=>{
  form.elements.path.value=paths.foo721;form.elements.sample.value="1";form.elements.team.focus();
};
document.querySelector("#eventix-example").onclick=()=>{
  form.elements.path.value=paths.eventix;form.elements.sample.value="1";form.elements.team.focus();
};
const approval=document.querySelector("#approval");
const reviewNotice=document.querySelector("#review-notice");
const revisionForm=document.querySelector("#revision-form");
const reasonField=document.querySelector("#reason-field");
let selection,revision,applicantRole;
function setDecision(){
  const reject=approval.elements.decision.value==="reject";
  reasonField.hidden=!reject;
  approval.elements.reason.required=reject;
  approval.querySelector("button").textContent=reject?"Reject application":"Approve collection";
}
approval.elements.decision.onchange=setDecision;
async function openReview(path){
  const historyLink=document.querySelector("#review-history");
  historyLink.href="/collections/history?"+new URLSearchParams({path});
  historyLink.hidden=false;
  selection=path;revision=null;revisionForm.hidden=true;revisionForm.reset();
  const output=document.querySelector("#review-output");
  document.querySelector("#review-panel").hidden=false;
  document.querySelector("#review-title").focus();
  reviewNotice.textContent="";approval.hidden=true;approval.reset();output.textContent="Checking collection…";
  try{
    let row;
    if(walletMode()){
      const state=await registry(path);
      row=state.rows.find(r=>r.path===path);
      if(!row)throw Error("Application not found. Refresh the registry.");
      const eligible=state.known && state.owner===row.applicant;
      row={...row,eligible,owner:state.owner,reason:row.status==="Approved" && state.known?"Approved for trading.":
        !state.known?"No reviewed resale adapter for this realm.":
        eligible?"Sample ownership verified.":"The applicant does not own this sample."};
    }else row=await read("/collection-review?"+new URLSearchParams({path}));
    if(selection!==path)return;
    revision=row.revision;
    const facts=document.createElement("dl");
    const add=(label,value)=>{
      const dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=label;dd.textContent=value;facts.append(dt,dd);
    };
    add("Team",row.team);add("Realm",row.path);add("Sample","#"+row.sample);add("Applicant",row.applicant);
    add("Status",row.status+" · Revision "+row.revision);
    if(row.rejection)add("Last rejection reason",row.rejection);
    if(row.response)add("Team’s revision note",row.response);
    if(row.owner)add("Current owner",row.owner);
    if(row.files){
      add("Settlement",row.key==="eventix"?"Event 1 resale extension · 0% royalty":"GRC-721 transfer · 0% royalty");
      for(const [file,digest] of Object.entries(row.files))add(file+" · SHA-256",digest);
    }
    output.replaceChildren(facts);
    reviewNotice.textContent=row.reason;
    if(walletMode() && row.status==="Pending review" && wallet!==config.reviewWallet)
      reviewNotice.textContent+=" Connect the reviewer wallet to decide this application.";
    if(walletMode() && row.status==="Rejected" && wallet!==row.applicant)
      reviewNotice.textContent+=" Reconnect the original applicant wallet to submit a revision.";
    approval.hidden=row.status!=="Pending review" || (walletMode() && wallet!==config.reviewWallet);
    approval.elements.decision.options[0].disabled=!row.eligible;
    approval.elements.decision.value=row.eligible?"approve":"reject";
    setDecision();
    applicantRole=["buyer","seller"].find(role=>accounts[role]===row.applicant);
    if(row.status==="Rejected" && (walletMode()?wallet===row.applicant:applicantRole)){
      revisionForm.elements.team.value=row.team;
      revisionForm.elements.sample.value=row.sample;
      document.querySelector("#revision-signer").textContent=walletMode()?"Adena · "+row.applicant:"Local signing wallet · "+applicantRole+" · "+row.applicant;
      revisionForm.hidden=false;
    }
  }catch(error){if(selection===path)output.textContent=error.message;}
}
approval.onsubmit=async event=>{
  event.preventDefault();
  const path=selection, decision=approval.elements.decision.value, submit=approval.querySelector("button");
  submit.disabled=true;
  try{
    const {hash}=walletMode()?await walletRequest(decision,{path,revision,reason:approval.elements.reason.value}):await read("/collection-decisions",{method:"POST",headers:{"Content-Type":"application/json",
      Authorization:"Bearer "+approval.elements.key.value.trim()},body:JSON.stringify({path,revision,decision,reason:approval.elements.reason.value})});
    if(selection===path){
      await openReview(path);
      if(selection===path)reviewNotice.textContent=(decision==="reject"?"Rejection":"Approval")+(walletMode()?" submitted · ":" confirmed · ")+hash;
    }
    await refresh().catch(error=>{document.querySelector("#empty").textContent=error.message;});
  }catch(error){if(selection===path)reviewNotice.textContent=error.message;}
  finally{submit.disabled=false;}
};
revisionForm.onsubmit=async event=>{
  event.preventDefault();
  const path=selection, submit=revisionForm.querySelector("button");
  submit.disabled=true;
  try{
    const fields=Object.fromEntries(new FormData(revisionForm));
    const {hash}=walletMode()?await walletRequest("resubmit",{...fields,path,revision}):await read("/collection-applications",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({...fields,path,revision,role:applicantRole,action:"resubmit"})});
    if(selection===path){
      await openReview(path);
      if(selection===path)reviewNotice.textContent="Revision submitted · "+hash;
    }
    await refresh().catch(error=>{document.querySelector("#empty").textContent=error.message;});
  }catch(error){if(selection===path)reviewNotice.textContent=error.message;}
  finally{submit.disabled=false;}
};
const button=form.querySelector("button");
form.onsubmit=async event=>{
  event.preventDefault();button.disabled=true;notice.textContent=walletMode()?"Review your application in Adena.":"Submitting your signed application…";
  try{
    const fields=Object.fromEntries(new FormData(form));
    const {hash}=walletMode()?await walletRequest("apply",fields):await read("/collection-applications",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(fields)});
    notice.textContent=(walletMode()?"Application submitted · ":"Application recorded · ")+hash;
    await refresh().catch(error=>{document.querySelector("#empty").textContent=error.message;});
  }catch(error){notice.textContent=error.message;}
  finally{button.disabled=walletMode() && !wallet;}
};
async function reload(){
  try{
    await refresh();
    if(walletMode())button.disabled=!wallet;
    if(selection)await openReview(selection);
  }catch(error){
    if(walletMode()){
      button.disabled=true;
      approval.hidden=true;revisionForm.hidden=true;
      document.querySelector("#empty").textContent=error.message;
      document.querySelector("#requests").replaceChildren();
    }else throw error;
  }
}
try{
  config=await read("/config");
  accounts=config.accounts??{};
  document.querySelector("#network-name").textContent=config.chain;
  if(walletMode()){
    paths=config.realms;
    document.querySelector("#intro").textContent="Submit a collection for review or manage its application with your Adena wallet.";
    document.querySelector("#wallet-controls").hidden=false;
    document.querySelector("#wallet-state").textContent="Wallet disconnected";
    document.querySelector("#reload").onclick=reload;
    document.querySelector("#connect").onclick=async event=>{
      const connect=event.currentTarget;
      connect.disabled=true;wallet="";
      try{
        wallet=await connectReviewWallet(window.adena,config.chain);
        document.querySelector("#wallet-state").textContent=(wallet===config.reviewWallet?"Review operator":"Applicant")+" · "+wallet;
        connect.textContent="Reconnect wallet";
      }catch(error){document.querySelector("#wallet-state").textContent=error.message;}
      finally{connect.disabled=false;await reload();}
    };
    form.elements.role.closest("label").hidden=true;
    approval.elements.key.required=false;
    approval.elements.key.closest("label").hidden=true;
    approval.querySelector("small").hidden=true;
    button.textContent="Submit with Adena";button.disabled=true;
    document.querySelector("#past-applications").hidden=true;
    const examples=document.querySelectorAll("#examples p");
    examples[0].textContent="Foo NFT and Eventix each have one demo asset. Select a collection to fill in its realm and sample token ID.";
    examples[1].hidden=true;
  }else if(config.chain==="tavern-partners-local"){
    form.elements.role.onchange=()=>{document.querySelector("#wallet-address").textContent=accounts[form.elements.role.value];};
    form.elements.role.onchange();loadArchives();
  }else throw Error("Choose a Tavern v2 or local partner market.");
  document.querySelector("main").inert=false;
  selection=new URLSearchParams(location.search).get("path");
  await reload();
}catch(error){
  document.querySelector("main").inert=false;
  button.disabled=true;
  document.querySelector("#empty").textContent="Registry unavailable.";
  notice.textContent=error.message;
}
