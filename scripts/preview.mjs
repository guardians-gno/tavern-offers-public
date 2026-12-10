import {onyxNetwork} from "../releases/onyx-network.mjs";

const onyx=onyxNetwork(process.env.TAVERN_ONYX_RELEASE);

process.env.TAVERN_ONYX_RPC = onyx.rpc;
process.env.TAVERN_ONYX_REALMS = JSON.stringify(onyx.realms);
process.env.PORT ||= "5291";
await import("../server.mjs");
