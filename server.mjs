import {saleWalkthrough} from "./review-page.mjs";
import {randomBytes,timingSafeEqual} from "node:crypto";
import {createServer} from "node:http";
import {readFile,stat} from "node:fs/promises";
import {serveDemoVideo} from "./local-demo-video.mjs";
import {resolve} from "node:path";
import {localChain} from "./local-chain.mjs";
import {snapshot,checkoutSnapshot,rpc} from "./rpc.mjs";
import {messages,collections,partnerRealms} from "./web/trade.mjs";

import {localStore,storeArtwork} from "./store-rehearsal.mjs";
import {storePreview} from "./store-preview.mjs";
import {onyxNetwork} from "./releases/onyx-network.mjs";
import {collectionReviewer,readRegistry} from "./collection-registry.mjs";
import {candidateRealms} from "./scripts/candidate-network.mjs";
import {marketRead} from "./market-api.mjs";

import {applications,submitApplication,decideApplication,reviewApplication,verifyPartnerSource} from "./partner-applications.mjs";
import {createHistory} from "./activity.mjs";

import guardianFixtures from "./assets/guardians-local.json" with {type:"json"};
const base=import.meta.dirname;
const port=Number(process.env.PORT || 5197);
const isLocal=!process.env.TAVERN_ONYX_REALMS;
const origin=isLocal || !process.env.TAVERN_PUBLIC_ORIGIN ? "http://127.0.0.1:"+port : new URL(process.env.TAVERN_PUBLIC_ORIGIN).origin;
if(process.env.TAVERN_PUBLIC_ORIGIN && (isLocal || !origin.startsWith("https://"))) throw Error("A public origin requires an Onyx configuration and HTTPS.");
const guardiansLocal=isLocal && process.env.TAVERN_GUARDIANS_LOCAL==="1";
const storeMode=guardiansLocal && !!process.env.TAVERN_STORE_MARKET;
if(storeMode && !/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.TAVERN_STORE_MARKET))throw Error("Loopback catalog required.");
const preview=!isLocal && !process.env.TAVERN_PUBLIC_ORIGIN?storePreview(origin):null;
const candidateDir=process.env.TAVERN_CANDIDATE_DIR;
const attachedRPC=process.env.TAVERN_EXISTING_CANDIDATE_RPC;
if(attachedRPC && (!/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(attachedRPC) || !isLocal || candidateDir || guardiansLocal || process.env.TAVERN_PARTNER_LOCAL==="1"))
  throw Error("Attach only to a dedicated loopback Tavern v2 node.");
if(candidateDir && (!isLocal || guardiansLocal || process.env.TAVERN_PUBLIC_ORIGIN))
  throw Error("Use a dedicated loopback node for the v2 market.");
