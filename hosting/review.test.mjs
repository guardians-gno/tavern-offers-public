import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {after, before, test} from "node:test";
import {unstable_dev} from "wrangler";

const evidence = await readFile(new URL("../evidence/foo721-adena-sale-onyx-v2.json", import.meta.url));
const sale = JSON.parse(evidence);
let worker;

before(async () => {
  worker = await unstable_dev("hosting/worker.mjs", {
    config:"wrangler.jsonc", env:"review", local:true, persist:false,
    ip:"127.0.0.1", port:0, inspectorPort:0,
    experimental:{disableExperimentalWarning:true, disableDevRegistry:true, watch:false}
  });
});
after(async () => { if (worker) await worker.stop(); });

async function page(path) {
  const response = await worker.fetch(path);
  assert.equal(response.status, 200, path);
  return response.text();
}

test("the review landing page exposes the recorded buyer and the exact downloadable evidence", async () => {
  const html = await page("/");
  assert.equal(html, await page("/review"));
  assert.ok(html.includes(sale.ownerAtSettlement));
  assert.ok(html.includes("Buyer at block " + sale.settlementHeight));
  const link = html.match(/<a href="([^"]+)" download>/);
  assert.ok(link, "Missing evidence download");
  const file = await worker.fetch(link[1]);
  assert.equal(file.status, 200);
  assert.match(file.headers.get("content-type"), /application\/json/);
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), evidence);
});

test("each shared link opens its matching signed receipt without a wallet or JavaScript", async () => {
  const html = await page("/review");
  const links = [...html.matchAll(/href="(\/review\?step=[^"]+)"/g)].map(match => match[1]);
  assert.equal(links.length, 5);
  assert.equal(sale.receipts.length, links.length);
  for (const [index, link] of links.entries()) {
    const {method, rpcReceipt, height} = sale.receipts[index];
    const url = new URL(link, "http://localhost");
    const body = await page(url.pathname + url.search);
    const open = [...body.matchAll(/<details id="([^"]+)" open>([\s\S]*?)<\/details>/g)];
    assert.equal(open.length, 1, method);
    assert.equal("#" + open[0][1], url.hash, method);
    assert.ok(open[0][2].includes(`href="${rpcReceipt}">Open Onyx receipt · block ${height}</a>`), method);
  }
  for (const path of ["/review", "/review?step=unknown"]) {
    assert.doesNotMatch(await page(path), /<details[^>]* open>/);
  }
});

test("the packaged walkthrough serves the original video bytes when seeking", async () => {
  const html = await page("/review");
  const [, path] = html.match(/<video\b[^>]* src="([^"]+)"/);
  const film = await readFile(new URL("../evidence/Tavern-Offers-Onyx-Foo-NFT-bf4745c.mp4", import.meta.url));
  const response = await worker.fetch(path, {headers:{Range:"bytes=-64"}});
  assert.equal(response.status, 206);
  assert.match(response.headers.get("content-type"), /video\/mp4/);
  assert.equal(response.headers.get("content-range"), `bytes ${film.length - 64}-${film.length - 1}/${film.length}`);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), film.subarray(-64));
});

test("the standalone file embeds the original film, receipt download and settlement evidence", async () => {
  const root = new URL("../", import.meta.url);
  execFileSync(process.execPath, ["scripts/export-review.mjs"], {cwd:root});
  const html = await readFile(new URL("build/Tavern-Offers-Foo-NFT-1.html", root), "utf8");
  const film = await readFile(new URL("evidence/Tavern-Offers-Onyx-Foo-NFT-bf4745c.mp4", root));
  const [, videoBytes] = html.match(/src="data:video\/mp4;base64,([^"]+)"/);
  const [, jsonBytes] = html.match(/download="foo721-adena-sale-onyx-v2.json" href="data:application\/json;base64,([^"]+)"/);
  assert.deepEqual(Buffer.from(videoBytes, "base64"), film);
  assert.deepEqual(Buffer.from(jsonBytes, "base64"), evidence);
  assert.doesNotMatch(html, /(?:href|src)="\/|<script[^>]+src=/);
  assert.ok(html.includes("Buyer at block " + sale.settlementHeight));
  assert.ok(html.includes(sale.ownerAtSettlement));
  const rows = [...html.matchAll(/<details id="step-([^"]+)">([\s\S]*?)<\/details>/g)];
  assert.deepEqual(rows.map(row => row[1]), sale.receipts.map(r => r.method));
  for (const [index, [, method, body]] of rows.entries()) {
    const r = sale.receipts[index];
    assert.ok(body.includes(`href="#step-${method}"`));
    assert.ok(body.includes(`href="${r.rpcReceipt}">Open Onyx receipt · block ${r.height}</a>`));
    assert.ok(body.includes(r.actor));
  }
});
