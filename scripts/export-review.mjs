import {randomUUID} from "node:crypto";
import {mkdir, readFile, rename, rm, writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {filmTranscript, receiptList, reviewCredits} from "../review-page.mjs";
import {display} from "../web/trade.mjs";

const root = new URL("../", import.meta.url);
const evidenceName = "foo721-adena-sale-onyx-v2.json";
const [marketStyle, reviewStyle, film, evidence, filmControls] = await Promise.all([
  readFile(new URL("web/market.css", root), "utf8"),
  readFile(new URL("web/review.css", root), "utf8"),
  readFile(new URL("evidence/Tavern-Offers-Onyx-Foo-NFT-bf4745c.mp4", root)),
  readFile(new URL("evidence/" + evidenceName, root)),
  readFile(new URL("web/review-film.mjs", root), "utf8")
]);
const sale = JSON.parse(evidence);
const settlement = sale.receipts.find(receipt => receipt.method === "Accept");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Foo NFT #1 sale · Tavern Offers</title><style>${marketStyle}\n${reviewStyle}</style></head>
<body><header class="masthead"><nav class="walk shell" aria-label="Review navigation">
<a href="#receipts-title">Tavern Offers</a><span>Onyx testnet · Offline copy</span></nav></header>
<main class="walk shell"><h1>The sale of Foo NFT #1</h1>
<p class="lead">Two Adena wallets took Foo NFT #1 from collection review to sale on December 9, 2026.
The film and receipts are saved in this file. Opening an original transaction on Onyx requires internet access.</p>
<div class="spread"><section aria-labelledby="film-title"><h2 id="film-title">Sale walkthrough</h2>
<video id="review-video" tabindex="-1" controls playsinline preload="metadata" aria-label="Foo NFT sale with English narration and captions" src="data:video/mp4;base64,${film.toString("base64")}"></video>
<p class="film-note">English · 1 min 13 sec</p>${filmTranscript({standalone:true})}</section>
<section aria-labelledby="receipts-title"><h2 id="receipts-title">Transaction receipts</h2>
<ol>${receiptList(undefined, {standalone:true})}</ol>
<a download="${evidenceName}" href="data:application/json;base64,${evidence.toString("base64")}">Download all five receipts (JSON)</a>
</section></div><section class="ownership" aria-labelledby="owner-title"><h2 id="owner-title">Ownership at settlement</h2>
<p>The seller received ${display(sale.sellerProceedsBeforeNetworkFees)} test GNOT before network fees. The creator royalty was ${display(settlement.royalty)} test GNOT.</p>
<dl><div><dt>Buyer at block ${sale.settlementHeight}</dt><dd><code>${sale.ownerAtSettlement}</code></dd></div></dl>
</section></main>${reviewCredits}<script>
function openLinkedReceipt() {
  const step = document.getElementById(location.hash.slice(1));
  if (step instanceof HTMLDetailsElement) step.open = true;
}
addEventListener("hashchange", openLinkedReceipt);
openLinkedReceipt();
${filmControls}
</script></body></html>`;

const directory = new URL("build/", root);
const output = new URL("Tavern-Offers-Foo-NFT-1.html", directory);
const temporary = new URL("review-" + randomUUID() + ".tmp", directory);
await mkdir(directory, {recursive:true});
try {
  await writeFile(temporary, html, {flag:"wx"});
  await rename(temporary, output);
} finally {
  await rm(temporary, {force:true});
}
console.log("Offline review saved to", fileURLToPath(output));
