# SPDX-License-Identifier: MPL-2.0
param([string]$Directory = (Join-Path $PSScriptRoot '..\bin'), [switch]$ExplorerColumns)

$ErrorActionPreference = 'Stop'
$project = (Get-Item -LiteralPath (Split-Path $PSScriptRoot)).FullName
$application = (Get-Item -LiteralPath (Join-Path $Directory 'Folio.exe')).FullName
$bin = (New-Item -ItemType Directory -Path (Join-Path $project 'bin') -Force).FullName
$name = 'webview-smoke-' + [Guid]::NewGuid().ToString('N')
$scratch = (New-Item -ItemType Directory -Path (Join-Path $bin $name)).FullName
$previousColumns = $env:FOLIO_TEST_COLUMNS
try {
    $env:FOLIO_TEST_COLUMNS = if ($ExplorerColumns) { '1' } else { '0' }
    Copy-Item -LiteralPath $application -Destination $scratch
    $assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($application))
    foreach ($dll in 'Microsoft.Web.WebView2.Core.dll', 'WebView2Loader.dll') {
        $inputStream = $assembly.GetManifestResourceStream($dll)
        $outputStream = [IO.File]::Create((Join-Path $scratch $dll))
        try { $inputStream.CopyTo($outputStream) }
        finally { $outputStream.Dispose(); $inputStream.Dispose() }
    }

    $exe = Join-Path $scratch 'TestWebView.exe'
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    & $compiler /nologo /optimize+ /platform:x64 /codepage:65001 "/out:$exe" "/win32manifest:$project\desktop.manifest" "/reference:$scratch\Microsoft.Web.WebView2.Core.dll" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "$PSScriptRoot\WebViewSmoke.cs"
    if ($LASTEXITCODE) { throw 'WebView smoke test build failed' }

    $log = Join-Path $scratch 'result.txt'
    $errors = Join-Path $scratch 'errors.txt'
    $test = Start-Process -FilePath $exe -WindowStyle Hidden -WorkingDirectory $scratch -PassThru -RedirectStandardOutput $log -RedirectStandardError $errors
    if (!$test.WaitForExit(90000)) {
        $test.Kill()
        throw 'WebView2 smoke test timed out'
    }
    $test.WaitForExit()
    Get-Content -LiteralPath $log, $errors
    if ($test.ExitCode) { throw 'WebView2 smoke test failed' }
} finally {
    $env:FOLIO_TEST_COLUMNS = $previousColumns
    if ($ExplorerColumns) {
        $shell = New-Object -ComObject Shell.Application
        foreach ($view in @($shell.Windows())) {
            if ($view.Document.Folder.Self.Path -eq (Join-Path $scratch 'TestData')) { $view.Quit() }
        }
    }
    $verified = (Resolve-Path -LiteralPath $scratch).ProviderPath
    if ($verified -eq (Join-Path $bin $name) -and $name -match '^webview-smoke-[0-9a-f]{32}$') {
        # The browser process may still be releasing its profile files.
        for ($i = 0; $i -lt 60; $i++) {
            try { Remove-Item -LiteralPath $verified -Recurse -Force -ErrorAction Stop; break }
            catch {
                if ($i -eq 59) { Write-Warning "Profile still in use in $verified. $_" }
                else { Start-Sleep -Milliseconds 150 }
            }
        }
    }
}
