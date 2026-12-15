param([string]$Installer,[switch]$Initialize,[switch]$ConfigureGitHub)
$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'CosmoxSigning'
$private=Join-Path $dir 'release.dpapi'
$pub=Join-Path $PSScriptRoot 'release-public.xml'
$rsa=[Security.Cryptography.RSA]::Create()
try {
 if($Initialize){
  if((Test-Path $private) -or (Test-Path $pub)){throw 'Signing key already exists'}
  New-Item -ItemType Directory -Force $dir | Out-Null
  $rsa.KeySize=3072
  $secret=[Text.Encoding]::UTF8.GetBytes($rsa.ToXmlString($true))
  [IO.File]::WriteAllBytes($private,[Security.Cryptography.ProtectedData]::Protect($secret,$null,'CurrentUser'))
  [IO.File]::WriteAllText($pub,$rsa.ToXmlString($false))
  return
 }
 $xml=$env:COSMOX_RELEASE_RSA
 if(!$xml){
  $xml=[Text.Encoding]::UTF8.GetString([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($private),$null,'CurrentUser'))
 }
 $rsa.FromXmlString($xml.Trim())
 if($rsa.ToXmlString($false) -cne [IO.File]::ReadAllText($pub).Trim()){throw 'Signing key does not match app'}
 if($ConfigureGitHub){
  $xml | gh secret set COSMOX_RELEASE_RSA --repo cosmoxorigin/cosmox-multi-llm --env release
  if($LASTEXITCODE){throw 'Could not configure release environment'}
  return
 }
 $file=Get-Item -LiteralPath $Installer
 if($file.Name -cnotmatch '^Cosmox-Multi-LLM-Setup-(\d+\.\d+\.\d+)-x64\.exe$'){throw 'Unexpected filename'}
 $payload=[Text.Encoding]::UTF8.GetBytes($file.Name+'|'+(Get-FileHash $file.FullName -Algorithm SHA256).Hash)
 $sig=$rsa.SignData($payload,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pkcs1)
 [IO.File]::WriteAllBytes($file.FullName+'.sig',$sig)
} finally { $rsa.Dispose() }
