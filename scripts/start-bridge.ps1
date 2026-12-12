param([switch]$Enable, [switch]$AtLogin)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$runtime = Join-Path $root '.runtime'
if (-not (Test-Path -LiteralPath (Join-Path $runtime 'public-site-key.pem'))) {
    throw 'This computer does not have the private PDF Studio hosting key.'
}
$paused = Join-Path $runtime 'sharing-disabled'
if ($Enable -and (Test-Path -LiteralPath $paused)) { Remove-Item -LiteralPath $paused }
if (Test-Path -LiteralPath $paused) { exit 0 }
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$argsForNode = '"' + (Join-Path $PSScriptRoot 'public-bridge.mjs') + '"'
if ($AtLogin) {
    $startup = [Environment]::GetFolderPath('Startup')
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut((Join-Path $startup 'PDF Studio Public Hosting.lnk'))
    $shortcut.TargetPath = Join-Path $PSHOME 'powershell.exe'
    $shortcut.Arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $PSCommandPath + '"'
    $shortcut.WorkingDirectory = $root
    $shortcut.Description = 'Reconnect PDF Studio local processing to the public website at sign-in'
    $shortcut.Save()
}
$pidFile = Join-Path $runtime 'bridge.pid'
if (Test-Path -LiteralPath $pidFile) {
    $savedId = [int](Get-Content -LiteralPath $pidFile -Raw)
    $current = Get-CimInstance Win32_Process -Filter "ProcessId=$savedId"
    if ($current -and $current.CommandLine.Contains('public-bridge.mjs')) { exit 0 }
    Remove-Item -LiteralPath $pidFile
}
Start-Process -WindowStyle Hidden -FilePath $node -WorkingDirectory $root -ArgumentList $argsForNode -RedirectStandardOutput (Join-Path $runtime 'bridge.log') -RedirectStandardError (Join-Path $runtime 'bridge-errors.log')
Write-Output 'Connecting local tools to https://pdf-studio-parth824.parth-globalsurat.chatgpt.site'
