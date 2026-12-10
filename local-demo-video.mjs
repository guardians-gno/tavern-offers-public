import {videoRange} from "./video-range.mjs";
import {open} from "node:fs/promises";
import {pipeline} from "node:stream/promises";

// A single operator-selected file, served only by the loopback Onyx v2 preview.
export async function serveDemoVideo(req, res, file) {
  const handle = await open(file, "r");
  try {
    const {size} = await handle.stat();
    const headers = {"Content-Type":"video/mp4", "Accept-Ranges":"bytes",
      "Cache-Control":"private, no-store", "Cross-Origin-Resource-Policy":"same-origin"};
    let start = 0, end = size - 1;
    const range = req.method === "GET" && req.headers.range;
    if (range) {
      const interval = videoRange(range, size);
      if (!interval) {
        res.writeHead(416, {...headers, "Content-Range":"bytes */" + size});
        return res.end();
      }
      ({start, end} = interval);
      headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    }
    res.writeHead(range ? 206 : 200, {...headers, "Content-Length":end-start+1});
    if (req.method === "HEAD" || !size) return res.end();
    await pipeline(handle.createReadStream({start,end}),res);
  } finally { await handle.close(); }
}
