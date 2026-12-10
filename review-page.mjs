import sale from "./evidence/foo721-adena-sale-onyx-v2.json" with {type:"json"};
import chapters from "./evidence/foo721-film-transcript.json" with {type:"json"};
import {display} from "./web/trade.mjs";

const labels = {
  ApplyCollection: ["Collection submitted", "The sample owner applied with Foo NFT #1."],
  ApproveRevision: ["Collection approved", "The operator approved revision 1 for trading."],
  List: ["Listed for sale", "The seller placed the NFT in Tavern escrow."],
  Bid: ["Offer funded", "The buyer deposited the offer amount in the order book."],
  Accept: ["Offer accepted", "Escrow delivered the NFT to the buyer and paid the seller."]
};

function receiptHref(step, standalone) {
  return standalone ? "#step-" + step : `/review?step=${step}#step-${step}`;
}

// Only the committed Onyx sale supplies values to this page.
function receiptRow(receipt, selectedStep, standalone) {
  const [label, explanation] = labels[receipt.method];
  const amount = receipt.amount ? " · " + display(receipt.amount) + " test GNOT" : "";
  const step = receipt.method;
  const stepLink = receiptHref(step, standalone);
  return `<li><details id="step-${step}"${step === selectedStep ? " open" : ""}><summary>${label}${amount}</summary>
    <p>${explanation}</p><p>Signed by <code>${receipt.actor}</code></p>
    <a href="${receipt.rpcReceipt}">Open Onyx receipt · block ${receipt.height}</a>
    <p><a href="${stepLink}" aria-label="Link to this step: ${label}">Link to this step</a></p>
  </details></li>`;
}

export function receiptList(selectedStep, {standalone = false} = {}) {
  return sale.receipts.map(receipt => receiptRow(receipt, selectedStep, standalone)).join("");
}

export function filmTranscript({standalone = false} = {}) {
  const rows = chapters.map(({title, seconds, text, receipt}) => {
    const timestamp = Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
    const receiptLink = receipt
      ? ` <a href="${receiptHref(receipt, standalone)}">Open ${title.toLowerCase()} receipt</a>`
      : "";
    return `<li><a href="#review-video" data-film-seconds="${seconds}" aria-label="Go to ${title} at ${timestamp}">${timestamp}</a>
      <strong>${title}</strong><p>${text}${receiptLink}</p></li>`;
  });
  return `<details class="transcript"><summary>English transcript</summary><ol>${rows.join("")}</ol></details>`;
}

export const reviewCredits = `<footer class="walk shell"><p><a href="https://gno.land/">Built on Gno.land</a></p>
<p>English narration generated with <a href="https://huggingface.co/hexgrad/Kokoro-82M">hexgrad’s Kokoro-82M</a> and <a href="https://github.com/thewh1teagle/kokoro-onnx">kokoro-onnx</a>.</p></footer>`;

export function saleWalkthrough(selectedStep) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Foo NFT #1 sale · Tavern Offers</title><link rel="stylesheet" href="/market.css"><link rel="stylesheet" href="/review.css"></head>
<body><header class="masthead"><nav class="walk shell" aria-label="Tavern navigation"><a href="/?market=guardians#catalog">Tavern Market</a><span>Onyx testnet · v2</span></nav></header>
<main class="walk shell"><h1>The sale of Foo NFT #1</h1>
<p class="lead">Two Adena wallets took one NFT from collection review to a funded sale on December 9, 2026. Follow the five signed transactions below.</p>
<div class="spread"><section aria-labelledby="film-title"><h2 id="film-title">Sale walkthrough</h2>
<video id="review-video" tabindex="-1" controls playsinline preload="metadata" aria-label="Foo NFT sale with English narration and captions" src="/review-film.mp4"></video>
<p class="film-note">English · 1 min 13 sec <a href="/review-film.mp4">Open video file</a></p>${filmTranscript()}</section>
<section aria-labelledby="receipts-title"><h2 id="receipts-title">Transaction receipts</h2><ol>${receiptList(selectedStep)}</ol>
<p><a href="/foo721-adena-sale-onyx-v2.json" download>Download all five receipts (JSON)</a></p>
<a href="/collections/history?path=${encodeURIComponent(sale.collection)}">View collection review history</a></section></div>
<section class="ownership" aria-labelledby="owner-title"><h2 id="owner-title">Ownership and settlement</h2>
<p>The seller received ${display(sale.sellerProceedsBeforeNetworkFees)} test GNOT before network fees. The creator royalty was ${display(sale.receipts.at(-1).royalty)}.</p>
<dl><div><dt>Buyer at block ${sale.settlementHeight}</dt><dd><code>${sale.ownerAtSettlement}</code></dd></div>
<div><dt>Current owner on Onyx</dt><dd><span id="current-owner" role="status">Checking the NFT ledger…</span>
<button type="button" id="refresh-owner">Refresh owner</button></dd></div></dl>
<a href="/?collection=foo721&amp;id=1">Open Foo NFT #1 in Tavern</a></section></main>${reviewCredits}
<script type="module" src="/review-film.mjs"></script><script type="module" src="/review-owner.mjs"></script></body></html>`;
}
