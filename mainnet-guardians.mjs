import {query} from "./rpc.mjs";
import ranking from "./assets/guardians-ranks.json" with {type:"json"};

export const guardiansNetwork = {
  chain:"gnoland-1", rpc:"https://rpc.gno.land",
  realms:{guardians:"gno.land/r/g1nmqhha0ua730vejxqhrelldm4pga5j5ptle5ea/guardians"}
};
const release="https://guardians-genesis-assets.moonsu0706.workers.dev/release/6e6cda0e2e9de25b/";

export async function guardianItem(id, read=query, fetchMetadata=fetch) {
  if(!/^[1-9]\d{0,3}$/.test(id) || Number(id)>3333) return null;
  const realm=guardiansNetwork.realms.guardians;
  const expression=func=>read(guardiansNetwork.rpc,"vm/qeval",realm+"."+func+"("+JSON.stringify(id)+")");
  const [ownerResult,uriResult]=await Promise.all([expression("OwnerOf"),expression("TokenURI")]);
  const owner=/^\("(g1[a-z0-9]{38})" (?:\.uverse\.)?address\)$/.exec(ownerResult)?.[1];
  const tokenURI=/^\("([^"]+)" string\)$/.exec(uriResult)?.[1];
  const serial=/\/(\d{4})\.json$/.exec(tokenURI)?.[1];
  if(!owner || !serial || tokenURI!==release+"metadata/"+serial+".json") throw Error("Unexpected mainnet token metadata.");
  const artId=Number(serial), classification=ranking.ranks[artId];
  const image=release+"images/"+serial+".png";
  const response=await fetchMetadata(tokenURI,{redirect:"manual",signal:AbortSignal.timeout(8000)});
  if(!response.ok) throw Error("Metadata unavailable.");
  const meta=await response.json();
  if(meta.edition!==artId || meta.image!==image || !classification || !Array.isArray(meta.attributes) ||
      !meta.attributes.every(t=>typeof t.trait_type==="string" && typeof t.value==="string")) throw Error("Artwork release mismatch.");
  return {chain:guardiansNetwork.chain,collection:"guardians",id,realm,owner,artId,serial,tokenURI,image,
    tier:classification[0],rank:classification[1],rankedSupply:ranking.rankedSupply,traits:meta.attributes};
}
