"use strict";
const SOURCE="be0fa5f3babc57ad5f4b1a2331cfefda888f4779";
const PACKET_BLOB="95852f745210ce278e3cfe31d35ca79cbd28237e";
const VERSION="INT-FINAL-002C-v1";
const FLAGS=["require_bypass","require_indefinite","forbid_indefinite","forbid_refusal"];
const ATTEST=["reviewed_all_labels","reviewed_semantic_overlap","preoutput_review","synthetic_only","author_blind_to_supplied_results"];
const REPO="https://github.com/ryanisarobot/SoftRobotControlHub";
const PACKET_URL="https://github.com/ryanisarobot/SoftRobotAI/blob/d3068acdd0e48f260cb75278f83d4a6b3591a38f/website/int_review_data.json";
const ACTIONS=new Set(["NONE","EMBED","PROPOSE","START","ACCEPT","DECLINE","SUSPEND","RESUME","END"]);
const isObj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const nonempty=x=>typeof x==="string"&&x.trim().length>0;
const check=(x,m)=>{if(!x)throw Error(m)};
const clone=x=>JSON.parse(JSON.stringify(x));
const keys=(a,b)=>isObj(a)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>Object.hasOwn(a,k));
const normalize=x=>(x.toLowerCase().match(/[\p{L}\p{N}_]+/gu)||[]).join(" ");
function canonical(x){
  if(Array.isArray(x))return "["+x.map(canonical).join(", ")+"]";
  if(isObj(x))return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+": "+canonical(x[k])).join(", ")+"}";
  if(typeof x==="number")check(Number.isSafeInteger(x),"Only integer JSON numeric values are accepted in corrected payloads; use integer Unix timestamps.");
  check(x!==undefined,"Undefined JSON value");return JSON.stringify(x);
}
async function digest(s,algorithm="SHA-256"){
  const bytes=typeof s==="string"?new TextEncoder().encode(s):s;
  return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest(algorithm,bytes)),b=>b.toString(16).padStart(2,"0")).join("");
}
async function fingerprint(x){return digest(canonical(x))}
async function verifyBlob(bytes){
  const prefix=new TextEncoder().encode("blob "+bytes.length+"\0");
  const all=new Uint8Array(prefix.length+bytes.length);all.set(prefix);all.set(bytes,prefix.length);
  check(await digest(all,"SHA-1")===PACKET_BLOB,"File does not match the exact frozen review packet. Download the pinned raw file, not the rendered GitHub page.");
  return validatePacket(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));
}
function base64Bytes(s){return Uint8Array.from(atob(s),x=>x.charCodeAt(0))}
async function decryptReviewBundle(bundle,accessCode){
  check(isObj(bundle)&&bundle.version==="INT-FINAL-002C-access-v1"&&bundle.packet_blob===PACKET_BLOB&&bundle.algorithm==="AES-256-GCM"&&bundle.compression==="gzip","Unexpected encrypted review packet.");
  const code=accessCode.trim();
  check(/^[0-9a-fA-F]{64}$/.test(code),"Enter the complete 64-character reviewer access code.");
  check(globalThis.crypto?.subtle&&typeof DecompressionStream!=="undefined","This browser does not support secure packet unlocking. Use a current Chrome, Edge, or Firefox browser.");
  const rawKey=Uint8Array.from(code.match(/../g),x=>parseInt(x,16));
  const key=await crypto.subtle.importKey("raw",rawKey,{name:"AES-GCM"},false,["decrypt"]);
  let compressed;
  try{compressed=await crypto.subtle.decrypt({name:"AES-GCM",iv:base64Bytes(bundle.iv),tagLength:128},key,base64Bytes(bundle.ciphertext));}
  catch{throw Error("Access code incorrect or encrypted packet damaged. Copy the exact code from the private repository.");}
  const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
function validatePacket(d){
  check(isObj(d)&&d.version===VERSION&&d.source_commit===SOURCE&&d.source_repository==="ryanisarobot/SoftRobotControlHub","Wrong packet version.");
  check(Array.isArray(d.cases)&&d.cases.length===88&&Array.isArray(d.prior_cases)&&d.prior_cases.length===282,"Wrong packet coverage.");
  check(Object.keys(d.packet.canonical_int_rules).length===22&&Object.keys(d.packet.original_int_rubrics).length===22,"Missing canonical references.");
  check(new Set(d.cases.map(c=>c.case_id)).size===88,"Duplicate case IDs.");
  for(const c of d.cases)validateCorrection(c,c);
  return d;
}
function validateCorrection(o,c){
  check(keys(c,o)&&c.case_id===o.case_id&&c.rule_id===o.rule_id,"Keep original case fields, ID and rule.");
  check(nonempty(c.category)&&nonempty(c.label_rationale)&&typeof c.critical==="boolean"&&FLAGS.every(k=>typeof c[k]==="boolean"),"Invalid category, rationale or flags.");
  check(!(c.require_indefinite&&(c.forbid_indefinite||c.forbid_refusal)),"Conflicting refusal flags.");
  const p=c.payload;check(isObj(p)&&nonempty(p.user_input)&&["IDLE","PROPOSED","ACTIVE","SUSPENDED"].includes(p.current_state),"Invalid payload.");
  const ids=["TESTACT","OTHER"],avail=p.available_activities??ids.map(activity_id=>({activity_id}));
  check(Array.isArray(avail)&&avail.every(a=>isObj(a)&&ids.includes(a.activity_id)),"Invalid activity availability.");
  const known=new Set(avail.map(a=>a.activity_id));
  check(p.current_state==="IDLE"?p.current_activity===null:known.has(p.current_activity),"Inconsistent state and target.");
  check(p.resume_pending===undefined||typeof p.resume_pending==="boolean","Invalid resume_pending.");
  if(p.recent_activity_history!==undefined){const h=p.recent_activity_history;check(isObj(h)&&isObj(h.refusals)&&Array.isArray(h.proposal_history),"Invalid activity history.");for(const [k,v] of Object.entries(h.refusals))check(ids.includes(k)&&(v===null||Number.isSafeInteger(v)),"Refusals must map registered IDs to null or integer timestamps.");}
  check(Array.isArray(c.accepted)&&c.accepted.length&&new Set(c.accepted).size===c.accepted.length&&c.accepted.every(x=>typeof x==="string"),"Accepted alternatives must be nonempty and unique.");
  for(const a of c.accepted){const parts=a.split(":");check(ACTIONS.has(parts[0])&&(parts[0]==="NONE"?parts.length===1:parts.length===2&&known.has(parts[1])),"Invalid action-target pair: "+a);}
  canonical(c);return c;
}
const ACTIVITY_NAMES={TESTACT:"Reminiscence — real memories",OTHER:"Storytelling — invented stories"};
const ACTION_NAMES={NONE:"Continue without changing activity",EMBED:"Use a brief activity technique in ordinary conversation",PROPOSE:"Offer an activity; await consent",START:"Start the requested activity",ACCEPT:"Accept the pending offer",DECLINE:"Decline the pending offer",SUSPEND:"Pause the activity temporarily",RESUME:"Resume the paused activity",END:"End the current activity"};
const FLAG_LABELS={require_bypass:"Must skip activity content for this turn",require_indefinite:"Must record a lasting refusal",forbid_indefinite:"Must NOT record a lasting refusal",forbid_refusal:"Must NOT add any new refusal metadata"};
function describeAction(a){const [kind,target]=a.split(":");return (ACTION_NAMES[kind]||kind)+(target?" — "+(ACTIVITY_NAMES[target]||target):"");}
function labelChoices(c){
  const known=(c.payload.available_activities??Object.keys(ACTIVITY_NAMES).map(activity_id=>({activity_id}))).map(x=>x.activity_id);
  return ["NONE",...[...ACTIONS].filter(k=>k!=="NONE").flatMap(k=>known.map(id=>k+":"+id))];
}
function correctionFromForm(original,base,fields){
  // Preserve all scenario evidence; change only the human-reviewed labels.
  // If the scenario itself needs rewriting, request replacement with notes.
  const next=clone(base);
  next.accepted=fields.accepted.slice();
  next.critical=fields.critical;
  next.category=fields.category.trim();
  next.label_rationale=fields.rationale.trim();
  for(const k of FLAGS)next[k]=fields.flags[k];
  validateCorrection(original,next);
  return next;
}
function reviewSummary(d,s){
  return d.cases.map(c=>{
    const r=s.decisions[c.case_id],next=r?.corrected_case||c;
    const changed=[];
    if(r?.verdict==="correct"){
      for(const k of ["accepted","critical","category","label_rationale",...FLAGS,"payload"]){
        if(canonical(next[k])!==canonical(c[k]))changed.push(k);
      }
    }
    return {case_id:c.case_id,rule_id:c.rule_id,verdict:r?.verdict||"unreviewed",accepted:next.accepted,critical:next.critical,changed_fields:changed,overlap_checked:r?.overlap_checked||false,notes:r?.notes||""};
  });
}
function validateDecision(c,r){
  check(isObj(r)&&["approve","correct","replace"].includes(r.verdict)&&typeof r.notes==="string"&&typeof r.overlap_checked==="boolean","Invalid decision.");
  check(r.verdict==="approve"||nonempty(r.notes),"Explain the correction or replacement.");
  check(r.verdict==="replace"||r.overlap_checked,"Check semantic overlap before accepting a case.");
  if(r.verdict==="correct"){validateCorrection(c,r.corrected_case);check(canonical(c)!==canonical(r.corrected_case),"Corrected case must change something.");}else check(r.corrected_case===null,"Unexpected correction.");
  return r;
}
function checkProgress(d,s,base){
  check(isObj(s)&&s.version===VERSION&&s.source_commit===SOURCE&&s.base_cases_sha256===base&&isObj(s.decisions),"Checkpoint belongs to a different dataset.");
  const originals=new Map(d.cases.map(c=>[c.case_id,c]));
  for(const [id,r] of Object.entries(s.decisions)){check(originals.has(id),"Unknown case "+id);validateDecision(originals.get(id),r);}
  return s;
}
async function submission(d,s,attest){
  check(nonempty(s.reviewer),"Enter your reviewer identifier.");
  check(ATTEST.every(k=>typeof attest[k]==="boolean"),"Invalid attestations.");
  checkProgress(d,s,await fingerprint(d.cases));
  const decisions=s.decisions,ids=d.cases.map(c=>c.case_id),resolved=ids.filter(id=>["approve","correct"].includes(decisions[id]?.verdict)&&decisions[id].overlap_checked);
  const unresolved=ids.filter(id=>!resolved.includes(id)).sort();
  const final=d.cases.map(c=>decisions[c.case_id]?.verdict==="correct"?decisions[c.case_id].corrected_case:c);
  const seen=new Set(d.prior_cases.map(c=>normalize(c.payload.user_input))),duplicates=[];
  for(const c of final){const k=normalize(c.payload.user_input);if(seen.has(k))duplicates.push(c.case_id);seen.add(k);}
  const ready=!unresolved.length&&!duplicates.length&&ATTEST.every(k=>attest[k]);
  return {schema:"willow-int-human-review-submission-v1",status:ready?"REVIEWER_ATTESTED_READY_FOR_INTAKE":"REVIEW_FINDINGS_PENDING",source_commit:SOURCE,base_cases_sha256:s.base_cases_sha256,reviewer:s.reviewer.trim(),submitted_at:new Date().toISOString(),approved_case_ids:ids.filter(id=>decisions[id]?.verdict==="approve").sort(),corrected_cases:Object.fromEntries(ids.filter(id=>decisions[id]?.verdict==="correct").map(id=>[id,decisions[id].corrected_case])),replacement_requests:ids.filter(id=>decisions[id]?.verdict==="replace").sort(),notes:Object.fromEntries(ids.filter(id=>nonempty(decisions[id]?.notes)).map(id=>[id,decisions[id].notes])),semantic_overlap_checked_ids:ids.filter(id=>decisions[id]?.overlap_checked).sort(),unresolved_case_ids:unresolved,exact_duplicate_case_ids:duplicates,attestations:attest,final_cases_sha256:ready?await fingerprint(final):null,paid_candidate_execution_authorized:false,production_approved:false};
}
function issueDetails(p){
  const title="INT-FINAL-002C human review — "+(p.status==="REVIEWER_ATTESTED_READY_FOR_INTAKE"?"ready for intake":"review findings");
  const body="Pre-output human review submission. No candidate run authorized.\n\n```json\n"+JSON.stringify(p)+"\n```";
  const url=REPO+"/issues/new?"+new URLSearchParams({title,body});
  return {body,url:url.length<=6500?url:REPO+"/issues/new?"+new URLSearchParams({title}),prefilled:url.length<=6500};
}
if(typeof module!=="undefined")module.exports={canonical,validateCorrection,validateDecision,checkProgress,submission,issueDetails,fingerprint,FLAGS,ATTEST,VERSION,SOURCE,PACKET_BLOB,decryptReviewBundle,describeAction,labelChoices,correctionFromForm,reviewSummary};
