# Yuesheng Writing Coach - E2E 验证脚本
# 适应 Tab 顺序：书架 → 对话 → 应用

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

# 验证结果记录
$script:results = @()
function Add-Result($name, $status, $detail = "") {
    $script:results += [PSCustomObject]@{
        Name = $name
        Status = $status
        Detail = $detail
    }
    $icon = if ($status -eq "PASS") { "[PASS]" } else { "[FAIL]" }
    Write-Host "$icon $name - $detail"
}

Write-Host "========================================"
Write-Host "  Yuesheng E2E Verify (Tab: 书架→对话→应用)"
Write-Host "========================================"
Write-Host ""

# Phase 1: 环境检查
Write-Host "Phase 1: Environment Check"
Write-Host "----------------------------------------"
$envOk = $true
foreach ($check in @(
    @{Path="D:\Android\Sdk"; Name="Android SDK"},
    @{Path="D:\jdk-17"; Name="JDK 17"},
    @{Path="D:\Gradle\.gradle"; Name="Gradle Cache"},
    @{Path=$ADB_PATH; Name="ADB"; IsFile=$true}
)) {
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

# Phase 2: ADB 连接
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
    Add-Result "ADB 连接" "PASS" "BlueStacks 已连接"
} else {
    Write-Host "  Device NOT connected - please start BlueStacks first"
    Add-Result "ADB 连接" "FAIL" "BlueStacks 未启动"
    exit 1
}

# Phase 3: 启动应用
Write-Host ""
Write-Host "Phase 3: Launch App"
Write-Host "----------------------------------------"
# 先强制停止，确保干净启动
& $ADB_PATH -s $DEVICE shell am force-stop $PACKAGE 2>&1 | Out-Null
Start-Sleep -Seconds 2
& $ADB_PATH -s $DEVICE shell am start -n $PACKAGE/.MainActivity 2>&1
Start-Sleep -Seconds 8

# 验证应用是否启动
$pid_result = & $ADB_PATH -s $DEVICE shell pidof $PACKAGE 2>&1
if ($pid_result -and $pid_result.Trim().Length -gt 0) {
    Add-Result "应用启动" "PASS" "PID: $($pid_result.Trim())"
} else {
    Add-Result "应用启动" "FAIL" "进程不存在"
    exit 1
}

# Phase 4: Tab 导航验证（书架→对话→应用）
Write-Host ""
Write-Host "Phase 4: Tab Navigation (书架→对话→应用)"
Write-Host "----------------------------------------"

# 默认启动后在第一个 Tab（书架）
function Capture-Tab($tabName, $index) {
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
            Add-Result "Tab: $tabName" "PASS" "UI 已渲染"
        } else {
            Add-Result "Tab: $tabName" "FAIL" "UI 内容为空"
        }
    } else {
        Add-Result "Tab: $tabName" "FAIL" "截图文件缺失"
    }
}

# 书架（默认 Tab）
Write-Host "  Capturing 书架 (Tab 1)..."
Start-Sleep -Seconds 3
Capture-Tab "书架" 1

# 对话（中间 Tab）- 坐标基于 1080x1920 分辨率
Write-Host "  Switching to 对话 (Tab 2)..."
& $ADB_PATH -s $DEVICE shell input tap 540 1880 2>&1 | Out-Null
Start-Sleep -Seconds 3
Capture-Tab "对话" 2

# 应用（右侧 Tab）
Write-Host "  Switching to 应用 (Tab 3)..."
& $ADB_PATH -s $DEVICE shell input tap 900 1880 2>&1 | Out-Null
Start-Sleep -Seconds 3
Capture-Tab "应用" 3

# Phase 5: 日志检查
Write-Host ""
Write-Host "Phase 5: Log Check"
Write-Host "----------------------------------------"
& $ADB_PATH -s $DEVICE logcat -d -s ReactNativeJS:V *:S > "$OUTPUT_DIR\react-native.log" 2>&1
& $ADB_PATH -s $DEVICE logcat -d *:E > "$OUTPUT_DIR\errors.log" 2>&1

# 检查是否有 Error 级别日志
$errorLog = Get-Content "$OUTPUT_DIR\errors.log" -Raw -ErrorAction SilentlyContinue
$rnErrors = $errorLog | Select-String "ReactNative|FATAL|AndroidRuntime"

if ($rnErrors) {
    $errorCount = ($rnErrors | Measure-Object).Count
    Add-Result "日志检查" "FAIL" "发现 $errorCount 条错误日志"
    Write-Host "  Error samples:"
    $rnErrors | Select-Object -First 5 | ForEach-Object { Write-Host "    $_" }
} else {
    Add-Result "日志检查" "PASS" "无 React Native 错误日志"
}

# 检查 ReactNativeJS 日志中的关键信息
$rnLog = Get-Content "$OUTPUT_DIR\react-native.log" -Raw -ErrorAction SilentlyContinue
if ($rnLog) {
    if ($rnLog -match "SystemPrompt") {
        Add-Result "Skill 加载" "PASS" "检测到 SystemPrompt 日志"
    }
    if ($rnLog -match "commitDiagnosis") {
        Add-Result "诊断链路" "PASS" "检测到诊断写入日志"
    }
}

# Phase 6: 白屏检测
Write-Host ""
Write-Host "Phase 6: White Screen Detection"
Write-Host "----------------------------------------"
foreach ($i in 1..3) {
    $tabName = @("书架", "对话", "应用")[$i - 1]
    $pngPath = "$OUTPUT_DIR\tab_${i}.png"
    if (Test-Path $pngPath) {
        $size = (Get-Item $pngPath).Length
        # 白屏通常 < 10KB，正常截图 > 50KB
        if ($size -lt 10000) {
            Add-Result "白屏检测: $tabName" "FAIL" "截图仅 $size bytes，疑似白屏"
        } else {
            Add-Result "白屏检测: $tabName" "PASS" "截图 $size bytes"
        }
    }
}

# Phase 7: 输出文件验证
Write-Host ""
Write-Host "Phase 7: Output Files"
Write-Host "----------------------------------------"
$files = @("tab_1.xml", "tab_1.png", "tab_2.xml", "tab_2.png", "tab_3.xml", "tab_3.png", "react-native.log", "errors.log")
foreach ($file in $files) {
    $path = "$OUTPUT_DIR\$file"
    if (Test-Path $path) {
        $size = (Get-Item $path).Length
        Write-Host "  $file: OK ($size bytes)"
    } else {
        Write-Host "  $file: MISSING"
    }
}

# 汇总报告
Write-Host ""
Write-Host "========================================"
Write-Host "  Verification Summary"
Write-Host "========================================"
$pass = ($script:results | Where-Object { $_.Status -eq "PASS" } | Measure-Object).Count
$fail = ($script:results | Where-Object { $_.Status -eq "FAIL" } | Measure-Object).Count
$total = $pass + $fail
Write-Host "  Total: $total | PASS: $pass | FAIL: $fail"
Write-Host "  Output: $OUTPUT_DIR"
Write-Host "========================================"

if ($fail -gt 0) {
    Write-Host ""
    Write-Host "Failed items:"
    $script:results | Where-Object { $_.Status -eq "FAIL" } | ForEach-Object {
        Write-Host "  - $($_.Name): $($_.Detail)"
    }
    exit 1
} else {
    Write-Host ""
    Write-Host "All checks passed!"
    exit 0
}
