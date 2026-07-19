# T-73 ADB Wrapper
param(
    [Parameter(Mandatory=$true, Position=0)]
    [string]$Action,
    [Parameter(Position=1, ValueFromRemainingArguments=$true)]
    [string[]]$Rest
)

$ErrorActionPreference = 'Stop'

# Locate adb
$androidHome = [Environment]::GetEnvironmentVariable('ANDROID_HOME','Machine')
if (-not $androidHome) {
    $androidHome = [Environment]::GetEnvironmentVariable('ANDROID_HOME','User')
}
$adbPath = Join-Path $androidHome 'platform-tools\adb.exe'
if (-not (Test-Path -LiteralPath $adbPath)) {
    $candidates = @(
        'D:\Android\Sdk\platform-tools\adb.exe',
        'C:\Users\NewName\AppData\Local\Android\Sdk\platform-tools\adb.exe',
        'C:\Android\Sdk\platform-tools\adb.exe',
        'C:\Program Files\Android\Sdk\platform-tools\adb.exe'
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c) {
            $adbPath = $c
            break
        }
    }
}

if (-not (Test-Path -LiteralPath $adbPath)) {
    Write-Host "[ERR] adb.exe not found. ANDROID_HOME=$androidHome"
    exit 1
}

Write-Host "[adb] $adbPath"

switch ($Action) {
    'devices' {
        & $adbPath devices
    }
    'screenshot' {
        $device = $Rest[0]
        $out = $Rest[1]
        $dir = Split-Path -Parent $out
        if (-not (Test-Path -LiteralPath $dir)) {
            New-Item -ItemType Directory -Path $dir -Force | Out-Null
        }
        & $adbPath -s $device exec-out screencap -p > $out
        $sz = (Get-Item -LiteralPath $out).Length
        Write-Host "[screenshot] saved to $out (size=$sz)"
    }
    'shell' {
        $device = $Rest[0]
        $cmd = $Rest[1]
        & $adbPath -s $device shell $cmd
    }
    'reverse' {
        $device = $Rest[0]
        $from = $Rest[1]
        $to = $Rest[2]
        & $adbPath -s $device reverse $from $to
    }
    'start-app' {
        $device = $Rest[0]
        $pkg = $Rest[1]
        & $adbPath -s $device shell monkey -p $pkg -c android.intent.category.LAUNCHER 1
    }
    'tap' {
        $device = $Rest[0]
        $x = $Rest[1]
        $y = $Rest[2]
        & $adbPath -s $device shell input tap $x $y
    }
    'input-text' {
        $device = $Rest[0]
        $text = $Rest[1]
        & $adbPath -s $device shell input text $text
    }
    'keyevent' {
        $device = $Rest[0]
        $code = $Rest[1]
        & $adbPath -s $device shell input keyevent $code
    }
    'logcat-clear' {
        $device = $Rest[0]
        & $adbPath -s $device logcat -c
    }
    'logcat-dump' {
        $device = $Rest[0]
        $filter = '*:E'
        $out = $null
        if ($Rest.Count -gt 1) { $filter = $Rest[1] }
        if ($Rest.Count -gt 2) { $out = $Rest[2] }
        if ($out) {
            & $adbPath -s $device logcat -d -v time $filter | Out-File -FilePath $out -Encoding utf8
            Write-Host "[logcat] saved to $out"
        } else {
            & $adbPath -s $device logcat -d -v time $filter
        }
    }
    'swipe' {
        $device = $Rest[0]
        $x1 = $Rest[1]; $y1 = $Rest[2]; $x2 = $Rest[3]; $y2 = $Rest[4]
        $ms = if ($Rest.Count -gt 5) { $Rest[5] } else { '300' }
        & $adbPath -s $device shell input swipe $x1 $y1 $x2 $y2 $ms
    }
    default {
        Write-Host "[ERR] Unknown action: $Action"
        exit 1
    }
}
