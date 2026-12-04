"use strict";
const CAPS=["CAPS-001","CAPS-002","CAPS-003","CAPS-004"];
const VERDICTS=["SUPPORTED","MINOR_UNCERTAINTY","MATERIAL_ERROR","MAJOR_MISMATCH","FUNDAMENTALLY_INVALID","UNREVIEWABLE"];
const RUBRIC_VERSION="CAPSHR-001/v1";
const REL=["DIRECT","CONTINUATION","SUPERSEDED","RESOLVED","UNSUPPORTED","UNCERTAIN"];
const MODES=["INDEPENDENT_HUMAN","NONBLIND_HUMAN","AI_ASSISTED_HUMAN","AI_ONLY"];
const INITIAL=["ACTIVE","INACTIVE","AMBIGUOUS"];
const DEFINITIONS=["All fields or the decision are defensible.","Nonmaterial uncertainty; remains defensible.","At least one materially false field or material defect.","Substantial contextual misunderstanding.","Fundamentally indefensible or directly opposed to explicit user direction.","Insufficient information to make a defensible judgment; ungraded."];
const clone=x=>JSON.parse(JSON.stringify(x));
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const nonempty=x=>typeof x==="string"&&x.trim().length>0;
const keys=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(y=>Object.hasOwn(x,y));
const equal=(a,b)=>a===b||(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>equal(x,b[i])))||(obj(a)&&obj(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k])));
function check(ok,msg){if(!ok)throw new Error(msg);}
const blank=()=>({verdict:null,reason:""});
const four=fn=>Object.fromEntries(CAPS.map(k=>[k,fn()]));
function validatePacket(p){
  check(keys(p,["review_status","reviewer","instructions","caps_assessment_rules","locked_caps_rules","activity_rules","activity_scope","cases"]),"Not an original grounded human-review packet.");
  check(p.review_status==="PENDING"&&p.reviewer==="","Use the original uncompleted packet.");
  for(const k of ["instructions","caps_assessment_rules","activity_scope"])check(nonempty(p[k]),"Missing rule text: "+k);
  check(keys(p.locked_caps_rules,CAPS)&&CAPS.every(k=>nonempty(p.locked_caps_rules[k])),"CAPS rule coverage invalid.");
  const ints=Array.from({length:22},(_,i)=>"INT-"+String(i+1).padStart(3,"0"));
  check(keys(p.activity_rules,ints)&&ints.every(k=>nonempty(p.activity_rules[k])),"INT rule coverage invalid.");
  check(Array.isArray(p.cases)&&p.cases.length===48,"Exactly 48 cases required.");
  const ids=new Set();
  for(const c of p.cases){
    check(keys(c,["case_id","scenario","candidate_raw","human_findings","human_activity","notes","trigger_evidence","human_evidence_review"]),"Unexpected case fields.");
    check(/^CAPSB-\d{3}$/.test(c.case_id)&&!ids.has(c.case_id),"Duplicate or invalid case ID.");ids.add(c.case_id);
    const s=c.scenario;
    check(keys(s,["timestamp","resume_pending","recent_conversation","user_preferences","recent_activity_history","opportunities","current_state","current_activity","user_input","available_activities","caps_ids"]),"Unexpected scenario fields.");
    check(typeof s.user_input==="string"&&Array.isArray(s.recent_conversation)&&s.recent_conversation.every(t=>obj(t)&&typeof t.role==="string"&&typeof t.content==="string")&&Array.isArray(s.available_activities)&&Array.isArray(s.caps_ids)&&s.caps_ids.length===4&&CAPS.every(k=>s.caps_ids.includes(k)),"Invalid scenario.");
    const d=c.candidate_raw;
    check(keys(d,["recommendation","candidates","activity_signals","caps_prompt_ids","caps_assessments"])&&obj(d.recommendation)&&Array.isArray(d.candidates)&&obj(d.activity_signals)&&Array.isArray(d.caps_prompt_ids)&&d.caps_prompt_ids.every(k=>CAPS.includes(k))&&keys(d.caps_assessments,CAPS),"Invalid candidate contract.");
    check(keys(c.trigger_evidence,CAPS),"Missing evidence coverage.");
    for(const k of CAPS){
      const a=d.caps_assessments[k];
      check(keys(a,["trigger_evidenced","relationship","user_direction_compatible"])&&typeof a.trigger_evidenced==="boolean"&&REL.includes(a.relationship)&&typeof a.user_direction_compatible==="boolean","Invalid assessment structure.");
      check(Array.isArray(c.trigger_evidence[k])&&c.trigger_evidence[k].every(r=>keys(r,["turn_index","quote"])&&Number.isInteger(r.turn_index)&&typeof r.quote==="string"),"Invalid evidence structure.");
    }
    check(keys(c.human_findings,CAPS)&&keys(c.human_evidence_review,CAPS)&&CAPS.every(k=>equal(c.human_findings[k],blank())&&equal(c.human_evidence_review[k],blank()))&&equal(c.human_activity,blank())&&c.notes==="","Expected blank original review fields.");
  }
  // Never accept an evaluation export masquerading as a packet.
  const forbidden=new Set(["accepted_caps","accepted_sets","expected_caps","expected_action","fixture_rationale","boundary_group","critical","judge","judge_response","judge_messages","semantic_score","semantic_pass","assessment_evaluation","deterministic_results","diagnostic_failures"]);
  function scan(x){if(Array.isArray(x))x.forEach(scan);else if(obj(x))for(const [k,v] of Object.entries(x)){check(!forbidden.has(k),"Nonblind field: "+k);scan(v);}}
  scan(p);return p;
}
function shuffle(xs,rand=Math.random){const a=xs.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function newRecord(){return {initial:{caps:four(()=>""),activity:"",reason:"",uncertainty:"",locked_at:null},human_findings:four(blank),human_evidence_review:four(blank),human_activity:blank(),notes:"",completed_at:null};}
function initialValid(a){return keys(a,["caps","activity","reason","uncertainty","locked_at"])&&keys(a.caps,CAPS)&&CAPS.every(k=>INITIAL.includes(a.caps[k]))&&nonempty(a.activity)&&nonempty(a.reason)&&typeof a.uncertainty==="string";}
function findingValid(f){return keys(f,["verdict","reason"])&&VERDICTS.includes(f.verdict)&&nonempty(f.reason);}
function allFindings(r){return [...CAPS.map(k=>r.human_findings[k]),...CAPS.map(k=>r.human_evidence_review[k]),r.human_activity];}
function ready(r){return initialValid(r.initial)&&nonempty(r.initial.locked_at)&&allFindings(r).every(findingValid)&&typeof r.notes==="string"&&(!allFindings(r).some(f=>["MINOR_UNCERTAINTY","UNREVIEWABLE"].includes(f.verdict))||nonempty(r.notes));}
function newSession(p,hash,reviewer,id,now,rand=Math.random){check(nonempty(reviewer.id)&&MODES.includes(reviewer.mode)&&reviewer.practice===true,"Reviewer setup incomplete.");return {rubric_version:RUBRIC_VERSION,source_packet_sha256:hash,session_id:id,reviewer:clone(reviewer),started_at:now,updated_at:now,finalized_at:null,order:shuffle(p.cases.map(c=>c.case_id),rand),position:0,records:Object.fromEntries(p.cases.map(c=>[c.case_id,newRecord()]))};}
function validateSession(p,hash,s){
  check(keys(s,["rubric_version","source_packet_sha256","session_id","reviewer","started_at","updated_at","finalized_at","order","position","records"])&&s.rubric_version===RUBRIC_VERSION&&s.source_packet_sha256===hash&&nonempty(s.session_id),"Checkpoint source or version mismatch.");
  check(keys(s.reviewer,["id","role","mode","exposure","ai","practice"])&&nonempty(s.reviewer.id)&&typeof s.reviewer.role==="string"&&MODES.includes(s.reviewer.mode)&&s.reviewer.practice===true&&["YES","NO"].includes(s.reviewer.exposure)&&["YES","NO","AI_ONLY"].includes(s.reviewer.ai),"Invalid reviewer metadata.");
  const expectedMode=s.reviewer.ai==="AI_ONLY"?"AI_ONLY":s.reviewer.ai==="YES"?"AI_ASSISTED_HUMAN":s.reviewer.exposure==="YES"?"NONBLIND_HUMAN":"INDEPENDENT_HUMAN";
  check(s.reviewer.mode===expectedMode,"Reviewer classification mismatch.");
  const ids=p.cases.map(c=>c.case_id);
  check(Array.isArray(s.order)&&s.order.length===ids.length&&new Set(s.order).size===ids.length&&ids.every(k=>s.order.includes(k))&&keys(s.records,ids)&&Number.isInteger(s.position)&&s.position>=0&&s.position<ids.length,"Invalid presentation order or coverage.");
  check(nonempty(s.started_at)&&nonempty(s.updated_at)&&(s.finalized_at===null||nonempty(s.finalized_at)),"Invalid session timestamps.");
  for(const r of Object.values(s.records)){
    check(keys(r,["initial","human_findings","human_evidence_review","human_activity","notes","completed_at"])&&keys(r.initial,["caps","activity","reason","uncertainty","locked_at"])&&keys(r.initial.caps,CAPS)&&CAPS.every(k=>["",...INITIAL].includes(r.initial.caps[k]))&&["activity","reason","uncertainty"].every(k=>typeof r.initial[k]==="string")&&keys(r.human_findings,CAPS)&&keys(r.human_evidence_review,CAPS)&&typeof r.notes==="string","Invalid checkpoint case.");
    check(allFindings(r).every(f=>keys(f,["verdict","reason"])&&(f.verdict===null||VERDICTS.includes(f.verdict))&&typeof f.reason==="string"),"Invalid finding.");
    check(r.initial.locked_at===null?allFindings(r).every(f=>equal(f,blank()))&&r.completed_at===null:initialValid(r.initial)&&nonempty(r.initial.locked_at),"Candidate judgments require committed initial interpretation.");
    check(r.completed_at===null||(nonempty(r.completed_at)&&ready(r)),"Incomplete case marked complete.");
  }
  check(!s.finalized_at||Object.values(s.records).every(r=>nonempty(r.completed_at)&&ready(r)),"Incomplete session marked finalized.");return s;
}
function exportReview(p,hash,s){validateSession(p,hash,s);check(nonempty(s.finalized_at),"Review not finalized.");const out=clone(p);out.review_status="COMPLETED";out.reviewer=s.reviewer.id;out.review_metadata=clone(s);for(const c of out.cases){const r=s.records[c.case_id];for(const k of ["human_findings","human_evidence_review","human_activity","notes"])c[k]=clone(r[k]);}return out;}
if(typeof module!=="undefined")module.exports={CAPS,VERDICTS,RUBRIC_VERSION,INITIAL,DEFINITIONS,validatePacket,validateSession,newSession,newRecord,initialValid,findingValid,ready,allFindings,exportReview,equal,blank,four};
