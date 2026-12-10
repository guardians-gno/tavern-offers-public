import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {query, rpc} from "../rpc.mjs";
import {onyx} from "../releases/onyx-v1/network.mjs";

const release = new URL("../releases/onyx-v1/", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("manifest.json",release),"utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const status = await rpc(onyx.rpc,"/status");
assert.equal(status.node_info.network, onyx.chain);
assert.equal(status.sync_info.catching_up,false);
assert.deepEqual(manifest.realms,onyx.realms);

for (const realm of Object.values(onyx.realms)) {
  const meta = JSON.parse(await query(onyx.rpc,"vm/qpkgmeta_json",realm));
  assert.equal(meta.status,"live",realm);
  const page = new URL("https://gpas.latest.testnets.gno.land/");
  page.searchParams.set("path",realm);
  const response = await fetch(page,{signal:AbortSignal.timeout(15000)});
  assert.ok(response.ok,"GPAS unavailable");
  const rows = (await response.text()).match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) ?? [];
  assert.ok(rows.some(row => row.includes(">"+realm+"</a>") && /<td>\s*passed\s*<\/td>/i.test(row)), "GPAS pass pending for "+realm);
  const paths = Object.keys(manifest.files).filter(file => file.startsWith(realm+"/")).sort();
  const liveFiles = (await query(onyx.rpc,"vm/qfile",realm)).trim().split("\n").sort();
  assert.deepEqual(liveFiles,paths.map(path=>path.slice(realm.length+1)));
  for (const path of paths) {
    const bytes = await readFile(new URL(path,release));
    assert.equal(sha(bytes),manifest.files[path], "Local release mismatch at "+path);
    const deployed = await query(onyx.rpc,"vm/qfile",path);
    if (path.endsWith("/gnomod.toml")) {
      const header = deployed.split(/^\s*\[addpkg\]\s*$/m)[0];
      assert.ok(header.includes('"'+realm+'"') && /^gno\s*=\s*"0\.9"\s*$/m.test(header), "Wrong module metadata");
    } else assert.equal(sha(deployed),sha(bytes), "Onyx source mismatch at "+path);
  }
  console.log("Live source and GPAS verified:", realm);
}
console.log("Onyx block",status.sync_info.latest_block_height);
