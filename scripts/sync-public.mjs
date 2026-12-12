// Sync only the browser components and public server code. Never copy local records or keys.
import {readFileSync,copyFileSync,mkdirSync,readdirSync} from "node:fs";
import path from "node:path";
const root=path.resolve(import.meta.dirname,"..");
const dest=path.resolve(process.argv[2]||path.join(root,"../pdf-studio-public"));
const manifest=JSON.parse(readFileSync(path.join(dest,".openai/hosting.json"),"utf8"));
if(manifest.project_id!=="appgprj_6b1d4313c118819197169433e3ae3a07"||manifest.r2!=="BUCKET")throw Error("Select the existing PDF Studio public Site checkout.");
function copy(folder,files,output=folder){
  const target=path.join(dest,output);
  mkdirSync(target,{recursive:true});
  for(const file of files) copyFileSync(path.join(root,folder,file),path.join(target,file));
}
copy("hosting",["build.mjs","worker.mjs","entry.jsx","link.jsx","host-public.json","package.json","package-lock.json"],"");
copy("components",readdirSync(path.join(root,"components")).filter(f=>f.endsWith(".tsx")));
copy("app",["globals.css","converter.css","video.css","qr.css","icon.svg"]);
copy("lib",["qr.ts","qr-render.ts","tools.ts","download-zip.ts","video-platforms.ts","conversion-formats.json"]);
console.log("Updated public Site source. Build and publish it to apply changes.");
