<#
  YingTV installer for Windows.

  Puts YingTV on a Samsung TV in Developer Mode. The signing and installing is done by
  Apps2Samsung's command-line tool (https://github.com/Apps2Samsung/Apps2Samsung, GPL-3.0),
  which this script downloads from its GitHub release and checks against a pinned SHA-256.
  On the first install, Apps2Samsung opens a Samsung account sign-in in your browser to make
  a signing certificate for your TV; later installs reuse it.

    install-yingtv.ps1 [-Tv <ip>] [-Source | -Wgt <file>] [-TizenCert] [-WithJellyfin | -NoJellyfin]

    (no option)  install the latest YingTV release from GitHub
    -Source      install the app\ folder next to this script (a copy of the repository)
    -Wgt <file>  install this unsigned YingTV .wgt
    -Tv <ip>     the TV's IP address (otherwise the network is scanned)
    -TizenCert   sign with a generic Tizen certificate instead (no Samsung account; older TVs only)
    -WithJellyfin / -NoJellyfin   install the Jellyfin app too, or don't (otherwise it asks)

  Run it from GitHub without downloading anything first (in PowerShell):
    & ([scriptblock]::Create((irm https://github.com/coloavs90/YingTV/releases/latest/download/install-yingtv.ps1)))
#>
param(
  [string]$Tv = '',
  [string]$Wgt = '',
  [switch]$Source,
  [switch]$TizenCert,
  [switch]$WithJellyfin,
  [switch]$NoJellyfin,
  [switch]$Pause
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is much faster without its progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# ---------- Pinned Apps2Samsung release ----------
$A2sTag = 'v3.3.1'
$A2sUrl = "https://github.com/Apps2Samsung/Apps2Samsung/releases/download/$A2sTag"
$A2sSha256 = @{
  'win-x64'   = '286fc1fcd3c82a3f39a0cff90c5699818300add981bbc44b77e2d1a04289b351'
  'win-arm64' = 'e65374d6982d42c78c9fd2e06fe117e09c20b3c40b18b67c6ba2b81148368911'
}
$YingTvRelease = 'https://github.com/coloavs90/YingTV/releases/latest/download'

function Say($t) { Write-Host $t }
function Step($t) { Write-Host ''; Write-Host $t -ForegroundColor White }
function Warn($t) { Write-Host $t -ForegroundColor Yellow }
function Good($t) { Write-Host $t -ForegroundColor Green }
# Ends the run. Throws instead of calling exit so that, when this runs straight from the web,
# the user's PowerShell window stays open; the catch at the bottom turns it into the exit code.
$script:ExitCode = 0
function Finish([int]$code) { $script:ExitCode = $code; throw 'YingTV-finish' }
function Die($t) { Write-Host ''; Write-Host $t -ForegroundColor Red; Finish 1 }
function YesNo($q) { return ((Read-Host "$q [y/N]") -match '^[yY]') }

function Download($url, $file) {
  for ($i = 1; $i -le 3; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $file; return $true }
    catch { Start-Sleep -Seconds (2 * $i) }
  }
  return $false
}
function Sha256($file) { (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant() }

try {
Write-Host 'YingTV installer' -ForegroundColor White
Write-Host 'Signing and installing by Apps2Samsung (github.com/Apps2Samsung/Apps2Samsung)' -ForegroundColor DarkGray

# ---------- Where we are ----------
$arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$Rid = if ($arch -eq 'ARM64') { 'win-arm64' } elseif ($arch -eq 'AMD64') { 'win-x64' } else { $null }
if (-not $Rid) { Die "This computer's processor ($arch) isn't supported by Apps2Samsung." }
$Cache = Join-Path $env:LOCALAPPDATA 'YingTV-installer'
New-Item -ItemType Directory -Force -Path $Cache | Out-Null

# ---------- 1. Apps2Samsung ----------
Step "1. Getting the installer tool (Apps2Samsung $A2sTag for $Rid)"
$CliDir = Join-Path $Cache "apps2samsung-$A2sTag-$Rid"
$Cli = Join-Path $CliDir 'apps2samsung-cli.exe'
if ((Test-Path $Cli) -and (Test-Path (Join-Path $CliDir '.verified'))) {
  Say 'Already downloaded.'
} else {
  $archive = "Apps2Samsung.Cli-$A2sTag-$Rid.zip"
  $tmp = Join-Path $Cache "$archive.part"
  if (-not (Download "$A2sUrl/$archive" $tmp)) { Die "Couldn't download Apps2Samsung. Check the internet connection and try again." }
  if ((Sha256 $tmp) -ne $A2sSha256[$Rid]) {
    Remove-Item -Force $tmp
    Die "The Apps2Samsung download didn't match its expected checksum, so it wasn't used."
  }
  if (Test-Path $CliDir) { Remove-Item -Recurse -Force $CliDir }
  $zip = Join-Path $Cache $archive
  Move-Item -Force $tmp $zip
  Expand-Archive -LiteralPath $zip -DestinationPath $CliDir -Force
  Remove-Item -Force $zip
  if (-not (Test-Path $Cli)) { Die "Apps2Samsung unpacked, but apps2samsung-cli.exe wasn't in it." }
  New-Item -ItemType File -Force -Path (Join-Path $CliDir '.verified') | Out-Null
  Good 'Downloaded and verified.'
}

# ---------- 2. The YingTV package ----------
Step '2. Getting YingTV'
if ($Wgt) {
  if (-not (Test-Path $Wgt)) { Die "No such file: $Wgt" }
  $Pkg = (Resolve-Path $Wgt).Path
  Say "Using $Pkg"
} elseif ($Source) {
  $app = if ($PSScriptRoot) { Join-Path (Split-Path $PSScriptRoot -Parent) 'app' } else { '' }
  if (-not $app -or -not (Test-Path (Join-Path $app 'config.xml'))) {
    Die '-Source needs the app\ folder next to installer\ (a copy of the YingTV repository).'
  }
  $Pkg = Join-Path $Cache 'YingTV-from-source.wgt'
  if (Test-Path $Pkg) { Remove-Item -Force $Pkg }
  # A .wgt is a zip. Build it with .NET so paths use forward slashes, as the TV expects.
  Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
  $root = (Resolve-Path $app).Path.TrimEnd('\') + '\'
  $z = [IO.Compression.ZipFile]::Open($Pkg, 'Create')
  try {
    Get-ChildItem -LiteralPath $app -Recurse -File | Where-Object { $_.Name -ne '.DS_Store' } | ForEach-Object {
      $rel = $_.FullName.Substring($root.Length).Replace('\', '/')
      [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $_.FullName, $rel)
    }
  } finally { $z.Dispose() }
  Say "Packaged $app"
} else {
  $Pkg = Join-Path $Cache 'YingTV-unsigned.wgt'
  $part = "$Pkg.part"; $shaFile = "$Pkg.sha256"
  if (-not ((Download "$YingTvRelease/YingTV-unsigned.wgt" $part) -and (Download "$YingTvRelease/YingTV-unsigned.wgt.sha256" $shaFile))) {
    Die "Couldn't download the latest YingTV release. Check the internet connection and try again."
  }
  $want = ((Get-Content -Raw $shaFile).Trim() -split '\s+')[0].ToLowerInvariant()
  if ((Sha256 $part) -ne $want) { Remove-Item -Force $part; Die "The YingTV download didn't match its checksum, so it wasn't used." }
  Move-Item -Force $part $Pkg
  Good 'Downloaded the latest release and verified it.'
}

# ---------- 3. Find the TV ----------
$LocalIp = ''
function RemoveHelp([string]$name = 'YingTV') {
  Say ''
  Say "To remove the old $name yourself: on the TV, open Apps, then the Settings gear at the top right."
  Say "Highlight $name and choose Delete. Then run this installer again."
}
function DevModeHelp {
  Say ''
  Say 'On the TV:'
  Say '  1. Open Apps, then type 1 2 3 4 5 very quickly (all within 1-2 seconds).'
  Say '     No number buttons? Press 123 first for the on-screen number pad, or use your phone or a keyboard.'
  Say "  2. Turn Developer mode on. For Host PC IP, enter this computer's address: $(if ($LocalIp) { $LocalIp } else { 'see your network settings' })"
  Say '  3. Hard-reboot the TV: hold the power button for a few seconds until it turns off and back on.'
  Say "     (A quick press only puts it to sleep, and Developer Mode won't take effect.)"
  Say 'The TV and this computer must be on the same network.'
}

function RunCli([string[]]$cliArgs) {
  # Shows the CLI's output as it runs and returns it, with the exit code in $script:CliCode.
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try {
    $lines = & $Cli @cliArgs 2>&1 | ForEach-Object { $s = "$_"; Write-Host $s; $s }
    $script:CliCode = $LASTEXITCODE
  } finally { $ErrorActionPreference = $old }
  return ($lines -join "`n")
}

$LastTvFile = Join-Path $Cache 'last-tv'
if (-not $Tv) {
  Step '3. Looking for your TV'
  while (-not $Tv) {
    $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    $json = (& $Cli scan --json 2>$null) -join "`n"
    $ErrorActionPreference = $old
    $scan = $null
    try { $scan = $json | ConvertFrom-Json } catch { }
    $tvs = @()
    if ($scan) { $LocalIp = $scan.localIp; if ($scan.tvs) { $tvs = @($scan.tvs) } }
    $last = if (Test-Path $LastTvFile) { (Get-Content -Raw $LastTvFile).Trim() } else { '' }

    if ($tvs.Count -eq 0) {
      Warn 'No Samsung TV answered on this network.'
      DevModeHelp
      $a = Read-Host "`nPress Enter to look again, or type the TV's IP address"
      if ($a -match '\.') { $Tv = $a.Trim() } elseif ($a) { Warn "That doesn't look like an IP address (like 192.168.1.50)." }
      continue
    }
    Say 'Found:'
    $def = 1
    for ($i = 0; $i -lt $tvs.Count; $i++) {
      $t = $tvs[$i]
      $label = (@($t.name, $t.model) | Where-Object { $_ }) -join ' '
      if (-not $label) { $label = 'Samsung TV' }
      Write-Host ('  {0}) {1,-15} {2}  ' -f ($i + 1), $t.ip, $label) -NoNewline
      if ($t.ready) { Good 'ready' } else { Warn 'not ready'; if ($t.notReadyReason) { Write-Host "     $($t.notReadyReason)" -ForegroundColor DarkGray } }
      if ($t.ip -eq $last) { $def = $i + 1 }
    }
    $anyway = $false
    if (-not ($tvs | Where-Object { $_.ready })) {
      # Usually the first run: show the address to type into the TV right away.
      Warn "Your TV isn't ready to install to yet."
      DevModeHelp
      $a = Read-Host "`nWhen the TV has restarted, press Enter to look again.`n(Or type a TV's number or IP address to try it anyway.)"
      if (-not $a) { continue }
      $anyway = $true
    } else {
      $a = Read-Host "`nWhich TV? Type its number, or an IP address [$def]"
      if (-not $a) { $a = "$def" }
    }
    $chosen = $null
    if ($a -match '\.') { $Tv = $a.Trim() }
    elseif ($a -match '^\d+$' -and [int]$a -ge 1 -and [int]$a -le $tvs.Count) { $chosen = $tvs[[int]$a - 1]; $Tv = $chosen.ip }
    else { Warn 'Please type a number from the list or an IP address.'; continue }
    if ($chosen -and -not $chosen.ready -and -not $anyway) {
      Warn "That TV isn't ready to install to yet."
      DevModeHelp
      if (-not (YesNo "`nTry installing anyway?")) { $Tv = ''; [void](Read-Host "`nPress Enter to look again") }
    }
  }
} else {
  Step "3. Using the TV at $Tv"
}
Set-Content -Path $LastTvFile -Value $Tv

# ---------- 4. Install ----------
Step "4. Installing YingTV on $Tv"
$script:certFlag = if ($TizenCert) { '--tizen-cert' } else { '--samsung-cert' }
if ($script:certFlag -eq '--samsung-cert') {
  Say 'The first time, your browser opens a Samsung account sign-in. Signing in lets'
  Say 'Apps2Samsung make a free certificate that lets this TV install YingTV.'
  Say 'Later installs and updates reuse it.'
}

# InstallApp <package file or catalog name> <name to show> <what removing an old copy erases>
# Runs Apps2Samsung's install, reacting to the messages it uses to ask for a retry with a flag.
# Returns $true when installed, $false when not (after saying why).
function InstallApp([string]$target, [string]$name, [string]$erases) {
  $extra = @()
  for ($attempt = 1; $attempt -le 4; $attempt++) {
    $out = RunCli (@('install', $target, '--tv', $Tv, $script:certFlag) + $extra)
    if ($script:CliCode -eq 0) { return $true }

    if (-not (Test-Path -LiteralPath $target) -and $out -match 'more than one|several|multiple|ambiguous|which one') {
      # A catalog name that matches more than one app (Jellyfin has several builds): show them
      # and let the person type the full name of the one they want.
      Say ''
      Say "More than one app in Apps2Samsung's catalog matches ""$target"":"
      [void](RunCli @('catalog', $target, '--plain'))
      Say ''
      $pick = Read-Host 'Type the name of the one to install, as listed above (or press Enter to skip it)'
      if (-not $pick) { return $false }
      $target = $pick
      $attempt--
      continue
    }
    if ($out -match '--allow-remove' -or $out -match 'different certificate') {
      if ($extra -contains '--allow-remove' -or $extra -contains '--remove-first') { RemoveHelp $name; return $false }
      Say ''
      Warn "$name is already on this TV, installed with a different certificate (for example, from Tizen Studio)."
      Say "To replace it, the old copy has to be removed first. That erases $erases."
      if (-not (YesNo 'Remove the old copy and install this one?')) { RemoveHelp $name; return $false }
      # The tool names --allow-remove when it can remove the old copy itself as part of the
      # install; for a plain certificate clash it only says so, and --remove-first does it.
      if ($out -match '--allow-remove') { $extra += '--allow-remove' } else { $extra += '--remove-first' }
    } elseif ($script:certFlag -ne '--samsung-cert' -and $out -match '--samsung-cert') {
      Say ''
      Warn "This TV doesn't accept a generic Tizen certificate."
      if (-not (YesNo 'Sign with a Samsung certificate instead (needs a Samsung account sign-in)?')) { return $false }
      $script:certFlag = '--samsung-cert'
    } elseif ($out -match '--new-id') {
      Say ''
      Warn "The TV refused $name's usual app ID."
      if (-not (YesNo "Install it under a new ID? (It shows up as a separate $name tile.)")) { return $false }
      $extra += '--new-id'
    } elseif ($script:CliCode -eq 3) {
      Say ''
      Warn 'Apps2Samsung stopped at a check (see the message above). Usually Developer Mode is off,'
      Warn "or its Host PC IP isn't this computer."
      DevModeHelp
      if (-not (YesNo "`nThe TV can misreport this. Try anyway?")) { return $false }
      $extra += '--yes'
    } else {
      Say ''
      Write-Host "$name didn't install." -ForegroundColor Red -NoNewline
      Say ' The messages above say why.'
      Say "If you're stuck, open an issue: https://github.com/coloavs90/YingTV/issues/new?template=bug-report.yml"
      return $false
    }
  }
  Say ''
  Warn "$name still didn't install after several tries. The messages above say why."
  return $false
}

if (-not (InstallApp $Pkg 'YingTV' "YingTV's settings (cities, units, tiles), which you'd set again in its Settings screen")) { Finish 1 }
Say ''
Good 'Done! YingTV is on your TV.'

# ---------- 5. Jellyfin (optional) ----------
# Jellyfin's Tizen app comes from Apps2Samsung's app catalog. YingTV's built-in Jellyfin tile
# finds it once it's installed.
$jellyfin = if ($WithJellyfin) { 'yes' } elseif ($NoJellyfin) { 'no' } else { 'ask' }
if ($jellyfin -eq 'ask') {
  Say ''
  Say "YingTV has a tile for Jellyfin, the free media server app. It isn't in Samsung's app store,"
  Say 'but this installer can put it on the TV too, with the same certificate.'
  $jellyfin = if (YesNo 'Install Jellyfin as well?') { 'yes' } else { 'no' }
}
$jellyfinOk = $true
if ($jellyfin -eq 'yes') {
  Step "5. Installing Jellyfin on $Tv"
  # The catalog has many Jellyfin apps. The official client is listed as "Jellyfin - <build date>",
  # a name that changes with every build, so look it up; its default file is the plain Jellyfin.wgt.
  # If it can't be found, the name 'jellyfin' makes InstallApp list the matches and ask.
  $jfName = 'jellyfin'
  $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
  try {
    foreach ($line in (& $Cli catalog jellyfin --plain 2>$null)) {
      if ("$line" -match '^(Jellyfin - \d.*?)\s+\[') { $jfName = $Matches[1]; break }
    }
  } catch { } finally { $ErrorActionPreference = $old }
  $jellyfinOk = InstallApp $jfName 'Jellyfin' "Jellyfin's saved servers and sign-in on this TV"
  Say ''
  if ($jellyfinOk) { Good "Jellyfin is on your TV too. Open it and enter your Jellyfin server's address." }
  else { Warn "YingTV is installed; only Jellyfin didn't. Run this again with -WithJellyfin to retry it." }
}

# Open YingTV at the end, so it's what's on screen when the installer finishes.
$old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
try { & $Cli launch 'YngTvLnchr.YingTV' --tv $Tv *> $null } catch { } finally { $ErrorActionPreference = $old }

Say ''
Say 'To keep it handy: on the TV, open Apps, highlight YingTV, choose Add to Home, then move it to the front.'
Say 'Run this installer again any time to update YingTV.'
if ($jellyfinOk) { Finish 0 } else { Finish 1 }
} catch {
  if ("$($_.Exception.Message)" -ne 'YingTV-finish') {
    Write-Host ''
    Write-Host "Something went wrong: $($_.Exception.Message)" -ForegroundColor Red
    $script:ExitCode = 1
  }
}
if ($Pause) { Write-Host ''; [void](Read-Host 'Press Enter to close') }
if ($PSCommandPath) { exit $script:ExitCode }
