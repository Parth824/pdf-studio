import {createRoot} from "react-dom/client";
import Home from "./components/Home";
import Header from "./components/Header";
import Footer from "./components/Footer";
import Converter from "./components/Converter";
import ToolWorkspace from "./components/ToolWorkspace";
import QRStudio from "./components/QRStudio";
import Workflow from "./components/Workflow";
import Workspace from "./components/Workspace";
import About from "./components/About";
import VideoDownloader from "./components/VideoDownloader";
import {tools} from "./lib/tools";
const route=location.pathname.replace(/^\/|\/$/g,"");
const search=new URLSearchParams(location.search);
function Page(){
  if(route==="qr-generator")return <QRStudio/>;
  if(route==="video-downloader")return <VideoDownloader/>;
  if(route==="convert")return <Converter initialFrom={search.get("from")||""} initialTo={search.get("to")||""}/>;
  const tool=tools.find(t=>t.id===route);
  const views={"":Home,workflow:Workflow,workspace:Workspace,about:About};
  const View=Object.hasOwn(views,route)?views[route]:null;
  return <><Header/>{tool?<ToolWorkspace tool={tool}/>:View?<View/>:<main className="empty-state"><h1>Page not found</h1><a href="/">Browse tools</a></main>}<Footer/></>;
}
createRoot(document.getElementById("root")).render(<Page/>);
const banner=document.getElementById("status");
async function check(){
  try{const r=await fetch("/connection",{cache:"no-store"});const {online}=await r.json();banner.hidden=!!online;}
  catch{banner.hidden=false;}
}
check();
setInterval(check,60000);
