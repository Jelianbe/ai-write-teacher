$ADB_PATH = "D:\Android\Sdk\platform-tools\adb.exe"
$DEVICE = "127.0.0.1:5555"
$OUTPUT_DIR = "D:\teacher\verify-output"

$env:ANDROID_HOME = "D:\Android\Sdk"
$env:ANDROID_SDK_ROOT = "D:\Android\Sdk"
$env:JAVA_HOME = "D:\jdk-17"
$env:GRADLE_USER_HOME = "D:\Gradle\.gradle"
$env:NODE_ENV = "development"
$env:CI = $null
$env:TEMP = "D:\temp"
$env:TMP = "D:\temp"
$env:PATH = "D:\Android\Sdk\platform-tools;D:\Android\Sdk\tools;D:\jdk-17\bin;$env:PATH"

New-Item -ItemType Directory -Path $OUTPUT_DIR -Force | Out-Null

Write-Host "========================================"
Write-Host "  Yuesheng Writing Coach Verify Script"
Write-Host "========================================"
Write-Host ""

Write-Host "Phase 1: Environment Check"
Write-Host "----------------------------------------"
Test-Path "D:\Android\Sdk" -PathType Container | Out-Null
if ($?) { Write-Host "Android SDK: OK" } else { Write-Host "Android SDK: MISSING" }
Test-Path "D:\jdk-17" -PathType Container | Out-Null
if ($?) { Write-Host "JDK 17: OK" } else { Write-Host "JDK 17: MISSING" }
Test-Path "D:\Gradle\.gradle" -PathType Container | Out-Null
if ($?) { Write-Host "Gradle Cache: OK" } else { Write-Host "Gradle Cache: MISSING" }
Test-Path $ADB_PATH -PathType Leaf | Out-Null
if ($?) { Write-Host "ADB: OK" } else { Write-Host "ADB: MISSING" }

Write-Host ""
Write-Host "Phase 2: ADB Device Connection"
Write-Host "----------------------------------------"
Write-Host "Connecting to BlueStacks..."
& $ADB_PATH kill-server 2>&1 | Out-Null
& $ADB_PATH start-server 2>&1 | Out-Null
Start-Sleep -Seconds 2
& $ADB_PATH connect $DEVICE 2>&1
Start-Sleep -Seconds 3
$devices = & $ADB_PATH devices
Write-Host $devices

$connected = $devices | Select-String $DEVICE
if ($connected) {
    Write-Host "Device connected: OK"
} else {
    Write-Host "Device NOT connected - please start BlueStacks first"
    exit 1
}

Write-Host ""
Write-Host "Phase 3: Launch App"
Write-Host "----------------------------------------"
Write-Host "Starting app..."
& $ADB_PATH -s $DEVICE shell am start -n com.yuesheng.writingcoach/.MainActivity 2>&1
Start-Sleep -Seconds 15

Write-Host ""
Write-Host "Phase 4: Capture UI and Screenshots"
Write-Host "----------------------------------------"
Write-Host "Capturing chat tab..."
& $ADB_PATH -s $DEVICE shell uiautomator dump /sdcard/chat.xml 2>&1 | Out-Null
& $ADB_PATH -s $DEVICE pull /sdcard/chat.xml $OUTPUT_DIR\chat.xml 2>&1
& $ADB_PATH -s $DEVICE shell screencap -p /sdcard/chat.png 2>&1 | Out-Null
& $ADB_PATH -s $DEVICE pull /sdcard/chat.png $OUTPUT_DIR\chat.png 2>&1

Write-Host "Switching to bookshelf..."
& $ADB_PATH -s $DEVICE shell input tap 540 1880 2>&1 | Out-Null
Start-Sleep -Seconds 3
& $ADB_PATH -s $DEVICE shell uiautomator dump /sdcard/book.xml 2>&1 | Out-Null
& $ADB_PATH -s $DEVICE pull /sdcard/book.xml $OUTPUT_DIR\book.xml 2>&1
& $ADB_PATH -s $DEVICE shell screencap -p /sdcard/book.png 2>&1 | Out-Null
& $ADB_PATH -s $DEVICE pull /sdcard/book.png $OUTPUT_DIR\book.png 2>&1

Write-Host "Switching to apps..."
& $ADB_PATH -s $DEVICE shell input tap 900 1880 2>&1 | Out-Null
Start-Sleep -Seconds 3
& $ADB_PATH -s $DEVICE shell uiautomator dump /sdcard/apps.xml 2>&1 | Out-Null
& $ADB_PATH -s $DEVICE pull /sdcard/apps.xml $OUTPUT_DIR\apps.xml 2>&1
& $ADB_PATH -s $DEVICE shell screencap -p /sdcard/apps.png 2>&1 | Out-Null
& $ADB_PATH -s $DEVICE pull /sdcard/apps.png $OUTPUT_DIR\apps.png 2>&1

Write-Host ""
Write-Host "Phase 5: Log Check"
Write-Host "----------------------------------------"
Write-Host "Capturing logs..."
& $ADB_PATH -s $DEVICE logcat -d -s ReactNativeJS:V *:S > "$OUTPUT_DIR\react-native.log"
& $ADB_PATH -s $DEVICE logcat -d *:W > "$OUTPUT_DIR\warnings.log"

Write-Host ""
Write-Host "Phase 6: Verify Output Files"
Write-Host "----------------------------------------"
$files = @("chat.xml", "chat.png", "book.xml", "book.png", "apps.xml", "apps.png", "react-native.log", "warnings.log")
foreach ($file in $files) {
    $path = "$OUTPUT_DIR\$file"
    if (Test-Path $path) {
        $size = (Get-Item $path).Length
        Write-Host "$file: OK ($size bytes)"
    } else {
        Write-Host "$file: MISSING"
    }
}

Write-Host ""
Write-Host "========================================"
Write-Host "  Verification Complete"
Write-Host "  Output: $OUTPUT_DIR"
Write-Host "========================================"