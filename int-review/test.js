"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {canonical,validateCorrection,validateDecision,checkProgress,submission,issueDetails,fingerprint,FLAGS,ATTEST,VERSION,SOURCE}=require("./core.js");
const c={case_id:"FINAL-001",rule_id:"INT-001",category:"ordinary",critical:false,payload:{current_state:"IDLE",current_activity:null,user_input:"Synthetic question"},accepted:["NONE"],label_rationale:"ordinary",...Object.fromEntries(FLAGS.map(k=>[k,false]))};
test("Python canonical representation",()=>assert.equal(canonical({z:[true,null,"é"],a:{x:1}}),'{"a": {"x": 1}, "z": [true, null, "é"]}'));
test("contradictory flags rejected",()=>assert.throws(()=>validateCorrection(c,{...c,require_indefinite:true,forbid_refusal:true})));
test("overlap required",()=>assert.throws(()=>validateDecision(c,{verdict:"approve",notes:"",overlap_checked:false,corrected_case:null})));
test("submission remains gated",async()=>{const d={cases:[c],prior_cases:[]};const s={version:VERSION,source_commit:SOURCE,base_cases_sha256:await fingerprint(d.cases),reviewer:"test",decisions:{}};const a=Object.fromEntries(ATTEST.map(k=>[k,true]));let p=await submission(d,s,a);assert.equal(p.status,"REVIEW_FINDINGS_PENDING");assert.equal(p.paid_candidate_execution_authorized,false);s.decisions[c.case_id]={verdict:"approve",notes:"",overlap_checked:true,corrected_case:null};p=await submission(d,s,a);assert.equal(p.status,"REVIEWER_ATTESTED_READY_FOR_INTAKE");assert.equal(p.production_approved,false);assert.equal(p.final_cases_sha256,s.base_cases_sha256);assert.ok(issueDetails(p).prefilled)});
test("long result fallback",()=>assert.equal(issueDetails({status:"REVIEW_FINDINGS_PENDING",notes:"x".repeat(10000)}).prefilled,false));
test("incorrect checkpoint rejected",()=>assert.throws(()=>checkProgress({cases:[c]},{version:VERSION,source_commit:SOURCE,base_cases_sha256:"bad",decisions:{}},"good")));

const fs=require("node:fs"),path=require("node:path");
test("instructions and private access code link visible without javascript",()=>{const h=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");assert.match(h,/Start here — reviewer instructions/);assert.match(h,/Get reviewer access code/);assert.match(h,/website\/int_review_access_code\.txt/);assert.match(h,/id="packet-access"/);assert.match(h,/No candidate responses have been generated/);const root=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");assert.match(root,/href="\.\/int-review\/">Open INT final holdout review and instructions/);});

const {describeAction,labelChoices,correctionFromForm,reviewSummary}=require("./core.js");
test("structured answer choices respect available targets",()=>{const o={...c,payload:{...c.payload,available_activities:[{activity_id:"TESTACT"}]}};assert.ok(labelChoices(o).includes("START:TESTACT"));assert.ok(!labelChoices(o).includes("START:OTHER"));assert.ok(describeAction("EMBED:TESTACT").includes("real memories"));});
test("form creates complete corrected case without changing scenario",()=>{const fields={accepted:["EMBED:TESTACT"],critical:true,category:"embedded",rationale:"One memory cue",flags:Object.fromEntries(FLAGS.map(k=>[k,false]))};const next=correctionFromForm(c,c,fields);assert.deepEqual(next.payload,c.payload);assert.deepEqual(next.accepted,fields.accepted);assert.equal(next.critical,true);assert.equal(c.accepted[0],"NONE");assert.equal(next.case_id,c.case_id);validateDecision(c,{verdict:"correct",notes:"Correction",overlap_checked:true,corrected_case:next});});
test("invalid form selection rejected",()=>assert.throws(()=>correctionFromForm(c,c,{accepted:[],critical:false,category:c.category,rationale:c.label_rationale,flags:Object.fromEntries(FLAGS.map(k=>[k,false]))})));
test("accumulated review summary lists all cases and changes",()=>{const next={...c,accepted:["START:TESTACT"],critical:true};const d={cases:[c,{...c,case_id:"FINAL-002"}]};const s={decisions:{[c.case_id]:{verdict:"correct",notes:"Changed",overlap_checked:true,corrected_case:next}}};const rows=reviewSummary(d,s);assert.deepEqual(rows[0].changed_fields,["accepted","critical"]);assert.equal(rows[0].notes,"Changed");assert.equal(rows[1].verdict,"unreviewed");});
test("no raw case JSON editing in the reviewer form",()=>{const a=fs.readFileSync(path.join(__dirname,"app.js"),"utf8");assert.doesNotMatch(a,/Corrected case JSON|Edit complete case JSON/);assert.match(a,/Select the correct answer\(s\)/);assert.match(a,/correctionFromForm/);assert.match(a,/Review all 88 accumulated decisions/);});

const {decryptReviewBundle,PACKET_BLOB}=require("./core.js");
const cryptoNode=require("node:crypto"),zlib=require("node:zlib");
test("access code decrypts and decompresses an encrypted packet",async()=>{
  const raw=Buffer.from('{"test":"synthetic"}'),key=cryptoNode.randomBytes(32),iv=cryptoNode.randomBytes(12);
  const cipher=cryptoNode.createCipheriv("aes-256-gcm",key,iv);
  const enc=Buffer.concat([cipher.update(zlib.gzipSync(raw)),cipher.final(),cipher.getAuthTag()]);
  const b={version:"INT-FINAL-002C-access-v1",packet_blob:PACKET_BLOB,algorithm:"AES-256-GCM",compression:"gzip",iv:iv.toString("base64"),ciphertext:enc.toString("base64")};
  assert.equal(Buffer.from(await decryptReviewBundle(b,key.toString("hex"))).toString(),raw.toString());
  await assert.rejects(decryptReviewBundle(b,"0".repeat(64)),/incorrect or encrypted packet damaged/);
  await assert.rejects(decryptReviewBundle(b,"short"),/64-character/);
});
test("public deployment contains only encrypted review packet",()=>{const b=JSON.parse(fs.readFileSync(path.join(__dirname,"review-packet.enc.json"),"utf8"));assert.deepEqual(Object.keys(b).sort(),["algorithm","ciphertext","compression","iv","packet_blob","version"]);assert.equal(b.packet_blob,PACKET_BLOB);assert.equal(b.algorithm,"AES-256-GCM");assert.equal(Buffer.from(b.iv,"base64").length,12);assert.ok(Buffer.from(b.ciphertext,"base64").length>10000);});
