import {candidateHistory,historyStart} from "../candidate-history.mjs";
import {onyxNetwork} from "../releases/onyx-network.mjs";

export class ReceiptArchive {
  constructor(state,env){
    this.storage=state.storage;
    const sql=this.storage.sql;
    const db={
      exec:statement=>sql.exec(statement),
      prepare:statement=>({
        run:(...values)=>sql.exec(statement,...values),
        get:(...values)=>sql.exec(statement,...values).toArray()[0],
        all:(...values)=>sql.exec(statement,...values).toArray()
      })
    };
    const config=onyxNetwork(env.TAVERN_ONYX_RELEASE,env.TAVERN_LATEST_READER === "1");
    this.archive=candidateHistory(config,historyStart(env.TAVERN_HISTORY_START_HEIGHT),db,
      work=>this.storage.transactionSync(work));
  }
  async fetch(request){
    if(await this.storage.getAlarm()===null)await this.storage.setAlarm(Date.now()+2000);
    return this.archive.response(new URL(request.url).searchParams);
  }
  async alarm(){
    let delay=30000;
    try{
      const head=await this.archive.sync();
      if(head && head.height<head.tip)delay=1000;
    }finally{
      await this.storage.setAlarm(Date.now()+delay);
    }
  }
}
