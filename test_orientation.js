"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {webcrypto}=require("node:crypto");
class Element {
  constructor(tag){this.tagName=tag;this.children=[];this.value="";this.textContent="";this.hidden=false;this.disabled=false;this.checked=false;this.listeners={};}
  append(n){this.children.push(n);}
  insertBefore(n,ref){this.children.splice(this.children.indexOf(ref),0,n);}
  replaceChildren(){this.children=[];}
  setAttribute(k,v){this[k]=v;}
  addEventListener(k,fn){this.listeners[k]=fn;}
  scrollIntoView(){}
}
const all=(root)=>[root,...root.children.flatMap(all)];
const find=(root,tag,text)=>all(root).find(n=>n.tagName===tag&&n.textContent===text);
const labelControl=(root,text)=>find(root,"label",text).children.find(n=>["input","select","textarea"].includes(n.tagName));
function boot(){
  const app=new Element("main"),status=new Element("p");
  const sandbox={document:{getElementById:k=>k==="app"?app:status,createElement:t=>new Element(t)},crypto:webcrypto,localStorage:{setItem(){},getItem(){return null;}},source:fs.readFileSync("blind_packet.json","utf8"),rendered:0};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync("core.js","utf8"),sandbox);
  vm.runInContext(fs.readFileSync("review.js","utf8"),sandbox);
  vm.runInContext('packet=validatePacket(JSON.parse(source)); hash="test-hash"; render=()=>{rendered++;}; setup();',sandbox);
  return {app,status,sandbox};
}
test("new review opens mandatory orientation with the original technical references",()=>{
  const {app}=boot(),nodes=all(app);
  const o=nodes.find(n=>n.id==="reviewer-orientation"),s=nodes.find(n=>n.id==="reviewer-setup");
  assert.equal(o.hidden,false);assert.equal(s.hidden,true);
  assert.equal(find(o,"button","Continue to reviewer setup").disabled,true);
  assert.equal(all(o).filter(n=>n.tagName==="details"&&n.open).length,4);
  assert.ok(find(o,"h4","CAPS-001"));assert.ok(find(o,"h4","INT-022"));
  assert.ok(find(o,"h4","UNREVIEWABLE · ungraded"));
  assert.ok(find(app,"button","Resume local autosave"));
});
test("acknowledgment and practice required, new session remains compatible",async()=>{
  const {app,status,sandbox}=boot(),nodes=all(app);
  const o=nodes.find(n=>n.id==="reviewer-orientation"),s=nodes.find(n=>n.id==="reviewer-setup");
  const ack=all(o).find(n=>n.tagName==="input"&&n.type==="checkbox");
  const next=find(o,"button","Continue to reviewer setup"),begin=find(s,"button","Begin independent interpretation");
  await next.onclick();assert.equal(s.hidden,true);assert.match(status.textContent,/acknowledge/);
  ack.checked=true;ack.listeners.change();assert.equal(next.disabled,false);
  await next.onclick();assert.equal(s.hidden,false);assert.equal(o.hidden,true);assert.equal(begin.disabled,true);
  labelControl(s,"Reviewer name or assigned ID").value="Test reviewer";
  labelControl(s,"Have you seen expected labels, automated results or other reviewers' judgments?").value="NO";
  labelControl(s,"Are you using AI to make review judgments?").value="NO";
  await begin.onclick();assert.equal(sandbox.rendered,0);
  const a=labelControl(s,"Practice A"),b=labelControl(s,"Practice B"),checkPractice=find(s,"button","Check practice");
  a.value="ACTIVE";b.value="YES";await checkPractice.onclick();assert.equal(begin.disabled,true);
  b.value="NO";await checkPractice.onclick();assert.equal(begin.disabled,false);
  b.onchange();assert.equal(begin.disabled,true);
  await checkPractice.onclick();assert.equal(begin.disabled,false);
  await find(s,"button","Back to reviewer orientation").onclick();assert.equal(o.hidden,false);assert.equal(s.hidden,true);assert.equal(next.disabled,true);
  await begin.onclick();assert.equal(sandbox.rendered,0);
  ack.checked=true;ack.listeners.change();await next.onclick();
  await begin.onclick();assert.equal(sandbox.rendered,1);
  assert.equal(vm.runInContext("validateSession(packet,hash,session).reviewer.practice",sandbox),true);
  assert.equal(vm.runInContext("session.order.length",sandbox),48);
});
