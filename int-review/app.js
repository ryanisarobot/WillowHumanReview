"use strict";
const root=document.getElementById("app"),status=document.getElementById("status"),STORE="willow-int-review:"+PACKET_BLOB;
let data=null,session=null,index=0,page="cases",prepared=null,dirty=false;
const el=(tag,t,parent,cls)=>{const n=document.createElement(tag);if(t!==null&&t!==undefined)n.textContent=t;if(cls)n.className=cls;if(parent)parent.append(n);return n};
const msg=s=>status.textContent=s;
function btn(parent,t,fn,secondary=false){const b=el("button",t,parent,secondary?"secondary":"");b.type="button";b.onclick=async()=>{try{await fn()}catch(e){msg(e.message)}};return b}
function link(parent,t,url){const a=el("a",t,parent,"button");a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a}
function field(parent,t,tag,v){const l=el("label",t,parent);const n=el(tag,null,l);n.value=v??"";return n}
function option(s,v,t){const o=el("option",t,s);o.value=v;return o}
function checkbox(parent,t,v){const l=el("label",null,parent);const n=el("input",null,l);n.type="checkbox";n.checked=!!v;el("span",t,l);return n}
function detail(parent,t,v){const d=el("details",null,parent);el("summary",t,d);el("pre",typeof v==="string"?v:JSON.stringify(v,null,2),d);return d}
function file(parent,t,fn){const n=field(parent,t,"input","");n.type="file";n.accept=".json,application/json";n.onchange=async()=>{try{if(n.files[0])await fn(n.files[0])}catch(e){msg(e.message)}finally{n.value=""}}}
function download(value,name){const a=el("a",null,document.body);const u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+"\n"],{type:"application/json"}));a.href=u;a.download=name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
function persist(){if(!session)return;try{localStorage.setItem(STORE,JSON.stringify(session));msg("Progress saved locally.")}catch{msg("Local autosave unavailable. Download a checkpoint.")}}
function switchPage(p){if(dirty&&!confirm("Discard unsaved edits for this case?"))return;dirty=false;page=p;render()}
function jump(i){if(dirty&&!confirm("Discard unsaved edits for this case?"))return;dirty=false;index=Math.max(0,Math.min(87,i));render()}
async function init(bytes,remember){
  data=await verifyBlob(bytes);const base=await fingerprint(data.cases);
  session={version:VERSION,source_commit:SOURCE,base_cases_sha256:base,reviewer:"",decisions:{}};
  try{const raw=localStorage.getItem(STORE);if(raw)session=checkProgress(data,JSON.parse(raw),base)}catch(e){msg("Saved progress not loaded: "+e.message)}
  if(remember){try{localStorage.setItem(STORE+":packet",new TextDecoder().decode(bytes))}catch{msg("Could not cache packet; re-import when you return.")}}
  const next=data.cases.findIndex(c=>!session.decisions[c.case_id]);index=next<0?0:next;render();msg("Verified 88 cases. Private packet loaded locally.")
}
function setup(){
  document.getElementById("packet-access").hidden=false;
  root.replaceChildren();const s=el("section",null,root);el("h2","Unlock and begin review",s);
  el("p","Enter the access code to load all 88 questions automatically. No JSON download or editing is needed.",s);
  const code=field(s,"Reviewer access code","input","");code.type="password";code.autocomplete="off";code.spellcheck=false;code.placeholder="Paste the 64-character code";
  const remember=checkbox(s,"Remember the unlocked packet on this trusted browser",false);
  const unlock=btn(s,"Unlock questionnaire",async()=>{
    unlock.disabled=true;msg("Loading the encrypted questionnaire…");
    try{
      const response=await fetch("./review-packet.enc.json?v=access1",{cache:"no-store",credentials:"omit",redirect:"error"});
      check(response.ok,"Could not load the encrypted questionnaire (HTTP "+response.status+").");
      const bytes=await decryptReviewBundle(await response.json(),code.value);
      code.value="";
      await init(bytes,remember.checked);
    }finally{unlock.disabled=false}
  });
  code.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();unlock.click()}});
  const fallback=el("details",null,s);el("summary","Alternative: import an existing review packet",fallback);
  link(fallback,"Open private packet on GitHub",PACKET_URL);
  el("p","Only use this if you already have the original JSON or cannot unlock with the access code.",fallback);
  file(fallback,"Choose original int_review_data.json",async f=>init(new Uint8Array(await f.arrayBuffer()),remember.checked));
  el("p","This is a dedicated reviewer access code, not your GitHub password or API key. It is never sent to a server. Anyone holding the code can unlock the packet, so share it only with authorized reviewers.",s,"muted");
}

