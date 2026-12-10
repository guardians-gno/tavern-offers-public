import {createHash} from "node:crypto";
import {query} from "./rpc.mjs";

import {partnerRealms} from "./web/trade.mjs";

export const partnerPath=partnerRealms.foo721;
const digests={
  foo721:{"foo721.gno":"61b56298c0bf33fc2d9e75625cf3c5d75610ed6d9cb3967ea4514af3635970e6"},
  eventix:{"eventix.gno":"b365aeaf4cbed014bb6f65e27b35f1b2c7fe0d4358e4b4a4010046bfa449a548",
    "resale.gno":"1a968146299fa1d12ac46e4c7adf9acea02c561ab90936a73304978c9f47686c"}
};

async function verifySource(config,key){
  const path=partnerRealms[key];
  if(config.chain!=="tavern-partners-local" || config.realms[key]!==path)throw Error("Unexpected partner network.");
  const files=(await query(config.rpc,"vm/qfile",path)).trim().split("\n").sort();
  const expected=Object.keys(digests[key]).concat("gnomod.toml").sort();
  if(files.join(",")!==expected.join(","))throw Error("Unexpected collection package files.");
  for(const [file,digest] of Object.entries(digests[key])){
    const code=await query(config.rpc,"vm/qfile",path+"/"+file);
    if(createHash("sha256").update(code).digest("hex")!==digest)throw Error("Collection code differs from the reviewed source.");
  }
}

export async function verifyPartnerSource(config){
  for(const key of Object.keys(partnerRealms))await verifySource(config,key);
}

export async function reviewApplication(config,path){
  const row=(await applications(config)).find(application=>application.path===path);
  if(!row)throw Error("Application not found.");
  const key=Object.keys(partnerRealms).find(key=>partnerRealms[key]===path);
  if(!key)return {...row,eligible:false,reason:"No reviewed resale adapter is available for this realm."};
  let owner;
  try{
    await verifySource(config,key);
    const result=await query(config.rpc,"vm/qeval",path+".OwnerOf("+JSON.stringify(row.sample)+")");
    owner=/^\("([^"]+)"/.exec(result)?.[1];
  }catch(error){
    return {...row,key,eligible:false,reason:"Compatibility check failed. "+error.message};
  }
  const eligible=row.status==="Pending review" && owner===row.applicant;
  const reason=row.status==="Rejected"?"Awaiting changes from the applicant.":
    row.status==="Approved"?"Approved for trading.":owner===row.applicant?
    "Source verified. The applicant owns the sample token.":"The applicant no longer owns the sample token.";
  return {...row,key,owner,eligible,files:digests[key],reason};
}

function signApplication(config,role,func,args){
  return config.sign(role,[{type:"/vm.m_call",value:{caller:config.accounts[role],pkg_path:config.realms.book,
    func,args,send:"",max_deposit:"1000000ugnot"}}]);
}

function expectedRevision(value){
  if(typeof value!=="string" || !/^[1-9]\d{0,17}$/.test(value))throw Error("Refresh and select the application revision.");
  return value;
}

export async function decideApplication(config,{path,role="operator",decision="approve",revision,reason}){
  if(!["operator","seller","buyer"].includes(role))throw Error("Unknown signing wallet.");
  if(decision==="reject" && typeof reason==="string"){
    return signApplication(config,role,"RejectCollection",[path,expectedRevision(revision),reason.trim()]);
  }
  if(decision!=="approve")throw Error("Choose a decision and provide a reason for rejection.");
  const review=await reviewApplication(config,path);
  if(!review.eligible)throw Error(review.reason);
  return signApplication(config,role,"ApproveRevision",[path,expectedRevision(revision??"1")]);
}

export async function applications(config,height) {
  const result=await query(config.rpc,"vm/qeval",config.realms.book+".Applications()",height);
  if(!result.startsWith("(")||!result.endsWith(" string)"))throw Error("Unexpected application registry response.");
  const records=JSON.parse(result.slice(1,-8));
  return records ? records.split("\n").map(row=>{
    const [team,path,sample,applicant,status,revision="1",rejection="",response=""]=row.split("|");
    return {team,path,sample,applicant,status,revision,rejection:decodeURIComponent(rejection),response:decodeURIComponent(response)};
  }) : [];
}

export function submitApplication(config,{team,path,sample,role,action="apply",revision,response}) {
  if(!["seller","buyer"].includes(role) || typeof team!=="string" || typeof path!=="string" || typeof sample!=="string")
    throw Error("Provide the submitting wallet, team, realm path and sample token ID.");
  if(action==="resubmit" && typeof response==="string"){
    return signApplication(config,role,"ResubmitCollection",[path.trim(),expectedRevision(revision),team.trim(),sample.trim(),response.trim()]);
  }
  if(action!=="apply")throw Error("Provide a revision note.");
  return signApplication(config,role,"ApplyCollection",[team.trim(),path.trim(),sample.trim()]);
}
