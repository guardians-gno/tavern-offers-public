# Tavern Offers

Tavern Offers lets NFT collectors name a price and back it with test GNOT on the Onyx testnet. When a seller accepts, the order book delivers the NFT, pays the seller and distributes any creator royalty in one transaction. Collection teams can apply with a sample NFT. An operator reviews the collection and its supported transfer adapter before trading opens.

## Hackathon deployment status

[Open the Tavern market](https://guardians.family/tavern/market) · [Try Foo NFT #1 on Onyx](https://market.guardians.family/?collection=foo721&id=1) · [Watch the English demo and inspect all five receipts](https://guardians.family/tavern/demo)

Browse without a wallet. To trade a supported testnet NFT, connect Adena on Onyx. The Guardians catalog also shows mainnet collection data.

Tavern Offers, Tavern Stamps, Foo NFT and Eventix are live on Gno.land mainnet (`gnoland-1`). All four passed GPAS. On December 15, 2026, we verified all 11 source and module files against the [release manifest](releases/mainnet-v2/manifest.json) at block 2,293,351. For module files, the comparison excludes chain-added deployment metadata and normalizes quote style. [Four verified deployment receipts](evidence/mainnet-v2-deployment.json) · [Mainnet order book](https://gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers) · [Deployment receipt](https://rpc.gno.land/tx?hash=0xae6a9413d7c62e4f5697b6781430ac8335625afcdd1992bae9d23b4b0a1fcd33) · [GPAS status](https://gpas.gno.land/?path=gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers)

The public market and the five-receipt Foo NFT sale run on Onyx with test GNOT. The hackathon entry lists the mainnet Gnoweb URL and full realm path. [Tavern Offers on DoraHacks](https://dorahacks.io/build/54342) · [Onyx demo and receipts](https://guardians.family/tavern/demo)

### Generate the unsigned mainnet files

With Node.js 22.13 or later and Go 1.25.14, run the following from the repository root. The setup step installs the pinned SDK shared by Onyx and mainnet v1.8.1. Draft generation uses the deployer’s public key in a temporary keyring.

```sh
npm run setup:gno -- --onyx
npm run mainnet:unsigned
```

The command prints a new directory under `build/mainnet-v2-*`. Pass that directory to `npm run mainnet:verify-unsigned -- <directory>` to check all four files. The release manifest targets `gnoland-1` and the original Guardians realm. The unsigned SDK transaction body omits the chain ID. Stamps, Foo NFT and Eventix therefore have the same draft hashes as their Onyx counterparts. The Offers hash changes with its Guardians import. The four drafts each specify a 0.15 GNOT fee and a 20 GNOT storage deposit cap. [Mainnet paths and source hashes](releases/mainnet-v2/manifest.json) · [Unsigned file hashes, limits and pricing block](releases/mainnet-v2/drafts.json)

## From Guardians to Tavern

We built Guardians, a collection of 3,333 pixel-art profile pictures on Gno.land mainnet. During the October mint, we reported that Guardians had the most holders of any NFT collection on Gno.land. On December 10 it still ranked first on GnoScan, with 318 holder addresses across a field of 21 indexed collections. Guardians was also the only collection in that snapshot with more than 3,000 tokens issued. [October mint update](https://x.com/_GuardiansNFT/status/2112019438774145115) · [December holder and supply counts](evidence/guardians-mainnet-holders-2026-12-10.json)

After minting, a collector still needs a way to make an offer and an owner needs a way to accept it. We built Tavern so other Gno.land teams can bring their own collections to the same order book. Our next goal is to support more NFT realms, so their communities can trade in GNOT and verify each sale on-chain.

Built on [Gno.land](https://gno.land/). See the [credits for the demo narration, collection examples and tools](CREDITS.md).

## See the Foo NFT #1 sale

Two Adena wallets took Foo NFT #1 from collection application to sale on December 9, 2026. The sample owner applied, listed #1 for **0.02 test GNOT** and accepted a funded offer of **0.01 test GNOT**. The second wallet approved the collection as operator and later bought the NFT. At block **1732323**, the buyer received #1 from escrow and the seller received 0.01 test GNOT before network fees. The creator royalty was zero. [Five Onyx receipts and buyer address](SUBMISSION.md#foo-nft-1-receipts) · [Settlement transaction](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xf104afa8e1c2e8d64630ef2fad0afa3d08e90e47c32d72d30b9a5443ed2b2115) · [English demo film, 1 min 13 sec](evidence/Tavern-Offers-Onyx-Foo-NFT-bf4745c.mp4)

### Review the five transactions locally

For a single file you can open or share, run `npm run review:export` with Node.js 22.13 or later. Open `build/Tavern-Offers-Foo-NFT-1.html` in a browser. It includes the English film, five expandable receipts, the JSON download and the buyer at settlement. The file works offline. The original Onyx transaction links need internet access.

From the repository root, use Node.js 22.19 or later to start the Wrangler preview. Leave it running while using the local links.

```sh
npm ci
npm run review:preview
```

Open the [Foo NFT #1 review screen](http://127.0.0.1:5391/review) to watch the film and inspect the sale without connecting a wallet. Each step opens with its signer, block number and public Onyx receipt.

[Application](http://127.0.0.1:5391/review?step=ApplyCollection#step-ApplyCollection) · [Approval](http://127.0.0.1:5391/review?step=ApproveRevision#step-ApproveRevision) · [Listing](http://127.0.0.1:5391/review?step=List#step-List) · [Funded offer](http://127.0.0.1:5391/review?step=Bid#step-Bid) · [Acceptance](http://127.0.0.1:5391/review?step=Accept#step-Accept)

The JSON download contains the signed call details, transaction hashes, amounts and final transfer. It matches the evidence file in this checkout. [Download all five receipts (JSON)](http://127.0.0.1:5391/foo721-adena-sale-onyx-v2.json) · [Evidence file in this repository](evidence/foo721-adena-sale-onyx-v2.json)

Expand **English transcript** to read all eight scenes. Select a timestamp to move the player to that scene, or open its transaction receipt. The transcript also works in the offline file.

**Link to this step** reopens an individual receipt. The settlement receipt preserves the buyer at block 1732323. **Refresh owner** queries the latest owner on Onyx. The film and recorded sale remain available if that lookup fails. Run `npm run review:test` to check the five step links, the downloaded bytes and video seeking. [Submission links and remaining checks](SUBMISSION.md#submission-links-and-release-checklist)

## Onyx v2 deployment

The four realms below were live, passed GPAS and matched the submitted sources at block 1732110 on `onyx-1`. Open a realm to inspect the contract or a submission block to inspect its deployment transaction. [Deployment evidence](evidence/onyx-v2-deployment.json)

| Realm | Role | Submission block |
| --- | --- | ---: |
| [Tavern Stamps](https://onyx.testnets.gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_stamps) | Claimable test stamps | [1731987](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xe78868d4fca81b3aab9fc5be88ce733450c6338fe65f85f6c7d7ea0a69df03a0) |
| [Foo NFT](https://onyx.testnets.gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/foo721) | GRC-721 demo collection | [1732005](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xc638ca6efc8db5ca5c4199da4837d4fa6c4ba25c8de7df31bc06131215e125e6) |
| [Eventix](https://onyx.testnets.gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/eventix) | Demo ticket collection | [1732008](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x73340c1ac454a8d8ef6105f655b5c4273ccbc1cda1ede38a33e61fccc26f7edb) |
| [Tavern Offers](https://onyx.testnets.gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2/tavern_offers) | Collection review, funded offers and settlement | [1732061](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x81303b3b704f4753b7037098c163c2a39eab2e6e7f3496a8ac23a4c06a4a6be9) |

## Open the market

From the repository root, use Node.js 22.13 or later to start the local web interface against the deployed Onyx v2 contracts. This walkthrough uses public chain data and requires no wallet.

```sh
PORT=5295 TAVERN_ONYX_RELEASE=v2 TAVERN_HISTORY_START_HEIGHT=1732061 \
  TAVERN_FOO_DEMO_MP4=evidence/Tavern-Offers-Onyx-Foo-NFT-bf4745c.mp4 npm start
```

1. Open the local market and choose **Follow the Foo NFT #1 sale**. The first run builds the receipt index from the Offers deployment block. The walkthrough shows the recorded receipts immediately. **View collection review history** opens the indexed timeline once it reaches block 1732323. [Local market](http://127.0.0.1:5295/)
2. Expand each transaction and open its Onyx receipt. Compare the buyer at settlement with the latest owner under **Ownership and settlement**.
3. Use the video controls to play the English film. To verify the same five transactions and query the current owner directly from Onyx, run `node scripts/verify-onyx-foo-sale.mjs`.

## Guardians catalog and earlier pilot

The market also reads the 3,333 original Guardians on mainnet. Store purchases and resales of those Guardians run on a disposable local chain. For the earlier Onyx v1 pilot, run `npm start` with default settings. [Local v1 market](http://127.0.0.1:5291/) · [Local embed builder](http://127.0.0.1:5291/embed-example)

For the v1 walkthrough, choose **Explore Guardians** and open a mainnet Guardian. Choose **Try Tavern Stamps #1 on Onyx** from its detail page, then **View the first sale receipt** to see the buyer, seller and settlement at block 1390975. The market also links directly to that receipt. A new trade requires a connected wallet.

- The market opens on all 3,333 mainnet Guardians. The complete release index maps each token to its revealed artwork, rank and traits. Search, price bounds, rarity, traits and sorting run across the selected inventory before displaying pages of 24. Prices are active store asking prices in GNOT. Unlisted items have no asking price. **Store listings** reads the live store orders and pause status. **My Guardians** accepts a mainnet Adena connection or a public address and enumerates tokens held directly at that address at one block. Refresh to reread ownership and listings. Stamps and local checkout inventories retain their eight-item pages.
- The chart uses executed sales. Onyx activity covers the latest 100 indexed pilot-contract transactions. Local Guardians history includes confirmed trades from each recorded chain, including trades separated by long intervals of empty blocks. The combined preview displays Guardians local history and Onyx Stamps history in separate charts.
- Star a Guardian on its catalog card or choose **Watch** on its mainnet detail page. **Watchlist only** narrows the current inventory and works together with search, price, rarity and trait filters. The watchlist is saved in the browser for this market address and updates across open tabs. It requires no wallet connection. **Clear filters** shows the full inventory again and keeps saved Guardians.
- A watched card compares its current ask with the first active ask Tavern observed after you saved it. Choose **Refresh** for a new store quote. **Collector listings** checks local test prices every ten seconds while open. Each venue has its own reference price. Removing the star clears both prices, and a fresh local chain starts a new collector comparison.
- Choose **Set buy target** on a watched card and enter the highest price you want to pay. **At or below target** shows active asks that meet your saved limit and other filters. Store and local collector targets are separate browser preferences. **Edit target** lets you change or remove one, and removing the star clears both. A target never places an order.
- Under **Transfer watchlist**, choose **Export JSON** to download saved Guardians and their store and collector targets. On another browser, choose **Import JSON**, select the file, review the additions and choose **Add to watchlist**. Import fills missing targets and keeps existing ones. Observed price history stays in its original browser.
- Each mainnet Guardian reads its current owner and TokenURI from the [deployed collection](https://gno.land/r/g1nmqhha0ua730vejxqhrelldm4pga5j5ptle5ea/guardians). The artwork edition selects its official image, traits and catalog rarity rank. On a local preview, cards for items in the running Guardians rehearsal also link to their local checkout. Other mainnet items and mainnet embeds show the chain record. The public checkout shows Onyx Stamps sales. Loopback previews also link local Guardians sales to the matching receipts. The disposable local demo keeps its own pilot imagery and test checkout.
- To embed an item, choose the collection and token ID. The preview, item link and iframe snippet follow the selection. A third-party site will need a publicly reachable checkout origin.

### Register an external collection locally

Run `npm run setup:gno` once, then `npm run collections:local`. Open [Register collection](http://127.0.0.1:5334/collections), enter a team name, NFT realm path and sample token ID, and choose a local signing wallet. The same screen lists submitted applications and links compatible samples to checkout. Each local chain accepts up to 64 applications, with up to eight per wallet.

Every application starts in **Pending review**. Select **Review application** to inspect the applicant, sample owner, royalty policy and deployed source hashes. The local server prints a session-specific operator key to its terminal. Enter it in the review form and choose **Approve collection**. A dedicated operator wallet signs the transaction, and the realm checks its caller and the current sample owner. The market lists the sample after approval. A realm without a reviewed adapter stays pending.

For a pending application, open **Review application** and choose **Reject and request changes** to send the team a public reason (up to 384 UTF-8 bytes). From **View reason and revise**, the original applicant can edit the team name and sample ID, describe the changes and sign the next revision. The realm path and applicant wallet stay attached to the same application. The revised application returns to **Pending review**. Each decision targets a specific revision. Trading opens only when the operator approves the current revision.

Open **Review history** beside a collection to see the team’s submissions, the operator’s reasons and each round’s outcome. Rounds appear newest first, with stages in signing order. Each **Receipt** link opens the confirmed block, transaction hash, signer and submitted details for that step. Applicants and operators can share a receipt link. It identifies the collection, chain session, revision, stage and transaction.

After a local reset, open **Collection applications → Archived applications** to find earlier reviews, even before the team reapplies. Use **Chain session** on a timeline to switch between the archived and current application. A new submission starts at revision 1 and requires a new approval. The partner server stores confirmed review receipts in `.tavern-data/partner-reviews.sqlite`, outside the disposable chain directory. Restart the server on the same port with the same database to keep existing receipt URLs working. Set `TAVERN_REVIEW_HISTORY_DB` to choose another database path. For approved Foo NFT and Eventix samples, open **Trading receipts** on the review round or approval receipt to see the listing, funded offer and settlement. Each settlement identifies the collection’s ledger token, the escrow address and the owner at that transfer. Foo NFT #1 uses ledger ID `1`. Eventix ticket #1 uses `event_1_ticket_1`. Amounts are in local test GNOT. Run `npm run collections:reset-test` to trade and reopen the approval and receipts after restarting on a fresh chain.

Two sample collections are available on this chain.

- [Foo NFT](https://github.com/gnolang/gno/tree/9c8eb132e483d6fd324d92c193e629ad65a98a37/examples/quarantined/gno.land/r/demo/foo721) runs its unmodified upstream source with zero creator royalty.
- [Eventix Tickets](https://github.com/gnolang/gno/tree/9c8eb132e483d6fd324d92c193e629ad65a98a37/examples/quarantined/gno.land/r/jjoptimist/eventix) uses the upstream ticket contract with a [local resale extension](integrations/partners/eventix/resale.gno). The extension exposes ownership and authorized transfers from the original ticket ledger for the first event. Tavern serial 1 corresponds to `event_1_ticket_1`. The adapter pays zero creator royalty. Both upstream source and extension are checked against pinned digests.

On a fresh chain, fill either example as **Seller**, enter your team name, submit and complete the operator review. Open the approved sample, list it for 0.02 test GNOT, switch to Buyer and offer 0.01 test GNOT. As Seller, accept the offer and open the sale under **Transaction history**. Both trading wallets and the separate operator belong to this disposable local chain. Sample ownership establishes control of the token only.

Run `npm run collections:test` to repeat both approvals and sales on a new chain. The [operator approval and sale evidence](evidence/partner-review-local.json) preserves the verified hashes for each step. The [Eventix revision and sale](evidence/eventix-revision-local.json) also records the rejection, team response and approval of revision 2. Live receipt links refer to the local chain that produced them.

### Buy from the store and resell locally

Run `npm run setup:gno` once, then `npm start`. Open **Store listings** and select a Guardian. On loopback the first selection starts a disposable checkout on port 5304 (RPC 28666). It verifies the active mainnet store price and escrow at one block and copies that order into the rehearsal. Subsequent trades settle entirely on the local chain.

1. With **Collector A**, review the fixed price and confirm **Buy for …**. The store transfers the NFT and pays the seller and creator.
2. After the purchase, **View in My Guardians** opens the active collector’s holdings. The market’s **My Guardians** tab also opens this portfolio when the local store is running. Choose **Mainnet holdings** to inspect a public wallet. The portfolio shows purchase cost, funded offer, royalty, net proceeds and estimated P&L in test GNOT. It updates after trades, on return and periodically while visible.
3. Open the NFT detail in another tab as **Collector B**, enter a GNOT amount and choose **Make an offer**. Return to Collector A’s portfolio.
4. Choose **Review & accept** on a holding to verify the buyer and royalty-adjusted amounts, then confirm **Accept offer**. A cancelled or replaced offer requires a new review. The settled token leaves the seller’s portfolio and appears in the buyer’s holdings.
5. Open either sale receipt or **Wallet trades and P&L** to see the store acquisition cost, resale price and realized gain or loss after royalties. Network fees are excluded. After a local purchase the item is removed from the local Store listings view and remains accessible in All Guardians.

For a fixed-price resale, choose **List for sale** on the holding in **My Guardians**, enter the ask in test GNOT and review the royalty, net proceeds and estimated P&L before confirming. The NFT remains visible to the seller while held in Tavern escrow. Open **Collector listings** from the market, choose the item and switch the detail page to the buying collector. **Buy for …** reviews the exact current price. A price change requires a fresh confirmation. The confirmed sale clears the listing, transfers the NFT and records the seller’s realized P&L in Wallet trades.

To manage an active listing, open **My Guardians**. **Change price** shows the current and new asking prices before you confirm. **Cancel listing** shows the current price and the wallet that will receive the NFT. After confirmation, the NFT returns from escrow, the listing leaves **Collector listings**, and an open purchase confirmation for that listing can no longer settle. The owner keeps the original purchase cost and any funded offers.

Choose **Show → Listed for sale** to see this wallet’s active asks and their count. The filter is saved in the page URL. Expand **Recent listing activity** on a holding to see this wallet’s last five listing actions for that NFT on the current local chain, with prices, blocks and UTC times. A cancelled listing remains visible under **All holdings**.

Choose **View receipt** beside a listing action to see the seller, asking price, block and transaction hash. A price change shows both asks. A cancellation shows the withdrawn ask and the wallet that received the NFT. **Copy receipt link** includes the original local chain session, so the same URL opens the archived receipt after a chain reset when the local checkout uses the same history database and address.

Open **My listing history** from My Guardians, or choose **Listing history** under **Wallet trades → Activity**. Select a wallet and a local chain to see its confirmed listing actions, including Guardians it has since sold. Each action links to its original receipt. Results appear newest first, 25 at a time. To look up an earlier local wallet, choose **Other address** and paste its public address.

The checkout runs the store settlement source with a disposable merchant address. A local-only fixture method seeds the selected original token ID and artwork into the test ledger. The mainnet collection is read-only. Public hosted builds keep the mainnet detail view. Run `npm run store:test` for the signed offline regression. The first live-priced preview of a token requires access to the public mainnet RPC.

## Confirm the deployed version

If Adena closes before returning a transaction hash, reopen the same checkout in the same browser and reconnect the signing account. Open **Check interrupted trade**, paste the hash from Adena history and choose **Verify receipt**. The checkout checks the committed transaction against the network, wallet, item, calls and unique signing memo before unlocking. Older requests without a unique memo require you to identify the correct wallet history entry. If you cancelled before signing, choose **Cancelled before signing?** and confirm that cancellation. An absent receipt leaves the trade pending. Recovery never signs or resends an order.

The earlier v1 pilot runs on **onyx-1** under `gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v1`. Guardians, Tavern Stamps and Tavern Offers were submitted at blocks 1368147, 1368276 and 1368284. The first Stamps #1 sale settled at block **1390975** for **0.01 test GNOT** with zero royalty. [Public realm source](https://onyx.testnets.gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v1/tavern_offers$source) · [Public transaction receipt](https://rpc.onyx.testnets.gno.land/tx?hash=0x1268051abffd25b0abd4e6eec166e18a11d93ef1eadda60b35f6561924673bbe) · [Trade evidence](onyx-stamps-1-trade.json)

Run `npm run review:onyx` to check the public package states, GPAS verdicts and deployed source against the v1 archive. `releases/onyx-v1/` contains the deployed sources. `realms/` contains the local candidate. The candidate caps Stamps at 100 and rejects payments on free claims and direct wallet transfers. Public v1 still allows ongoing Stamps claims.

### Build the four unsigned Onyx v2 deployment files

With the pinned Onyx tools installed (`npm run setup:gno -- --onyx`) and Go on PATH, run `npm run candidate:unsigned`. The command compiles and tests the four realms, then writes the drafts to the new build directory it prints. The `unsigned/` folder contains `stamps.unsigned.json`, `foo721.unsigned.json`, `eventix.unsigned.json` and `offers.unsigned.json` in deployment order. Each file contains one unsigned package submission from the namespace owner with 150,000,000 gas, a 0.15 test GNOT fee and a 20 test GNOT deposit limit.

Run `npm run candidate:verify-unsigned -- <build-directory>` to verify an existing set. The verifier checks the measured manifest, the full set of package source files, the creator and destination, the amounts and the SHA-256 of the exact transaction bytes. The pinned SDK decodes the canonical encoding and validates the message. To reproduce the bytes, run the build twice and compare the two manifests with `cmp` and the two `unsigned/` directories with `diff -qr`. These operations use a temporary public-key-only keyring and run offline after toolchain setup. [Four-file SHA-256 reference](releases/onyx-v2/demo-drafts.json)

### Reproduce the historical two-realm Stamps draft

From a fresh clone, put Go 1.25.9 or later on PATH and run:

```sh
npm run setup:gno -- --onyx
npm run stamps:unsigned
```

The second command lints and tests the earlier two-realm release, checks its manifest, and uses the pinned Onyx `gnokey` with a temporary public-key-only keyring to generate one unsigned `MsgAddPackage`. It validates the embedded Stamps files, creator, realm path, empty payment, 150,000,000 gas, 150,000 ugnot fee and 20,000,000 ugnot maximum deposit. It prints the SHA-256 and the exact output path under `build/onyx-v2-*/stamps.unsigned.json`. Keep the generated JSON bytes intact, including the final newline.

To check a saved file independently, run `npm run stamps:verify -- <path-to-stamps.unsigned.json>` with the Onyx tools installed. The expected file SHA-256 is `279ac36dd542a4311d0bb333ae59c0c89766c4cb4fd4d18a24be431d947294ac`. The SDK also decodes the unsigned bytes and checks the sign-document digest against the historical Onyx account snapshot at block 1,706,826. That snapshot anchors reproduction. Use the current account sequence and chain state for a future signing review. Generation and verification run locally after toolchain setup. [Reviewed draft reference](releases/onyx-v2/stamps-draft-reference.json)

### Reproduce the historical two-realm Offers draft

With the same pinned tools, run `npm run offers:unsigned`, then `npm run offers:verify -- <path-to-offers.unsigned.json>`. The generator packages the v2 order book and its collection adapters. It checks the release manifest and the bytes of all three package files. The fee and deposit limits match the Stamps draft. The expected Offers file SHA-256 is `5dcf86c36f9af72fbffd8435f945b0870ae732a32b4ca17bf97e7bf4d8944eea`.

Both offline checks reuse the historical account sequence solely to reproduce the sign-byte digest. Use `npm run candidate:unsigned` for the four-realm release. [Offers draft reference](releases/onyx-v2/offers-draft-reference.json)

### Check the next Onyx v2 deployment step

Run `npm run setup:gno -- --onyx` and then `npm run preflight:onyx`. The read-only preflight rebuilds the candidate and verifies its manifest against the measured release. It checks the deployer's balance, gas price, storage price and package states at one Onyx block. For each live realm it compares sources and checks its GPAS verdict.

The deployment order was Stamps, Foo NFT demo, Eventix demo and Offers. The book also imports the live v1 Guardians realm. Each collection must be live and pass its source and GPAS checks before Offers proceeds. The preflight prints an estimated deposit for each realm using its measured activation bytes and the current storage price. It budgets 150 million gas and a maximum deposit of 20 test GNOT per package.

### Preview the Onyx v2 release

Run `PORT=5327 TAVERN_ONYX_RELEASE=v2 npm start` to open the [Onyx v2 preview](http://127.0.0.1:5327/). The default preview uses v1. Both Node and the Worker accept the same release setting. For a local Worker run, pass `--var TAVERN_ONYX_RELEASE:v2` to Wrangler. Stamps checkout reads the selected order book and shows the on-chain package status if activation is pending. Adena order review displays the order book before signing.

The [original Stamps #1 sale](http://127.0.0.1:5327/?collection=stamps&id=1&tx=1268051abffd25b0abd4e6eec166e18a11d93ef1eadda60b35f6561924673bbe#history) opens as an Onyx v1 receipt in the v2 preview. Its buyer and proceeds come from the confirmed sale event. The live order book and transaction recovery stay scoped to the selected release.

### Prepare the capped testnet candidate

All four deployed paths belong to `gno.land/r/g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd/tavern_v2`. The deployed v1 Guardians realm remains the shared dependency.

| Realm | Role at activation |
| --- | --- |
| `tavern_stamps` | Up to 100 claimable pilot stamps |
| `foo721` | Single GRC-721 demo token, ID 1 |
| `eventix` | Single Eventix-format demo ticket, ID `event_1_ticket_1`, exposed to the market as 1 |
| `tavern_offers` | Collection applications, review and escrow settlement |

The two demos mint directly to `g1xw88mdn6yhze4kn8qa6vppjzchmd0n873fmvsv` when activated. The namespace owner, `g1j4ehkkrqcr53a233wamtvqggt3skr86c6777xd`, reviews applications. Both demos use the GRC-721 ledger and caller-authorized transfer. Eventix includes the first-event serial adapter and excludes primary ticket sales. The build creates independent demonstration assets.

Use Node.js 22.13 or newer and put Go 1.25.9 or newer on PATH. From the submission directory run:

```sh
npm run setup:gno -- --onyx
npm run candidate:verify-demo
npm run preflight:onyx
```

`candidate:verify-demo` compiles the four packages and runs native tests. The pinned VM then rehearses inert submission, activation, role checks, rejection, revision, approval, listing, bid and settlement in memory with public wallet addresses. It checks both final owners and sale events and measures the activation debit. The build directory contains the production sources, manifest and measured storage bytes. `candidate:prepare` builds the same sources without the VM rehearsal. The local candidate and the Onyx v2 preview link to **Register collection**. On the review page, connect Adena to the displayed chain. Select a demo to fill the realm and token ID, then submit as the sample owner. The reviewer wallet can approve a compatible application or reject it with a reason. A rejected team can revise and resubmit from its original wallet. Choose **Reconnect wallet** after switching accounts and **Refresh registry** to read the latest decision. The localhost v2 market funds the two configured review wallets at genesis.

The review API checks the book's source, the selected adapter, the registry and sample ownership at the same block before requesting a wallet action. Adena submits each call directly. A returned hash marks submission. The Foo NFT #1 walkthrough records the confirmed Onyx application, approval and settlement. [Signed receipts](SUBMISSION.md#foo-nft-1-receipts)

### Open a v2 approval and its trading receipts

Choose **Review history** beside the application. Open the approval receipt for the relevant revision, then select a listing, funded offer or acceptance. A settlement shows the buyer who received the NFT at that transaction, even if the token changes hands again. Copy the page URL to share the exact receipt.

For Onyx v2, set `TAVERN_HISTORY_START_HEIGHT` to 1732061, the submission block for this Offers realm. Set it on the Node preview or as a Worker variable alongside `TAVERN_ONYX_RELEASE=v2`. The Worker uses the configured SQLite Durable Object binding. Its first history read starts indexing and schedules subsequent batches. Each batch commits receipts and its block checkpoint together and resumes from that checkpoint after restart. A stored receipt stays readable if RPC is unavailable, with a notice showing the last indexed block. The Node preview keeps its own SQLite file in `.tavern-data/`; override it with `TAVERN_V2_HISTORY_DB`. Keep this directory on persistent storage across process restarts. The local v2 candidate defaults to block 1.

### Trade approved collections with Adena

For an approved Foo NFT, open **Register collection** and choose **Open Foo NFT #1 checkout**. Connect the owner in Adena and choose **List for sale**. Disconnect, switch to the funded buyer in Adena, reconnect and choose **Make an offer**. Switch back to the seller to accept and open the sale receipt. The local candidate and Onyx v2 market catalogs show approved samples. On Onyx v2, use the Foo NFT or Eventix Tickets tab to open the sample checkout. Refresh the market after an approval. A sale changes the displayed owner and preserves the collection’s approval.

To keep using the approval and ownership records of an existing local candidate chain, run `PORT=5388 TAVERN_EXISTING_CANDIDATE_RPC=http://127.0.0.1:28777 node server.mjs` with its actual RPC port. This preview reads the running chain and uses Adena for signatures.

### Trade Stamps #1 on the local v2 market

Run `npm run candidate:market` after Gno setup. It builds the candidate, starts a disposable node at `http://127.0.0.1:28668` with chain ID `tavern-v2-local`, and serves the [v2 market](http://127.0.0.1:5318/). While both previews are running on their default ports, the combined market also offers **Local v2 market**. From a mainnet Guardian detail page in that combined preview, choose **Trade Stamps #1 on local v2** to open the rehearsal directly. The adjacent Onyx link opens the public v1 pilot. By default, each new rehearsal issues Stamps #1 to a new local seller. Receipt links resolve against the ledger that produced them.

To rehearse first issuance, start a fresh candidate with `TAVERN_EMPTY_STAMPS=1 npm run candidate:market`. Open **Stamps #1**, select **Seller** (or connect a funded Adena wallet on the displayed chain), and choose **Claim a test stamp**. The mint price is zero. The wallet pays the network fee and any storage deposit. If another wallet claims first while the signature is pending, the contract issues the next available number. The mint receipt links to the number actually issued. After minting, the owner can list the stamp or accept another wallet’s funded offer from the checkout.

Open **Stamps #1**, choose **Buyer**, enter **0.01**, select **Make an offer**, and confirm the local signature. Choose **Seller**, select **Accept 0.01 GNOT offer**, and confirm. Check the current owner, seller proceeds and the shareable sale receipt. To use an extension account on the same local network, select **Adena wallet** and **Connect Adena**, or open the [Adena checkout](http://127.0.0.1:5318/?collection=stamps&id=1&signer=adena). Configure that local chain and RPC in Adena first. The two seeded test wallets are controlled by the local signer. For the wallet-compatible Onyx v1.8.1-rc.1 node, run `npm run setup:gno -- --onyx`. To fund two extension wallets at genesis, start with `TAVERN_EMPTY_STAMPS=1 TAVERN_ADENA_ACCOUNTS=SELLER_ADDRESS,BUYER_ADDRESS npm run candidate:market`, replacing both placeholders with distinct public addresses. Each receives 10,000 local test GNOT. Select **Adena wallet** for all three signatures and switch accounts in the extension between claim, bid and acceptance.

The [archived receipts](stamps-1-v2-local-adena-trade.json) record the two Adena accounts, transaction hashes, settlement and final owner. The [market history screenshot](evidence/stamps-1-v2-local-adena-history.jpg) shows the corresponding mint, offer and sale. Starting a fresh node creates a separate ledger with its own hashes.

## Trade the original Guardians contract locally

After `npm run setup:gno`, run `npm run guardians:local` and open the [Tavern market](http://127.0.0.1:5302/). Choose a Guardians card. The combined Node and Worker previews also link eligible Guardians cards directly to the local checkout. Select **Buyer**, enter **0.01 GNOT**, choose **Make an offer** and confirm. Switch to **Seller**, choose **Accept** and confirm. The receipt shows the sale price, creator royalty and seller proceeds before network fees. Choose **Copy receipt link** to reopen that specific transaction. Local archive links include the chain session and work on the machine running that checkout. The item shows its current owner.

Open **Wallet offers** in the local market to review the selected test wallet’s active orders. Choose **Received** to open a funded offer as the holder, or **Sent** to manage it as the bidder. A listed Guardian still belongs in its seller’s received offers while it is in escrow. The item page asks for confirmation before signing. The combined preview links to this view when the local Guardians checkout is available.

Open [Wallet trades](http://127.0.0.1:5302/?trades=all#market-views) to see confirmed Guardians purchases and sales for a local wallet. Select **Buyer** or **Seller** to use a current test address, or choose **Other address** to look up an earlier wallet. Filter by **Bought** or **Sold**. The list matches the actual settlement address across recorded local chains, shows the gross price in test GNOT, and loads 25 trades at a time, newest first. **View receipt** opens the matching NFT, chain session and transaction. The URL retains the selected address when you revisit it after a reset.

The wallet summary covers all confirmed Guardians trades for that address across the local archive, regardless of the direction filter or page. **Total purchases** adds the gross purchase prices. **Sales after royalties** adds each sale price less its recorded creator royalty. **Realized P&L** subtracts the matching purchase price from those proceeds for each resale. Open positions do not contribute. The summary excludes network fees and shows how many sales have a verified cost and royalty. An incoming gift, a mint, or a new local chain starts a separate holding. Unknown purchase costs are excluded from P&L, and missing royalty evidence makes the aggregate net proceeds unavailable.

**Held Guardians** shows current local ownership for the selected address, including NFTs held in listing escrow for that seller. Each item links to its checkout. Purchase cost comes from the latest acquisition on this chain. The checkout reads the highest funded offer and creator royalty from the order book. It checks the local chain identity and transaction count after reading ownership and quotes, and retries if a transaction intervenes. The displayed block identifies the verified state. Net proceeds equal the eligible offer less its royalty. Estimated P&L subtracts the purchase cost from those proceeds and excludes network fees. Unknown cost, an absent bid, or the holder’s own bid leaves the estimate unavailable. Refresh to update quotes.

The rehearsal runs the original Guardians source at its mainnet package path on the disposable chain `tavern-guardians-local`. Local genesis mints tokens #1 through #8 to a new test seller and reveals them through the original contract. At startup the node checks each TokenURI against the recorded mainnet artwork. For example, #2 is edition 0390 and #8 is edition 2994. The checkout uses two temporary local signing keys. Mainnet ownership and balances stay on gnoland-1.

The seller signs one transaction that prepares escrow, transfers the NFT into escrow and accepts the funded offer. The order book transfers the NFT to the buyer and distributes the escrowed GNOT. At 0.01 GNOT the seller receives 0.0096 and the collection treasury receives 0.0004. Network and storage charges are separate. The settlement uses the holder's transfer authority and works with the collection's marketplace operator unset.

### View trades after a local reset

On the market or a Guardian’s detail page, use **Chain history** above the sale price graph. **Current chain** shows the running ledger. Choose a **Previous chain** by its UTC start time and first-block hash to view that run’s prices, events and receipts. A fresh chain starts with eight seeded tokens and new wallets. An archived sale receipt records the buyer and seller at settlement, while **Current chain owner** shows who owns the token today on the running local chain.

The checkout archives confirmed events in `.tavern-data/guardians.sqlite` outside the disposable node directory. Stop the checkout normally and restart it with `npm run guardians:local` to reset the chain while keeping its history. Keep the archive directory across runs. To share the archive between checkouts, set `TAVERN_HISTORY_DB` to the same absolute database path each time. Earlier runs can be imported while their ledger is still available. A deleted ledger without an archive cannot be recovered from the token ID or transaction hash alone.

The checkout and activity API use port 5302 and the local RPC uses port 28660. For an older running checkout, `npm run guardians:history` attaches a read-only archive service on port 5303. Run `npm run guardians:test` to verify settlement and rollback on port 28659. Run `npm run guardians:reset-test` to sell the same Guardian on two successive local chains and check both prices and receipts using a temporary database (HTTP 5312, RPC 28663). Run `npm run guardians:source` to compare the original collection package with gnoland-1. [Guardians #2 market-to-checkout receipt](guardians-2-local-trade.json) · [Earlier Guardians #1 settlement](guardians-1-local-trade.json)

## Test the two-collection pilot locally

Use a POSIX shell, Git and Go 1.25.9 or later. The setup downloads the pinned upstream Gno revision and builds the Gno CLI, local node and signer. Builds need access to Go modules on first use.

```sh
npm run setup:gno
npm test
npm run demo
```

Open [the disposable market](http://127.0.0.1:5197/). On Guardians #1, select **Buyer** and offer 10 test GNOT. Select **Seller** and accept. The buyer receives the NFT, the seller receives 9.6 test GNOT and the creator receives 0.4 before network and storage costs. Repeat on Stamps #1 to see zero royalty. Both collections start with token #2 listed for 12. Stopping the demo ends that session.

The local demo uses port 27657 and the signed integration tests use 28657. The tests exercise cancellation, outbid refunds, stale-order rollback, authorization, royalties, fixed-price purchases and ownership. The local wallets are generated for each run.

## Checkout and hosting

The order book validates exact payment in integer ugnot, checks who can cancel or withdraw, and versions orders to guard against changed quotes. The wallet bundles preparation, NFT transfer into escrow and listing or acceptance. Use the complete bundle when depositing an NFT.

For a local preview of the Cloudflare Worker, install the locked development dependency with `npm ci`, then run `npm run worker:preview`. Open [the Worker market](http://127.0.0.1:5289/). Run `npm run worker:check` in a second terminal to inspect its read API and receipt. `npm run worker:bundle` performs a local dry run.

## Repository layout

| Path | Contents |
| --- | --- |
| `realms/` | Candidate Guardians, Stamps and order book, including native Gno tests |
| `releases/guardians-mainnet/`, `integrations/guardians/` | Original Guardians package and its local order-book adapter |
| `releases/onyx-v2/`, `integrations/onyx-demo/` | Four-realm build manifest, measurements and demo collection sources |
| `releases/onyx-v1/` | Exact v1 package sources, network paths and integrity manifest |
| `web/`, `assets/` | Market, checkout, partner widget, pilot artwork and rarity snapshot |
| `hosting/` | Worker entry point, asset builder and functional checks |
| `scripts/` | Reproducible tool setup, Onyx preview and read-only deployment verification |

The [submission checklist](SUBMISSION.md) tracks source publication, mainnet deployment evidence, demo playback and the final DoraHacks entry. Keep these links current when publishing the final entry.
