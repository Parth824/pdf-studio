const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Merge and convert files, create QR codes, and download public videos with PDF Studio."><title>PDF Studio — PDF tools, file conversion and QR codes</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/studio.css"></head><body><div id="status" role="status" hidden style="padding:12px 20px;background:#fff1de;color:#694214;text-align:center;font:15px/1.5 system-ui">The processing computer is offline. You can still <a href="/qr-generator" style="text-decoration:underline">download static QR codes</a>. Other tools will return when it reconnects.</div><div id="root"></div><script type="module" src="/studio.js"></script></body></html>`;
const headers={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
const reply=(text,type="text/plain",status=200)=>new Response(text,{status,headers:{...headers,"Content-Type":type+"; charset=utf-8"}});
const json=(data,status=200)=>reply(JSON.stringify(data),"application/json",status);
const urlPattern=/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;
async function register(request,env){
  if(request.method!=="POST" || Number(request.headers.get("content-length")||10000)>1024)return reply("Invalid request",undefined,400);
  const body=await request.text();
  if(body.length>1024)return reply("Invalid request",undefined,400);
  let record;
  try{
    const key=await crypto.subtle.importKey("jwk",assets.key,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const sig=Uint8Array.from(atob(request.headers.get("x-studio-signature")||""),c=>c.charCodeAt(0));
    if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,sig,new TextEncoder().encode(body)))return reply("Access denied",undefined,403);
    record=JSON.parse(body);
    if(!Number.isSafeInteger(record.time)||Math.abs(Date.now()-record.time)>120000||!urlPattern.test(record.url))throw Error();
  }catch{return reply("Invalid registration",undefined,400);}
  await env.BUCKET.put("host.json",JSON.stringify({url:record.url,time:Date.now()}));
  return json({ok:true});
}
async function host(env){
  const item=await env.BUCKET.get("host.json");
  if(!item)return null;
  const record=await item.json();
  return urlPattern.test(record.url)&&Date.now()-record.time<180000?record.url:null;
}
function offline(path){
  if(path.startsWith("/q/"))return reply('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>PDF Studio</title><main style="max-width:480px;margin:15vh auto;padding:20px;font:18px/1.6 system-ui;color:#23352b"><h1>Content temporarily offline</h1><p>The hosting computer is disconnected. Try this same QR code again later.</p><a href="">Try again</a></main>',"text/html",503);
  return json({error:"The processing computer is offline. Please try again when it reconnects.",routes:{},engines:{},engine:false},503);
}
export default {async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(path==="/_host")return register(request,env);
  if(path==="/connection")return json({online:!!await host(env)});
  if(path==="/studio.js")return reply(assets.js,"application/javascript");
  if(path==="/studio.css")return reply(assets.css,"text/css");
  if(path==="/icon.svg")return reply(assets.icon,"image/svg+xml");
  if(!/^\/api\/(convert|process|video|qr|health)$/.test(path)&&!/^\/q\/[a-f0-9]{24}$/.test(path)){
    if(path.startsWith("/api/")||path.startsWith("/q/"))return reply("Not found",undefined,404);
    return reply(html,"text/html");
  }
  const origin=request.headers.get("origin");
  if(origin&&origin!==url.origin)return json({error:"Cross-origin requests are not allowed."},403);
  const dest=await host(env);
  if(!dest)return offline(path);
  const fields=new Headers();
  for(const key of ["accept","content-type","range","x-qr-key","user-agent"])if(request.headers.has(key))fields.set(key,request.headers.get(key));
  if(path.startsWith("/q/")){
    const cookie=(request.headers.get("cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith("qr_"+path.slice(3)+"="));
    if(cookie)fields.set("cookie",cookie);
  }
  try{
    const upstream=await fetch(dest+path+url.search,{method:request.method,body:request.body,headers:fields,redirect:"manual"});
    if([502,503,504,530].includes(upstream.status)&&!upstream.headers.get("content-type")?.includes("application/json"))return offline(path);
    const out=new Headers(headers);
    for(const name of ["content-type","content-disposition","content-security-policy","accept-ranges","content-range","location","retry-after"])if(upstream.headers.has(name))out.set(name,upstream.headers.get(name));
    const cookie=upstream.headers.get("set-cookie");
    if(cookie&&path.startsWith("/q/")&&cookie.startsWith("qr_"+path.slice(3)+"="))out.set("set-cookie",cookie);
    if(path==="/api/qr"&&upstream.ok){
      const data=await upstream.json();
      for(const r of data.records||[data.record])if(r)r.baseUrl=url.origin;
      return json(data,upstream.status);
    }
    return new Response(upstream.body,{status:upstream.status,headers:out});
  }catch{return offline(path);}
}};
