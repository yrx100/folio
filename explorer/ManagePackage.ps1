# SPDX-License-Identifier: MPL-2.0
$ErrorActionPreference = 'Stop'
$directory = $env:FOLIO_MENU_DIRECTORY
$action = $env:FOLIO_MENU_ACTION
$manager = [Windows.Management.Deployment.PackageManager, Windows.Management.Deployment, ContentType=WindowsRuntime]::new()
$packages = @(Get-AppxPackage -Name 'Folio.Explorer')

function Get-InstallLocation($package) {
    if (!$package) { return }
    $registered = $manager.FindPackageForUser('', $package.PackageFullName)
    return $registered.EffectiveExternalPath
}

$owned = @($packages | Where-Object { (Get-InstallLocation $_) -eq $directory })
if ($action -eq 'remove') {
    $owned | ForEach-Object { Remove-AppxPackage -Package $_.PackageFullName }
    return
}

function Test-FolioCommands {
    if (!(Test-Path -LiteralPath (Join-Path $directory 'FolioExplorer.dll') -PathType Leaf)) { return $false }
    foreach ($id in @('892DF734-70CE-40A3-974F-2372EBA575E3', '5B1353E6-E03B-4882-99CC-6172B73E5809')) {
        try {
            $command = [Activator]::CreateInstance([Type]::GetTypeFromCLSID([guid]$id))
            [void][Runtime.InteropServices.Marshal]::ReleaseComObject($command)
        } catch { return $false }
    }
    return $true
}

$path = Join-Path $directory 'FolioExplorer.msix'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($path)
try {
    $unsigned = $null -eq $archive.GetEntry('AppxSignature.p7x')
    $reader = [IO.StreamReader]::new($archive.GetEntry('AppxManifest.xml').Open())
    try {
        $identity = ([xml]$reader.ReadToEnd()).Package.Identity
    } finally {
        $reader.Dispose()
    }
} finally {
    $archive.Dispose()
}

$matching = $packages | Where-Object { $_.Publisher -eq $identity.Publisher -and "$($_.Version)" -eq $identity.Version }
$previousLocation = if ($matching) { Get-InstallLocation $matching }
$registeredHere = $previousLocation -eq $directory -and $matching.Status -eq 'Ok'
if ($action -eq 'status') {
    if ($registeredHere -and (Test-FolioCommands)) { 'modern' }
    return
}
if ($action -notin 'register', 'repair') { throw 'Unknown menu action.' }
if (!$registeredHere -or $action -eq 'repair' -or !(Test-FolioCommands)) {
    # Windows rejects unsigned executable activations with 0x80073D2B for
    # standard tokens. An attempted upgrade can also invalidate the old package.
    $principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
    if ($unsigned -and !$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        'elevation'
        return
    }
    $arguments = @{ Path = $path; ExternalLocation = $directory; ForceUpdateFromAnyVersion = $true }
    if ($unsigned) { $arguments.AllowUnsigned = $true }
    $old = $packages | Where-Object { $_.Publisher -eq $identity.Publisher }
    if ($matching -or ($old -and (Get-InstallLocation $old) -ne $directory)) {
        # Redeploy even for the same version: Add-AppxPackage may otherwise
        # keep the previous external directory or a broken COM registration.
        $previousLocation = Get-InstallLocation $old
        Remove-AppxPackage -Package $old.PackageFullName
        try {
            Add-AppxPackage @arguments
        } catch {
            if ($previousLocation -and (Test-Path -LiteralPath (Join-Path $previousLocation 'FolioExplorer.msix') -PathType Leaf)) {
                $arguments.ExternalLocation = $previousLocation
                $arguments.Path = Join-Path $previousLocation 'FolioExplorer.msix'
                Add-AppxPackage @arguments
            }
            throw
        }
    } else { Add-AppxPackage @arguments }
}

$current = Get-AppxPackage -Name $identity.Name | Where-Object { $_.Publisher -eq $identity.Publisher }
if (!$current -or (Get-InstallLocation $current) -ne $directory -or "$($current.Version)" -ne $identity.Version) {
    throw 'Windows did not register the Folio Explorer package to this installation.'
}
$owned | Where-Object { $_.Publisher -ne $identity.Publisher } |
    ForEach-Object { Remove-AppxPackage -Package $_.PackageFullName }
# The elevated helper only deploys the package. Activation must be tested by
# its unelevated parent in the same context as the user's Explorer.
if ($env:FOLIO_MENU_VERIFY_IN_PARENT -ne '1' -and !(Test-FolioCommands)) {
    throw 'Windows could not load Folio Explorer commands.'
}
'modern'
