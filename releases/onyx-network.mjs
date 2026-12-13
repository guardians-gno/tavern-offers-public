import {onyx} from "./onyx-v1/network.mjs";
import {candidateRealms} from "../scripts/candidate-network.mjs";

export const latestTestnetRpc = "https://rpc.latest.testnets.gno.land";

export function onyxNetwork(release="v1", useLatestReader=false) {
  if(release==="v1")return onyx;
  if(release==="v2")return {...onyx,release,realms:candidateRealms,rpc:useLatestReader?latestTestnetRpc:onyx.rpc};
  throw Error("Choose v1 or v2 for TAVERN_ONYX_RELEASE.");
}
