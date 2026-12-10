import {copyFile, mkdir, readdir} from "node:fs/promises";
import {resolve} from "node:path";


const base = resolve(import.meta.dirname, "..");
const review = process.argv.includes("--review");
const out = resolve(base, review ? "build/review-assets" : "build/worker-assets");
const assets = new Map([
  ["guardians-logo.svg", "assets/guardians-logo.svg"],
  ["guardian-1.png", "assets/guardian-1.png"],
  ["guardian-2.png", "assets/guardian-2.png"],
  ["metadata.json","assets/metadata.json"],
  ["journey.webp", "assets/journey.webp"]
]);
for (const name of ["review-history.html","review-history.mjs","applications.html","applications.mjs","collection-wallet.mjs","market.html","index.html","embed.html","market.mjs","guardian-browser.mjs","widget.mjs",
  "trade.mjs","analytics.mjs","item-view.mjs","market.css","widget.css","keepers.webp"]) {
  assets.set(name, "web/"+name);
}
if (review) {
  assets.set("foo721-adena-sale-onyx-v2.json", "evidence/foo721-adena-sale-onyx-v2.json");
  assets.set("review.css", "web/review.css");
  assets.set("review-film.mjs", "web/review-film.mjs");
  assets.set("review-owner.mjs", "web/review-owner.mjs");
  assets.set("review-film.mp4", "evidence/Tavern-Offers-Onyx-Foo-NFT-bf4745c.mp4");
}
await mkdir(out, {recursive:true});
for (const entry of await readdir(out, {withFileTypes:true})) {
  if (!entry.isFile() || !assets.has(entry.name)) {
    throw Error("Unexpected file in public asset directory: "+entry.name);
  }
}
for (const [name, source] of assets) await copyFile(resolve(base,source), resolve(out,name));
console.log("Prepared "+assets.size+" public checkout assets.");
