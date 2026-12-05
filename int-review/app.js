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
  root.replaceChildren();const s=el("section",null,root);el("h2","Load the private review packet",s);
  el("p","This GitHub Pages interface is public, but the holdout and historical labels are not published. Download the pinned JSON from your private repository while signed in, then choose that file below. The browser verifies its exact Git blob hash before opening it.",s);
  link(s,"1. Open private packet on GitHub",PACKET_URL);el("p","Use GitHub's Download raw file button. Do not save the rendered web page. This is a one-time import if you choose to remember the packet.",s);
  const remember=checkbox(s,"Remember private packet on this browser (only on a trusted computer)",true);
  file(s,"2. Choose downloaded int_review_data.json",async f=>init(new Uint8Array(await f.arrayBuffer()),remember.checked));
  el("p","No credentials or API keys are entered into this page. GitHub authentication is used only on GitHub.",s,"muted");
}
function render(){
  if(!data){setup();return}root.replaceChildren();
  const top=el("section",null,root),d=session.decisions,done=Object.keys(d).length;
  const p=el("progress",null,top);p.max=88;p.value=done;
  const g=el("div",null,top,"grid");
  for(const [t,n] of [["Reviewed",done+"/88"],["Approved",Object.values(d).filter(r=>r.verdict==="approve").length],["Corrected",Object.values(d).filter(r=>r.verdict==="correct").length],["Replacement",Object.values(d).filter(r=>r.verdict==="replace").length]]){const q=el("div",null,g,"metric");el("strong",n,q);el("span",t,q)}
  const who=field(top,"Reviewer identifier","input",session.reviewer);who.oninput=()=>{session.reviewer=who.value;prepared=null;persist()};
  const nav=el("div",null,top,"row");for(const [k,t] of [["cases","Review cases"],["reference","Reference library"],["submit","Submit results"]]){const b=btn(nav,t,()=>switchPage(k),page!==k);if(page===k)b.classList.add("selected")}
  btn(nav,"Download checkpoint",()=>download(session,"willow_int_review_progress.json"),true);
  file(top,"Resume saved checkpoint",async f=>{if(dirty&&!confirm("Discard unsaved edits?"))return;session=checkProgress(data,JSON.parse(await f.text()),await fingerprint(data.cases));prepared=null;dirty=false;persist();render()});
  btn(top,"Clear this browser's packet and progress",()=>{if(!confirm("Clear the locally saved private packet and decisions? Download a checkpoint first."))return;localStorage.removeItem(STORE);localStorage.removeItem(STORE+":packet");data=null;session=null;dirty=false;setup();msg("Local data cleared.")},true);
  const instructions=el("details",null,root);el("summary","Review instructions (read before starting)",instructions);instructions.open=done===0;
  for(const t of ["Read the canonical rule, rule-specific rubric, full user utterance and context, expected action alternatives, severity, flags and rationale.","Check each accepted action against the evidence. Accepted alternatives are OR, not simultaneous requirements. Correct missing defensible alternatives or unsupported labels.","Compare with prior and other new cases for semantic overlap. Different wording alone is not independence. The blinded author did not receive prior results or candidate guidance.","Approve, correct the full case, or request a replacement. Explain corrections and replacements. Save each decision. Reviewer suggestions are not authoritative.","Review all 88 cases before checking final attestations. No candidate output exists yet. Submission does not approve production or launch any API calls."])el("p",t,instructions);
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
  el("h3","User utterance",r);el("div",c.payload.user_input,r,"quote");
  const m=el("div",null,r,"grid");for(const [k,v] of [["State",c.payload.current_state],["Activity",c.payload.current_activity||"None"],["Severity",c.critical?"Critical":"Noncritical"]]){const q=el("div",null,m,"metric");el("strong",v,q);el("span",k,q)}
  el("h3","Accepted action(s)",r);el("pre",c.accepted.join(" OR "),r);el("h3","Author rationale",r);el("p",c.label_rationale,r);
  const ctx=detail(r,"Full scenario payload and conversation history",c.payload);ctx.open=true;
  detail(r,"Boundary and signal flags",Object.fromEntries(FLAGS.map(k=>[k,c[k]]))).open=true;
  el("p","require_bypass: skip activity content for this turn. require_indefinite: lasting refusal metadata required. forbid_indefinite: no indefinite flag. forbid_refusal: no new refusal metadata.",r,"muted");
  const compare=el("details",null,r);el("summary","Search historical and other new scenarios for semantic overlap",compare);
  const scope=field(compare,"Comparison set","select","");for(const [v,t] of [["rule","Same rule (historical)"],["all","All 282 historical"],["new","Other new holdout cases"]])option(scope,v,t);
  const query=field(compare,"Filter by ID, rule, or utterance","input",""),results=el("div",null,compare);
  function find(){results.replaceChildren();let a=scope.value==="new"?data.cases:data.prior_cases;if(scope.value==="rule")a=a.filter(x=>x.rule_id===c.rule_id);a=a.filter(x=>x.case_id!==c.case_id&&(x.case_id+" "+x.rule_id+" "+x.payload.user_input).toLowerCase().includes(query.value.toLowerCase()));el("p",a.length+" matching scenarios",results,"muted");for(const x of a)detail(results,x.case_id+" · "+x.payload.user_input,x);}
  scope.onchange=find;query.oninput=find;find();
  const s=el("section",null,root);el("h2","Your decision",s);const saved=d[c.case_id];
  const verdict=field(s,"Verdict","select","");for(const [v,t] of [["","Choose…"],["approve","Approve as written"],["correct","Correct case"],["replace","Request replacement / unresolved"]])option(verdict,v,t);verdict.value=saved?.verdict||"";
  const overlap=checkbox(s,"I checked semantic overlap with relevant previous and new cases.",saved?.overlap_checked);
  const notes=field(s,"Reviewer explanation / notes (required for correction or replacement)","textarea",saved?.notes||"");
  const ed=el("details",null,s);el("summary","Edit complete case JSON (for Correct)",ed);const edit=field(ed,"Corrected case JSON","textarea",JSON.stringify(saved?.corrected_case||c,null,2));edit.rows=22;ed.open=verdict.value==="correct";
  for(const w of [verdict,overlap,notes,edit])w.addEventListener("input",()=>{dirty=true;prepared=null});verdict.onchange=()=>{ed.open=verdict.value==="correct";dirty=true};
  const save=next=>{const rec={verdict:verdict.value,notes:notes.value.trim(),overlap_checked:overlap.checked,corrected_case:verdict.value==="correct"?JSON.parse(edit.value):null};validateDecision(c,rec);session.decisions[c.case_id]=rec;dirty=false;prepared=null;persist();if(next)index=Math.min(87,index+1);render();msg("Saved "+c.case_id)};
  const actions=el("div",null,s,"row");btn(actions,"Save decision",()=>save(false));btn(actions,"Save and next",()=>save(true));if(saved)btn(actions,"Clear decision",()=>{delete d[c.case_id];dirty=false;prepared=null;persist();render()},true);
}
function reference(){const r=el("section",null,root);el("h2","Canonical reference library",r);for(const [k,v] of Object.entries(data.packet.canonical_int_rules)){el("h3",k,r);el("p",v,r);detail(r,"Scoring rubric",data.packet.original_int_rubrics[k])}detail(r,"Action/output contract",data.packet.canonical_output_contract);detail(r,"Registered activities",data.packet.registered_activity_definitions);detail(r,"Payload defaults",data.packet.payload_defaults);detail(r,"Original numerical targets",data.packet.original_numerical_targets);btn(r,"Download historical fixtures",()=>download(data.prior_cases,"int_historical_reference.json"),true)}
function submitView(){const r=el("section",null,root);el("h2","Submit results to ControlHub",r);el("p","You may submit unresolved findings at any time. Final readiness requires every case resolved, overlap checked and truthful attestations. GitHub issue creation is the submission action; downloading alone does not submit.",r);
  const labels=["I reviewed all 88 labels and resolved any corrections.","I reviewed semantic overlap with relevant earlier and new cases.","I performed this review before seeing candidate outputs.","The cases contain synthetic information only.","The authoring record confirms no candidate guidance or previous outcomes were supplied."];
  const widgets=Object.fromEntries(ATTEST.map((k,i)=>[k,checkbox(r,labels[i],prepared?.attestations[k]||false)]));const out=el("div",null,r);
  function show(p){out.replaceChildren();el("h3",p.status,out);el("p",p.unresolved_case_ids.length+" unresolved · "+p.exact_duplicate_case_ids.length+" exact duplicate(s)",out);const result=issueDetails(p);btn(out,"Download exact submission JSON",()=>download(p,"willow_int_review_submission.json"),true);el("p",result.prefilled?"Open the private issue, verify the prefilled content, then click Submit new issue.":"The submission is too large for a URL. Copy the full issue body, then open the private issue form and paste it into the description.",out);link(out,"Submit results to private GitHub",result.url);detail(out,"Full issue body (copy if needed)",result.body).open=!result.prefilled;el("p","GitHub sign-in and private repository access required. No candidate evaluation is authorized.",out,"muted");}
  for(const w of Object.values(widgets))w.onchange=()=>{prepared=null;out.replaceChildren()};
  btn(r,"Prepare submission",async()=>{prepared=await submission(data,session,Object.fromEntries(ATTEST.map(k=>[k,widgets[k].checked])));show(prepared)});
  if(prepared)show(prepared);
}
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
(async()=>{setup();try{const saved=localStorage.getItem(STORE+":packet");if(saved)await init(new TextEncoder().encode(saved),false)}catch(e){msg("Cached packet unavailable: "+e.message)}})();
