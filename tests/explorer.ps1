# SPDX-License-Identifier: MPL-2.0
param(
    [string]$Directory = (Join-Path $PSScriptRoot '..\bin'),
    [string]$LaunchTarget
)

$ErrorActionPreference = 'Stop'
$target = (Get-Item -LiteralPath $Directory).FullName
$arguments = @($target)
if ($LaunchTarget) { $arguments += (Get-Item -LiteralPath $LaunchTarget).FullName }
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$visualStudio = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (!$visualStudio) { throw 'Visual Studio C++ x64 build tools were not found.' }
$toolsPath = $env:FOLIO_VCVARS_PATH
Push-Location (Split-Path $PSScriptRoot)
try {
    New-Item -ItemType Directory -Path bin -Force | Out-Null
    $env:FOLIO_VCVARS_PATH = Join-Path $visualStudio 'VC\Auxiliary\Build\vcvars64.bat'
    & cmd.exe /d /s /c '""%FOLIO_VCVARS_PATH%" >nul && cl.exe /nologo /std:c++17 /EHsc /utf-8 /W3 /WX /Fo:bin\ExplorerTests.obj /Fe:bin\ExplorerTests.exe tests\ExplorerTests.cpp ole32.lib shell32.lib uuid.lib"'
    if ($LASTEXITCODE) { throw 'Explorer test build failed' }
    & .\bin\ExplorerTests.exe @arguments
    if ($LASTEXITCODE) { throw 'Explorer tests failed' }
} finally {
    Pop-Location
    $env:FOLIO_VCVARS_PATH = $toolsPath
}
