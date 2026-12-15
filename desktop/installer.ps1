param([string]$Compiler='ISCC.exe')
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
& "$PSScriptRoot\package.ps1"
$payload=Join-Path $env:TEMP ('CosmoxPayload'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $payload | Out-Null
try {
  tar.exe -xf dist/Cosmox-Windows-x64.zip -C $payload
  if ($LASTEXITCODE) { throw 'Extraction failed' }
  & $Compiler /Q "/DPayload=$payload" "$PSScriptRoot\setup.iss"
  if ($LASTEXITCODE) { throw 'Setup build failed' }
  $v=(Get-Content "$PSScriptRoot/version.txt" -Raw).Trim()
  Get-FileHash "dist/Cosmox-Multi-LLM-Setup-$v-x64.exe"
} finally {
  if ((Split-Path $payload -Parent) -eq $env:TEMP.TrimEnd('\') -and (Split-Path $payload -Leaf) -match '^CosmoxPayload[0-9a-f-]{36}$') {
    Remove-Item -LiteralPath $payload -Recurse -Force
  }
}
