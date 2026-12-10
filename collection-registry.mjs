import {createHash} from "node:crypto";
import {applications} from "./partner-applications.mjs";
import {rpc,query} from "./rpc.mjs";
import {candidateRealms,demoWallets} from "./scripts/candidate-network.mjs";
import manifest from "./releases/onyx-v2/demo-manifest.json" with {type:"json"};

export function collectionReviewer(config) {
  const candidate = config.chain==="tavern-v2-local" || (config.chain==="onyx-1" && config.release==="v2");
  return candidate && Object.entries(candidateRealms).every(([key,path])=>config.realms[key]===path)
    ? demoWallets.reviewer : null;
}

export async function approvedSamplePage(config,collection,after,read=readRegistry) {
  const path=config.realms[collection];
  const registry=await read(config,new URLSearchParams({path}));
  const approved=registry.rows.some(row=>row.path===path && row.status==="Approved" && row.sample===registry.sample);
  const ids=after==="0" && approved && registry.owner?[registry.sample]:[];
  return {collection,chain:config.chain,ids,nextAfter:null};
}

async function verifyRealm(read,path) {
  const meta=JSON.parse(await read("vm/qpkgmeta_json",path));
  if(meta.path!==path || meta.status!=="live")throw Error("Waiting for "+path.split("/").at(-1)+" activation.");
  const names=Object.keys(manifest.files).filter(file=>file.startsWith(path+"/")).map(file=>file.slice(path.length+1)).sort();
  const actual=(await read("vm/qfile",path)).trim().split("\n").sort();
  if(names.join("\n")!==actual.join("\n"))throw Error("The deployed package files differ from the reviewed candidate.");
  await Promise.all(names.map(async name=>{
    const file=path+"/"+name;
    let source=await read("vm/qfile",file);
    if(name==="gnomod.toml")source=source.split(/^\s*\[addpkg\]\s*$/m)[0].trim().replaceAll("'",'"')+"\n";
    if(createHash("sha256").update(source).digest("hex")!==manifest.files[file])throw Error("Source verification failed for "+name+".");
  }));
}

// All ownership, source and registry reads in a response refer to the same block.
export async function readRegistry(config,params) {
  if(!collectionReviewer(config))throw Error("Choose the Tavern v2 network.");
  const status=await rpc(config.rpc,"/status"),height=status.sync_info.latest_block_height;
  if(status.node_info.network!==config.chain || status.sync_info.catching_up || !/^[1-9]\d*$/.test(height))
    throw Error("The registry node is not ready.");
  const read=(key,data)=>query(config.rpc,key,data,height);
  await verifyRealm(read,config.realms.book);
  const rows=await applications(config,height);
  const path=params.get("path");
  const row=rows.find(r=>r.path===path);
  const sample=params.get("sample")??row?.sample;
  const known=[config.realms.foo721,config.realms.eventix].includes(path);
  let owner=null;
  if(known && sample!=null){
    if(!/^(0|[1-9]\d{0,8})$/.test(sample))throw Error("Enter a valid sample token ID.");
    await verifyRealm(read,path);
    // Both fixed-supply demos mint only sample 1. An invalid sample can still be reviewed for rejection.
    if(sample==="1"){
      const result=await read("vm/qeval",path+'.OwnerOf("1")');
      owner=/^\("(g1[a-z0-9]{38})" [^)]*\)$/.exec(result)?.[1];
      if(!owner)throw Error("Sample ownership could not be verified.");
    }
  }
  return {chain:config.chain,book:config.realms.book,height,rows,owner,sample,known};
}
