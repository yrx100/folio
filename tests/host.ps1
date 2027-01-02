# SPDX-License-Identifier: MPL-2.0
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path $PSScriptRoot)
try {
    $framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
    $http = Join-Path $env:WINDIR 'Microsoft.NET\assembly\GAC_MSIL\System.Net.Http\v4.0_4.0.0.0__b03f5f7f11d50a3a\System.Net.Http.dll'
    New-Item -Path bin -ItemType Directory -Force | Out-Null
    & "$framework\csc.exe" /nologo /platform:x64 /codepage:65001 /out:bin\FolioTests.exe "/reference:$http" /reference:Microsoft.CSharp.dll /reference:System.Web.Extensions.dll /reference:System.Security.dll tests\HostTests.cs host\Preferences.cs host\Storage.cs host\Summary.cs
    if ($LASTEXITCODE) { throw 'Test build failed' }
    & .\bin\FolioTests.exe
    if ($LASTEXITCODE) { throw 'Host tests failed' }
} finally {
    Pop-Location
}
