import {spawn} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
import {resolve} from "node:path";

// One independent checkout per preview. Receipt URLs keep using this loopback port.
export function storePreview(marketOrigin) {
  const port=Number(process.env.TAVERN_STORE_PORT??5304);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error("Invalid store checkout port.");
  const origin="http://127.0.0.1:"+port;
  let child,starting;
  async function ready(){
    try {
      const response=await fetch(origin+"/config",{signal:AbortSignal.timeout(800)});
      const c=await response.json();return c.chain==="tavern-guardians-local" && c.marketOrigin===marketOrigin && !!c.realms.store;
    } catch {return false;}
  }
  async function boot(){
    if(await ready())return;
    const env={...process.env,PORT:String(port),TAVERN_STORE_MARKET:marketOrigin,
      TAVERN_GUARDIANS_RPC_PORT:process.env.TAVERN_STORE_RPC_PORT??"28666"};
    delete env.TAVERN_ONYX_REALMS;delete env.TAVERN_ONYX_RPC;
    child=spawn(process.execPath,[resolve(import.meta.dirname,"scripts/guardians-local.mjs")],{env,stdio:"inherit"});
    for(let n=0;n<180;n++){
      if(child.exitCode!==null || child.signalCode)throw Error("Local store checkout failed to start. Check the Gno toolchain and local ports.");
      if(await ready())return;
      await delay(250);
    }
    throw Error("Local store checkout did not become ready.");
  }
  async function open(id){
    if(!starting)starting=boot().finally(()=>{starting=null;});
    await starting;
    const response=await fetch(origin+"/prepare-store?id="+id,{method:"POST",headers:{Origin:origin}});
    if(!response.ok)throw Error((await response.json()).error);
    return origin+"/?"+new URLSearchParams({collection:"guardians",id});
  }
  return {open,origin,close:()=>child?.kill()};
}
