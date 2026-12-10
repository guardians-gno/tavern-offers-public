// Confirmed partner review calls, retained independently of the disposable Gno node.
import {DatabaseSync} from "node:sqlite";
import {mkdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {localActivityReader} from "./local-history.mjs";
import {partnerTradeReceipts} from "./partner-trade-receipts.mjs";
import {query} from "./rpc.mjs";
import {reviewSteps} from "./review-history.mjs";

const defaultFile=resolve(import.meta.dirname,".tavern-data/partner-reviews.sqlite");
import {reviewStorage} from "./review-storage.mjs";
export function openReviewArchive(config,filename=process.env.TAVERN_REVIEW_HISTORY_DB || defaultFile){
  if(config.chain!=="tavern-partners-local")throw Error("Expected the local partner chain.");
  mkdirSync(dirname(filename),{recursive:true});
  const db=new DatabaseSync(filename);
  db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL");
  const store=reviewStorage(db,config.chain);
  let escrow;
  const load=localActivityReader(config,(realms,block,events,calls)=>[
    ...reviewSteps(realms,block,events,calls),...partnerTradeReceipts(realms,block,events,calls,escrow)
  ]);
  let current, pending;
  async function index(){
    if(!escrow){
      const address=await query(config.rpc,"vm/qeval",config.realms.book+".Address()");
      escrow=address.match(/"(g1[a-z0-9]{38})"/)?.[1];
      if(!escrow)throw Error("Local order book address unavailable.");
    }
    const snapshot=await load();
    const count=current?.session===snapshot.session?current.count:0;
    if(!current || current.session!==snapshot.session || count!==snapshot.rows.length){
      db.exec("BEGIN IMMEDIATE");
      try{
        store.session(snapshot.session,snapshot.started);
        for(let i=snapshot.rows.length-count-1;i>=0;i--){
          store.record(snapshot.session,snapshot.rows[i]);
        }
        db.exec("COMMIT");
      }catch(error){db.exec("ROLLBACK");throw error;}
    }
    current={session:snapshot.session,started:snapshot.started,count:snapshot.rows.length};
    return current;
  }
  function sync(){
    pending??=index().finally(()=>{pending=null;});
    return pending;
  }
  async function flush(){
    if(pending)await pending;
    return sync();
  }
  async function read(params){return store.read(params,await sync());}
  return {read,sync,flush,close:()=>db.close()};
}
