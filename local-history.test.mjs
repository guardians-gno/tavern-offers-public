import assert from "node:assert/strict";
import test from "node:test";
import {localActivityReader} from "./local-history.mjs";
import {activityRows} from "./activity.mjs";

test("local history survives idle blocks, cold reads and RPC retries without duplicating sales",async()=>{
  const config={rpc:"loopback",chain:"local",realms:{book:"book",guardians:"nft"}};
  let genesis="first",tip=100000,fail=false,headers=0;
  const blocks=new Map([[5,["2"]],[77,["6","failed"]]]);
  async function rpc(url,path,args){
    const height=args?.height??args?.maxHeight;
    const ids=blocks.get(height)??[];
    const total=[...blocks].filter(([h])=>h<=height).reduce((n,[,txs])=>n+txs.length,0);
    const header={height:String(height),chain_id:"local",total_txs:String(total),time:"2026-11-27T00:00:00Z"};
    if(path==="/status")return {node_info:{network:"local"},sync_info:{latest_block_height:tip}};
    if(path==="/blockchain"){headers++;return {block_metas:[{block_id:{hash:genesis+height},header}]};}
    if(path==="/block")return {block:{header,data:{txs:ids.map(id=>Buffer.from([32,Number(id)||0]).toString("base64"))}}};
    if(path==="/block_results"){
      if(fail)throw Error("RPC unavailable");
      return {results:{deliver_tx:ids.map(id=>({ResponseBase:{Error:id==="failed"?"failed":null,
        Events:[{type:"Sale",pkg_path:"book",attrs:Object.entries({collection:"guardians",token:id,gross:"10000"}).map(([key,value])=>({key,value}))}]}}))}};
    }
    throw Error(path);
  }
  const start=()=>localActivityReader(config,activityRows,rpc);
  const load=start();
  assert.deepEqual((await load()).rows.map(r=>r.id),["6","2"]);
  assert.ok(headers<45);
  tip+=200000;headers=0;
  assert.equal((await load()).rows.length,2);
  assert.equal(headers,2);
  assert.deepEqual((await start()()).rows,(await load()).rows);
  blocks.set(++tip,["3"]);fail=true;
  await assert.rejects(load,/RPC unavailable/);
  fail=false;
  assert.deepEqual((await load()).rows.map(r=>r.id),["3","6","2"]);
  genesis="new";blocks.clear();tip=10;
  assert.deepEqual((await load()).rows,[]);
});
