import index from "./assets/guardians-index.json" with {type:"json"};
import ranks from "./assets/guardians-ranks.json" with {type:"json"};
import {guardiansNetwork} from "./mainnet-guardians.mjs";
import {rpc} from "./rpc.mjs";

const collection = guardiansNetwork.realms.guardians;
const store = collection + "_store_v1";
const supply = index.rows.length;
export const validWallet = /^g1[a-z0-9]{38}$/;
const validHeight = /^[1-9]\d{0,12}$/;
if (supply !== 3333 || index.provenance !== ranks.provenance) throw Error("Unexpected Guardians release.");
export const guardianIndex = {...index, ranks:ranks.ranks,rankedSupply:ranks.rankedSupply};

// All calls within a listing or wallet snapshot request the same mainnet height.
async function head() {
  const status = await rpc(guardiansNetwork.rpc, "/status");
  const height = status.sync_info.latest_block_height;
  if (status.node_info.network !== guardiansNetwork.chain || !validHeight.test(height)) throw Error("Unexpected network.");
  return height;
}
async function read(realm, expression, height) {
  const result = await rpc(guardiansNetwork.rpc, "/abci_query", {
    path:JSON.stringify("vm/qeval"), height, data:Buffer.from(realm+"."+expression).toString("base64")
  });
  const body = result.response?.ResponseBase;
  if (!body?.Data || body.Error) throw Error("Guardians state unavailable.");
  const raw = Buffer.from(body.Data, "base64").toString();
  const match = /^\((.*) (string|bool|int64)\)$/s.exec(raw);
  if (!match) throw Error("Unexpected Guardians state.");
  return JSON.parse(match[1]);
}

export async function guardianListings(readState=read, latest=head) {
  const height = await latest();
  const [paused, raw] = await Promise.all([readState(store,"Paused()",height),readState(store,"Listings()",height)]);
  const rows = JSON.parse(raw);
  if (typeof paused !== "boolean" || !Array.isArray(rows) || rows.length > supply) throw Error("Invalid store snapshot.");
  const prices = {};
  for (const {tokenId, priceUgnot, nonce} of rows) {
    if (!Number.isInteger(tokenId) || tokenId < 1 || tokenId > supply || Object.hasOwn(prices,tokenId) ||
        !Number.isSafeInteger(priceUgnot) || priceUgnot < 1 || !Number.isSafeInteger(nonce) || nonce < 1) throw Error("Invalid store order.");
    prices[tokenId] = priceUgnot;
  }
  return {height, paused, prices:paused ? {} : prices};
}

export async function guardianStoreOrder(id,readState=read,latest=head) {
  if(!/^[1-9]\d{0,3}$/.test(id) || Number(id)>supply)throw Error("Invalid Guardians token ID.");
  const height=await latest();
  const [raw,identity]=await Promise.all([readState(store,"Snapshot("+JSON.stringify(id)+")",height),readState(store,"Identity()",height)]);
  const order=JSON.parse(raw),info=JSON.parse(identity);
  if(info.version!=="guardians.selected-store.v1" || !validWallet.test(info.address) ||
     info.paused!==false || order.paused!==false || order.active!==true || order.registered!==true ||
     order.tokenId!==Number(id) || order.owner!==info.address || !Number.isSafeInteger(order.nonce) || order.nonce<1 ||
     !Number.isSafeInteger(order.priceUgnot) || order.priceUgnot<1) throw Error("This Guardian has no active store listing.");
  return order.priceUgnot;
}

export async function guardianOwned(wallet, offset, at, readState=read, latest=head) {
  if (!validWallet.test(wallet) || !Number.isInteger(offset) || offset < 0 || offset > supply ||
      (at !== null && !validHeight.test(at)) || (offset && !at)) throw RangeError("Invalid wallet page.");
  const height = at ?? await latest();
  const address = JSON.stringify(wallet);
  const total = await readState(collection,"BalanceOf("+address+")",height);
  if (!Number.isInteger(total) || total < 0 || total > supply || offset > total) throw Error("Invalid wallet balance.");
  // Limit expression length and RPC fan-out even when a wallet holds the entire collection.
  const end = Math.min(total,offset+96), batches = [];
  for (let start=offset; start<end; start+=24) {
    const calls = Array.from({length:Math.min(24,end-start)}, (_,i)=>'TokenOfOwnerByIndex('+address+','+(start+i)+')');
    batches.push(readState(collection,calls.join(' + "," + '),height));
  }
  const ids = (await Promise.all(batches)).flatMap(value=>value.split(","));
  if (ids.length !== end-offset || new Set(ids).size !== ids.length ||
      ids.some(id=>!(/^[1-9]\d{0,3}$/.test(id)) || Number(id)>supply)) throw Error("Invalid wallet inventory.");
  return {wallet,height,total,ids,next:end<total?end:null};
}
