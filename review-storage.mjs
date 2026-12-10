const pathPattern=/^gno\.land\/r\/[a-z0-9_]+(?:\/[a-z0-9_]+)*$/;

export function reviewStorage(db,chain){
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, started TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS steps(session TEXT NOT NULL,path TEXT NOT NULL,revision TEXT NOT NULL,
      stage TEXT NOT NULL,hash TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(path,session,revision,stage));
    CREATE TABLE IF NOT EXISTS trades(seq INTEGER PRIMARY KEY,session TEXT NOT NULL,path TEXT NOT NULL,
      revision TEXT NOT NULL,hash TEXT NOT NULL,call_index INTEGER NOT NULL,payload TEXT NOT NULL,UNIQUE(session,hash,call_index));
    CREATE INDEX IF NOT EXISTS approval_trades ON trades(session,path,revision,seq);
    CREATE INDEX IF NOT EXISTS rounds ON steps(path,session,length(revision),revision);`);
  const storeSession=db.prepare("INSERT OR IGNORE INTO sessions VALUES(?,?)");
  const storeStep=db.prepare("INSERT OR IGNORE INTO steps VALUES(?,?,?,?,?,?)");
  const approved=db.prepare("SELECT revision FROM steps WHERE session=? AND path=? AND stage='Approved' AND json_extract(payload,'$.sample')=?");
  const storeTrade=db.prepare("INSERT OR IGNORE INTO trades(session,path,revision,hash,call_index,payload) VALUES(?,?,?,?,?,?)");
  function record(session,s,requireApproval=false){
    if(s.callIndex===undefined){
      storeStep.run(session,s.path,s.revision,s.stage,s.hash,JSON.stringify(s));
      return;
    }
    const approval=approved.get(session,s.path,s.sample);
    if(approval)storeTrade.run(session,s.path,approval.revision,s.hash,s.callIndex,JSON.stringify(s));
    else if(requireApproval)throw Error("Missing approval for the traded sample. Check the indexing start block.");
  }
  function tradePage(session,path,revision,after=0){
    const rows=db.prepare("SELECT seq,payload FROM trades WHERE session=? AND path=? AND revision=? AND seq>? ORDER BY seq LIMIT 9")
      .all(session,path,revision,after);
    return {rows:rows.slice(0,8).map(row=>JSON.parse(row.payload)),next:rows.length>8?rows[7].seq:null};
  }
  function read(params,live){
    if(params.get("view")==="archive"){
      const afterPath=params.get("afterPath")??"",afterSession=params.get("afterSession")??"";
      const rows=db.prepare(`SELECT s.path,s.session,t.started FROM steps s JOIN sessions t ON t.id=s.session
        WHERE s.session<>? AND (s.path,s.session)>(?,?) GROUP BY s.path,s.session
        ORDER BY s.path,s.session LIMIT 25`).all(live.session,afterPath,afterSession);
      const page=rows.slice(0,24),last=page.at(-1);
      return {rows:page,next:rows.length>24?{afterPath:last.path,afterSession:last.session}:null};
    }
    const path=params.get("path");
    if(!path || path.length>160 || !pathPattern.test(path))throw Error("Select a collection realm.");
    const session=params.get("session")??live.session;
    const meta=db.prepare("SELECT started FROM sessions WHERE id=?").get(session);
    if(!meta)return null;
    const hasSteps=!!db.prepare("SELECT 1 FROM steps WHERE path=? AND session=? LIMIT 1").get(path,session);
    const archived=session!==live.session;
    if(!hasSteps && (archived || !db.prepare("SELECT 1 FROM steps WHERE path=? LIMIT 1").get(path)))return null;
    const scope={chain,path,session,started:meta.started,currentSession:live.session,archived,hasSteps};
    const revision=params.get("revision");
    if(params.has("trade")){
      const call=params.get("call");
      if(!params.has("session") || !/^(0|[1-9]\d{0,8})$/.test(call))return null;
      const hit=db.prepare("SELECT payload FROM trades WHERE session=? AND path=? AND revision=? AND hash=? AND call_index=?")
        .get(session,path,revision,params.get("trade"),Number(call));
      return hit?{...scope,revision,trade:JSON.parse(hit.payload)}:null;
    }
    if(params.get("view")==="trades"){
      const after=params.get("after")??"0";
      if(!/^(0|[1-9]\d{0,14})$/.test(after))throw Error("Invalid trade cursor.");
      const approval=db.prepare("SELECT 1 FROM steps WHERE session=? AND path=? AND revision=? AND stage='Approved'").get(session,path,revision);
      return approval?{...scope,revision,trades:tradePage(session,path,revision,Number(after))}:null;
    }
    if(params.has("tx")){
      const hit=db.prepare("SELECT payload FROM steps WHERE path=? AND session=? AND revision=? AND stage=? AND hash=?")
        .get(path,session,params.get("revision"),params.get("stage"),params.get("tx"));
      if(!hit)return null;
      const step=JSON.parse(hit.payload);
      if(params.has("call") && params.get("call")!==String(step.messageIndex))return null;
      return {...scope,step,...(step.stage==="Approved"?{trades:tradePage(session,path,revision)}:{})};
    }
    const before=params.get("before");
    if(before!==null && !/^[1-9]\d{0,18}$/.test(before))throw Error("Invalid revision cursor.");
    const revisions=db.prepare(`SELECT DISTINCT length(revision) AS n,revision FROM steps WHERE path=? AND session=?
      AND (length(revision),revision)<(?,?) ORDER BY n DESC,revision DESC LIMIT 9`)
      .all(path,session,before?.length??20,before??"");
    const stepsFor=db.prepare(`SELECT payload FROM steps WHERE path=? AND session=? AND revision=?
      ORDER BY CASE WHEN stage IN ('Submitted','Resubmitted') THEN 0 ELSE 1 END`);
    const rounds=revisions.slice(0,8).map(({revision})=>{
      const steps=stepsFor.all(path,session,revision).map(row=>JSON.parse(row.payload));
      const last=steps.at(-1).stage;
      return {revision,status:["Approved","Rejected"].includes(last)?last:"Pending review",steps,
        ...(last==="Approved"?{trades:tradePage(session,path,revision)}:{})};
    });
    const sessions=db.prepare(`SELECT t.id,t.started FROM sessions t WHERE t.id<>? AND EXISTS
      (SELECT 1 FROM steps s WHERE s.path=? AND s.session=t.id) ORDER BY t.started DESC,t.id DESC LIMIT 24`).all(live.session,path);
    return {...scope,sessions:[{id:live.session,started:live.started},...sessions],rounds,nextBefore:revisions.length>8?rounds.at(-1).revision:null};
  }
  return {read,record,session:(id,started)=>storeSession.run(id,started)};
}
