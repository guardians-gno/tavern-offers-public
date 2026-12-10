import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {query,rpc} from "../rpc.mjs";
import {guardiansNetwork as net} from "../mainnet-guardians.mjs";

const directory=new URL("../releases/guardians-mainnet/",import.meta.url);
const realm=net.realms.guardians;
const status=await rpc(net.rpc,"/status");
assert.equal(status.node_info.network,net.chain);
const names=await readdir(directory);
const live=(await query(net.rpc,"vm/qfile",realm)).trim().split("\n");
assert.deepEqual(names.sort(),live.sort());
for(const name of names){
  const expected=await readFile(new URL(name,directory),"utf8");
  const source=await query(net.rpc,"vm/qfile",realm+"/"+name);
  if(name==="gnomod.toml") {
    assert.equal(source.split(/^\s*\[addpkg\]\s*$/m)[0].trim().replaceAll("'","\""),expected.trim());
  } else assert.equal(source,expected,"Source mismatch at "+name);
}
console.log(net.chain,"block",status.sync_info.latest_block_height,": verified",names.length,"package files for",realm);
