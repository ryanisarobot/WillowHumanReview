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
test("instructions and private packet link visible without javascript",()=>{const h=fs.readFileSync(path.join(__dirname,"index.html"),"utf8");assert.match(h,/Start here — reviewer instructions/);assert.match(h,/Download review JSON/);assert.match(h,/website\/int_review_data\.json\?raw=true/);assert.match(h,/id="packet-access"/);assert.match(h,/No candidate responses have been generated/);const root=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");assert.match(root,/href="\.\/int-review\/">Open INT final holdout review and instructions/);});
