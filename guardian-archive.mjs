// Node-only local history. This database is independent of gnodev's temporary home.
import {DatabaseSync} from "node:sqlite";
import {mkdirSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {createHistory} from "./activity.mjs";
import {walletPerformance} from "./wallet-performance.mjs";
import {walletHoldings} from "./wallet-holdings.mjs";
import {guardianListingAction} from "./web/trade.mjs";

export const defaultArchive=resolve(import.meta.dirname,".tavern-data","guardians.sqlite");
export function openGuardianArchive(config,filename=process.env.TAVERN_HISTORY_DB || defaultArchive){
  if(config.chain!=="tavern-guardians-local")throw Error("A local Guardians chain is required.");
  mkdirSync(dirname(filename),{recursive:true});
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,started TEXT NOT NULL,height INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(session TEXT NOT NULL,height INTEGER NOT NULL,ordinal INTEGER NOT NULL,
      hash TEXT NOT NULL,payload TEXT NOT NULL, PRIMARY KEY(session,height,ordinal));
    CREATE INDEX IF NOT EXISTS transaction_hash ON events(hash,session);`);
  const last=db.prepare("SELECT height FROM sessions WHERE id=?");
  const saveSession=db.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET height=excluded.height");
  const insert=db.prepare("INSERT INTO events VALUES(?,?,?,?,?)");
  const list=db.prepare("SELECT id,started,height FROM sessions ORDER BY started DESC,id");
  const rows=db.prepare("SELECT payload FROM events WHERE session=? ORDER BY height DESC,ordinal ASC");
  const receiptRows=db.prepare("SELECT ordinal,payload FROM events WHERE session=? AND hash=? ORDER BY ordinal");
  const listingFilter="json_extract(payload,'$.collection')='guardians' AND json_extract(payload,'$.type') IN ('Listing','Withdrawal','Transfer','Sale')";
  const token="json_extract(payload,'$.id')";
  db.exec(`CREATE INDEX IF NOT EXISTS listing_predecessor ON events(session,${token},height DESC,ordinal ASC) WHERE ${listingFilter}`);
  const preceding=db.prepare(`SELECT payload FROM events WHERE session=? AND ${token}=? AND ${listingFilter}
    AND height<=? AND (height<? OR ordinal>?) ORDER BY height DESC,ordinal ASC LIMIT 1`);
  const findTx=db.prepare("SELECT DISTINCT session FROM events WHERE hash=?");
  const saleFilter="json_extract(payload,'$.type')='Sale' AND json_extract(payload,'$.collection')='guardians'";
  const buyer="json_extract(payload,'$.buyer')",seller="json_extract(payload,'$.seller')";
  const incoming="json_extract(payload,'$.collection')='guardians' AND json_extract(payload,'$.type') IN ('Mint','Transfer')";
  const recipient="json_extract(payload,'$.to')";
  db.exec(`CREATE INDEX IF NOT EXISTS guardians_sale_buyer ON events(${buyer}) WHERE ${saleFilter};
    CREATE INDEX IF NOT EXISTS guardians_sale_seller ON events(${seller}) WHERE ${saleFilter};
    CREATE INDEX IF NOT EXISTS guardians_incoming ON events(${recipient}) WHERE ${incoming};`);
  const walletEvents=db.prepare(`SELECT rowid,session,payload FROM events
    WHERE (${saleFilter} AND (${buyer}=$wallet OR ${seller}=$wallet)) OR (${incoming} AND ${recipient}=$wallet)
    ORDER BY session,height,ordinal DESC`);
  const tradeTime="julianday(json_extract(payload,'$.time'))";
  const listingOnly="json_extract(payload,'$.collection')='guardians' AND json_extract(payload,'$.type') IN ('Listing','Withdrawal')";
  db.exec(`CREATE INDEX IF NOT EXISTS wallet_listing_history ON events(session,${seller},height DESC,ordinal ASC) WHERE ${listingOnly}`);
  const listingPage=db.prepare(`SELECT height,ordinal,payload FROM events WHERE session=$session AND ${seller}=$wallet AND ${listingOnly}
    AND height<=$height AND (height<$height OR ordinal>$ordinal) ORDER BY height DESC,ordinal ASC LIMIT 26`);
  function listingAt(session,event,ordinal){
    const prior=preceding.get(session,event.id,event.height,event.height,ordinal);
    return guardianListingAction(event,prior?JSON.parse(prior.payload):null);
  }
  const tradePages=new Map();
  for(const [side,party] of Object.entries({bought:buyer+"=$wallet",sold:seller+"=$wallet",all:`(${buyer}=$wallet OR ${seller}=$wallet)`})) {
    tradePages.set(side,db.prepare(`SELECT rowid,session,payload FROM events WHERE ${saleFilter} AND ${party}
      AND ($before IS NULL OR (${tradeTime},height,rowid) <
        (SELECT ${tradeTime},height,rowid FROM events WHERE rowid=$before))
      ORDER BY ${tradeTime} DESC,height DESC,rowid DESC LIMIT 26`));
  }
  const load=createHistory(config);
  let pending;
  async function update(){
    const data=await load();
    if(!/^[0-9a-f]{64}$/.test(data.session) || !Number.isFinite(Date.parse(data.started)))throw Error("Invalid genesis.");
    db.exec("BEGIN IMMEDIATE");
    try{
      const prev=last.get(data.session)?.height ?? 0;
      if(data.height>prev){
        saveSession.run(data.session,data.started,data.height);
        let height=0,ordinal=0;
        for(const row of data.rows){
          if(row.height<=prev)break;
          if(row.height!==height){height=row.height;ordinal=0;}
          insert.run(data.session,height,ordinal++,row.hash,JSON.stringify(row));
        }
      }
      db.exec("COMMIT");
    }catch(error){db.exec("ROLLBACK");throw error;}
    return data;
  }
  function sync(){
    if(!pending)pending=update().finally(()=>{pending=null;});
    return pending;
  }
  async function read(params=new URLSearchParams()){
    if(params.has("wallet")){
      const wallet=params.get("wallet"),side=params.get("side")??"all",before=params.get("before");
      if(!/^g1[0-9a-z]{38}$/.test(wallet) || params.has("hash"))return null;
      if(params.get("view")==="listings"){
        const requested=params.get("session");
        if(params.has("side") || (requested!==null && !/^[0-9a-f]{64}$/.test(requested)))return null;
        if(before!==null && !/^[1-9]\d*:\d+$/.test(before))return null;
        const [height,ordinal]=before?before.split(":").map(Number):[Number.MAX_SAFE_INTEGER,-1];
        if(!Number.isSafeInteger(height) || !Number.isSafeInteger(ordinal))return null;
        const live=await sync(),session=requested??live.session;
        if(!last.get(session))return null;
        const records=listingPage.all({wallet,session,height,ordinal});
        const more=records.length===26;
        if(more)records.pop();
        const tail=records.at(-1);
        return {chain:config.chain,view:"listings",wallet,session,currentSession:live.session,sessions:list.all(),
          next:more?tail.height+":"+tail.ordinal:null,
          rows:records.map(r=>listingAt(session,JSON.parse(r.payload),r.ordinal))};
      }
      if(!tradePages.has(side) || params.has("session") ||
        (before!==null && (!/^[1-9]\d*$/.test(before) || !Number.isSafeInteger(Number(before)))))return null;
      if(params.get("view")==="holdings")return walletHoldings(config,wallet,sync);
      const live=await sync();
      db.exec("BEGIN");
      try{
        const page=tradePages.get(side).all({wallet,before:before===null?null:Number(before)});
        const more=page.length===26;
        if(more)page.pop();
        const visible=new Map(page.map(record=>[record.rowid,{...JSON.parse(record.payload),session:record.session}]));
        const summary=walletPerformance(wallet,walletEvents.iterate({wallet}),visible);
        db.exec("COMMIT");
        return {chain:config.chain,currentSession:live.session,wallet,side,summary,
          next:more?String(page.at(-1).rowid):null,rows:[...visible.values()]};
      }catch(error){db.exec("ROLLBACK");throw error;}
    }
    const live=await sync();
    const requested=params.get("session"),hash=params.get("hash");
    if([requested,hash].some(s=>s!==null && !/^[0-9a-f]{64}$/.test(s)))return null;
    let session=requested ?? live.session;
    if(hash && !requested){
      const matches=findTx.all(hash);
      if(matches.length!==1)return null;
      session=matches[0].session;
    }
    const info=last.get(session);
    if(!info)return null;
    if(hash){
      const records=receiptRows.all(session,hash);
      const events=records.map(x=>JSON.parse(x.payload));
      if(!events.length)return null;
      const listings=[];
      for(const [i,event] of events.entries()){
        if(event.collection!=="guardians" || !["Listing","Withdrawal"].includes(event.type))continue;
        listings.push(listingAt(session,event,records[i].ordinal));
      }
      return {chain:config.chain,session,archived:session!==live.session,hash,height:events[0].height,status:"confirmed",events,listings,
        sales:events.filter(e=>e.type==="Sale").map(e=>({collection:e.collection,token:e.id,gross:e.amount,royalty:e.royalty,buyer:e.buyer,seller:e.seller,...(e.venue?{venue:e.venue}:{})}))};
    }
    const current=session===live.session;
    return {chain:config.chain,session,currentSession:live.session,sessions:list.all(),height:info.height,
      scope:current?"Current local chain":"Archived local chain",
      rows:current?live.rows:rows.all(session).map(x=>JSON.parse(x.payload))};
  }
  async function flush(){
    // A reader already in flight may have captured the tip before a signature.
    if(pending)await pending;
    return sync();
  }
  return {sync,flush,read,close:()=>db.close()};
}
