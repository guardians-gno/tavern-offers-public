// Read-only companion for local previews on different loopback origins.
import {createServer} from "node:http";
import {openGuardianArchive} from "../guardian-archive.mjs";
import {guardiansNetwork} from "../mainnet-guardians.mjs";
import {localRealms} from "../web/trade.mjs";

function serveGuardianHistory(readHistory) {
  const server=createServer(async(req,res)=>{
    const url=new URL(req.url,"http://127.0.0.1:5303");
    if(req.headers.host!=="127.0.0.1:5303" || url.pathname!=="/activity" || req.method!=="GET"){
      res.writeHead(404);return res.end();
    }
    const origin=req.headers.origin;
    if(origin && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)){
      res.writeHead(403);return res.end();
    }
    if(origin)res.setHeader("Access-Control-Allow-Origin",origin);
    res.setHeader("Vary","Origin");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Type","application/json");
    try{const data=await readHistory(url.searchParams);if(!data)res.statusCode=404;res.end(JSON.stringify(data??{error:"Local history record not found."}));}
    catch{res.statusCode=503;res.end(JSON.stringify({error:"Local chain history is unavailable."}));}
  });
  server.listen(5303,"127.0.0.1");
  return server;
}
const config={chain:"tavern-guardians-local",rpc:"http://127.0.0.1:28660",
    realms:{book:localRealms.book,guardians:guardiansNetwork.realms.guardians}};
const archive=openGuardianArchive(config);
await archive.sync();
serveGuardianHistory(archive.read);
setInterval(()=>archive.sync().catch(error=>console.error("History sync deferred:",error.message)),15000).unref();