const partners=process.env.TAVERN_PARTNER_LOCAL==="1";
if(partners && (!isLocal || candidateDir || guardiansLocal || process.env.TAVERN_PUBLIC_ORIGIN))throw Error("Partner applications require the loopback rehearsal.");
const config=attachedRPC ? {chain:"tavern-v2-local",rpc:attachedRPC,realms:candidateRealms} : partners ? await localChain(Number(process.env.TAVERN_PARTNER_RPC_PORT||28674),false,false,null,true) : candidateDir ? await localChain(Number(process.env.TAVERN_CANDIDATE_RPC_PORT || 28668),false,false,candidateDir) : isLocal ? (guardiansLocal ? await localChain(Number(process.env.TAVERN_GUARDIANS_RPC_PORT || 28660),true,storeMode) : await localChain()) : process.env.TAVERN_ONYX_RELEASE!==undefined ? onyxNetwork(process.env.TAVERN_ONYX_RELEASE) : {
  chain:"onyx-1", rpc:process.env.TAVERN_ONYX_RPC, realms:JSON.parse(process.env.TAVERN_ONYX_REALMS)
};
const operatorKey=partners?(process.env.TAVERN_OPERATOR_KEY || randomBytes(32).toString("hex")):null;
const demoFile=preview && config.release==="v2" && process.env.TAVERN_FOO_DEMO_MP4;
if(demoFile && !(await stat(demoFile)).isFile())throw Error("Choose a local Foo NFT demo MP4 file.");
if(partners){
  if(!/^[a-f0-9]{64}$/.test(operatorKey))throw Error("Invalid local operator credential.");
  await verifyPartnerSource(config);
}
const store=storeMode?localStore(config):null;
const currentState=(collection,id)=>store?store.state(collection,id):snapshot(config,collection,id);
const inventory=()=>[...new Map([...guardianFixtures,...(store?.items.values()??[])].map(n=>[n.id,n])).values()];
if((await rpc(config.rpc,"/status")).node_info.network!==config.chain) throw Error("Unexpected RPC network.");
if(attachedRPC)await readRegistry(config,new URLSearchParams({path:config.realms.foo721,sample:"1"}));
if(config.chain==="tavern-v2-local"){
  const genesis=await rpc(config.rpc,"/blockchain",{minHeight:1,maxHeight:1});
  config.session=Buffer.from(genesis.block_metas[0].block_id.hash,"base64").toString("hex");
}
if(isLocal && !guardiansLocal && !candidateDir && !attachedRPC){
  for(const collection of Object.keys(collections)){
    const state=await snapshot(config,collection,"2");
    await config.sign("seller",messages(config.realms,collection,"2",config.accounts.seller,state,"list","12"));
  }
}
const webFiles=new Map([["/","index.html"],["/widget","index.html"],["/widget.mjs","widget.mjs"],["/trade.mjs","trade.mjs"],["/widget.css","widget.css"],["/embed-example","embed.html"]]);
for (const file of ["market.html","market.mjs","guardian-browser.mjs","item-view.mjs","analytics.mjs","market.css"]) webFiles.set("/"+file,file);
if (demoFile) {
  webFiles.set("/review.css", "review.css");
  webFiles.set("/review-film.mjs", "review-film.mjs");
  webFiles.set("/review-owner.mjs", "review-owner.mjs");
}
if(partners || collectionReviewer(config)){
  webFiles.set("/collections/history","review-history.html");
  webFiles.set("/review-history.mjs","review-history.mjs");
  webFiles.set("/collection-wallet.mjs","collection-wallet.mjs");
  webFiles.set("/collections","applications.html");
  webFiles.set("/applications.mjs","applications.mjs");
}
const archive=guardiansLocal?(await import("./guardian-archive.mjs")).openGuardianArchive(config):null;
const reviews=partners?(await import("./review-archive.mjs")).openReviewArchive(config):null;
const historyHeight=process.env.TAVERN_HISTORY_START_HEIGHT??(config.chain==="tavern-v2-local"?"1":null);
const candidateArchive=collectionReviewer(config) && historyHeight
  ? (await import("./candidate-history-node.mjs")).nodeReceiptArchive(config,historyHeight,process.env.TAVERN_V2_HISTORY_DB)
  : null;
