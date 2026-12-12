// Keep the permanent website connected to this machine without sharing its private key.
import { createPrivateKey, sign } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, openSync, closeSync, unlinkSync } from "node:fs";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const site="https://pdf-studio-parth824.parth-globalsurat.chatgpt.site";
const root=path.resolve(import.meta.dirname,"..");
const runtime=path.join(root,".runtime");
const file=name=>path.join(runtime,name);
const key=createPrivateKey(readFileSync(file("public-site-key.pem")));
const stop=file("sharing-disabled");
const lock=file("bridge.pid");
const local="http://127.0.0.1:3000";
const state=()=>{try{return JSON.parse(readFileSync(file("tunnel.json"),"utf8"));}catch{return null;}};
function alive(pid){if(!Number.isInteger(pid)||pid<=0)return false;try{process.kill(pid,0);return true;}catch{return false;}}
function log(message){console.log(new Date().toISOString(),message);}
function launch(script){
  const output=openSync(file("public-launch.log"),"a");
  const child=spawn(process.execPath,[path.join(root,"scripts",script)],{cwd:root,windowsHide:true,detached:true,stdio:["ignore",output,output]});
  closeSync(output);
  child.unref();
}
async function connected(){
  const result=await fetch(local+"/api/qr",{signal:AbortSignal.timeout(4500)}).catch(()=>null);
  if(!result)return false;
  if(result.status!==401||!(await result.text()).includes("QR workspace key"))throw Error("Another service is using port 3000. Sharing paused.");
  return true;
}
async function register(url){
  if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url))throw Error("Invalid tunnel address.");
  const body=JSON.stringify({url,time:Date.now()});
  const sig=sign("sha256",Buffer.from(body),{key,dsaEncoding:"ieee-p1363"}).toString("base64");
  const response=await fetch(site+"/_host",{method:"POST",body,redirect:"error",headers:{"Content-Type":"application/json","X-Studio-Signature":sig},signal:AbortSignal.timeout(15000)});
  if(!response.ok||!(await response.json()).ok)throw Error("Website registration returned "+response.status);
}
async function update(){
  if(!await connected()){
    launch("serve-local.mjs");
    for(let i=0;i<30&&!existsSync(stop);i++){await wait(2000);if(await connected())break;}
    if(!await connected())throw Error("PDF Studio is still starting.");
  }
  if(existsSync(stop))return;
  let tunnel=state();
  if(tunnel&&alive(tunnel.pid)){
    const logs=readFileSync(tunnel.logFile,"utf8");
    if(logs.lastIndexOf("Unauthorized: Tunnel not found")>logs.lastIndexOf("Registered tunnel connection")){
      // Only the stop script checks executable identity before terminating the tunnel.
      await new Promise((resolve,reject)=>{
        const proc=spawn("powershell.exe",["-NoProfile","-ExecutionPolicy","Bypass","-File",path.join(root,"scripts/stop-tunnel.ps1"),"-Reconnect"],{cwd:root,windowsHide:true,stdio:"ignore"});
        proc.on("exit",code=>code===0?resolve():reject(Error("Unable to recycle expired tunnel.")));
        proc.on("error",reject);
      });
      tunnel=null;
    }
  }
  if(!tunnel||!alive(tunnel.pid)){
    if(existsSync(stop))return;
    launch("share-local.mjs");
    for(let i=0;i<45&&!existsSync(stop);i++){
      await wait(2000);
      tunnel=state();
      if(tunnel?.url&&alive(tunnel.pid)&&readFileSync(tunnel.logFile,"utf8").includes("Registered tunnel connection"))break;
    }
  }
  if(existsSync(stop))return;
  if(!tunnel?.url||!alive(tunnel.pid))throw Error("Waiting for a tunnel connection.");
  await register(tunnel.url);
  if(last!==tunnel.url){log("Connected to "+site);last=tunnel.url;}
}
let last="";
if(process.argv.includes("--once")){
  await update();
}else if(!existsSync(stop)){
  if(existsSync(lock)){
    if(alive(Number(readFileSync(lock,"utf8"))))process.exit(0);
    unlinkSync(lock);
  }
  writeFileSync(lock,String(process.pid),{flag:"wx"});
  try{
    while(!existsSync(stop)){
      try{await update();}catch(error){log(error.cause?.code||error.message);last="";}
      for(let i=0;i<(last?45:12)&&!existsSync(stop);i++)await wait(1000);
    }
  }finally{if(existsSync(lock)&&readFileSync(lock,"utf8")===String(process.pid))unlinkSync(lock);}
}
