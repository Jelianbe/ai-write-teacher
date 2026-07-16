# ADB E2E Smoke Test - 等效 Maestro chat-p1-baseline.yaml
# 验证 P1_WORLD 阶段 UI

$DEVICE = "emulator-5554"
$PACKAGE = "com.yuesheng.writingcoach"

Write-Host "==============================" -ForegroundColor Cyan
Write-Host "  P1 Baseline Smoke Test" -ForegroundColor Cyan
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

# 强制停止并重新启动
Write-Host "`n[1/6] Launching app..." -ForegroundColor Yellow
adb -s $DEVICE shell am force-stop $PACKAGE 2>&1 | Out-Null
Start-Sleep -Seconds 2
adb -s $DEVICE shell am start -n $PACKAGE/.MainActivity 2>&1 | Out-Null
Start-Sleep -Seconds 8

# 检查进程
$appPid = adb -s $DEVICE shell pidof $PACKAGE 2>&1
Assert-Visible "App process running" ($appPid -and $appPid.Trim().Length -gt 0)

# Dump UI
Write-Host "`n[2/6] Capturing UI hierarchy..." -ForegroundColor Yellow
adb -s $DEVICE shell uiautomator dump /sdcard/p1_ui.xml 2>&1 | Out-Null
adb -s $DEVICE pull /sdcard/p1_ui.xml "D:\teacher\verify-output\p1_ui.xml" 2>&1 | Out-Null

$xml = ""
if (Test-Path "D:\teacher\verify-output\p1_ui.xml") {
    $xml = Get-Content "D:\teacher\verify-output\p1_ui.xml" -Raw -Encoding UTF8
}

# 基础组件检查
Write-Host "`n[3/6] Checking base components..." -ForegroundColor Yellow

# chat-input: 查找包含 "输入"、"chat"、"input"、"发送" 的节点
$hasInput = $xml -match "chat.input|输入消息|chat-input|textinput|EditText"
Assert-Visible "chat-input (输入框)" $hasInput

# 开始新对话
$hasNewChat = $xml -match "开始新对话|新对话|new.*chat"
Assert-Visible "开始新对话 文本" $hasNewChat

# P1 阶段不应出现的组件
Write-Host "`n[4/6] Checking P1-excluded components..." -ForegroundColor Yellow

# task-panel 不应可见
$hasTaskPanel = $xml -match "task.panel|任务面板"
Assert-Visible "task-panel NOT visible" (-not $hasTaskPanel)

# attitude-suggestion-banner 不应可见
$hasAttitude = $xml -match "attitude.suggestion|态度建议"
Assert-Visible "attitude-suggestion-banner NOT visible" (-not $hasAttitude)

# student-profile-panel 不应可见
$hasProfile = $xml -match "student.profile|学员画像"
Assert-Visible "student-profile-panel NOT visible" (-not $hasProfile)

# 截屏
Write-Host "`n[5/6] Taking screenshot..." -ForegroundColor Yellow
adb -s $DEVICE shell screencap -p /sdcard/p1_screen.png 2>&1 | Out-Null
adb -s $DEVICE pull /sdcard/p1_screen.png "D:\teacher\verify-output\p1_screen.png" 2>&1 | Out-Null

if (Test-Path "D:\teacher\verify-output\p1_screen.png") {
    $size = (Get-Item "D:\teacher\verify-output\p1_screen.png").Length
    $isWhiteScreen = $size -lt 10000
    Assert-Visible "Screenshot (no white screen)" (-not $isWhiteScreen)
}

# 发送消息测试
Write-Host "`n[6/6] Sending test message..." -ForegroundColor Yellow
# 找到输入框并点击
adb -s $DEVICE shell input tap 540 1700 2>&1 | Out-Null
Start-Sleep -Seconds 1
# 输入文字（通过 adb shell input text）
adb -s $DEVICE shell input text "hello_test" 2>&1 | Out-Null
Start-Sleep -Seconds 1
# 按回车发送
adb -s $DEVICE shell input keyevent 66 2>&1 | Out-Null
Start-Sleep -Seconds 3
# 重新 dump UI 验证消息
adb -s $DEVICE shell uiautomator dump /sdcard/p1_ui2.xml 2>&1 | Out-Null
adb -s $DEVICE pull /sdcard/p1_ui2.xml "D:\teacher\verify-output\p1_ui2.xml" 2>&1 | Out-Null
if (Test-Path "D:\teacher\verify-output\p1_ui2.xml") {
    $xml2 = Get-Content "D:\teacher\verify-output\p1_ui2.xml" -Raw -Encoding UTF8
    $hasMsg = $xml2 -match "hello_test"
    Assert-Visible "Message 'hello_test' in chat list" $hasMsg
} else {
    Assert-Visible "Message 'hello_test' in chat list" $false
}

# 汇总
Write-Host "`n==============================" -ForegroundColor Cyan
Write-Host "  P1 Baseline: PASS=$pass FAIL=$fail" -ForegroundColor $(if ($fail -eq 0) { "Green" } else { "Red" })
Write-Host "  Output: D:\teacher\verify-output" -ForegroundColor Cyan
Write-Host "==============================" -ForegroundColor Cyan

exit $(if ($fail -gt 0) { 1 } else { 0 })