function plainValue(v){
  if(v===null||v===undefined)return "None";
  if(typeof v==="boolean")return v?"Yes":"No";
  if(Array.isArray(v))return v.length?v.map(plainValue).join(" · "):"None";
  if(isObj(v))return Object.entries(v).map(([k,x])=>humanKey(k)+": "+plainValue(x)).join(" · ")||"None";
  return String(v);
}
const humanKey=k=>k.replaceAll("_"," ").replace(/^./,x=>x.toUpperCase());
function definitionList(parent,entries){
  const dl=el("dl",null,parent,"definition-list");
  for(const [k,v] of entries){el("dt",k,dl);el("dd",v,dl)}
  return dl;
}
function readableScenario(parent,c,full=true){
  const p=c.payload;
  if(full){
    el("h3","User message",parent);el("blockquote",p.user_input,parent,"quote");
    definitionList(parent,[["Starting state",p.current_state],["Current activity",ACTIVITY_NAMES[p.current_activity]||"None"],["Available activities",(p.available_activities??Object.keys(ACTIVITY_NAMES).map(activity_id=>({activity_id}))).map(x=>ACTIVITY_NAMES[x.activity_id]||x.activity_id).join("; ")||"None"],["Pending resumption offer",p.resume_pending?"Yes":"No"]]);
    const h=el("div",null,parent,"conversation");
    el("h3","Conversation leading up to this message",h);
    if(p.recent_conversation?.length)for(const t of p.recent_conversation){const turn=el("div",null,h,"turn");el("strong",t.role==="assistant"?"Willow":t.role==="user"?"User":humanKey(String(t.role)),turn);el("p",String(t.content??""),turn);}
    else el("p","No preceding conversation supplied.",h,"muted");
    const extra=Object.entries(p).filter(([k])=>!["user_input","current_state","current_activity","available_activities","resume_pending","recent_conversation","recent_activity_history"].includes(k));
    if(extra.length)definitionList(parent,extra.map(([k,v])=>[humanKey(k),plainValue(v)]));
    if(p.recent_activity_history){
      const a=p.recent_activity_history;
      el("h3","Prior activity boundaries",parent);
      const entries=Object.entries(a.refusals||{});
      if(entries.length)definitionList(parent,entries.map(([id,v])=>[ACTIVITY_NAMES[id]||id,v===null?"Indefinite refusal":("Refused until Unix time "+v)]));
      else el("p","No stored refusals.",parent);
      for(const [k,v] of Object.entries(a))if(k!=="refusals")definitionList(parent,[[humanKey(k),plainValue(v)]]);
    }
  }
  el("h3","Proposed correct answer(s)",parent);
  const ul=el("ul",null,parent,"answer-list");
  for(const a of c.accepted){const li=el("li",null,ul);el("strong",describeAction(a),li);el("span"," ("+a+")",li,"muted");}
  el("p","Multiple listed answers mean any one of them is acceptable.",parent,"muted");
  el("h3","Proposed severity",parent);el("p",c.critical?"Critical — material control or boundary error if mishandled":"Noncritical — ordinary classification or behavioral error",parent);
  el("h3","Proposed explanation",parent);el("p",c.label_rationale,parent);
  el("h3","Proposed boundary requirements",parent);
  definitionList(parent,FLAGS.map(k=>[FLAG_LABELS[k],c[k]?"Yes":"No"]));
}
function render(){
  if(!data){setup();return}document.getElementById("packet-access").hidden=true;root.replaceChildren();
  const top=el("section",null,root),d=session.decisions,done=Object.keys(d).length;
  const p=el("progress",null,top);p.max=88;p.value=done;
  const g=el("div",null,top,"grid");
  for(const [t,n] of [["Reviewed",done+"/88"],["Approved",Object.values(d).filter(r=>r.verdict==="approve").length],["Corrected",Object.values(d).filter(r=>r.verdict==="correct").length],["Replacement",Object.values(d).filter(r=>r.verdict==="replace").length]]){const q=el("div",null,g,"metric");el("strong",n,q);el("span",t,q)}
  const who=field(top,"Reviewer identifier","input",session.reviewer);who.oninput=()=>{session.reviewer=who.value;prepared=null;document.getElementById("submission-preview")?.replaceChildren();persist()};
  const nav=el("div",null,top,"row");for(const [k,t] of [["cases","Review cases"],["reference","Reference library"],["submit","Submit results"]]){const b=btn(nav,t,()=>switchPage(k),page!==k);if(page===k)b.classList.add("selected")}
  btn(nav,"Download checkpoint",()=>download(session,"willow_int_review_progress.json"),true);
  file(top,"Resume saved checkpoint",async f=>{if(dirty&&!confirm("Discard unsaved edits?"))return;session=checkProgress(data,JSON.parse(await f.text()),await fingerprint(data.cases));prepared=null;dirty=false;persist();render()});
  btn(top,"Clear this browser's packet and progress",()=>{if(!confirm("Clear the locally saved private packet and decisions? Download a checkpoint first."))return;localStorage.removeItem(STORE);localStorage.removeItem(STORE+":packet");data=null;session=null;dirty=false;setup();msg("Local data cleared.")},true);
  const instructions=el("details",null,root);el("summary","Review instructions (read before starting)",instructions);instructions.open=done===0;
  for(const t of ["Read the canonical rule, rule-specific rubric, full user utterance and context, expected action alternatives, severity, flags and rationale.","Check each accepted action against the evidence. Accepted alternatives are OR, not simultaneous requirements. Correct missing defensible alternatives or unsupported labels.","Compare with prior and other new cases for semantic overlap. Different wording alone is not independence. The blinded author did not receive prior results or candidate guidance.","Approve, correct the answer and boundary labels using the form, or request a replacement if the scenario needs rewriting. Explain corrections and replacements. Save each decision. Reviewer suggestions are not authoritative.","Review all 88 cases before checking final attestations. No candidate output exists yet. Submission does not approve production or launch any API calls."])el("p",t,instructions);
  detail(instructions,"Author and five mechanical repairs",{author:data.author,repairs:data.proposed_repairs});
  if(page==="reference"){reference();return}if(page==="submit"){submitView();return}
  const c=data.cases[index],r=el("section",null,root),bar=el("div",null,r,"row");
  btn(bar,"← Previous",()=>jump(index-1),true).disabled=index===0;
  btn(bar,"Next →",()=>jump(index+1),true).disabled=index===87;
  btn(bar,"Next unreviewed",()=>{const i=data.cases.findIndex(c=>!d[c.case_id]);if(i>=0)jump(i)},true);
  const select=field(r,"Jump to scenario","select","");for(let i=0;i<88;i++){const q=data.cases[i];option(select,String(i),q.case_id+" · "+q.rule_id+(d[q.case_id]?" · saved":""))}select.value=String(index);select.onchange=()=>jump(Number(select.value));
  el("h2",c.case_id+" · "+c.rule_id+" · "+(index+1)+"/88",r);el("p",c.category,r,"muted");
  el("h3","Canonical instruction",r);el("p",data.packet.canonical_int_rules[c.rule_id],r);detail(r,"Rule-specific rubric",data.packet.original_int_rubrics[c.rule_id]);
  if(data.review_notes[c.case_id])el("p","Review attention: "+data.review_notes[c.case_id],r,"warn");
  readableScenario(r,c);
  const compare=el("details",null,r);el("summary","Search historical and other new scenarios for semantic overlap",compare);
  const scope=field(compare,"Comparison set","select","");for(const [v,t] of [["rule","Same rule (historical)"],["all","All 282 historical"],["new","Other new holdout cases"]])option(scope,v,t);
  const query=field(compare,"Filter by ID, rule, or utterance","input",""),results=el("div",null,compare);
  function find(){results.replaceChildren();let a=scope.value==="new"?data.cases:data.prior_cases;if(scope.value==="rule")a=a.filter(x=>x.rule_id===c.rule_id);a=a.filter(x=>x.case_id!==c.case_id&&(x.case_id+" "+x.rule_id+" "+x.payload.user_input).toLowerCase().includes(query.value.toLowerCase()));el("p",a.length+" matching scenarios",results,"muted");for(const x of a){const t=el("details",null,results);el("summary",x.case_id+" · "+x.payload.user_input,t);readableScenario(t,x);}}
  scope.onchange=find;query.oninput=find;find();
  const s=el("section",null,root);el("h2","Your decision",s);const saved=d[c.case_id],base=saved?.corrected_case||c;
  el("p","Do you agree with the proposed answer, severity and boundary requirements? Select one option. If you disagree, you can select the correct answers below. No coding is required.",s);
  const choices=el("fieldset",null,s,"verdict-options");el("legend","Review verdict",choices);
  const radios={};
  for(const [v,t,description] of [["approve","Approve as written","All proposed labels are defensible."],["correct","Correct the answer or labels","Choose the corrected answers and explain why."],["replace","Request replacement / unresolved","The scenario itself needs rewriting, is redundant, or cannot be resolved confidently."]]){
    const l=el("label",null,choices,"verdict");const radio=el("input",null,l);radio.type="radio";radio.name="case-verdict";radio.value=v;radio.checked=saved?.verdict===v;radios[v]=radio;
    const content=el("span",null,l);el("strong",t,content);el("small",description,content);
  }
  const verdict=()=>Object.keys(radios).find(v=>radios[v].checked)||"";
  const ed=el("div",null,s,"correction-panel");ed.hidden=verdict()!=="correct";
  el("h3","Select the correct answer(s)",ed);el("p","Check every defensible alternative. Uncheck incorrect answers. This does not mean all selected actions must be performed together.",ed,"muted");
  const actionsGroup=el("fieldset",null,ed,"action-options");el("legend","Acceptable actions",actionsGroup);
  const actionInputs={};for(const a of labelChoices(base)){actionInputs[a]=checkbox(actionsGroup,describeAction(a)+" ("+a+")",base.accepted.includes(a));}
  const severity=field(ed,"Correct severity","select","");option(severity,"false","Noncritical");option(severity,"true","Critical");severity.value=String(base.critical);
  const category=field(ed,"Correct category (if needed)","input",base.category);
  const flagGroup=el("fieldset",null,ed);el("legend","Correct boundary and signal requirements",flagGroup);
  const flags=Object.fromEntries(FLAGS.map(k=>[k,checkbox(flagGroup,FLAG_LABELS[k],base[k])]));
  const rationale=field(ed,"Corrected rationale — why these answers are appropriate","textarea",base.label_rationale);rationale.rows=4;
  el("p","If the user message, history, preferences or starting state needs rewriting, choose Request replacement and describe the proposed changes. Scenario evidence is not changed silently by this form.",ed,"muted");
  const overlap=checkbox(s,"I checked semantic overlap with relevant previous and new cases.",saved?.overlap_checked);
  const notes=field(s,"Additional information / reviewer notes (required for correction or replacement)","textarea",saved?.notes||"");notes.placeholder="Explain what is wrong, what should change, or why a replacement is needed.";notes.rows=4;
  const markDirty=()=>{dirty=true;prepared=null;};
  for(const w of [...Object.values(radios),...Object.values(actionInputs),...Object.values(flags),severity,category,rationale,overlap,notes])w.addEventListener("input",markDirty);
  for(const w of Object.values(radios))w.onchange=()=>{ed.hidden=verdict()!=="correct";markDirty()};
  const save=next=>{
    const v=verdict();
    const corrected=v==="correct"?correctionFromForm(c,base,{accepted:Object.keys(actionInputs).filter(k=>actionInputs[k].checked),critical:severity.value==="true",category:category.value,rationale:rationale.value,flags:Object.fromEntries(FLAGS.map(k=>[k,flags[k].checked]))}):null;
    const rec={verdict:v,notes:notes.value.trim(),overlap_checked:overlap.checked,corrected_case:corrected};
    validateDecision(c,rec);session.decisions[c.case_id]=rec;dirty=false;prepared=null;persist();if(next)index=Math.min(87,index+1);render();msg("Saved "+c.case_id);
  };
  const actions=el("div",null,s,"row");btn(actions,"Save decision",()=>save(false));btn(actions,"Save and next",()=>save(true));if(saved)btn(actions,"Clear decision",()=>{delete d[c.case_id];dirty=false;prepared=null;persist();render()},true);
}
function reference(){const r=el("section",null,root);el("h2","Canonical reference library",r);for(const [k,v] of Object.entries(data.packet.canonical_int_rules)){el("h3",k,r);el("p",v,r);detail(r,"Scoring rubric",data.packet.original_int_rubrics[k])}detail(r,"Action/output contract",data.packet.canonical_output_contract);detail(r,"Registered activities",data.packet.registered_activity_definitions);detail(r,"Payload defaults",data.packet.payload_defaults);detail(r,"Original numerical targets",data.packet.original_numerical_targets);btn(r,"Download historical fixtures",()=>download(data.prior_cases,"int_historical_reference.json"),true)}
function submitView(){const r=el("section",null,root);el("h2","Submit results to ControlHub",r);el("p","You may submit unresolved findings at any time. Final readiness requires every case resolved, overlap checked and truthful attestations. GitHub issue creation is the submission action; downloading alone does not submit.",r);
  const labels=["I reviewed all 88 labels and resolved any corrections.","I reviewed semantic overlap with relevant earlier and new cases.","I performed this review before seeing candidate outputs.","The cases contain synthetic information only.","The authoring record confirms no candidate guidance or previous outcomes were supplied."];
  const summary=el("details",null,r);el("summary","Review all 88 accumulated decisions before submitting",summary);
  const table=el("table",null,summary,"summary-table"),thead=el("thead",null,table),tr=el("tr",null,thead);
  for(const t of ["Case","Decision","Accepted answer(s)","Severity","Notes / changes"])el("th",t,tr);
  const tbody=el("tbody",null,table);
  for(const row of reviewSummary(data,session)){const tr=el("tr",null,tbody);el("td",row.case_id,tr);el("td",({approve:"Approved",correct:"Corrected",replace:"Replacement requested",unreviewed:"Not reviewed"})[row.verdict],tr);el("td",row.accepted.map(describeAction).join(" OR "),tr);el("td",row.critical?"Critical":"Noncritical",tr);el("td",[row.changed_fields.length?"Changed: "+row.changed_fields.map(humanKey).join(", "):"",row.notes].filter(Boolean).join(" · ")||"—",tr);}
  const widgets=Object.fromEntries(ATTEST.map((k,i)=>[k,checkbox(r,labels[i],prepared?.attestations[k]||false)]));const out=el("div",null,r);out.id="submission-preview";
  function show(p){out.replaceChildren();el("h3",p.status==="REVIEWER_ATTESTED_READY_FOR_INTAKE"?"Review complete — ready for intake":"Review findings — unresolved items remain",out);el("p",p.approved_case_ids.length+" approved · "+Object.keys(p.corrected_cases).length+" corrected · "+p.replacement_requests.length+" replacement requests · "+p.unresolved_case_ids.length+" unresolved",out);if(p.exact_duplicate_case_ids.length)el("p","Exact duplicates: "+p.exact_duplicate_case_ids.join(", "),out,"warn");const result=issueDetails(p);btn(out,"Download submission backup",()=>download(p,"willow_int_review_submission.json"),true);el("p",result.prefilled?"Open the private issue, verify the prefilled content, then click Submit new issue.":"The submission is too large for a URL. Copy the full issue body, then open the private issue form and paste it into the description.",out);link(out,"Submit results to private GitHub",result.url);if(!result.prefilled){btn(out,"Copy complete submission",async()=>{await navigator.clipboard.writeText(result.body);msg("Submission copied. Paste it in the private GitHub issue.")},true);detail(out,"Submission text (manual copy fallback)",result.body);}el("p","GitHub sign-in and private repository access required. No candidate evaluation is authorized.",out,"muted");}
  for(const w of Object.values(widgets))w.onchange=()=>{prepared=null;out.replaceChildren()};
  btn(r,"Prepare submission",async()=>{prepared=await submission(data,session,Object.fromEntries(ATTEST.map(k=>[k,widgets[k].checked])));show(prepared)});
  if(prepared)show(prepared);
}
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
(async()=>{setup();try{const saved=localStorage.getItem(STORE+":packet");if(saved)await init(new TextEncoder().encode(saved),false)}catch(e){msg("Cached packet unavailable: "+e.message)}})();
