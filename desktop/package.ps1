$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$root = (Get-Location).Path
$stage = Join-Path $root ('dist/build-' + (Get-Date -Format 'yyyyMMddHHmmss'))
New-Item -ItemType Directory -Path $stage | Out-Null
& "$PSScriptRoot/native.ps1" $stage
Copy-Item -LiteralPath (Get-Command node.exe).Source -Destination $stage
Copy-Item LICENSE -Destination $stage
$nodeVersion=node.exe --version
Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$nodeVersion/LICENSE" -OutFile "$stage/Node-LICENSE.txt"
if ((Get-Item "$stage/Node-LICENSE.txt").Length -lt 10000) { throw 'Missing Node.js notices' }
$packages = npm.cmd ls --omit=dev --all -w server --parseable
if ($LASTEXITCODE) { throw 'Runtime dependency check failed' }
$paths = @('client/dist','server/dist','server/package.json','server/cosmox-mcp.mjs')
# npm can redact UUIDs in the checkout path. Its first row is the reported root.
$reportedRoot = $packages[0]
foreach ($dir in $packages) {
  if (!$dir.StartsWith($reportedRoot + '\')) {continue}
  $rel = $dir.Substring($reportedRoot.Length + 1).Replace('\','/')
  if ($rel -match '^(server/)?node_modules/' -and $rel -notmatch '@cosmox-multi-llm/') {
    $paths += $rel
  }
}
$archive = Join-Path $root 'dist/Cosmox-Windows-x64.zip'
$manifest = Join-Path $stage 'manifest.txt'
$paths | Set-Content -Encoding ascii $manifest
python "$PSScriptRoot/archive.py" $stage $archive
if ($LASTEXITCODE) { throw 'Archive creation failed' }
$members = tar.exe -tf $archive
if ($members -match '(^|/)(\.env|server/data/)|\.db($|-)') { throw 'Unexpected data in distribution' }
Write-Output $archive