const history=archive?archive.read:createHistory(config);
for(const store of [archive,reviews].filter(Boolean)){
  await store.sync();
  setInterval(()=>store.sync().catch(e=>console.error("History sync deferred:",e.message)),15000).unref();
}
const metadata=JSON.parse(await readFile(resolve(base,"assets/metadata.json"),"utf8"));
let signing=false;
const server=createServer(async(req,res)=>{
  const send=(code,type,data)=>{res.writeHead(code,{"Content-Type":type,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});res.end(data);};
  const json=(value,code=200)=>send(code,"application/json",JSON.stringify(value));
  try{
    if(req.headers.host!==new URL(origin).host) return json({error:"Invalid host."},403);
    const url=new URL(req.url,origin),p=url.searchParams,collection=p.get("collection"),id=p.get("id");
    if (demoFile && url.pathname === "/review" && ["GET", "HEAD"].includes(req.method)) {
      return send(200, "text/html; charset=utf-8", saleWalkthrough(p.get("step")));
    }
    if (demoFile && url.pathname === "/foo721-adena-sale-onyx-v2.json" && ["GET","HEAD"].includes(req.method)) {
      return send(200, "application/json", await readFile(resolve(base, "evidence/foo721-adena-sale-onyx-v2.json")));
    }
    if(demoFile && ["/local-demo/foo721.mp4","/review-film.mp4"].includes(url.pathname) && ["GET","HEAD"].includes(req.method)){
      try{await serveDemoVideo(req,res,demoFile);}
      catch{if(!res.headersSent)json({error:"Demo video unavailable."},404);}
      return;
    }
    if(req.method==="GET" && url.pathname==="/collection-history" && collectionReviewer(config)){
      if(!candidateArchive)return json({error:"Awaiting the confirmed Onyx v2 deployment block."},503);
      const response=await candidateArchive.response(p);
      return send(response.status,"application/json",await response.text());
    }
    if(partners && req.method==="GET" && url.pathname==="/catalog" && Object.hasOwn(partnerRealms,collection)){
      const accepted=(await applications(config)).find(row=>row.status==="Approved" && row.path===partnerRealms[collection]);
      const ids=accepted && (p.get("after")??"0")==="0"?[accepted.sample]:[];
      return json({collection,chain:config.chain,ids,nextAfter:null});
    }
    if(reviews && req.method==="GET" && url.pathname==="/collection-history"){
      const result=await reviews.read(p);
      return result?json(result):json({error:"No matching review record in this chain session."},404);
    }
    const review=url.pathname==="/collection-review" || url.pathname==="/collection-decisions";
    if(partners && (review || url.pathname==="/collection-applications")){
      if(req.method==="GET") return json(review?await reviewApplication(config,p.get("path")):await applications(config));
      if(req.method==="POST"){
        if(req.headers.origin!==origin || req.headers["content-type"]!=="application/json")return json({error:"Use the local application form."},403);
        if(review){
          const credential=Buffer.from(req.headers.authorization??"");
          const expected=Buffer.from("Bearer "+operatorKey);
          if(credential.length!==expected.length || !timingSafeEqual(credential,expected))
            return json({error:"Enter the operator key from the local server terminal."},403);
        }
        let body="";
        for await(const chunk of req){body+=chunk;if(body.length>1200)return json({error:"Application too large."},413);}
        if(signing)return json({error:"A wallet transaction is in progress."},409);
        signing=true;
        try{
          const hash=await (review?decideApplication:submitApplication)(config,JSON.parse(body));
          try{await reviews.flush();}
          catch(error){console.error("Confirmed review awaiting archive sync:",hash,error.message);return json({hash,archivePending:true},201);}
          return json({hash},201);
        }
        finally{signing=false;}
      }
    }
    if(req.method==="POST" && ((preview && url.pathname==="/open-store") || (store && url.pathname==="/prepare-store"))){
      if(req.headers.origin!==origin)return json({error:"Use the local Tavern page."},403);
      if(!/^[1-9]\d{0,3}$/.test(id)||Number(id)>3333)return json({error:"Invalid Guardian."},400);
      if(preview)return json({url:await preview.open(id)});
      await store.prepare(id);return json({id});
    }
    if(req.method==="GET"){
      if(candidateDir && url.pathname==="/config" && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(req.headers.origin??"")){
        res.setHeader("Access-Control-Allow-Origin",req.headers.origin);
        res.setHeader("Vary","Origin");
      }
      if(url.pathname==="/config" && (store || preview))return json({chain:config.chain,release:config.release,realms:config.realms,
        ...(demoFile?{localFooVideo:true,reviewWalkthrough:true}:{}),
        ...(collectionReviewer(config)?{reviewWallet:collectionReviewer(config)}:{}),
        ...(preview?{storeCheckout:true,storeOrigin:preview.origin}:{accounts:{buyer:config.accounts.buyer,seller:config.accounts.seller},marketOrigin:process.env.TAVERN_STORE_MARKET})});
      if(store && url.pathname==="/store-artwork")return json(storeArtwork(id));
      if(store && collection==="guardians" && url.pathname==="/state")return json(await currentState(collection,id));
      if(store && collection==="guardians" && url.pathname==="/catalog"){
        const after=Number(p.get("after")??0);
        if(!Number.isInteger(after)||after<0)return json({error:"Invalid offset."},400);
        const all=inventory().map(n=>n.id).sort((a,b)=>Number(a)-Number(b));
        const ids=all.slice(after,after+8);
        return json({collection,chain:config.chain,total:all.length,ids,nextAfter:after+ids.length<all.length?after+ids.length:null});
      }
      if(store && url.pathname==="/receipt"){
        const hash=p.get("hash");
        if(/^[0-9a-f]{64}$/.test(hash)){
          const receipt=await archive.read(new URLSearchParams({hash}));
          if(receipt)return json(receipt);
        }
      }
      if(guardiansLocal && ["/local-inventory","/activity"].includes(url.pathname)){
        if(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(req.headers.origin ?? "")) {
          res.setHeader("Access-Control-Allow-Origin",req.headers.origin);
          res.setHeader("Vary","Origin");
        }
        if(url.pathname==="/local-inventory")return json({chain:config.chain,activityPath:"/activity",walletTrades:true,walletHoldings:true,walletListings:true,ids:inventory().map(nft=>nft.id)});
      }
      if(url.pathname==="/pilot-metadata") return json(guardiansLocal?inventory():metadata);
      if(url.pathname==="/activity"){
        try{const result=await history(p);return result?json(result):json({error:"Local history record not found."},404);}catch{return json({error:"Trading history is temporarily unavailable."},503);}
      }
      const read = await marketRead(url, config);
      if (read) return send(read.status,"application/json",await read.text());
      if(url.pathname==="/art/1" || url.pathname==="/art/2") return send(200,"image/png",await readFile(resolve(base,"assets/guardian-"+url.pathname.slice(-1)+".png")));
      if(url.pathname==="/guardians-logo.svg") return send(200,"image/svg+xml",await readFile(resolve(base,"assets/guardians-logo.svg")));
      if(url.pathname==="/keepers.webp") return send(200,"image/webp",await readFile(resolve(base,"web/keepers.webp")));
      if(url.pathname==="/journey.webp") return send(200,"image/webp",await readFile(resolve(base,"assets/journey.webp")));
      const marketHome=url.pathname==="/" && !p.has("collection") && !p.has("id");
      const file=marketHome?"market.html":webFiles.get(url.pathname);
      if(file) {
        const type=file.endsWith(".html")?"text/html; charset=utf-8":file.endsWith(".css")?"text/css":"text/javascript";
        return send(200,type,await readFile(resolve(base,"web",file)));
      }
    }
    if(isLocal && config.sign && req.method==="POST" && url.pathname==="/local-trade"){
      if(req.headers.origin!==origin || req.headers["content-type"]!=="application/json") return json({error:"Use the local checkout page."},403);
      if(signing) return json({error:"Another transaction is being signed."},409);
      let body="";
      for await(const part of req){body+=part;if(body.length>3000) return json({error:"Request too large."},413);}
      const {role,action,amount,seen}=JSON.parse(body);
      if(!["buyer","seller"].includes(role)) return json({error:"Unknown wallet."},400);
      if(signing) return json({error:"Another transaction is being signed."},409);
      signing=true;
      try{
        const state=action==="claim"?await checkoutSnapshot(config,collection,id):await currentState(collection,id);
        if(JSON.stringify(state)!==seen) return json({error:"The order changed. Refresh and review it."},409);
        const tx=messages(config.realms,collection,id,config.accounts[role],state,action,amount);
        const hash=await config.sign(role,tx);
        const tradeArchive=reviews??archive;
        if(tradeArchive){
          try{await tradeArchive.flush();}catch{console.error("Confirmed trade awaiting archive sync:",hash);return json({hash,archivePending:true});}
        }
        return json({hash});
      }finally{signing=false;}
    }
    json({error:"Not found."},404);
  }catch(e){json({error:e.message},400);}
});
server.listen(port,"127.0.0.1",()=>{
  console.log("Tavern Offers · "+config.chain+" · "+origin);
  if(partners && !process.env.TAVERN_OPERATOR_KEY)console.log("Local review key (this session only): "+operatorKey);
});
let stopping=false;
async function stop(){
  if(stopping)return;
  stopping=true;
  // Drain in-flight signatures and flush confirmed blocks while the node still exists.
  await new Promise(done=>server.close(done));
  try{if(archive)await archive.flush();if(reviews)await reviews.flush();}
  catch(error){console.error("Final history sync failed; local chain kept running.",error.message);stopping=false;server.listen(port,"127.0.0.1");return;}
  preview?.close();archive?.close();reviews?.close();await candidateArchive?.close();config.close?.();process.exit(0);
}
for(const event of ["SIGINT","SIGTERM"])process.on(event,stop);
