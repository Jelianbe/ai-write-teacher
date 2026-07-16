# ADB E2E Smoke Test - 等效 Maestro chat-p2-practice.yaml
# 验证 P2_PRACTICE_LOOP 阶段 UI

$DEVICE = "emulator-5554"
$PACKAGE = "com.yuesheng.writingcoach"

Write-Host "==============================" -ForegroundColor Cyan
Write-Host "  P2 Practice Loop Smoke Test" -ForegroundColor Cyan
Write-Host "==============================" -ForegroundColor Cyan

$pass = 0
$fail = 0

function Assert-Visible($label, $condition) {
    if ($condition) {
        Write-Host "  [PASS] $label" -ForegroundColor Green
        $script:pass++
    } else {
        Write-Host "  [FAIL] $label" -ForegroundColor Red
        $script:fail++
    }
}

# 启动
Write-Host "`n[1/5] Launching app..." -ForegroundColor Yellow
adb -s $DEVICE shell am force-stop $PACKAGE 2>&1 | Out-Null
Start-Sleep -Seconds 2
adb -s $DEVICE shell am start -n $PACKAGE/.MainActivity 2>&1 | Out-Null
Start-Sleep -Seconds 8

# Dump UI
Write-Host "`n[2/5] Capturing UI..." -ForegroundColor Yellow
adb -s $DEVICE shell uiautomator dump /sdcard/p2_ui.xml 2>&1 | Out-Null
adb -s $DEVICE pull /sdcard/p2_ui.xml "D:\teacher\verify-output\p2_ui.xml" 2>&1 | Out-Null

$xml = ""
if (Test-Path "D:\teacher\verify-output\p2_ui.xml") {
    $xml = Get-Content "D:\teacher\verify-output\p2_ui.xml" -Raw -Encoding UTF8
}

# 基础组件
Write-Host "`n[3/5] Checking base components..." -ForegroundColor Yellow

$hasInput = $xml -match "chat.input|输入消息|chat-input|textinput|EditText"
Assert-Visible "chat-input (输入框)" $hasInput

# P2 组件
Write-Host "`n[4/5] Checking P2 components..." -ForegroundColor Yellow

# task-toggle 应可见
$hasTaskToggle = $xml -match "task.toggle|任务切换|练习"
Assert-Visible "task-toggle visible" $hasTaskToggle

# 点击 task-toggle 展开任务面板（可能需要通过坐标点击）
adb -s $DEVICE shell input tap 540 1600 2>&1 | Out-Null
Start-Sleep -Seconds 2
adb -s $DEVICE shell uiautomator dump /sdcard/p2_ui2.xml 2>&1 | Out-Null
adb -s $DEVICE pull /sdcard/p2_ui2.xml "D:\teacher\verify-output\p2_ui2.xml" 2>&1 | Out-Null

if (Test-Path "D:\teacher\verify-output\p2_ui2.xml") {
    $xml2 = Get-Content "D:\teacher\verify-output\p2_ui2.xml" -Raw -Encoding UTF8
    $hasTaskPanel = $xml2 -match "task.panel|任务面板|task"
    Assert-Visible "task-panel visible after toggle" $hasTaskPanel

    $hasRefBar = $xml2 -match "reference.bar|引用|参考"
    Assert-Visible "reference-bar visible" $hasRefBar

    $hasAttitude = $xml2 -match "attitude.suggestion|态度建议"
    Assert-Visible "attitude-suggestion-banner NOT visible in P2" (-not $hasAttitude)
}

# 截屏
Write-Host "`n[5/5] Taking screenshot..." -ForegroundColor Yellow
adb -s $DEVICE shell screencap -p /sdcard/p2_screen.png 2>&1 | Out-Null
adb -s $DEVICE pull /sdcard/p2_screen.png "D:\teacher\verify-output\p2_screen.png" 2>&1 | Out-Null

# 汇总
Write-Host "`n==============================" -ForegroundColor Cyan
Write-Host "  P2 Practice: PASS=$pass FAIL=$fail" -ForegroundColor $(if ($fail -eq 0) { "Green" } else { "Red" })
Write-Host "  Output: D:\teacher\verify-output" -ForegroundColor Cyan
Write-Host "==============================" -ForegroundColor Cyan

exit $(if ($fail -gt 0) { 1 } else { 0 })
