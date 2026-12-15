param([string]$stage)
$ErrorActionPreference='Stop'
$wv="$env:TEMP\cosmoWV"
$zip="$env:TEMP\cosmox-webview2.zip"
if(!(Test-Path $zip)){
 Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg' -OutFile $zip
}
if((Get-FileHash $zip).Hash -ne 'EF128016DD1E51C59178C827ED5B8AA3322C57AFA8675D930F8109505542AD74'){throw 'Invalid SDK'}
New-Item -ItemType Directory -Force $wv | Out-Null
tar.exe -xf $zip -C $wv
if($LASTEXITCODE){throw 'SDK extraction failed'}
Copy-Item "$wv\lib\net462\Microsoft.Web.WebView2.Core.dll","$wv\lib\net462\Microsoft.Web.WebView2.WinForms.dll","$wv\runtimes\win-x64\native\WebView2Loader.dll" $stage
Copy-Item "$wv\LICENSE.txt" "$stage\WebView2-LICENSE.txt"
Copy-Item "$wv\NOTICE.txt" "$stage\WebView2-NOTICE.txt"
$v=(Get-Content "$PSScriptRoot/version.txt" -Raw).Trim()
if($v -notmatch '^\d+\.\d+\.\d+$'){throw 'Invalid version'}
$source=Join-Path $wv 'Version.cs'
('[assembly:System.Reflection.AssemblyVersion("'+$v+'.0")]') | Set-Content $source
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /reference:System.Web.Extensions.dll "/resource:$PSScriptRoot\release-public.xml,Release.xml" "/resource:$PSScriptRoot\splash.bmp,Splash.bmp" "/win32icon:$PSScriptRoot\Cosmox.ico" "/reference:$stage\Microsoft.Web.WebView2.Core.dll" "/reference:$stage\Microsoft.Web.WebView2.WinForms.dll" "/out:$stage\Cosmox.exe" "$PSScriptRoot\Tray.cs" "$PSScriptRoot\Workspace.cs" "$PSScriptRoot\Splash.cs" "$PSScriptRoot\DownloadToast.cs" "$source" "$PSScriptRoot\Updates.cs" "$PSScriptRoot\UpdateToast.cs"
if($LASTEXITCODE){throw 'Launcher build failed'}
