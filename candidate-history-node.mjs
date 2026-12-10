import {DatabaseSync} from "node:sqlite";
import {dirname,resolve} from "node:path";
import {mkdirSync} from "node:fs";
import {candidateHistory} from "./candidate-history.mjs";

export function nodeReceiptArchive(config,start,filename){
  const file=filename??resolve(import.meta.dirname,".tavern-data",config.chain+"-"+(config.session??"v2")+"-receipts.sqlite");
  mkdirSync(dirname(file),{recursive:true});
  const db=new DatabaseSync(file);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL");
  try{
    const archive=candidateHistory(config,start,db,work=>{
      db.exec("BEGIN IMMEDIATE");
      try{work();db.exec("COMMIT");}catch(error){db.exec("ROLLBACK");throw error;}
    });
    let timer,running,closed=false;
    async function advance(){
      let delay=30000;
      try{
        const head=await archive.sync();
        if(head && head.height<head.tip)delay=1000;
      }catch(error){console.error("Receipt index deferred:",error.message);}
      if(!closed)schedule(delay);
    }
    function schedule(delay){timer=setTimeout(()=>{running=advance();},delay).unref();}
    schedule(0);
    return {response:archive.response,async close(){closed=true;clearTimeout(timer);await running;db.close();}};
  }catch(error){db.close();throw error;}
}
