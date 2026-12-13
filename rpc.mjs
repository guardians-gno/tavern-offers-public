import {candidateRealms} from "./scripts/candidate-network.mjs";
import {latestTestnetRpc} from "./releases/onyx-network.mjs";
import {supportsCollection,validItemId,decodeSnapshot} from "./web/trade.mjs";
export async function rpc(url,path,params={}) {
  if (url === latestTestnetRpc) {
    const status = await readRpc(url, "/status", {});
    if (status.node_info?.network !== "onyx-1" || status.sync_info?.catching_up !== false) {
      throw Error("The public testnet reader is not serving a synced Onyx node.");
    }
    if (path === "/status") return status;
  }
  return readRpc(url, path, params);
}

async function readRpc(url,path,params) {
  const target=new URL(path,url);
  for(const [k,v] of Object.entries(params)) target.searchParams.set(k,v);
  const response=await fetch(target,{signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw Error("RPC unavailable.");
  const body=await response.json();
  if(body.error || !body.result) throw Error("RPC could not verify the request.");
  return body.result;
}
export async function query(url,path,data,height) {
  const params={path:JSON.stringify(path)};
  if(height !== undefined) params.height=String(height);
  if(data) params.data=Buffer.from(data).toString("base64");
  const body=(await rpc(url,"/abci_query",params)).response?.ResponseBase;
  if(!body || body.Error || typeof body.Data!=="string") throw Error("Item or chain data unavailable. "+String(body?.Log || "").slice(0,450));
  return Buffer.from(body.Data,"base64").toString();
}
export async function snapshot(config,collection,id) {
  if(!supportsCollection(config.realms,collection) || !validItemId(collection,id)) throw Error("Unknown item.");
  const raw=await query(config.rpc,"vm/qeval",config.realms.book+".Snapshot("+JSON.stringify(collection)+","+JSON.stringify(id)+")");
  if(!raw.startsWith("(") || !raw.endsWith(" string)")) throw Error("Unexpected chain response.");
  return decodeSnapshot(JSON.parse(raw.slice(1,-8)));
}

// Only offer the bootstrap claim after the candidate book actually ran its NFT lookup.
export async function checkoutSnapshot(config,collection,id) {
  try { return await snapshot(config,collection,id); }
  catch(error) {
    const candidate=config.chain==="tavern-v2-local" || (config.chain==="onyx-1" && config.release==="v2");
    if(!candidate || config.realms.book!==candidateRealms.book || config.realms.stamps!==candidateRealms.stamps ||
       collection!=="stamps" || id!=="1" || !/invalid token id/i.test(error.message))throw error;
    return {claimAvailable:true};
  }
}
