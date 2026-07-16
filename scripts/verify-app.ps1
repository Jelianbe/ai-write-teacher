# Yuesheng Writing Coach - E2E Verification Script
# Tab order: Shelf -> Chat -> Apps

$ADB_PATH = "D:\Android\Sdk\platform-tools\adb.exe"
$DEVICE = "127.0.0.1:5555"
$OUTPUT_DIR = "D:\teacher\verify-output"
$PACKAGE = "com.yuesheng.writingcoach"
$DEV_HOME = "D:\dev\yuesheng"

$env:ANDROID_HOME = "D:\Android\Sdk"
$env:ANDROID_SDK_ROOT = "D:\Android\Sdk"
$env:JAVA_HOME = "D:\jdk-17"
$env:GRADLE_USER_HOME = "D:\Gradle\.gradle"
$env:NODE_ENV = "development"
$env:CI = $null
$env:TEMP = "D:\temp"
$env:TMP = "D:\temp"
$env:HOME = $DEV_HOME
$env:USERPROFILE = $DEV_HOME
$env:EXPO_HOME = "$DEV_HOME\.expo"
$env:EXPO_METRO_CACHE_DIR = "$DEV_HOME\.metro-cache"
$env:PATH = "D:\Android\Sdk\platform-tools;D:\Android\Sdk\tools;D:\jdk-17\bin;$env:PATH"

New-Item -ItemType Directory -Path $OUTPUT_DIR -Force | Out-Null

$results = @()
function Add-Result {
    param($name, $status, $detail = "")
    $results += [PSCustomObject]@{Name = $name; Status = $status; Detail = $detail}
    $icon = if ($status -eq "PASS") { "[PASS]" } else { "[FAIL]" }
    Write-Host "$icon $name - $detail"
}

Write-Host "========================================"
Write-Host "  Yuesheng E2E Verify"
Write-Host "========================================"
Write-Host ""

# Phase 1: Environment Check
Write-Host "Phase 1: Environment Check"
Write-Host "----------------------------------------"
$envOk = $true
$checks = @(
    @{Path="D:\Android\Sdk"; Name="Android SDK"},
    @{Path="D:\jdk-17"; Name="JDK 17"},
    @{Path="D:\Gradle\.gradle"; Name="Gradle Cache"},
    @{Path=$ADB_PATH; Name="ADB"; IsFile=$true}
)
foreach ($check in $checks) {
    $exists = if ($check.IsFile) { Test-Path $check.Path -PathType Leaf } else { Test-Path $check.Path -PathType Container }
    if ($exists) {
        Write-Host "  $($check.Name): OK"
    } else {
        Write-Host "  $($check.Name): MISSING"
        $envOk = $false
    }
}
if (-not $envOk) {
    Write-Host "Environment check failed. Fix missing items."
    exit 1
}

# Phase 2: ADB Connection
Write-Host ""
Write-Host "Phase 2: ADB Device Connection"
Write-Host "----------------------------------------"
& $ADB_PATH kill-server 2>&1 | Out-Null
& $ADB_PATH start-server 2>&1 | Out-Null
Start-Sleep -Seconds 2
& $ADB_PATH connect $DEVICE 2>&1
Start-Sleep -Seconds 3
$devices = & $ADB_PATH devices
$connected = $devices | Select-String $DEVICE
if ($connected) {
    Write-Host "  Device connected: OK"
    Add-Result "ADB Connection" "PASS" "BlueStacks connected"
} else {
    Write-Host "  Device NOT connected - please start BlueStacks first"
    Add-Result "ADB Connection" "FAIL" "BlueStacks not started"
    exit 1
}

# Phase 3: Launch App
Write-Host ""
Write-Host "Phase 3: Launch App"
Write-Host "----------------------------------------"
& $ADB_PATH -s $DEVICE shell am force-stop $PACKAGE 2>&1 | Out-Null
Start-Sleep -Seconds 2
& $ADB_PATH -s $DEVICE shell am start -n $PACKAGE/.MainActivity 2>&1
Start-Sleep -Seconds 8

$appPid = & $ADB_PATH -s $DEVICE shell pidof $PACKAGE 2>&1
if ($appPid -and $appPid.Trim().Length -gt 0) {
    Add-Result "App Launch" "PASS" "PID: $($appPid.Trim())"
} else {
    Add-Result "App Launch" "FAIL" "Process not found"
    exit 1
}

# Phase 4: Tab Navigation (Shelf->Chat->Apps)
Write-Host ""
Write-Host "Phase 4: Tab Navigation"
Write-Host "----------------------------------------"

