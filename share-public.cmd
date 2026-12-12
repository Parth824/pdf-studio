@echo off
cd /d "%~dp0"
if exist ".runtime\public-site-key.pem" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\start-bridge.ps1 -Enable -AtLogin
  echo https://pdf-studio-parth824.parth-globalsurat.chatgpt.site
  goto end
)
.venv\Scripts\python.exe scripts\setup-tunnel.py
if errorlevel 1 goto end
node scripts\share-local.mjs
:end
pause
