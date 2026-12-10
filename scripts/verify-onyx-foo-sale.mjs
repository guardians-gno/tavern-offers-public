import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { onyxNetwork } from "../releases/onyx-network.mjs";
import { demoWallets } from "./candidate-network.mjs";
import { query, rpc } from "../rpc.mjs";
import { callsIn } from "../local-history.mjs";
import { reviewSteps } from "../review-history.mjs";
import { partnerTradeReceipts } from "../partner-trade-receipts.mjs";
import { decodeSnapshot } from "../web/trade.mjs";

const { chain, rpc: endpoint, realms } = onyxNetwork("v2");
const seller = demoWallets.sampleOwner;
const buyer = demoWallets.reviewer;
const sample = "1";
const call = (expr, height) => query(endpoint, "vm/qeval", expr, String(height));
const observed = [
  ["ApplyCollection", seller, "fc92b715d50a2cd3b72ac7b3394e7270f132f39063663391d359d28e0c16bd36"],
  ["ApproveRevision", buyer, "5f7ca0a8508e981ffe794e0d671b9fb6110a6aec68fde7661432f49370f34400"],
  ["List", seller, "c43844ade6cafb8a669b0376529904cd49476ea991324f08d580ba89188c91fa"],
  ["Bid", buyer, "daee1460bb9b3c4685faef5e65493d585056d7a8d01a78c084a058fc1930f6ca"],
  ["Accept", seller, "f104afa8e1c2e8d64630ef2fad0afa3d08e90e47c32d72d30b9a5443ed2b2115"]
];

const finalHeight = 1732323;
const head = await rpc(endpoint, "/status");
assert.equal(head.node_info.network, chain);
const observedFromHeight = head.sync_info.latest_block_height;
const snapshot = await call(realms.book + '.Snapshot("foo721","1")', observedFromHeight);
const finalState = decodeSnapshot(JSON.parse(snapshot.slice(1,-8)));
async function ownerAt(height) {
  const result = await call(realms.foo721 + '.OwnerOf("1")', height);
  return /^\("(g1[a-z0-9]{38})" /.exec(result)?.[1];
}
const observedOwner = await ownerAt(observedFromHeight);
assert.equal(finalState.owner, observedOwner);

const receipts = await Promise.all(observed.map(async ([method, actor, hash]) => {
  const tx = await rpc(endpoint, "/tx", {hash:"0x" + hash});
  const bytes = Buffer.from(tx.tx, "base64");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash);
  assert.equal(tx.tx_result.ResponseBase.Error, null);
  const { block } = await rpc(endpoint, "/block", {height:tx.height});
  assert.equal(block.header.chain_id, chain);
  assert.equal(block.header.height, tx.height);
  assert.equal(block.data.txs[Number(tx.index)], tx.tx);
  const info = {hash, height:Number(tx.height), time:block.header.time};
  const events = tx.tx_result.ResponseBase.Events ?? [];
  const calls = callsIn(bytes, false, true);
  const rows = [...reviewSteps(realms, info, events, calls), ...partnerTradeReceipts(realms, info, events, calls, finalState.escrow)];
  assert.equal(rows.length, 1);
  const [record] = rows;
  assert.equal(record.method, method);
  assert.equal(record.actor, actor);
  assert.equal(record.path, realms.foo721);
  assert.equal(record.sample, sample);
  if (method === "List") {
    const move = events.find(e => e.pkg_path === "gno.land/p/nt/grc721/v0" && e.type === "Transfer");
    assert.ok(move);
    const fields = Object.fromEntries(move.attrs.map(a => [a.key,a.value]));
    assert.equal(fields.token, realms.foo721 + ".FNFT.0000000");
    assert.deepEqual([fields.tokenId, fields.from, fields.to], [sample,seller,finalState.escrow]);
    record.transfer = {from:fields.from, to:fields.to, tokenId:fields.tokenId};
  }
  return {...record, calls, rpcReceipt:endpoint + "/tx?hash=0x" + hash};
}));
const [application, approval, listing, bid, sale] = receipts;
assert.ok(receipts.every((r,i) => !i || r.height > receipts[i-1].height));
assert.equal(application.revision, "1");
assert.equal(approval.revision, "1");
assert.equal(listing.amount, "20000");
assert.equal(bid.amount, "10000");
assert.equal(sale.height, finalHeight);
assert.deepEqual([sale.seller, sale.buyer, sale.amount, sale.royalty], [seller, buyer, "10000", "0"]);
console.log(JSON.stringify({chain, walletInterface:"Adena Chrome extension", collection:realms.foo721,
  orderBook:realms.book, tokenId:sample, units:"ugnot", seller, buyer, reviewOperator:buyer,
  sellerProceedsBeforeNetworkFees:"10000", receipts, settlementHeight:finalHeight, ownerAtSettlement:sale.transfer.to,
  ownershipCheck:{observedFromHeight, observedThroughHeight:(await rpc(endpoint,"/status")).sync_info.latest_block_height,
    observedOwner, marketState:finalState}}, null, 2));