function Capture-Tab {
    param($tabName, $index)
    $xmlFile = "/sdcard/tab_${index}.xml"
    $pngFile = "/sdcard/tab_${index}.png"
    & $ADB_PATH -s $DEVICE shell uiautomator dump $xmlFile 2>&1 | Out-Null
    & $ADB_PATH -s $DEVICE pull $xmlFile "$OUTPUT_DIR\tab_${index}.xml" 2>&1 | Out-Null
    & $ADB_PATH -s $DEVICE shell screencap -p $pngFile 2>&1 | Out-Null
    & $ADB_PATH -s $DEVICE pull $pngFile "$OUTPUT_DIR\tab_${index}.png" 2>&1 | Out-Null

    $xmlPath = "$OUTPUT_DIR\tab_${index}.xml"
    if (Test-Path $xmlPath) {
        $content = Get-Content $xmlPath -Raw
        $hasContent = $content.Length -gt 500
        if ($hasContent) {
            Add-Result "Tab: $tabName" "PASS" "UI rendered"
        } else {
            Add-Result "Tab: $tabName" "FAIL" "UI content empty"
        }
    } else {
        Add-Result "Tab: $tabName" "FAIL" "Screenshot missing"
    }
}

# Shelf (default tab)
Write-Host "  Capturing Shelf (Tab 1)..."
Start-Sleep -Seconds 3
Capture-Tab "Shelf" 1

# Chat (middle tab) - coordinates for 1080x1920
Write-Host "  Switching to Chat (Tab 2)..."
& $ADB_PATH -s $DEVICE shell input tap 540 1880 2>&1 | Out-Null
Start-Sleep -Seconds 3
Capture-Tab "Chat" 2

# Apps (right tab)
Write-Host "  Switching to Apps (Tab 3)..."
& $ADB_PATH -s $DEVICE shell input tap 900 1880 2>&1 | Out-Null
Start-Sleep -Seconds 3
Capture-Tab "Apps" 3

# Phase 5: Log Check
Write-Host ""
Write-Host "Phase 5: Log Check"
Write-Host "----------------------------------------"
& $ADB_PATH -s $DEVICE logcat -d -s ReactNativeJS:V *:S > "$OUTPUT_DIR\react-native.log" 2>&1
& $ADB_PATH -s $DEVICE logcat -d *:E > "$OUTPUT_DIR\errors.log" 2>&1

$errorLog = Get-Content "$OUTPUT_DIR\errors.log" -Raw -ErrorAction SilentlyContinue
$rnErrors = $errorLog | Select-String "ReactNative|FATAL|AndroidRuntime"

if ($rnErrors) {
    $errorCount = ($rnErrors | Measure-Object).Count
    Add-Result "Log Check" "FAIL" "Found $errorCount error entries"
    Write-Host "  Error samples:"
    $rnErrors | Select-Object -First 5 | ForEach-Object { Write-Host "    $_" }
} else {
    Add-Result "Log Check" "PASS" "No RN error logs"
}

$rnLog = Get-Content "$OUTPUT_DIR\react-native.log" -Raw -ErrorAction SilentlyContinue
if ($rnLog) {
    if ($rnLog -match "SystemPrompt") {
        Add-Result "Skill Load" "PASS" "SystemPrompt log detected"
    }
    if ($rnLog -match "commitDiagnosis") {
        Add-Result "Diagnosis Pipeline" "PASS" "Diagnosis write log detected"
    }
}

# Phase 6: White Screen Detection
Write-Host ""
Write-Host "Phase 6: White Screen Detection"
Write-Host "----------------------------------------"
$tabNames = @("Shelf", "Chat", "Apps")
for ($i = 1; $i -le 3; $i++) {
    $tName = $tabNames[$i - 1]
    $pngPath = "$OUTPUT_DIR\tab_${i}.png"
    if (Test-Path $pngPath) {
        $size = (Get-Item $pngPath).Length
        if ($size -lt 10000) {
            Add-Result "White Screen: $tName" "FAIL" "Screenshot only $size bytes, possible white screen"
        } else {
            Add-Result "White Screen: $tName" "PASS" "Screenshot $size bytes"
        }
    }
}

# Phase 7: Output Files
Write-Host ""
Write-Host "Phase 7: Output Files"
Write-Host "----------------------------------------"
$files = @("tab_1.xml", "tab_1.png", "tab_2.xml", "tab_2.png", "tab_3.xml", "tab_3.png", "react-native.log", "errors.log")
foreach ($file in $files) {
    $path = "$OUTPUT_DIR\$file"
    if (Test-Path $path) {
        $size = (Get-Item $path).Length
        Write-Host "  ${file}: OK ($size bytes)"
    } else {
        Write-Host "  ${file}: MISSING"
    }
}

# Summary
Write-Host ""
Write-Host "========================================"
Write-Host "  Verification Summary"
Write-Host "========================================"
$pass = ($results | Where-Object { $_.Status -eq "PASS" } | Measure-Object).Count
$fail = ($results | Where-Object { $_.Status -eq "FAIL" } | Measure-Object).Count
$total = $pass + $fail
Write-Host "  Total: $total | PASS: $pass | FAIL: $fail"
Write-Host "  Output: $OUTPUT_DIR"
Write-Host "========================================"

if ($fail -gt 0) {
    Write-Host ""
    Write-Host "Failed items:"
    $results | Where-Object { $_.Status -eq "FAIL" } | ForEach-Object {
        Write-Host "  - $($_.Name): $($_.Detail)"
    }
    exit 1
} else {
    Write-Host ""
    Write-Host "All checks passed!"
    exit 0
}
