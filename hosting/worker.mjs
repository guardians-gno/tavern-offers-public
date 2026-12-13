import {videoRange} from "../video-range.mjs";
import {saleWalkthrough} from "../review-page.mjs";
import {marketRead, json} from "../market-api.mjs";
import {createHistory} from "../activity.mjs";
import {onyxNetwork} from "../releases/onyx-network.mjs";
import {historyStart} from "../candidate-history.mjs";
export {ReceiptArchive} from "./receipt-object.mjs";

const aliases = new Map([
  ["/widget","/index.html"], ["/embed-example","/embed.html"],
  ["/art/1","/guardian-1.png"], ["/art/2","/guardian-2.png"],
  ["/pilot-metadata","/metadata.json"]
]);
const histories=new Map();

async function reviewFilm(request, assets) {
  const asset = await assets.fetch(request);
  const range = request.headers.get("Range");
  const validator = request.headers.get("If-Range");
  if (asset.status !== 200 || request.method !== "GET" || !range ||
      (validator && validator !== asset.headers.get("ETag"))) return asset;
  // Local asset bindings can return the complete MP4 even for a browser seek.
  const film = await asset.blob();
  const interval = videoRange(range, film.size);
  if (!interval) return new Response(null, {status:416, headers:{"Content-Range":"bytes */" + film.size}});
  const {start, end} = interval;
  const headers = new Headers(asset.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Content-Range", `bytes ${start}-${end}/${film.size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(film.slice(start, end + 1), {status:206, headers});
}

export default {
  async fetch(request, env) {
    if (!["GET","HEAD"].includes(request.method)) {
      return new Response(null,{status:405,headers:{Allow:"GET, HEAD"}});
    }
    const url = new URL(request.url);
    const review = env.TAVERN_REVIEW_EDITION === "1" && env.TAVERN_ONYX_RELEASE === "v2";
    if (url.pathname === "/review-film.mp4") {
      return review ? reviewFilm(request, env.ASSETS) : new Response(null, {status:404});
    }
    if (request.method === "HEAD") {
      const result = await this.fetch(new Request(url,{method:"GET"}),env);
      return new Response(null,{status:result.status,headers:result.headers});
    }
    try {
      const network=onyxNetwork(env.TAVERN_ONYX_RELEASE,env.TAVERN_LATEST_READER === "1");
      if (review && (url.pathname === "/review" || (url.pathname === "/" && !url.search))) {
        return new Response(saleWalkthrough(url.searchParams.get("step")), {headers:{"Content-Type":"text/html; charset=utf-8"}});
      }
      if (review && url.pathname === "/config") {
        const response = await marketRead(url, network);
        return json({...await response.json(), reviewWalkthrough:true});
      }
      if(url.pathname==="/collection-history"){
        if(network.release!=="v2")return json({error:"Receipt history requires v2."},404);
        if(!env.TAVERN_HISTORY_START_HEIGHT)return json({error:"Awaiting the confirmed Onyx v2 deployment block."},503);
        historyStart(env.TAVERN_HISTORY_START_HEIGHT);
        const binding=env.RECEIPT_ARCHIVE;
        const id=binding.idFromName(network.chain+"/"+network.realms.book);
        return await binding.get(id).fetch(request);
      }
      if (url.pathname === "/activity") {
        const book=network.realms.book;
        if (!histories.has(book)) histories.set(book,createHistory(network));
        return json(await histories.get(book)());
      }
      const data = await marketRead(url,network);
      if (data) return data;
    } catch {
      return json({error:"Onyx could not verify this request. Refresh to try again."},503);
    }
    if(["/collections","/applications.html","/collections/history","/review-history.html"].includes(url.pathname)){
      if(env.TAVERN_ONYX_RELEASE!=="v2")return json({error:"Collection review requires v2."},404);
      url.pathname=url.pathname.includes("history")?"/review-history.html":"/applications.html";
    }
    let path = aliases.get(url.pathname) ?? url.pathname;
    if (url.pathname === "/") {
      path = url.searchParams.has("collection") || url.searchParams.has("id") ? "/index.html" : "/market.html";
    }
    url.pathname = path;
    url.search = "";
    return env.ASSETS.fetch(url.href);
  }
};
