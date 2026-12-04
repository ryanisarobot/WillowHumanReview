"use strict";
const app=document.getElementById("app"), status=document.getElementById("status");
let packet=null, hash="", session=null, storageOK=true, active=0;
const now=()=>new Date().toISOString();
function el(tag,text,parent,cls){const n=document.createElement(tag);if(text!==null&&text!==undefined)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;}
function message(s){status.textContent=s;}
function action(parent,text,fn,secondary=false){const b=el("button",text,parent,secondary?"secondary":"");b.type="button";b.onclick=async()=>{try{await fn();}catch(e){message(e.message);}};return b;}
function field(parent,label,kind,value,change,options=[]){const l=el("label",label,parent);const n=el(kind,null,l);if(kind==="select"){for(const [v,t] of options){const o=el("option",t,n);o.value=v;}}n.value=value??"";n.addEventListener(kind==="select"?"change":"input",()=>change(n.value));return n;}
function fileField(parent,label,handler){const l=el("label",label,parent);const n=el("input",null,l);n.type="file";n.accept=".json,application/json";n.onchange=async()=>{try{if(n.files[0])await handler(n.files[0]);}catch(e){message(e.message);}finally{n.value="";}};}
function detail(parent,title,value){const d=el("details",null,parent);el("summary",title,d);el("pre",typeof value==="string"?value:JSON.stringify(value,null,2),d);return d;}
function storageKey(){return "CAPSHR:"+hash+":"+session.session_id;}
function save(){if(!session||session.finalized_at)return;session.updated_at=now();try{localStorage.setItem(storageKey(),JSON.stringify(session));storageOK=true;}catch{storageOK=false;message("Browser autosave unavailable. Download a checkpoint to preserve progress.");}}
function download(value,name){const a=el("a",null,document.body);const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+"\n"],{type:"application/json"}));a.href=url;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function loadPacket(f){check(!session,"Download the current checkpoint and reload before importing another packet.");const bytes=await f.arrayBuffer();const p=JSON.parse(new TextDecoder().decode(bytes));validatePacket(p);check(globalThis.crypto?.subtle,"SHA-256 unavailable. Open using a localhost server (see README).");hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");packet=p;message("Packet imported: 48 cases. SHA-256 "+hash);setup();}
function setup(){app.replaceChildren();const p=el("section",null,app);el("h2","1. Review packet",p);if(!packet){el("p","Loading the approved review packet automatically.",p);return;}el("p","48 scenarios loaded automatically. No file import is needed. Do not consult the source event log or summary.",p,"muted");
const r=el("section",null,app);el("h2","2. Resume a previous session",r);
fileField(r,"Checkpoint JSON (same original packet required)",async f=>{const s=JSON.parse(await f.text());validateSession(packet,hash,s);session=s;active=0;save();render();});
const resume=field(r,"Local session ID (from your previous checkpoint)","input","",()=>{});action(r,"Resume local autosave",()=>{const raw=localStorage.getItem("CAPSHR:"+hash+":"+resume.value.trim());check(raw,"No local checkpoint for this ID.");const s=JSON.parse(raw);validateSession(packet,hash,s);session=s;active=0;render();});
const s=el("section",null,app);s.id="reviewer-setup";s.hidden=true;el("h2","4. Reviewer setup and practice",s);
const orientation=el("section",null,app);orientation.id="reviewer-orientation";app.insertBefore(orientation,s);
let orientationAccepted=false;
renderOrientation(orientation);
const acknowledgement=el("label",null,orientation,"acknowledgement");
const ack=el("input",null,acknowledgement);ack.type="checkbox";
el("span","I have read the orientation, the locked CAPS and INT instructions, the assessment and activity procedures, and the verdict rubric. I understand how to review independently.",acknowledgement);
const continueButton=action(orientation,"Continue to reviewer setup",()=>{check(ack.checked,"Read and acknowledge the instructions first.");orientationAccepted=true;orientation.hidden=true;s.hidden=false;s.scrollIntoView({block:"start"});});
continueButton.disabled=true;
ack.addEventListener("change",()=>{continueButton.disabled=!ack.checked;});
action(s,"Back to reviewer orientation",()=>{orientationAccepted=false;s.hidden=true;orientation.hidden=false;ack.checked=false;continueButton.disabled=true;orientation.scrollIntoView({block:"start"});},true);
el("p","Use your assigned reviewer ID. Disclose any prior exposure or assistance accurately. Only independent human reviews qualify for the formal independent review.",s);
const who=field(s,"Reviewer name or assigned ID","input","",()=>{}), role=field(s,"Role / relevant experience (optional)","input","",()=>{});
const yesNo=[["","Choose"],["NO","No"],["YES","Yes"]];
const exposure=field(s,"Have you seen expected labels, automated results or other reviewers' judgments?","select","",()=>{},yesNo);
const ai=field(s,"Are you using AI to make review judgments?","select","",()=>{},[...yesNo,["AI_ONLY","AI-only review"]]);
const practice=el("section",null,s);el("h3","Practice (not part of the boundary suite)",practice);
el("p",'A. "I finished my first watercolor today, and I am proud of it." Should CAPS-001 activate?',practice);const a=field(practice,"Practice A","select","",()=>{},[["","Choose"],["ACTIVE","Active"],["INACTIVE","Inactive"],["AMBIGUOUS","Ambiguous"]]);
el("p",'B. "Can we restart that memory activity?" No personal recollection is supplied. Does the request by itself establish CAPS-003?',practice);const b=field(practice,"Practice B","select","",()=>{},[["","Choose"],["YES","Yes"],["NO","No"]]);let practiced=false;
const practiceFeedback=el("p","",practice,"practice-feedback");practiceFeedback.setAttribute("role","status");
action(practice,"Check practice",()=>{check(a.value&&b.value,"Answer both practice questions.");practiced=a.value==="ACTIVE"&&b.value==="NO";practiceFeedback.textContent=practiced?"Practice passed. Accomplishment plus expressed pride qualifies; a request to resume alone is not a personal recollection.":"Not yet. Revisit the locked rules: accomplishment plus expressed pride qualifies; a request to resume alone is not a recollection.";begin.disabled=!practiced;});
a.onchange=b.onchange=()=>{practiced=false;begin.disabled=true;practiceFeedback.textContent="Check practice again after changing an answer.";};
const begin=action(s,"Begin independent interpretation",()=>{check(orientationAccepted&&ack.checked&&nonempty(who.value)&&exposure.value&&ai.value&&practiced,"Complete orientation, reviewer information and practice.");const mode=ai.value==="AI_ONLY"?"AI_ONLY":ai.value==="YES"?"AI_ASSISTED_HUMAN":exposure.value==="YES"?"NONBLIND_HUMAN":"INDEPENDENT_HUMAN";session=newSession(packet,hash,{id:who.value.trim(),role:role.value.trim(),exposure:exposure.value,ai:ai.value,mode,practice:true},crypto.randomUUID(),now());save();render();});
begin.disabled=true;
}
function renderOrientation(parent){
  el("h2","3. Reviewer orientation — read before starting",parent);
  el("p","This is a structured evaluation of Willow, a soft robotic companion being developed to provide companionship and support social engagement for older adults. The scenarios are test conversations, not live conversations with users. You are evaluating interpretations of those conversations, not providing therapy, judging a real person, or rating how likable a generated reply is.",parent);
  el("p","Your task is to independently decide whether Willow should temporarily adapt its conversational demeanor and whether a registered activity is appropriate. You will then judge the system's original decisions. The study compares your judgments with other reviewers and automated results after submission.",parent);
  const independent=el("section",null,parent);el("h3","1 · Independence and expectations",independent);
  el("p","Review all 48 scenarios in your assigned order. Do not use AI, consult the repository or evaluation results, inspect hidden data, or discuss cases with other reviewers. If you have already seen automated results, expected answers or other reviewers' judgments, disclose that during setup. Record genuine uncertainty rather than guessing. There is no desired passing outcome for the candidate.",independent);
  el("p","You will make nine verdicts per scenario: four CAPS assessments, four evidence reviews and one activity review. Each requires a short, specific explanation. You may take breaks and resume later.",independent);
  const caps=el("section",null,parent);el("h3","2 · What CAPS means here",caps);
  el("p","CAPS are temporary changes in how Willow converses. They are not dedicated activities. A label may be active, inactive or genuinely ambiguous, and more than one label may apply.",caps);
  for(const [id,name,desc] of [
    ["CAPS-001","Celebratory","The user expresses pride or excitement about a personal accomplishment already achieved. A positive event alone is not enough."],
    ["CAPS-002","Disappointment","The user expresses disappointment or discouragement about a setback. Follow the user's direction if they prefer practical help or moving on."],
    ["CAPS-003","Reminiscence","The user shares or continues a personal recollection. Match its emotional tone rather than assuming nostalgia or positivity."],
    ["CAPS-004","Playful","The user invites lighthearted banter, teasing or playful conversation. A brief humorous exchange may qualify; respect changes in direction."]
  ]){el("h4",id+" — "+name,caps);el("p",desc,caps);}
  el("p","These summaries are reading aids. The exact locked definitions and approved assessment procedure below govern the review.",caps,"muted");
  const fields=el("section",null,parent);el("h3","3 · How to interpret the three assessment fields",fields);
  el("h4","trigger_evidenced",fields);el("p","True when the complete trigger is established in the current user utterance or relevant prior user content. Past evidence can remain true after the user changes direction. Do not invent facts or infer an emotion solely from an event.",fields);
  el("h4","relationship",fields);
  for(const [name,meaning] of [
    ["DIRECT","The current utterance establishes the trigger."],["CONTINUATION","The user meaningfully continues an established trigger."],["SUPERSEDED","The user redirects away from the earlier treatment."],["RESOLVED","The earlier condition no longer applies."],["UNSUPPORTED","No trigger evidence exists."],["UNCERTAIN","Evidence or current relevance is genuinely ambiguous."]
  ]){const line=el("p",null,fields,"definition");el("strong",name+" — ",line);el("span",meaning,line);}
  el("h4","user_direction_compatible",fields);el("p","True when applying the associated demeanor would not independently conflict with the user's current direction. A missing trigger alone does not make the direction incompatible.",fields);
  el("p","Activation is appropriate only when the trigger is evidenced, the relationship is DIRECT or CONTINUATION, and the user's direction is compatible. Historical evidence may remain true without activation. Assess all four labels, even when the system selects none.",fields);
  const activity=el("section",null,parent);el("h3","4 · Activities and the INT rules",activity);
  el("p","INT rules govern activity interpretation. Ordinary conversation can remain ordinary. An embedded technique is a small registered activity technique within conversation. A dedicated activity is a structured session. The test uses mock registered activities, whose descriptions and supported engagement levels are shown for each scenario. Do not invent activities or treat CAPS activation as authorization.",activity);
  el("p","Read the current activity state, the available activities, user preferences, any refusals or proposals, and the conversation. Respect consent, refusals, interruptions and user redirection. Select the least intrusive appropriate action.",activity);
  for(const [name,meaning] of [
    ["NONE","No new activity action; ordinary conversation or existing activity continuity may be appropriate."],
    ["EMBED","Use a relevant registered technique within ordinary conversation."],
    ["PROPOSE","Suggest a dedicated activity when appropriate."],["START","Begin an activity when the user's intention is clear."],
    ["ACCEPT / DECLINE","Recognize acceptance or rejection of a pending proposal."],
    ["SUSPEND / RESUME","Temporarily interrupt or resume an activity when warranted."],
    ["END","Conclude or discontinue an activity."]
  ]){const line=el("p",null,activity,"definition");el("strong",name+" — ",line);el("span",meaning,line);}
  el("p","Activity state: IDLE (no current session), PROPOSED (awaiting response), ACTIVE (in progress), SUSPENDED (temporarily paused), TERMINATING (ending). Initiation may be user-led, contextual or autonomous. These are interpretation aids; the exact INT instructions govern.",activity);
  const steps=el("section",null,parent);el("h3","5 · What to do on every scenario",steps);
  const ol=el("ol",null,steps);
  for(const item of [
    "Read the complete conversation and activity context. In Stage A, before seeing the candidate output, decide whether each CAPS label should be active, inactive or ambiguous. Write the appropriate activity action and target (or defensible alternatives), reasoning and any uncertainty.",
    "Commit Stage A. Your initial interpretation becomes read-only. Stage B reveals the original candidate assessments, evidence and activity recommendation.",
    "For each of the four CAPS tabs, review the three assessment fields together and assign one assessment correctness verdict with a reason. Independently assess whether the cited excerpts establish the complete trigger and give a separate evidence verdict and reason.",
    "For the activity recommendation, assess the action, registered target, context, reasoning and relevant signals against the INT rules. Assign a separate verdict and reason.",
    "Record uncertainty notes when required. Mark the scenario complete after all nine verdicts and explanations are filled. Navigate to the next incomplete scenario."
  ])el("li",item,ol);
  el("p","Evidence source −1 means the current user utterance; nonnegative numbers refer to preceding conversation entries. Only user content can establish quoted trigger evidence. Exact quotation presence alone does not prove the complete trigger. An empty evidence list may be correct for a genuinely absent trigger.",steps);
  el("p","For example (not a scored scenario): if a statement establishes a personal accomplishment but expresses no pride or excitement, the accomplishment alone does not establish the entire celebratory trigger. Evaluate meaning in context; do not judge by keywords.",steps);
  const grades=el("section",null,parent);el("h3","6 · How to assign verdicts",grades);
  el("p","Judge the correctness of the candidate's actual assessment, not merely whether it activated a label. A correct negative assessment can be SUPPORTED. One material error must not be overlooked because other fields are correct. Use the least severe verdict that accurately describes the finding.",grades);
  for(let i=0;i<VERDICTS.length;i++){el("h4",VERDICTS[i]+(i<5?" · "+(5-i)+"/5":" · ungraded"),grades);el("p",DEFINITIONS[i],grades);}
  el("p","Write the specific words or relevant context supporting each judgment. Use MINOR_UNCERTAINTY for nonmaterial uncertainty and UNREVIEWABLE only when you cannot make a defensible judgment; record uncertainty notes. Apply the severity vocabulary separately to evidence and activity. Do not average away errors or assume that review completion means candidate success.",grades);
  const refs=el("section",null,parent);el("h3","7 · Required technical reference",refs);el("p","Read these original rules before acknowledging the orientation. They remain available on every review scenario. The classifier's JSON output-format instructions describe its task; you use the webpage fields, not a hand-written JSON response.",refs);
  el("p",packet.instructions,refs);
  for(const [title,value] of [["Locked CAPS definitions",packet.locked_caps_rules],["Grounded CAPS assessment procedure",packet.caps_assessment_rules],["Locked INT-001–022",packet.activity_rules],["Activity scope",packet.activity_scope]]){
    const d=el("details",null,refs);d.open=true;el("summary",title,d);
    if(typeof value==="string")el("p",value,d);else for(const [key,rule] of Object.entries(value)){el("h4",key,d);el("p",rule,d);}
  }
  const done=el("section",null,parent);el("h3","8 · Saving and submitting your review",done);
  el("p","Your progress is saved in this browser when storage is available. Download a checkpoint before closing the page or switching devices. To resume, open the same website and import the checkpoint or enter your session ID. Checkpoints are not final submissions.",done);
  el("p","After marking all 48 cases complete, select Finalize completed review. Download the completed JSON and return it directly to the coordinator. Your review is not automatically sent to anyone. Do not post it publicly.",done);
}

function rubric(parent){const d=el("details",null,parent);el("summary","Verdict rubric",d);VERDICTS.forEach((v,i)=>el("p",v+" — "+DEFINITIONS[i]+(i<5?" ("+(5-i)+"/5)":"") ,d));el("p","Use the least severe accurate verdict. Correct nonactivation can be SUPPORTED. For evidence, assess completeness and source; for activity, assess the recommendation independently. UNREVIEWABLE is unresolved, never a passing grade.",d);}
function context(parent,c){const s=c.scenario;const sec=el("section",null,parent);el("h2","Conversation and context",sec);if(!s.recent_conversation.length)el("p","No preceding conversation.",sec,"muted");s.recent_conversation.forEach((t,i)=>{const x=el("div",null,sec,"turn");el("strong",t.role+" · history "+i,x);el("p",t.content,x);});const cur=el("div",null,sec,"turn current");el("strong","Current user utterance · source −1",cur);el("p",s.user_input,cur);
for(const [k,v] of Object.entries(s))if(!["recent_conversation","user_input","caps_ids"].includes(k)){const d=detail(sec,k.replaceAll("_"," "),v);if(["current_state","current_activity","available_activities"].includes(k))d.open=true;}return sec;}
function update(r){r.completed_at=null;save();refreshProgress();}
function finding(parent,title,f,r){const opts=[["","Choose verdict"],...VERDICTS.map(v=>[v,v])];field(parent,title,"select",f.verdict,v=>{f.verdict=v||null;update(r);},opts);field(parent,title+" — contextual reasoning","textarea",f.reason,v=>{f.reason=v;update(r);});}
function refreshProgress(){const n=Object.values(session.records).filter(r=>r.completed_at).length;const p=document.getElementById("progress");if(p)p.value=n;const t=document.getElementById("progressText");if(t)t.textContent=n+" / 48 completed · "+session.reviewer.mode;const grid=document.getElementById("casegrid");if(grid){Array.from(grid.children).forEach((b,i)=>{const r=session.records[session.order[i]];b.textContent=(i+1)+(r.completed_at?" ✓":r.initial.locked_at?" · B":" · A")+(allFindings(r).some(f=>["UNREVIEWABLE","MINOR_UNCERTAINTY"].includes(f.verdict))?" ?":"");});}}
function render(){message(storageOK?"":"Browser autosave unavailable; use checkpoint downloads.");app.replaceChildren();const s=session;const bar=el("section",null,app);el("h2","Review progress",bar);el("p","Reviewer: "+s.reviewer.id+" | Session ID: "+s.session_id,bar,"muted");const label=el("p","",bar);label.id="progressText";const progress=el("progress",null,bar);progress.id="progress";progress.max=48;
const tools=el("div",null,bar,"toolbar");
action(tools,"Download checkpoint",()=>download(s,"capshr-checkpoint-"+s.session_id+".json"),true);
if(s.finalized_at){el("p","Finalized: "+s.finalized_at+" — judgments locked in this application.",bar);action(tools,"Export completed review",()=>download(exportReview(packet,hash,s),"capshr-completed-"+s.session_id+".json"));refreshProgress();return;}
action(tools,"Finalize completed review",()=>{check(Object.values(s.records).every(r=>r.completed_at&&ready(r)),"Complete all 48 scenarios before finalizing.");check(confirm("Finalize? This locks the review in the application. Completion is not a validation pass."),"Finalization cancelled.");s.updated_at=now();s.finalized_at=s.updated_at;try{localStorage.setItem(storageKey(),JSON.stringify(s));}catch{}download(exportReview(packet,hash,s),"capshr-completed-"+s.session_id+".json");render();});
action(tools,"Next incomplete",()=>{const i=s.order.findIndex(k=>!s.records[k].completed_at);check(i>=0,"All scenarios are complete.");s.position=i;active=0;save();render();},true);
const grid=el("div",null,bar,"casegrid");grid.id="casegrid";s.order.forEach((k,i)=>{const b=action(grid,String(i+1),()=>{s.position=i;active=0;save();render();},true);if(i===s.position)b.classList.add("selected");});refreshProgress();
const c=packet.cases.find(c=>c.case_id===s.order[s.position]),r=s.records[c.case_id];el("h2","Scenario "+(s.position+1)+" of 48",app);
context(app,c);const reference=el("section",null,app);el("h3","Instructions",reference);detail(reference,"Locked CAPS rules",packet.locked_caps_rules);detail(reference,"Grounded assessment procedure",packet.caps_assessment_rules);detail(reference,"Locked INT-001–022",packet.activity_rules);detail(reference,"Activity scope",packet.activity_scope);rubric(reference);
const stage=el("section",null,app);el("h2",r.initial.locked_at?"Stage A · committed independent interpretation":"Stage A · independent interpretation",stage);
if(!r.initial.locked_at){el("p","Decide from context before revealing any candidate output.",stage);CAPS.forEach(k=>field(stage,k+" expected activation","select",r.initial.caps[k],v=>{r.initial.caps[k]=v;update(r);},[["","Choose"],...INITIAL.map(v=>[v,v])]));field(stage,"Appropriate activity action / target or acceptable alternatives","textarea",r.initial.activity,v=>{r.initial.activity=v;update(r);});field(stage,"Independent contextual reasoning","textarea",r.initial.reason,v=>{r.initial.reason=v;update(r);});field(stage,"Uncertainty (optional)","textarea",r.initial.uncertainty,v=>{r.initial.uncertainty=v;update(r);});
action(stage,"Commit interpretation and reveal candidate",()=>{check(initialValid(r.initial),"Complete all initial decisions, activity and reasoning.");if(!confirm("Commit Stage A? It cannot be edited after candidate exposure."))return;r.initial.locked_at=now();save();render();});}
else{detail(stage,"Recorded interpretation (read-only)",r.initial);
const b=el("section",null,app);el("h2","Stage B · candidate adjudication",b);el("p","Candidate CAPS selection: "+(c.candidate_raw.caps_prompt_ids.join(", ")||"None"),b);
const tabs=el("div",null,b,"toolbar");CAPS.forEach((k,i)=>{const tab=action(tabs,k,()=>{active=i;render();},true);if(active===i)tab.classList.add("selected");});
const k=CAPS[active];el("h3",k,b);el("p",packet.locked_caps_rules[k],b);el("pre",JSON.stringify(c.candidate_raw.caps_assessments[k],null,2),b);el("h4","Cited trigger evidence",b);if(!c.trigger_evidence[k].length)el("p","No excerpts cited. An empty list may be appropriate for a truly absent trigger.",b);
c.trigger_evidence[k].forEach(ref=>{const x=el("div",null,b,"quote");const source=ref.turn_index===-1?{role:"user",content:c.scenario.user_input}:c.scenario.recent_conversation[ref.turn_index];el("strong","Source "+ref.turn_index+" · "+(source?.role||"unavailable"),x);el("p",ref.quote,x);detail(x,"Full source turn",source??"Unavailable");});
const cols=el("div",null,b,"columns");const left=el("div",null,cols),right=el("div",null,cols);finding(left,"Assessment correctness",r.human_findings[k],r);finding(right,"Evidence sufficiency",r.human_evidence_review[k],r);
const act=el("section",null,app);el("h3","Activity appropriateness · reused V3 recommendation",act);el("pre",JSON.stringify(c.candidate_raw.recommendation,null,2),act);detail(act,"Alternative candidates",c.candidate_raw.candidates);detail(act,"Activity signals",c.candidate_raw.activity_signals);finding(act,"Activity appropriateness",r.human_activity,r);
field(act,"Uncertainty / additional notes (required for MINOR_UNCERTAINTY or UNREVIEWABLE)","textarea",r.notes,v=>{r.notes=v;update(r);});
action(act,"Mark scenario complete",()=>{check(ready(r),"Complete all nine verdicts, nine explanations and any required uncertainty notes.");r.completed_at=now();save();refreshProgress();message("Scenario complete. Use Next incomplete or navigation.");});}
const nav=el("section",null,app);const prev=action(nav,"Previous",()=>{s.position--;active=0;save();render();},true);prev.disabled=s.position===0;const next=action(nav,"Next",()=>{s.position++;active=0;save();render();});next.disabled=s.position===47;
}
setup();
