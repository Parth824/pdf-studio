import {build} from "esbuild";
import {readFileSync,mkdirSync,copyFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
const read=p=>readFileSync(p,"utf8");
const client=await build({
  entryPoints:["entry.jsx"],bundle:true,write:false,minify:true,platform:"browser",target:"es2020",jsx:"automatic",
  define:{"process.env.NODE_ENV":'"production"'},alias:{"next/link":resolve("link.jsx"),"@":resolve(".")}
});
const css=["globals","converter","video","qr"].map(name=>read("app/"+name+".css")).join("\n");
const assets={js:client.outputFiles[0].text,css,icon:read("app/icon.svg"),key:JSON.parse(read("host-public.json"))};
mkdirSync("dist/server",{recursive:true});
mkdirSync("dist/.openai",{recursive:true});
copyFileSync(".openai/hosting.json","dist/.openai/hosting.json");
writeFileSync("dist/server/index.js","const assets="+JSON.stringify(assets)+";\n"+read("worker.mjs"));
console.log("Built PDF Studio public site",client.outputFiles[0].contents.length,"JS bytes");
