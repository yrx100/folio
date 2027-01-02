# SPDX-License-Identifier: MPL-2.0
param(
  [string]$OutputDirectory = (Join-Path $PSScriptRoot 'bin'),
  [string]$ExplorerSigningThumbprint
)

$ErrorActionPreference = 'Stop'
$OutputDirectory = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
Push-Location $PSScriptRoot
try {
  if (-not (Test-Path -LiteralPath 'node_modules\esbuild')) {
    & npm.cmd ci --no-audit --no-fund
    if ($LASTEXITCODE) { throw 'npm ci failed' }
  }
  & npm.cmd run build
  if ($LASTEXITCODE) { throw 'Frontend build failed' }
  $v = '1.0.3537.50'
  if (-not (Test-Path -LiteralPath 'sdk\lib\net462\Microsoft.Web.WebView2.Core.dll')) {
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$v/microsoft.web.webview2.$v.nupkg" -OutFile wv.zip
    Expand-Archive -LiteralPath wv.zip -DestinationPath sdk -Force
  }
  $fw = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
  $vb = Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\Microsoft.VisualBasic\v4.0_10.0.0.0__b03f5f7f11d50a3a\Microsoft.VisualBasic.dll'
  $http = Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\System.Net.Http\v4.0_4.0.0.0__b03f5f7f11d50a3a\System.Net.Http.dll'
  $core = 'sdk\lib\net462\Microsoft.Web.WebView2.Core.dll'
  $loader = 'sdk\runtimes\win-x64\native\WebView2Loader.dll'
  New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
  $version = (Get-Content -Raw -LiteralPath package.json | ConvertFrom-Json).version
  if ($version -notmatch '^\d+\.\d+\.\d+$') { throw "Unsupported app version: $version" }
  $info = Join-Path $OutputDirectory 'FolioAssemblyInfo.cs'
  @"
using System.Reflection;
[assembly: AssemblyTitle("Folio")]
[assembly: AssemblyProduct("Folio")]
[assembly: AssemblyVersion("$version.0")]
[assembly: AssemblyFileVersion("$version.0")]
[assembly: AssemblyInformationalVersion("$version")]
"@ | Set-Content -LiteralPath $info -Encoding ascii
  $notices = 'LICENSE', 'NOTICE.txt', 'BRANDING.md', 'ThirdPartyNotices.txt' | ForEach-Object { "/resource:$_,$_" }
  & "$fw\csc.exe" /nologo /optimize+ /target:winexe /platform:x64 /codepage:65001 /win32manifest:desktop.manifest /win32icon:installer\Folio.ico "/out:$OutputDirectory\Folio.exe" @notices /resource:bin\index.html,index.html /resource:explorer\ManagePackage.ps1,ManagePackage.ps1 "/resource:$core,Microsoft.Web.WebView2.Core.dll" "/resource:$loader,WebView2Loader.dll" "/reference:$core" "/reference:$http" "/reference:$vb" /reference:System.Security.dll /reference:System.Core.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll /reference:System.Web.Extensions.dll $info host\Host.cs host\Storage.cs host\Summary.cs host\Preferences.cs host\ExplorerColumns.cs host\ShellMenu.cs host\FolderPicker.cs
  if ($LASTEXITCODE) { throw 'Desktop build failed' }
  & (Join-Path $PSScriptRoot 'explorer\build.ps1') -OutputDirectory $OutputDirectory -SigningThumbprint $ExplorerSigningThumbprint
} finally {
  Pop-Location
}
