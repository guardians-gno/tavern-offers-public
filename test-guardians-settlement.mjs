import assert from "node:assert/strict";
import {createHistory} from "./activity.mjs";
import {localChain} from "./local-chain.mjs";
import {query, rpc, snapshot} from "./rpc.mjs";
import {hasWalletOffer} from "./web/item-view.mjs";
import {messages} from "./web/trade.mjs";
import {guardiansNetwork} from "./mainnet-guardians.mjs";

const treasury = "g1lp547ww848djw0ammpqswegg7tc6xczqqtx07n";
const chain = await localChain(28659, true);
try {
  const {buyer, seller} = chain.accounts;
  const realm = chain.realms.guardians;
  const evaluate = expression => query(chain.rpc, "vm/qeval", realm + "." + expression);
  const balance = async address => {
    const coins = JSON.parse(await query(chain.rpc, "bank/balances/" + address));
    if (!coins) return 0n;
    assert.match(coins, /^\d+ugnot$/);
    return BigInt(coins.slice(0, -5));
  };
  assert.equal(chain.chain, "tavern-guardians-local");
  assert.equal(realm, guardiansNetwork.realms.guardians);
  assert.match(await evaluate('TokenURI("1")'), /\/metadata\/1067\.json/);
  assert.equal((await evaluate("AuthorizedMarketplace().String()")).trim(), '("" string)');
  const untouched=await snapshot(chain,"guardians","3");
  for(const [id,edition] of [["1","1067"],["2","0390"],["8","2994"]]) {
    const read=()=>snapshot(chain,"guardians",id);
    assert.ok((await evaluate('TokenURI("'+id+'")')).includes('/metadata/'+edition+'.json'));
    const before = await read();
    assert.equal(before.owner, seller);
    const {escrow} = before;
    const escrowBefore = await balance(escrow);
    const treasuryBefore = await balance(treasury);
    await chain.sign("buyer", messages(chain.realms, "guardians", id, buyer, before, "bid", "0.01"));
    const funded = await read();
    assert.equal(funded.buyer, buyer);
    assert.ok(hasWalletOffer(funded,seller,"received"));
    assert.ok(hasWalletOffer(funded,buyer,"sent"));
    assert.equal(hasWalletOffer(funded,buyer,"received"),false);
    assert.equal(hasWalletOffer(funded,seller,"sent"),false);
    assert.equal(funded.bid, "10000");
    assert.equal(funded.royalty, "400");
    assert.equal(await balance(escrow), escrowBefore + 10000n);

    const acceptance = messages(chain.realms, "guardians", id, seller, funded, "accept");
    assert.deepEqual(acceptance.map(m => m.value.func), ["Prepare", "TransferFrom", "Accept"]);
    assert.equal(acceptance[1].value.pkg_path, realm);
    const changedTerms = structuredClone(acceptance);
    changedTerms[2].value.args[3] = "9601";
    await assert.rejects(() => chain.sign("seller", changedTerms), /invalid settlement terms/);
    assert.deepEqual(await read(), funded);
    assert.equal(await balance(escrow), escrowBefore + 10000n);
    assert.equal(await balance(treasury), treasuryBefore);

    const hash = await chain.sign("seller", acceptance);
    const result = (await rpc(chain.rpc, "/tx", {hash:"0x" + hash})).tx_result.ResponseBase;
    assert.equal(result.Error, null);
    const attrs = event => Object.fromEntries(event.attrs.map(a => [a.key, a.value]));
    const transfers = result.Events.filter(e => e.type === "Transfer").map(attrs);
    assert.deepEqual(transfers.map(t => [t.from, t.to, t.tokenId]), [[seller, escrow, id], [escrow, buyer, id]]);
    const payments = result.Events.filter(e => e["@type"] === "/bank.TransferEvent" && e.from === escrow);
    assert.deepEqual(Object.fromEntries(payments.map(e => [e.to, e.coins])), {[seller]:"9600ugnot", [treasury]:"400ugnot"});
    const sale = result.Events.find(e => e.type === "Sale" && e.pkg_path === chain.realms.book);
    assert.deepEqual(attrs(sale), {collection:"guardians", token:id, buyer, seller, gross:"10000", royalty:"400"});
    const settled = await read();
    assert.equal(settled.owner, buyer);
    assert.equal((await evaluate('OwnerOf("'+id+'").String()')).trim(), '("' + buyer + '" string)');
    assert.equal(settled.bid, "0");
    assert.equal(hasWalletOffer(settled,buyer,"sent"),false);
    assert.equal(hasWalletOffer(settled,seller,"received"),false);
    assert.equal(settled.price, "0");
    assert.equal(await balance(escrow), escrowBefore);
    assert.equal(await balance(treasury), treasuryBefore + 400n);
    assert.deepEqual(await snapshot(chain,"guardians","3"),untouched);
    console.log("Original Guardians #"+id+" passed settlement, royalty, ownership, rollback and order isolation.");
  }
  const history=await createHistory(chain)();
  assert.deepEqual(history.rows.filter(r=>r.type==="Sale").map(r=>r.id),["8","2","1"]);
  for(const offer of history.rows.filter(r=>r.type==="Offer")){
    assert.equal(offer.buyer,buyer);
    assert.equal(offer.amount,"10000");
  }
} finally {
  chain.close();
}
