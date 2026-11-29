import { spawnSync } from 'node:child_process';
import path from 'node:path';
const python=process.env.PYTHON_PATH || path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
for (const args of [['-m','pip','install','-r','engine/requirements.txt'],['scripts/setup-video.py']]) {
  const result=spawnSync(python,args,{stdio:'inherit',windowsHide:true});
  if(result.error || result.status!==0) {
    console.error(result.error?.message || 'Video setup failed. Run npm run setup:engine first if the Python environment is missing.');
    process.exit(result.status || 1);
  }
}
