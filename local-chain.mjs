// Disposable keys for one isolated gnodev instance. Never accept a remote RPC here.
import {spawn,spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync,existsSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {createHash,randomBytes} from "node:crypto";
import {rpc,query} from "./rpc.mjs";
import {guardiansNetwork} from "./mainnet-guardians.mjs";
import {localRealms} from "./web/trade.mjs";
import guardianFixtures from "./assets/guardians-local.json" with {type:"json"};
import {candidateRealms,demoWallets} from "./scripts/candidate-network.mjs";
const here=import.meta.dirname;
const admin="g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
export async function localChain(port=27657, guardiansLocal=false, storeLocal=false, candidateDir=null, partners=false) {
  if(partners && (guardiansLocal || storeLocal || candidateDir))throw Error("Partner checkout requires a separate disposable chain.");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error("Invalid local chain port.");
  const localRPC="http://127.0.0.1:"+port;
  // Fail if a prior node is listening, including one with the same development chain ID.
  if(await fetch(localRPC+"/status",{signal:AbortSignal.timeout(500)}).then(()=>true,()=>false)) throw Error("Local chain port "+port+" already in use.");
  const home=mkdtempSync(join(tmpdir(),"tavern-wallets-"));
  process.once("exit",()=>rmSync(home,{recursive:true,force:true}));
  const signer=resolve(here,candidateDir?".tools/onyx":".tools","bin/gnokey");
  if(!existsSync(signer)) throw Error("Run npm run setup:gno before using the disposable chain.");
  const password=randomBytes(24).toString("hex"), accounts={};
  function key(args,input) {
    const result=spawnSync(signer,[args[0],"-home",home,...args.slice(1)],{input,encoding:"utf8",timeout:120000});
    if (result.error) throw Error("Local signer "+args[0]+" failed: "+result.error.message);
    if (result.status !== 0) {
      if (args[0] === "broadcast") {
        const detail = [result.stderr, result.stdout].filter(Boolean).join("\n");
        const reason = detail.match(/panic:\s*([^\r\n]+)/i)?.[1] ?? detail.slice(-850);
        throw Error("Local transaction rejected: "+reason);
      }
      throw Error("Local key command failed: "+(result.stderr||result.error||"").toString().slice(-850));
    }
    return result.stdout;
  }
  for(const role of (partners?["buyer","seller","operator"]:storeLocal?["buyer","seller","merchant"]:["buyer","seller"])) {
    const out=key(["add","-nobackup","-insecure-password-stdin",role],password+"\n"+password+"\n");
    const addr=out.match(/\bg1[a-z0-9]{38}\b/)?.[0];
    if(!addr) throw Error("Cannot read disposable wallet address.");
    accounts[role]=addr;
  }
  const call=(caller,pkg_path,func,args)=>({"@type":"/vm.m_call",caller,pkg_path,func,args,send:"",max_deposit:"3000000ugnot"});
  const fee={gas_wanted:"150000000",gas_fee:"150000ugnot"};
  const chainId=partners?"tavern-partners-local":candidateDir?"tavern-v2-local":guardiansLocal?"tavern-guardians-local":"tavern-dev";
  const realms=candidateDir?candidateRealms:guardiansLocal?{book:localRealms.book,guardians:guardiansNetwork.realms.guardians}:partners?{...localRealms,foo721:"gno.land/r/demo/foo721",eventix:"gno.land/r/jjoptimist/eventix"}:localRealms;
  if(storeLocal && !guardiansLocal)throw Error("Store rehearsals require the original collection.");
  if(storeLocal)realms.store=realms.guardians+"_store_v1";
  const guardianAdmin=realms.guardians.split("/")[2];
  const localMint=(func,args)=>call(guardianAdmin,realms.guardians,func,args);
  // Public fixture seed reproduces the published token-to-artwork permutation.
  const fixtureSeed="tavern-local-fixture-5329880";
  const sha256=value=>createHash("sha256").update(value).digest("hex");
  const localCollectionID=realms.guardians+".GUARDIANS.0000000";
  const quantity=String(guardianFixtures.length);
  const emptyStamps=candidateDir && process.env.TAVERN_EMPTY_STAMPS==="1";
  const seeds=emptyStamps?[]:candidateDir?[call(accounts.seller,realms.stamps,"Claim",[])]:guardiansLocal?[
    localMint("ConfigureReveal",[sha256("Tavern local fixtures"),sha256([chainId,localCollectionID,"REVEAL",fixtureSeed].join("|")),new URL(".",guardianFixtures[0].tokenURI).href,"4102444800"]),
    localMint("ConfigureSale",["1","2","2","3","0","1","1","1",guardianAdmin]),
    {...localMint("AdminMint",[accounts.merchant ?? accounts.seller,quantity]),max_deposit:"12000000ugnot"},
    localMint("Reveal",[fixtureSeed]),
    {"@type":"/vm.m_run",caller:guardianAdmin,send:"",max_deposit:"3000000ugnot",
      package:{name:"main",path:"",files:[{name:"reveal.gno",body:
        'package main\nimport guardians "'+realms.guardians+'"\nfunc main() { guardians.ApplyRevealBatch(1, '+quantity+') }\n'}]}}
  ]:[
    call(admin,realms.guardians,"AdminMint",[accounts.seller,"2"]),
    call(accounts.seller,realms.stamps,"Claim",[]),
    call(accounts.seller,realms.stamps,"Claim",[])
  ];
  // Fixture only: transfer an existing upstream token from its genesis holder.
  const fooAdmin="g1skl80cuz8zq3lul9pgz5pc35l2pfzgxgfpsqkx";
  if(partners)seeds.push(call(fooAdmin,realms.foo721,"TransferFrom",[fooAdmin,accounts.seller,"1"]));
  if(partners){
    seeds.push({"@type":"/vm.m_run",caller:accounts.seller,send:"",max_deposit:"3000000ugnot",
      package:{name:"main",path:"",files:[{name:"event.gno",body:
        'package main\nimport "gno.land/r/jjoptimist/eventix"\nfunc main(cur realm) { eventix.CreateEvent(cross(cur),"Local Tavern event","Ticket rehearsal","2030-01-01T00:00:00Z","ugnot",10,0) }\n'}]}},
      call(accounts.seller,realms.eventix,"BuyTicket",["1"]));
  }
  if(storeLocal)seeds.push(call(accounts.merchant,realms.store,"SetPaused",["false"]));
  const txFile=join(home,"genesis.jsonl");
  writeFileSync(txFile,seeds.map(msg=>JSON.stringify({tx:{msg:[msg],fee,signatures:[{}],memo:"Local seed"}})).join("\n")+"\n");
  const fundedAccounts=Object.values(accounts);
  if(candidateDir)fundedAccounts.push(demoWallets.sampleOwner,demoWallets.reviewer);
  if(partners)fundedAccounts.push(fooAdmin);
  if(guardiansLocal)fundedAccounts.push(guardianAdmin);
  const extensionAccounts=process.env.TAVERN_ADENA_ACCOUNTS;
  if(extensionAccounts!==undefined){
    const addresses=extensionAccounts.split(",").map(address=>address.trim());
    if(!emptyStamps || addresses.length!==2 || new Set(addresses).size!==2 ||
       !addresses.every(address=>/^g1[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(address)))
      throw Error("Provide two distinct Adena public addresses for an empty local candidate.");
    fundedAccounts.push(...addresses);
  }
  const child=spawn(resolve(here,"workspace.sh"),["node","-empty-blocks","-paths",Object.values(realms).join(","),...(seeds.length?["-txs-file",txFile]:[]),...[...new Set(fundedAccounts)].flatMap(a=>["-add-account",a+"=10000000000ugnot"])],{stdio:["ignore","pipe","pipe"],env:{...process.env,TAVERN_REVIEWER:accounts.operator??"",TAVERN_PARTNER_LOCAL:partners?"1":"0",TAVERN_STORE_MERCHANT:accounts.merchant??"",TAVERN_NODE_PORT:String(port),TAVERN_CANDIDATE_DIR:candidateDir??"",TAVERN_PILOT_GUARDIANS:realms.guardians,TAVERN_GUARDIANS_LOCAL:guardiansLocal?"1":"0"}});
  let log="";
  for(const pipe of [child.stdout,child.stderr]) pipe.on("data",d=>{log=(log+d).slice(-4500); if(process.env.TAVERN_DEBUG) process.stderr.write(String(d).replace(/mnemonic[^\n]*/gi,"[omitted]"))});
  const close=()=>child.kill();
  process.once("exit",close);
  const startupDeadline=Date.now()+120_000;
  let lastReadError="";
  for(;;){
    try {const status=await rpc(localRPC,"/status"); if(status.node_info.network===chainId && Number(status.sync_info.latest_block_height)>0){
        if(emptyStamps)await query(localRPC,"vm/qeval",realms.book+".Address()");
        else await query(localRPC,"vm/qeval",realms.book+'.Snapshot("'+(candidateDir?"stamps":"guardians")+'","1")');
        break;
      }}catch(e){lastReadError=e.message;}
    if(child.exitCode!==null || child.signalCode || Date.now()>=startupDeadline){
      close();
      throw Error("Local chain startup failed. "+lastReadError+"\n"+log.replace(/mnemonic[^\n]*/gi,"[omitted]"));
    }
    await new Promise(r=>setTimeout(r,150));
  }
  if(guardiansLocal) {
    try {
      for(const nft of guardianFixtures){
        const uri=await query(localRPC,"vm/qeval",realms.guardians+'.TokenURI("'+nft.id+'")');
        if(uri !== "("+JSON.stringify(nft.tokenURI)+" string)") throw Error("Local artwork mismatch for Guardians #"+nft.id);
      }
    } catch(error){ close(); throw error; }
  }
  async function sign(role,messages) {
    if(!Object.hasOwn(accounts,role)) throw Error("Unknown local wallet.");
    if((await rpc(localRPC,"/status")).node_info.network!==chainId || child.exitCode!==null) throw Error("Local node changed.");
    const address=accounts[role],account=JSON.parse(await query(localRPC,"auth/accounts/"+address)).BaseAccount;
    if(account.address!==address) throw Error("Account mismatch.");
    const path=join(home,role+".json");
    writeFileSync(path,JSON.stringify({msg:messages.map(({type,value})=>({"@type":type,...value})),fee,signatures:null,memo:"Tavern local demo"}),{mode:0o600});
    key(["sign","-insecure-password-stdin","-chainid",chainId,"-account-number",String(account.account_number),"-account-sequence",String(account.sequence),"-tx-path",path,role],password+"\n");
    const result=key(["broadcast","-remote",localRPC,path]);
    const encoded=result.match(/^TX HASH:[ \t]*(\S+)/m)?.[1];
    const hash=encoded && Buffer.from(encoded,"base64").toString("hex");
    if(!hash || hash.length!==64) throw Error("Check local transaction result. "+result.slice(-450));
    return hash;
  }
  return {accounts,sign,close,rpc:localRPC,realms,chain:chainId};
}
