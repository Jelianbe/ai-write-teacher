# 清空输入框：多次按 backspace
param(
    [string]$Device = 'emulator-5554',
    [int]$Count = 60
)
$adb = 'D:\Android\Sdk\platform-tools\adb.exe'
for ($i = 0; $i -lt $Count; $i++) {
    & $adb -s $Device shell input keyevent 67 | Out-Null
}
Write-Host "[done] sent $Count backspace events"
