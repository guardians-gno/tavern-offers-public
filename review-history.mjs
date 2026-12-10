// Build read-only review receipts from successful calls to this partner order book.

const eventsByCall=new Map([
  ["ApplyCollection","CollectionApplied"], ["RejectCollection","CollectionRejected"],
  ["ResubmitCollection","CollectionResubmitted"], ["ApproveRevision","CollectionApproved"],
  ["ApproveCollection","CollectionApproved"]
]);

const reviewEvents=new Set(eventsByCall.values());

export function reviewSteps(realms,block,events,calls){
  const receipts=[];
  const emitted=events.filter(event=>event.pkg_path===realms.book && reviewEvents.has(event.type));
  const signed=calls.filter(call=>call.pkg_path===realms.book && eventsByCall.has(call.func));
  if(signed.length!==emitted.length)throw Error("Review events do not match signed calls.");
  for(const [index,call] of signed.entries()){
    const event=emitted[index];
    const attrs=Object.fromEntries(event.attrs.map(({key,value})=>[key,value]));
    const [first,second,third,fourth,fifth]=call.args;
    const applying=call.func==="ApplyCollection", revising=call.func==="ResubmitCollection", rejecting=call.func==="RejectCollection";
    const path=applying?second:first;
    const revision=applying || call.func==="ApproveCollection"?"1":revising?String(BigInt(second)+1n):second;
    const actor=applying || revising?attrs.applicant:attrs.operator;
    if(event.type!==eventsByCall.get(call.func) || attrs.path!==path || call.caller!==actor || call.send ||
      (!applying && (attrs.revision??"1")!==revision) || (revising && attrs.response!==fifth) ||
      (rejecting && attrs.reason!==third))throw Error("Inconsistent review receipt.");
    const stage=applying?"Submitted":revising?"Resubmitted":rejecting?"Rejected":"Approved";
    const step={path,revision,stage,actor,method:call.func,contract:realms.book,hash:block.hash,height:block.height,time:block.time};
    if(call.messageIndex!==undefined)step.messageIndex=call.messageIndex;
    if(applying || revising){
      step.team=applying?first:third;
      step.sample=applying?third:fourth;
    }
    if(revising)step.note=attrs.response;
    if(rejecting)step.note=attrs.reason;
    if(stage==="Approved")step.sample=attrs.sample;
    receipts.push(step);
  }
  return receipts;
}
