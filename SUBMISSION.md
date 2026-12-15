# Tavern Offers · DoraHacks submission

## Final entry

**Mainnet deployment link** · [Tavern Offers on Gnoweb](https://gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers)

**Mainnet realm or package path** · `gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers`

**Project name**

Tavern Offers

**Short description**

A Gno.land NFT marketplace where buyers fund offers in GNOT. Sellers accept in Adena, and anyone can verify the payment and NFT transfer in one receipt.

**Project description**

Tavern Offers, Tavern Stamps, Foo NFT and Eventix are live on Gno.land mainnet (`gnoland-1`). All four passed GPAS. On December 15, 2026, we verified all 11 source and module files against the [release manifest](releases/mainnet-v2/manifest.json) at block 2,293,351. For module files, the comparison excludes chain-added deployment metadata and normalizes quote style. The public market and five-step sale demonstration use Onyx test GNOT. [Four verified deployment receipts](evidence/mainnet-v2-deployment.json) · [Mainnet order book](https://gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers) · [Deployment receipt](https://rpc.gno.land/tx?hash=0xae6a9413d7c62e4f5697b6781430ac8335625afcdd1992bae9d23b4b0a1fcd33) · [GPAS status](https://gpas.gno.land/?path=gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers)

We are the team behind Guardians, a pixel-art profile-picture collection on Gno.land mainnet. We reported Guardians as the network’s #1 NFT collection by holder count during its October mint. On December 10 it still led all 21 collections indexed by GnoScan, with 318 holder addresses and 3,333 NFTs issued. It was the only indexed collection to pass 3,000 tokens. With Tavern, we want other Gno.land communities to have a market for their NFTs after mint day. Collectors can make funded offers, creators can receive royalties and anyone can verify a sale. [October mint update](https://x.com/_GuardiansNFT/status/2112019438774145115) · [GnoScan mainnet collection data](https://api.onbloc.xyz/v1/nft-collections?page=1&limit=100)

An NFT collector can offer a price below a seller’s asking price and put the funds behind it. Tavern holds that offer in escrow. When the seller accepts, one Gno transaction transfers the NFT to the buyer and pays the seller and any creator royalty. Collection teams can apply with a sample they own. An operator checks the sample and its supported transfer adapter before opening the collection for trading.

Our demo follows Foo NFT #1 on Onyx from its first application to settlement. Two Adena wallets signed all five steps. The owner applied, the operator approved revision 1, and the owner listed the NFT for 0.02 test GNOT. The operator then used the same wallet as a buyer to offer 0.01 test GNOT. The seller accepted. Anyone can inspect the five receipts and follow the transfer from escrow to the buyer without connecting a wallet. [Settlement receipt](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xf104afa8e1c2e8d64630ef2fad0afa3d08e90e47c32d72d30b9a5443ed2b2115)

**Review the sale offline**

From the repository root, use Node.js 22.13 or later with npm and run `npm run review:export`. This command works from a fresh checkout without installing dependencies. Double-click `build/Tavern-Offers-Foo-NFT-1.html` to open it in a browser. You can copy that single file to another computer.

Play the 73-second English film, expand the application, approval, listing, funded offer and acceptance receipts, or choose **Download all five receipts (JSON)**. The English transcript includes timestamps for all eight scenes and links each trading or review step to its receipt. These features work offline. The file records the buyer at settlement block 1732323. Opening an original Onyx transaction or checking the current owner in the live preview requires internet access.

**Testnet deployment**

[Open the public market](https://guardians.family/tavern/market) · [Foo NFT #1 trading screen](https://market.guardians.family/?collection=foo721&id=1) · [Wallet-free English demo and receipts](https://guardians.family/tavern/demo) · [Download the five receipts](https://guardians.family/tavern-media/foo-1-receipts.json)

Tavern Offers is deployed on `onyx-1` alongside Tavern Stamps, Foo NFT and Eventix. All four realms passed GPAS and matched their submitted sources at block 1732110. Foo NFT supplies the public sale in this entry. The repository also includes a local Eventix ticket resale and local trading tests for the original Guardians contract. [Live order book](https://onyx.testnets.gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers) · [Deployment receipts](evidence/onyx-v2-deployment.json)

**Credits**

Built on [Gno.land](https://gno.land/). The local collection tests use the upstream Foo NFT and Eventix examples. The English narration uses hexgrad’s Kokoro-82M v1.0 and thewh1teagle’s kokoro-onnx. [Sources, voice styles and licenses](CREDITS.md)

### Foo NFT #1 receipts

| Action | Wallet role | Confirmed Onyx block |
| --- | --- | ---: |
| Apply with Foo NFT #1 | Seller | [1732272](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xfc92b715d50a2cd3b72ac7b3394e7270f132f39063663391d359d28e0c16bd36) |
| Approve revision 1 | Operator | [1732285](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x5f7ca0a8508e981ffe794e0d671b9fb6110a6aec68fde7661432f49370f34400) |
| List #1 for 0.02 test GNOT | Seller | [1732301](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xc43844ade6cafb8a669b0376529904cd49476ea991324f08d580ba89188c91fa) |
| Fund a 0.01 test GNOT offer | Buyer | [1732310](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xdaee1460bb9b3c4685faef5e65493d585056d7a8d01a78c084a058fc1930f6ca) |
| Accept and transfer #1 | Seller | [1732323](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xf104afa8e1c2e8d64630ef2fad0afa3d08e90e47c32d72d30b9a5443ed2b2115) |

The settlement event records 10,000 ugnot for the seller before network fees and zero creator royalty. The NFT ledger emitted a transfer from escrow to `g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd`. A read-only check on December 10, 2026 verified all five receipts against their Onyx blocks. At block 1737664 the ledger still returned the buyer as owner, and the order book showed zero listing price and zero outstanding bid.

Run `node scripts/verify-onyx-foo-sale.mjs` from the repository root to verify the five immutable receipts and query the current owner. The buyer at settlement stays in the receipt even if a later transfer changes the current owner. [Recorded receipts and ownership query](evidence/foo721-adena-sale-onyx-v2.json)

### Local reviewer links

Run `npm ci` and `npm run review:preview` from the checkout, then open the [Foo NFT #1 review screen](http://127.0.0.1:5391/review). These links open on the computer running the preview. The block links in the receipts table above open directly on Onyx.

[Application](http://127.0.0.1:5391/review?step=ApplyCollection#step-ApplyCollection) · [Approval](http://127.0.0.1:5391/review?step=ApproveRevision#step-ApproveRevision) · [Listing](http://127.0.0.1:5391/review?step=List#step-List) · [Funded offer](http://127.0.0.1:5391/review?step=Bid#step-Bid) · [Acceptance](http://127.0.0.1:5391/review?step=Accept#step-Accept)

[Download all five receipts (JSON)](http://127.0.0.1:5391/foo721-adena-sale-onyx-v2.json) · [Evidence file in this repository](evidence/foo721-adena-sale-onyx-v2.json)

## Submission links and release checklist

- [x] Publish the reviewed source and verify the public build in GitHub Actions. [Public repository](https://github.com/guardians-gno/tavern-offers-public) · [CI runs](https://github.com/guardians-gno/tavern-offers-public/actions)
- [x] Provide a wallet-free English demo. The 73-second video, transcript and five Onyx receipts are available on the [public review page](https://guardians.family/tavern/demo).
- [x] Submit the build for initial screening and add the mainnet deployment link and full realm path at the top of Details. The organizer controls the screening decision. [Tavern Offers on DoraHacks](https://dorahacks.io/build/54342)
- [x] Submit all four mainnet deployments with the same key used for Onyx. [Mainnet order book](https://gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers) · [Deployment receipt](https://rpc.gno.land/tx?hash=0xae6a9413d7c62e4f5697b6781430ac8335625afcdd1992bae9d23b4b0a1fcd33) · [GPAS status](https://gpas.gno.land/?path=gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers)
- [x] Verify all four live realms and 11 files at mainnet block 2,293,351. [Verification record](evidence/mainnet-v2-deployment.json)

### Judging criteria reference

Submission closes December 18, 2026 at 01:00 UTC (10:00 KST). The organizer scores technical quality (40%), user appeal (20%), creativity (20%), and documentation and demo (20%). The local web preview is available to reviewers who run the README command. Onyx provides the screening build and sale evidence. Final eligibility requires a live mainnet deployment. [Event rules](https://dorahacks.io/hackathon/gnome-tavern/detail) · [Submit Build](https://dorahacks.io/hackathon/gnome-tavern/build)

| Criterion | Evidence or remaining action |
| --- | --- |
| Independent name and branding | Review the UI, repository title, README, video and entry together. Use Tavern Offers and describe Gno.land as the deployment network. |
| Public GitHub repository with real Gno code | [Public repository](https://github.com/guardians-gno/tavern-offers-public) · [CI runs](https://github.com/guardians-gno/tavern-offers-public/actions) |
| GPAS compilation and pending reviews | Use `review:onyx` for the three v1 pilot paths and `preflight:onyx` for the four deployed v2 paths. A missing verdict, unavailable page or pending package requires another check. |
| Live testnet deployment and working link | Open the v2 order book and the five Foo NFT #1 receipts above. The README also links each realm and deployment transaction. |
| Mainnet deployment for final judging and prizes | Tavern Offers, Tavern Stamps, Foo NFT and Eventix are live on Gno.land mainnet (`gnoland-1`). All four passed GPAS. On December 15, 2026, we verified all 11 source and module files against the [release manifest](releases/mainnet-v2/manifest.json) at block 2,293,351. For module files, the comparison excludes chain-added deployment metadata and normalizes quote style. |
| README matches the code | Compare release scope, supported collections, fee behavior, catalog coverage, history window and wallet instructions with the running product. |
| State-changing calls check the caller | Review each new entry point. Signed tests exercise caller restrictions on cancellation, preparation and withdrawal. Stamps claims mint to the caller. Transfers check the sender. |
| GNOT handling | Check exact denomination and amount, refund and royalty settlement, payment rejection on free calls, stale orders and escrow balances. Run the native and signed tests. |
| Bounded storage and loops | Onyx v2 caps Stamps issuance at 100. The mainnet catalog covers 3,333 Guardians. Only existing tokens can acquire order entries. The order book retains at most one offer record and one listing record per token and never scans the whole market during settlement. Onyx v1 still has open-ended Stamps issuance. |
| Main logic tested | Run both local test commands. Check offer, cancel, accept, buy, withdraw, ownership, fees, refunds and rollback. Add failure cases for behavior changed in a release. |
| Clear and readable code | Review the diff for understandable transaction checks, adapter boundaries, money units and test names. Record reviewer feedback before submission. |
| Usable through gnoweb, web or Adena | The public realm is accessible and the Adena trade has a receipt. The README gives the local web walkthrough. The live order book and five RPC receipts can be inspected directly. |
| People would use or share it | Demonstrate copying an NFT widget from a collection site and opening the order in checkout. Public user adoption has yet to be demonstrated. |
| Originality or strong use of Gno.land | Show how two NFT realms with different royalty policies share a funded order book and atomic NFT settlement. |
| README describes purpose, usage and deployment | Follow the instructions from a clean clone, then open the deployment and sale receipt. Check the repository and video links when making them available to judges. |
| Working demo video showing the live product | The [73-second English demo](https://guardians.family/tavern/demo) shows the updated market, five Onyx transactions and the buyer of Foo NFT #1. Read the eight-scene transcript or download the receipts without a wallet. The [reviewer edition](README.md#see-the-foo-nft-1-sale) also checks the current owner on Onyx. |

## Repeat the checks

The full local build and test suite passed on `59b7aea`. A fresh clone of `bd5cfa5` passed four reviewer checks. In an offline Chrome session, the exported HTML played the film, opened all five receipts and downloaded JSON identical to the repository evidence.

From a clean clone, use Node.js 22.19 or later for the Wrangler steps and run the same build and tests as GitHub Actions.

```sh
npm ci
npm run worker:bundle
npm run review:test
npm run setup:gno
npm run setup:gno -- --onyx
npm run candidate:prepare
npm test
```

The default toolchain runs the local pilot and signed integration tests. The separate Onyx toolchain compiles and tests the four v2 packages. To check the public v1 source and GPAS verdicts, run `npm run review:onyx`. For the current deployment state of the v2 paths, run `npm run preflight:onyx`. Both network checks are read-only.

## Historical verification notes

<details>
<summary>Earlier pilots, local tests and deployment rehearsals</summary>

These records describe each run as it stood on its test date. The final entry above records the December 9 deployment and public Foo NFT sale.

On 2026-11-25 the candidate passed native tests in both realm packages and signed integration tests for both collections. The public release check observed all three v1 realms live at Onyx block 1395597, matched their deployed sources and found three GPAS passes.

The local Worker checkout uses the verified Onyx v1 namespace. A subsequent review at block 1401880 confirmed all three packages live and passed in GPAS. The Worker preview displayed the original Stamps #1 sale at desktop and mobile widths. Public HTTPS and a signed-out check of that public address remain outstanding.

## Standalone checkout verification

A fresh local clone was exercised with its own npm installation, public Gno source checkout and freshly built binaries. At revision `f9afb16`, both candidate realm test suites and both signed collection trade scenarios passed. The Worker dry run and functional check passed. The Onyx release archive matched all three live packages at block 1404198. Desktop and mobile browser checks exercised partner token selection, invalid input, the item link and the copy action.

The market now discovers minted IDs from both pilot contracts in pages of eight per collection. Local signed tests claimed Stamps through #9, read the second page and checked its owner. Desktop and mobile checks opened the real Onyx Stamps #1 detail and the empty Guardians collection through the market.

The judge market displays the original Guardians mainnet realm in read-only mode. The contract reported 3,333 tokens when checked. Mainnet token #1 resolves to artwork 1067 and token #2 to artwork 0390. Onyx Stamps remain the trading demonstration; its price history is scoped to that test collection.

On 2026-11-26 the ten original Guardians package files were checked against gnoland-1 at block 1816882. The local checkout then settled a funded offer on a locally seeded Guardians #1 using the same package path and source. Local block 661 records the NFT transfers and the payments of 9,600 ugnot to the seller and 400 ugnot to the treasury. [Local settlement evidence](guardians-1-local-trade.json). Public deployment and GPAS evidence above refer to the Onyx pilot.

The combined Tavern preview also completed the card-to-settlement flow for Guardians #2 (artwork 0390). The buyer funded 10,000 ugnot at local block 51. At block 55 the buyer received #2, the seller received 9,600 ugnot, and the collection treasury received 400 ugnot. The local catalog exposes #1–#8 and verifies each revealed artwork URI before it accepts requests. Signed regression tests exercised #1, #2 and #8 and confirmed that #3 retained its owner and order state. [Local Guardians #2 receipt](guardians-2-local-trade.json)

On 2026-11-27 the local wallet views were exercised at a 390px browser width. Guardians #6 was listed in escrow and received a 10,000 ugnot bid. The bidder opened the sent offer and cancelled it. After another bid, the seller opened the received offer, accepted it, and returned to the updated list. The local sale receipt records 400 ugnot in royalties and the buyer as the new holder. [Session receipt](http://127.0.0.1:5302/?collection=guardians&id=6&tx=c2ccd4d06b73d908b5dfd5a7d35760dba3ac7882a1a77104ffc1165ff3ab7ee8)

On 2026-11-27 a fresh local history reader recovered the sales of Guardians #2, #6 and #7 at block 54194. The newest sale settled for 0.025 test GNOT at block 54082. After another 112 blocks, fresh mobile browser pages on both Tavern markets displayed all three sale points. The #7 detail showed its own sale point and linked to the confirmed transaction. The offer filter also returned its funded offer. [Local #7 receipt](http://127.0.0.1:5302/?collection=guardians&id=7&tx=7bbc18af98303552441b1ba008359d1613c8d4b0ffdf174c19af1b02f9a00aaf)

On 2026-11-27 the reset regression sold Guardians #7 for 0.025 test GNOT, restarted the checkout and its disposable chain, then sold the new chain’s #7 for 0.04 test GNOT. The archive retained both receipts and their distinct buyers and royalties. Each receipt resolved under its original chain. Desktop and mobile browser checks switched the market and item charts between two runs of Guardians #1. The archived receipt showed the original royalty, and refreshing the item page preserved the selected chain. [Earlier #1 sale at 0.01 test GNOT](http://127.0.0.1:5302/?collection=guardians&id=1&session=4b45fdddaed5d1f670939f0abc501ae2e152c7dc4998ed3921ca1d9ee64e0716&tx=192c04f3ce0f91ba768bd989e23232b59909a4cf4f07a6ec7190beeb479b0564) · [Later #1 sale at 0.04 test GNOT](http://127.0.0.1:5302/?collection=guardians&id=1&session=50560cd67a46e62e34d016ecac8bda0a9a8c503cd5decb74725501d7c0eb1212&tx=2b1a7500676ede0b10883c87ed38f58fccb3bfe1d64266c0e6966e512a699605)

On 2026-11-30 a buyer offered 0.025 local test GNOT for Guardians #3, and the seller accepted at block 95. The desktop receipt showed 0.001 GNOT in creator royalties and 0.024 GNOT in seller proceeds before network fees. The mobile check opened an earlier #6 sale and verified the archived receipt showed its original 0.0096 GNOT in seller proceeds. Both receipt links reopened the matching transaction and session. [Local #3 settlement receipt](http://127.0.0.1:5302/?collection=guardians&id=3&session=910da0b22d06d46b2931fbe6a27adb24401afb27aa85e0abacaba6f10ca1fcd5&tx=429150096d12d9b73aa6335da58cd4afd8c8c608af946352ea4f503dd435374e#history)

On 2026-11-30 the local #3 buyer sold the Guardian back for 0.03 test GNOT at block 992. The Wallet trades view showed the 0.025 purchase and the 0.03 sale under the same public address. Direction filters and direct receipt links were checked on desktop. Mobile lookup of a previous wallet returned four archived purchases, and its receipt link opened the original session. The reset regression also checked that an unsettled offer is excluded and that newly generated wallets do not inherit an earlier wallet’s sales. [Local wallet trade history](http://127.0.0.1:5302/?trades=all&wallet=g12j0yv98gwuefxdt30unx0mgyedkz0sx53wmus4#market-views)

The local #3 wallet summary was checked against both settlement receipts. The buyer paid 0.025 test GNOT and resold for 0.03, with a 0.0012 royalty. Net proceeds were 0.0288 and realized profit was 0.0038 before network fees. Desktop and mobile checks covered direction filters and a seller with an unknown purchase cost. A separate signed #7 resale on a disposable chain verified a realized loss of 0.0088 test GNOT.

The current holdings view was checked on desktop and mobile against the local #3 acquisition receipt and funded 0.04 test GNOT offer. The owner paid 0.03, the quoted royalty was 0.0016, and the view showed 0.0384 in net proceeds and an estimated gain of 0.0084. A separate signed #7 test covered listing escrow, cancellation, a replacement bid, and a realized loss matching the estimate after acceptance. [Local holdings and open offer](http://127.0.0.1:5302/?trades=all&wallet=g1lv95fe3hffjxwqrcpgjl37nk2jyc0dy97vph82#market-views)

The combined catalog was verified locally on November 30 using desktop and mobile Chrome. All 3,333 Guardians were searchable, including #3333. Mainnet reads returned 2,597 store listings, including 1,386 Common items at 66 GNOT. The sales wallet held 145 tokens directly, including one Legendary (#2307). These counts describe the observed inventory at verification time.

The local store-to-Tavern flow was replayed in Chrome on November 30. A public price read supplied the 66 GNOT ask for Guardians #558. On a disposable chain Collector A paid 66 test GNOT to the store and accepted Collector B’s funded 80 test GNOT offer. The two raw receipts confirmed NFT deliveries, creator royalties of 2.64 and 3.2, and seller payouts of 63.36 and 76.8. Wallet trades showed a realized gain of 10.8 before network fees. The local Store listings view excluded the purchased token while All Guardians retained its resale checkout.

The local My Guardians view was checked with two browser tabs and a mobile viewport. Guardians #559 appeared at its 80 test GNOT store cost immediately after purchase. Cancelling an 85 test GNOT offer while its review was open prevented acceptance. A new 90 test GNOT offer showed 3.6 royalty, 86.4 net proceeds and +6.4 estimated P&L. Signing from the holdings view transferred #559, linked the receipt, and matched the recorded +6.4 realized P&L.

A local fixed-price resale of Guardians #559 was verified from My Guardians through Collector listings in two browser wallets. A buyer reviewing the old 100 test GNOT ask could not execute after the seller repriced it to 105.25. The confirmed sale receipt and bank events verified the buyer, seller, 4.21 royalty and 101.04 seller proceeds. Wallet trades showed an 11.04 realized gain over the seller’s 90 acquisition cost before network fees.

Two local browser wallets exercised listing management for Guardians #558. Collector B changed the asking price from 94 to 97.5 test GNOT and cancelled while Collector A had the new price open for purchase. The withdrawal returned #558 to Collector B and removed it from Collector listings. The pending checkout could not buy, and wallet sale totals were unchanged. The signed #559 regression also rejects the old purchase after relisting at the same price.

On December 1, a local mobile-width browser showed two Guardians in Collector A’s holdings and one active ask. The #558 timeline showed a 94 test GNOT listing at block 63, a price change to 97.5 at block 68, cancellation at block 84 and relisting at block 100. The listed count fell to zero on cancellation. Switching to Collector B displayed that wallet’s own holdings. A signed store regression also verified that the buyer of a resold token does not inherit the seller’s listing actions.

The #558 listing receipt links were opened from My Guardians in a mobile-width browser. The price change at block 68 showed 94 and 97.5 test GNOT, and copying a link preserved its transaction hash and chain session. An earlier #558 cancellation opened as archived, while changing a receipt URL to #559 failed verification. The signed reset regression also reopens all three listing action types from the first of two isolated chains.

The wallet listing history was verified in a mobile-width browser. Collector A’s current-chain view showed four actions for #558. A previous seller’s #559 history remained available after resale, and its receipt showed the change from 100 to 105.25 test GNOT. The signed tests also checked wallet and session isolation and paginated 27 actions across a boundary within one block while a new listing update arrived.

On December 1, a local browser saved Guardians #3333 from the mobile catalog and toggled it from the desktop detail page. Both tabs reflected the change. The watchlist survived a reload, showed collector-listed #558 with the Common rarity and a 97–98 test GNOT price range, and showed #560 in Store listings. Clearing the filters preserved the saved items.

A December 1 local browser check used controlled listing responses for Guardians #560. The mobile store card showed a drop from 66 to 60.000001 GNOT. The desktop collector card showed a rise from 94 to 97.5 test GNOT. A failed store read hid the comparison, a new local chain reset only the collector reference, and removing the star cleared the saved prices.

The local collector listing for Guardians #558 matched a saved buy target of 97.5 test GNOT. A separate browser check with controlled store quotes included #560 at 66 and 65.999999 GNOT, excluded it at 66.000001 GNOT, and showed no matches from a failed feed. Editing, removing, reloading and syncing targets across tabs preserved the separation between store and collector prices.

Two isolated browser profiles verified the watchlist JSON download and import in the local market. The mobile preview identified one new Guardian, one new collector target and one conflicting store target. Cancelling preserved the original two items. Applying the import added #2 with a 97.5 test GNOT collector target and kept the existing 68 GNOT store target for #1. The merged list survived a reload, a repeat import had nothing to add, and an invalid file kept the import button disabled.

The local Guardians homepage opened the Tavern catalog from its header. In Chrome, the store page for token #558 opened the matching Tavern item with artwork 0607, then its test checkout with the existing holder’s listing controls. The collection route for token #2230 redirected to artwork 1883 and opened Tavern #2230. The mobile navigation was also checked at narrow viewport sizes. These checks used read-only mainnet data and did not submit a trade.

A local mobile-width checkout with a simulated Adena reproduced a missing wallet response. Reloading kept the order locked. An unrelated historical hash was rejected, a matching simulated failed receipt released the lock, and an explicitly cancelled request could be cleared. For a legacy marker the checkout verified the original public Stamps #1 sale at Onyx block 1390975 from the receipt bytes, signing wallet, item, realm and memo. Recovery did not request a new signature.

On 2026-12-02, a wallet-free walkthrough on the local web preview passed at 1280px and 390px. From the market, the reviewer opened the 3,333-item Guardians catalog, inspected a mainnet owner, followed the link to Onyx Stamps #1, and opened its first sale receipt. The receipt showed block 1390975, both parties, a sale price of 0.01 test GNOT and zero royalty. The disposable Guardians market hid the Onyx shortcuts. Public HTTPS and demo video checks remain open.

On December 6, 2026, the combined desktop preview opened mainnet Guardians #1 (artwork 1067) and linked directly to Stamps #1 on the disposable v2 chain. Two local signers funded a 10,000 ugnot offer at block 194 and settled it at block 201. The receipt reopened by transaction hash, matched the buyer and seller, and showed zero creator royalty. An English-captioned local rehearsal covers this flow. At the time of this rehearsal, extension signing was pending. The December 7 entry records the subsequent two-wallet test.

On December 7, 2026, a loopback preview configured for Onyx v2 read both candidate paths as absent. Its market still opened the confirmed Onyx v1 Stamps #1 receipt at block 1390975. The independent v2 signing checks use the proposed order book and Stamps addresses.

## Testnet submission candidate

The proposed release uses `tavern_v2/tavern_stamps` and `tavern_v2/tavern_offers` under the existing Onyx deployer, with the archived v1 pilot Guardians package as a dependency. On 2026-12-03 two local preparations passed Gno lint and native tests at the proposed paths. All five packaged files matched across both builds. The local manifest SHA-256 was `afa132ea066249613f7e330a1df94ef79b661d356d5f96b64df9140adefe26d4`. The disposable signed regression filled Stamps to 99, rejected a two-claim batch without minting either token, then minted #100 to the buyer and rejected #101. Activation, GPAS and a public settlement receipt for v2 are pending. The public realm and linked sale receipt belong to v1.

A clean macOS arm64 verification on 2026-12-03 used Node 24.13.0, npm 11.6.2 and Go 1.25.14. The 118-file working-tree source archive (SHA-256 `6198e794ef57c158b79caeab00bda0f3142009553ea4a097785d211f3a4e7646`) was unpacked outside the development repository. npm, Go modules and the Go build cache started empty. Setup fetched Gno commit `9c8eb132e483d6fd324d92c193e629ad65a98a37` and compiled all three tools. The resulting v2 manifest and every packaged file matched the previous build byte for byte. A second temporary workspace ran lint and both native test suites on the emitted payload with the archived v1 Guardians dependency. The complete local `npm test` passed, including the 38 JavaScript tests, signed claim limit, settlement, history after reset, and store resale. This result covers the source archive including pending working-tree changes. The five realm files alone require the accompanying source checkout to repeat the tests.

On 2026-12-04, the v2 market loaded the packaged Stamps and Offers realms on the disposable `tavern-v2-local` chain. From the Stamps #1 detail page the buyer signed a 10,000 ugnot offer at local block 181. The seller accepted at block 251. Two NFT transfers passed through escrow, the seller received 10,000 ugnot before network fees, and the creator royalty was zero. The buyer matched the Stamps realm's OwnerOf result. Checkout checks exercised Adena request construction and wrong-network rejection with a simulated provider. The signed transactions used two real disposable local keys. [Local v2 settlement evidence](stamps-1-v2-local-trade.json).

On 2026-12-07 the empty v2 candidate was exercised through the checkout with two disposable local wallets. The seller claimed Stamps #1 at block 40, the buyer offered 10,000 ugnot at block 50, and the seller accepted at block 60. The sale receipt recorded the buyer as recipient, zero royalty and 10,000 ugnot in seller proceeds before network fees. The subsequent ownership query returned the buyer. Local mint hash `9d9ab6391e0177499b4ffb7d1fc2257c8647d921a8817e06159a045cb26c7f86`. Local settlement hash `093398142cb1f81ec12e6456b5dc3da3b7b40b3c9d2e07c9d12db885e8c1eece`. A live Onyx v2 Adena signature remains pending.

On 2026-12-07 two Chrome Adena accounts signed all three Stamps #1 transactions on a loopback node built from the Onyx v1.8.1-rc.1 release. The seller claimed at block 142, the buyer funded a 10,000 ugnot offer at block 200 and the seller accepted at block 252. The sale event recorded zero royalty. The NFT realm's OwnerOf result matched the buyer and the outstanding bid returned to zero. The public release candidate manifest matched the earlier local submission payload. See the [local Adena receipts and signers](stamps-1-v2-local-adena-trade.json) and the [market history screenshot](evidence/stamps-1-v2-local-adena-history.jpg). Public Onyx v2 deployment and verification remain pending.

## V2 deployment preflight

Run `npm run preflight:onyx` to rebuild the candidate and check its next deployment step using public Onyx reads. On December 7, 2026, at block 1,689,749 the v1 Guardians source and GPAS verdict matched, both v2 paths were absent, and the deployer held 81.609100 test GNOT. The estimate for the two packages was 0.300000 in submission fees and 3.720400 in storage deposits. The next eligible package was v2 Stamps. Both public v2 submissions and their activation checks remain pending.

The unsigned Stamps draft from source revision `7c6c693` can be regenerated with `npm run stamps:unsigned` after `npm run setup:gno -- --onyx`. The [draft reference](releases/onyx-v2/stamps-draft-reference.json) records the original file digest and the historical signing context. The independent file check is `npm run stamps:verify -- <unsigned-file>`. Both commands operate locally with zero signatures.

On December 8, 2026, two offline builds of the Offers draft from the realm sources in `4dc4149` produced identical unsigned transaction bytes. The independent verifier reproduced the [Offers file and sign-byte digests](releases/onyx-v2/offers-draft-reference.json) using the same historical account snapshot as the Stamps rehearsal. It rejected changes to the signature, fee, maximum deposit, source, dependency import and realm path, and rejected substitution of either package for the other. Stamps retained its original file hash. These checks cover local preparation only.

## External collection onboarding on the local chain

The local partner market accepts wallet-signed applications. The Foo NFT reference realm from the pinned upstream Gno checkout was exercised on two independent local chains. The recorded run settled token #1 for 0.01 test GNOT at block 111 after a 0.02 listing. The upstream realm reported the buyer as owner at that block. That run predates operator review. The Onyx release has its original collection scope. See the [application walkthrough](README.md#register-an-external-collection-locally) and [transaction evidence](evidence/foo721-local-sale.json).


The local partner chain now requires a separate operator signature for both adapters. The second collection uses the upstream Eventix source plus a local resale extension for the first event. Reviews check the pinned code and sample ownership. The local regression verifies unauthorized approval, duplicate approval, pending catalog exclusion, unsupported realms, escrow and final ownership. The [review and sale evidence](evidence/partner-review-local.json) records both approvals and both sales. These results apply to the disposable local chain.

The operator can return a pending application with a reason. Only its original signing wallet can revise the team, sample and response. The registry reuses the same bounded entry and signs decisions against the current revision. The [Eventix revision and sale evidence](evidence/eventix-revision-local.json) follows one local ticket through rejection, resubmission, approval and settlement.

The local Eventix [three-round review history](evidence/eventix-review-history-local.json) includes six confirmed transactions. The applicant and operator can open the same collection timeline and check each step against its signer, block and transaction hash. The local regression also rejects receipts from another collection, session or stage. The [local reset evidence](evidence/eventix-review-reset-local.json) links all six archived receipts and the fresh pending application. The reset test restarts the partner server and node on the same ports, checks receipt isolation, and verifies that a historical approval grants no eligibility on the new chain.

The [Eventix approval and settlement evidence](evidence/eventix-approved-trade-reset-local.json) follows the new application through a 0.02 test GNOT listing and an accepted 0.01 offer. The original Eventix ledger confirmed the buyer at block 409. The local archive uses the originating chain session and approved sample to preserve the signed calls, settlement and NFT transfer together after a reset.

The [Foo NFT approval and settlement evidence](evidence/foo721-approved-trade-reset-local.json) records a 0.02 test GNOT listing, a funded 0.01 offer and its acceptance. The owner returned by Foo’s original ledger at settlement block 360 matches the recipient in its GRC-721 transfer event. The local reset regression repeats the approval and trade for each collection, reopens the receipts, and checks that the other collection and the new session cannot resolve them.

### Onyx readiness of partner reviews and receipts

**Release decision, 2026-12-09.** Commit `f20be7f` demonstrates both partner collections locally. Its Onyx build packages Stamps and the Guardians/Stamps order book. The existing unsigned Offers draft therefore cannot enable partner applications, review decisions or their trading receipts.

| Read-only check | Observed on Onyx |
| --- | --- |
| Collection and market paths | At block 1,725,584, package metadata reported `absent` for `gno.land/r/demo/foo721`, `gno.land/r/jjoptimist/eventix`, v2 Stamps and v2 Offers. The two proposed demo paths under the deployer’s `tavern_v2` namespace also returned `absent`. V1 Offers was live with an exact-path GPAS pass. Its sources and query interface have no application registry. [Onyx block](https://rpc.onyx.testnets.gno.land/block?height=1725584) |
| Direct dependencies | The five imported Gno libraries for GRC-721, GRC-20, AVL, AVL pager and formatting were live. The 13 non-test source files returned across those packages matched the pinned Onyx checkout. |
| Compiler rehearsal | A temporary composition under the proposed namespace included Foo, Eventix with its resale extension, Stamps, and Offers with the partner registry and both settlement adapters. With the archived v1 Guardians dependency and a compilation-only reviewer address, the Onyx v1.8.1-rc.1 toolchain passed lint. Stamps and Offers passed their packaged native tests. The two sample packages had no test files in this composition. Public activation, wallet signatures and partner settlements remain unverified. |
| Receipts and costs | Public RPC returned the confirmed v1 Stamps sale and its signed calls at block 1,390,975. The existing two-package preflight passed at block 1,725,586 with 81.609100 test GNOT available and 4.020400 estimated for fees and deposits. The expanded four-package release requires its own measurements. [V1 receipt](https://rpc.onyx.testnets.gno.land/tx?hash=0x1268051abffd25b0abd4e6eec166e18a11d93ef1eadda60b35f6561924673bbe) |

**Follow-up identified in the initial readiness review**

The rehearsal below records which items have since been completed.

1. Choose owner-controlled paths for clearly identified Onyx demo collections, or coordinate the actual partner deployments and sample owners. Foo initially mints to a fixed admin multisig. Arrange an authorized sample transfer or configure an explicit admin for the demo copy. Eventix needs its resale functions on the same ticket ledger, the intended event and a ticket owned by the applicant. For a public demo, restrict accepted ticket payments to the supported asset, bound event creation and input sizes, and update its embedded ticket URL for the chosen path.
2. Extend the candidate builder to include the reviewed partner sources, the registry, adapter imports, final realm paths and reviewer wallet. Pin their hashes and the matching receipt token identifiers. Rebuild the manifest and unsigned drafts, measure gas and storage on the matching local VM and refresh preflight. Verify v1 Guardians and the library dependencies, then activate Stamps and the two sample realms before Offers. Check the deployed source and GPAS result for each new realm.
3. Connect application, revision and operator decision messages to Adena on `onyx-1`. Validate the chain, account, sample owner, reviewer and current revision. Ship the partner market entries, review pages and read endpoints through the public Worker. The present application form calls the disposable local signer and the Worker serves neither the review API nor the review assets.
4. Index confirmed Onyx review and settlement transactions from the deployment block with a durable checkpoint and paginated replay. Persist evidence by chain identity, book, collection, revision and transaction/call index. Match the collection’s GRC-721 transfer and verify the recipient at settlement. Preserve historical local links separately. The existing Onyx activity feed reads the latest 100 matching transactions and the partner SQLite archive accepts only the local chain.
5. Rehearse the final paths and wallet messages locally. After separate authorization, exercise rejection, resubmission and approval with applicant and operator wallets on Onyx, then listing, a funded offer and acceptance with two trading wallets for each sample. Verify the receipt URLs, ownership at the sale block, isolation by collection and retrieval after restarting the indexer before updating the public submission claims.

### Four-realm Onyx candidate rehearsal, 2026-12-09

The candidate now includes fixed-supply Foo NFT and Eventix demo realms under the deployer's own `tavern_v2` namespace. Both initialize one sample for `g1xw88mdn6yhze4kn8qa6vppjzchmd0n873fmvsv`. The deployer address `g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd` is the application reviewer. Onyx's package activation oracle is a separate network role.

| Proposed order | Realm | Inert submission handler gas | Activation handler gas | Activation bytes | Estimated deposit (test GNOT) |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Tavern Stamps | 4,863,788 | 17,911,653 | 12,803 | 1.280300 |
| 2 | Foo NFT demo | 4,090,680 | 16,989,095 | 13,036 | 1.303600 |
| 3 | Eventix demo | 4,743,542 | 17,456,612 | 13,077 | 1.307700 |
| 4 | Tavern Offers with review registry | 19,296,950 | 20,867,148 | 40,978 | 4.097800 |

`npm run candidate:verify-demo` passed lint and native tests for all four packages, then exercised the pinned Onyx VM with fresh in-memory state. Both demos rejected a foreign applicant and unauthorized reviewer. Trading was blocked on rejection. After the sample owner resubmitted, the reviewer approved revision 2. Each sample was listed, received a 10,000 ugnot offer and settled to `g1kwrn9m9v748qwdfqqqvhed43xrek6hwuw3slsz`. The VM verified each final owner and the sale event's collection, token, buyer, seller, gross and royalty. Handler gas excludes transaction envelope overhead. No signatures were used. [Candidate measurement](releases/onyx-v2/demo-measurement.json)

At Onyx block 1,726,890 the four paths were vacant and the shared v1 Guardians source matched its archive with a passing GPAS verdict. The deployer had 81.609100 test GNOT. The network quoted 1 ugnot per 1,000 gas and 100 ugnot per storage byte. Budgeting 150,000,000 gas per submission gives 0.600000 in total fees plus 7.989400 in activation deposits. The estimated balance after all four is 73.019700. Reserving the full 20 test GNOT deposit ceiling for each package leaves 1.009100. Refresh prices before authorization. [Onyx block](https://rpc.onyx.testnets.gno.land/block?height=1726890)

The earlier two-realm unsigned Offers draft contains the original adapters. Public GPAS review and activation for each realm, the partner Adena flow and durable Onyx receipt indexing are outstanding.


### Four unsigned deployment files, 2026-12-09

Two independent local builds produced byte-identical manifests and all four deployment files. The manifest SHA-256 was `7be694354b90988a5f3bc7efee7bb68983eb6d7761bc7fd63288be9cf351a7bf`. Both builds passed Gno lint and tests for all four realms. The saved drafts also passed offline verification against the pinned SDK, the measured manifest and its production source files. The Offers payload includes the collection applications and settlement adapters. The Stamps payload retained its historical hash.

Each draft has one `/vm.m_addpkg` message, the namespace owner as creator, an empty send amount, null signatures, a 150,000 ugnot fee and a 20,000,000 ugnot maximum deposit. At the storage price recorded above, all four measured activation deposits fit their individual limits. The verifier rejected test copies with a changed package path, fee, deposit ceiling, signature field or embedded source. [Exact file hashes and parameters](releases/onyx-v2/demo-drafts.json)

### Collection reviews with Adena, local v2 preview

The v2 market links to the application queue. Applicants can submit and revise a collection. The configured reviewer can approve or return a reason for rejection. The Node preview and Worker serve the same read-only registry endpoint. Wallet requests validate the network, current account, application revision and known sample owner. Approval requires a reviewed adapter. Tests exercise all four messages with an Adena test provider, denied actions, source mismatch and pending activation. The browser preview uses the local candidate realm paths. Two accounts in the Adena Chrome extension signed the Foo NFT review on the local candidate chain. The sample owner applied at block 477. The operator requested details about sample issuance and ownership at block 525. The applicant updated the team name and supplied those details at block 621. The operator approved revision 2 at block 652. The local RPC confirmed all four transactions and the final registry entry. Public activation, Onyx wallet verification and durable Onyx receipt history remain open. [Four signed review receipts and final sample ownership](evidence/foo721-adena-review-local.json)

On the same local chain as the Foo revision 2 approval, the sample owner used Adena to list #1 for 0.02 test GNOT at block 1051. A second Adena account funded a 0.01 offer at block 1092. The seller accepted at block 1118. The settlement transferred #1 from escrow to the buyer and paid 10,000 ugnot to the seller with zero creator royalty. Both orders cleared and the sale receipt reopened from its link. [Local sale evidence and the three signed transactions](evidence/foo721-adena-sale-local.json)

### Onyx v2 partner catalog, local verification

The v2 catalog lists the approved Foo NFT and Eventix samples after verifying the book, adapter source and sample ownership at a common block. The collection remains visible after a resale. A local Worker and isolated Chrome test exercised approval, rejection, pending revision, refresh, direct collection links, both item checkouts and their Adena connection controls with simulated Onyx responses. It also checked the Guardians default view, Stamps navigation and v1 isolation. Public v2 activation and durable Onyx receipt history remain pending.

### Persistent v2 approval and trade receipts, local verification

The read API follows confirmed blocks from the configured deployment height, matches signed review and trading calls to the configured book and GRC-721 ledger, and stores a checkpoint with each committed batch. Review links identify the chain session, realm and round. Trading links also identify the transaction and message index. Histories page through eight rounds or trades at a time.

A restarted Node preview reopened the two Foo review rounds and all three original Adena trading receipts in the same local chain session. Chrome followed the revision 2 approval to the listing at 1051, funded bid at 1092 and acceptance at 1118. The acceptance displayed the transfer from escrow to the buyer and 0.01 test GNOT. A separate local workerd test replayed the seven receipt fixtures with simulated Onyx headers, restarted the runtime with the same SQLite Durable Object storage, and reopened all three trading links while its RPC was offline. The public v2 deployment height, GPAS verdicts, Onyx wallet rehearsal and public links are still pending. [Local review transactions](evidence/foo721-adena-review-local.json) · [Local settlement transactions](evidence/foo721-adena-sale-local.json)

</details>
