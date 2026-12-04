"use strict";
// Hosted variant only. Load exactly the approved blind packet, without an upload.
const HOSTED_PACKET_SHA256="5f0e16ec90aefbfd3ec303cdbc307abe4c601ab2a18770b0121c870bf2938042";
async function loadHostedPacket(){
  try{
    message("Loading the 48 review scenarios...");
    check(globalThis.crypto?.subtle,"A secure HTTPS or localhost connection is required.");
    const response=await fetch("./blind_packet.json",{cache:"no-store",credentials:"same-origin",redirect:"error"});
    check(response.ok,"Review packet could not be loaded (HTTP "+response.status+").");
    const bytes=await response.arrayBuffer();
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
    check(digest===HOSTED_PACKET_SHA256,"Review packet integrity mismatch.");
    await loadPacket({arrayBuffer:async()=>bytes});
  }catch(e){
    message("Review unavailable: "+e.message+" Reload this page or contact the coordinator. Do not begin with a different packet.");
  }
}
loadHostedPacket();
