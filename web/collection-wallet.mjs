const bytes = value => new TextEncoder().encode(value).length;

export async function connectReviewWallet(adena, chain) {
  if (!adena) throw Error("Open Tavern in a browser with Adena installed.");
  const connection = await adena.AddEstablish("Tavern Offers", chain);
  if ((connection?.status === "failure" || connection?.code === 4001) && connection.type !== "ALREADY_CONNECTED") {
    throw Error(connection.message || connection.type || "Adena connection declined.");
  }
  return accountFor(adena, chain);
}

export async function accountFor(adena,chain) {
  if(!adena)throw Error("Open Tavern in a browser with Adena installed.");
  const result=await adena.GetAccount();
  const data=result?.data??result, account=data?.account??data, network=data?.network??account?.network;
  if((network?.chainId??network?.chain_id??data?.chainId??data?.chain_id)!==chain ||
    !/^g1[a-z0-9]{38}$/.test(account?.address??""))throw Error("Switch Adena to "+chain+" and reconnect.");
  return account.address;
}

export async function requestReview({adena,config,wallet,action,fields,read}) {
  if(!wallet || !config.reviewWallet)throw Error("Connect your Adena account first.");
  const path=fields.path.trim(),sample=fields.sample?.trim(),team=fields.team?.trim(),revision=fields.revision;
  if(path.length>160 || !/^gno\.land\/r\/[a-z0-9_]+(?:\/[a-z0-9_]+)*$/.test(path))throw Error("Enter a valid Gno realm path.");
  const applicant=action==="apply" || action==="resubmit";
  if(applicant && (!team || bytes(team)>64 || /[|\r\n\t]/.test(team) || !/^(0|[1-9]\d{0,8})$/.test(sample??"")))
    throw Error("Enter a team name of up to 64 bytes and a numeric sample token ID.");
  const state=await read(path,applicant?sample:null);
  if(state.book!==config.realms.book || state.chain!==config.chain)throw Error("The release changed. Reload the page.");
  const row=state.rows.find(r=>r.path===path);
  if(action!=="apply" && (!row || revision!==row.revision))throw Error("The revision changed. Reopen the application.");
  if(action==="apply" && row)throw Error("This collection already has an application.");
  if(action==="resubmit" && (row.status!=="Rejected" || row.applicant!==wallet))throw Error("Only the original applicant can revise a rejected application.");
  if(!applicant && (row.status!=="Pending review" || wallet!==config.reviewWallet))throw Error("A pending application and the reviewer wallet are required.");
  if(action==="approve" && (!state.known || state.owner!==row.applicant))throw Error("Approval requires a verified adapter and current sample ownership.");
  if(applicant && state.known && state.owner!==wallet)throw Error("Connect the wallet that owns the sample token.");
  const note=(fields.reason??fields.response??"").trim();
  if((action==="resubmit" || action==="reject") && (!note || bytes(note)>384))throw Error("Enter a note of 1 to 384 bytes.");
  const choices={
    apply:["ApplyCollection",[team,path,sample]],
    resubmit:["ResubmitCollection",[path,revision,team,sample,note]],
    approve:["ApproveRevision",[path,revision]],
    reject:["RejectCollection",[path,revision,note]]
  };
  if(!Object.hasOwn(choices,action))throw Error("Unknown review action.");
  const [func,args]=choices[action];
  if(await accountFor(adena,config.chain)!==wallet)throw Error("The wallet changed. Reconnect and review again.");
  const result=await adena.DoContract({messages:[{type:"/vm.m_call",value:{caller:wallet,pkg_path:state.book,func,args,send:"",max_deposit:"1000000ugnot"}}],
    memo:"Tavern collection review · "+func});
  if(result?.status==="failure" || result?.code===4001)throw Error(result.type||"Wallet request declined.");
  const hash=result?.data?.hash;
  if(!/^[a-f0-9]{64}$/i.test(hash??""))throw Error("No transaction hash returned. Check Adena activity before retrying.");
  return {hash};
}
