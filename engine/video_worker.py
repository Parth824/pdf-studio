"""Own the downloader process family, timeout, and cancellation marker."""
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import time
from native_job import NativeJob

job=json.loads(sys.stdin.read(10000))
directory=Path(job['directory'])
limit=120 if job['action']=='inspect' else 600
worker=subprocess.Popen([sys.executable,str(Path(__file__).with_name('video.py'))],stdin=subprocess.PIPE,
                        stdout=sys.stdout,stderr=sys.stderr if os.environ.get('VIDEO_ENGINE_DEBUG')=='1' else subprocess.DEVNULL,creationflags=0x08000000 if os.name=='nt' else 0,
                        start_new_session=os.name!='nt')
family=NativeJob(worker)
def stop():
    if os.name=='nt':family.terminate()
    elif worker.poll() is None:os.killpg(worker.pid,signal.SIGKILL)
def disk_usage():
    total=0
    for file in directory.iterdir():
        try:
            if file.is_file():total+=file.stat().st_size
        except FileNotFoundError:pass  # A download/postprocessor renamed a temporary file.
    return total
try:
    worker.stdin.write(json.dumps(job).encode());worker.stdin.close()
    deadline=time.monotonic()+limit
    while worker.poll() is None:
        if (directory/'cancel').exists():stop();break
        if disk_usage()>500*1024*1024:
            stop()
            print(json.dumps({'event':'error','message':'The video needs too much temporary space. Choose a lower quality or shorter video.'}),flush=True)
            break
        if time.monotonic()>deadline:
            stop()
            print(json.dumps({'event':'error','message':'The video platform took too long to respond. Try a shorter video or another public link.'}),flush=True)
            break
        time.sleep(.2)
    worker.wait(timeout=10)
finally:
    family.close()
    if worker.poll() is None:stop();worker.wait(timeout=10)
sys.exit(worker.returncode or 0)
