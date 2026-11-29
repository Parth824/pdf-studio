"""Install a verified project-local Deno runtime for YouTube extraction."""
import hashlib
import os
from pathlib import Path
import shutil
import urllib.request
import zipfile

ROOT=Path(__file__).resolve().parent.parent
if os.name!='nt':
    print('Install Deno >= 2.3 or Node.js >= 22 on this host, then install engine/requirements.txt.')
    raise SystemExit(0)
folder=ROOT/'.runtime'/'tools';folder.mkdir(parents=True,exist_ok=True)
archive=folder/'deno-v2.9.8.zip'
expected='cba84b26e0df5ae7f74fc66b86a95b866872a86292ebd84fa1e959927edd93bf'
if not archive.exists():urllib.request.urlretrieve('https://github.com/denoland/deno/releases/download/v2.9.8/deno-x86_64-pc-windows-msvc.zip',archive)
with archive.open('rb') as source:
    if hashlib.file_digest(source,'sha256').hexdigest()!=expected:raise SystemExit('Deno checksum verification failed.')
with zipfile.ZipFile(archive) as package,package.open('deno.exe') as source,(folder/'deno.exe').open('wb') as target:
    shutil.copyfileobj(source,target)
print('Verified Deno installed for the local video downloader.')
