import {collectionReviewer} from "../collection-registry.mjs";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {onyxNetwork} from "../releases/onyx-network.mjs";

const onyx=onyxNetwork(process.env.TAVERN_ONYX_RELEASE);

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:5289");
const evidence = JSON.parse(await readFile(new URL("../onyx-stamps-1-trade.json",import.meta.url),"utf8"));
const sale = evidence.transactions.find(tx => tx.events.some(e => e.type === "Sale"));

async function get(path, expectedStatus=200, options={}) {
  const res = await fetch(new URL(path,origin), {redirect:"error",signal:AbortSignal.timeout(20000),...options});
  assert.equal(res.status, expectedStatus, path);
  return res;
}

const config = await (await get("/config")).json();
assert.deepEqual(config, {chain:onyx.chain,realms:onyx.realms,...(onyx.release?{release:onyx.release}:{}),...(collectionReviewer(onyx)?{reviewWallet:collectionReviewer(onyx)}:{})});
const receipt = await (await get("/receipt?collection=stamps&id=1&view=permalink&hash="+sale.hash)).json();
if(onyx.release==="v2")assert.equal(receipt.receiptRelease,"v1");
assert.equal(receipt.status,"confirmed");
assert.equal(receipt.hash,sale.hash);
assert.equal(String(receipt.height),sale.height);
assert.deepEqual(receipt.sales,[sale.events.find(e => e.type === "Sale").attributes]);

const inventory = await (await get("/catalog?collection=stamps")).json();
assert.equal(inventory.collection,"stamps");
assert.ok(inventory.ids.includes("1") && inventory.ids.length<=8);
await get("/catalog?collection=stamps&after=-1",400);
const guardians=await (await get("/catalog?collection=guardians")).json();
assert.equal(guardians.chain,"gnoland-1");
assert.ok(guardians.ids.includes("1"));
const guardian=await (await get("/state?collection=guardians&id=1")).json();
assert.equal(guardian.chain,"gnoland-1");
assert.equal(guardian.artId,1067);
assert.match(guardian.owner,/^g1[a-z0-9]{38}$/);
await get("/quote?collection=guardians&id=1&gross=10000",409);
const item = await (await get("/state?collection=stamps&id=1")).json();
assert.match(item.owner,/^g1[a-z0-9]{38}$/);
const quote = await (await get("/quote?collection=stamps&id=1&gross=10000")).json();
assert.deepEqual(quote,{gross:"10000",royalty:"0",net:"10000"});
const history = await (await get("/activity")).json();
assert.ok(Array.isArray(history.rows) && Number(history.height) >= Number(sale.height));
const metadata = await (await get("/pilot-metadata")).json();
assert.ok(metadata.some(x => x.collection === "guardians" && x.rank > 0));
await get("/state?collection=stamps&id=invalid",400);
await get("/local-trade",405,{method:"POST"});
for (const [path,expected] of [
  ["/",'id="catalog"'],["/?collection=stamps&id=1",'id="connect"'],
  ["/widget?collection=stamps&id=1",'id="open"'],["/embed-example",'id="snippet"']
]) {
  assert.ok((await (await get(path)).text()).includes(expected), path);
}
for (const [path,type] of [["/art/1","image/png"],["/guardians-logo.svg","image/svg+xml"],["/market.css","text/css"]]) {
  assert.ok((await get(path)).headers.get("content-type")?.startsWith(type),path);
}
console.log("Verified Onyx configuration, ownership, quote, receipt, activity, artwork, pages and wallet-only signing route.");
