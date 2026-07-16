# Maestro CLI 自动安装脚本 (Windows)
# 参考: https://maestro.mobile.dev/getting-started/installing-maestro

$MAESTRO_VERSION = "cli-2.6.1"
$MAESTRO_DIR = "$env:USERPROFILE\.maestro"
$MAESTRO_BIN = "$MAESTRO_DIR\bin"
$MAESTRO_EXE = "$MAESTRO_BIN\maestro.bat"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Maestro CLI Installer v$MAESTRO_VERSION" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 检查 Java
Write-Host "`n[1/4] Checking Java..."
$javaVersion = java -version 2>&1 | Select-Object -First 1
if ($LASTEXITCODE -eq 0) {
    Write-Host "  Java found: $javaVersion" -ForegroundColor Green
} else {
    Write-Host "  ERROR: Java not found. Please install JDK 11+." -ForegroundColor Red
    exit 1
}

# 创建目录
Write-Host "`n[2/4] Creating directories..."
New-Item -ItemType Directory -Path $MAESTRO_BIN -Force | Out-Null

# 下载
Write-Host "`n[3/4] Downloading Maestro $MAESTRO_VERSION..."
$zipUrl = "https://github.com/mobile-dev-inc/Maestro/releases/download/$MAESTRO_VERSION/maestro.zip"
$zipFile = "$env:TEMP\maestro-$MAESTRO_VERSION.zip"

try {
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest -Uri $zipUrl -OutFile $zipFile -UseBasicParsing -TimeoutSec 300
    $size = (Get-Item $zipFile).Length
    Write-Host "  Downloaded: $([math]::Round($size/1MB, 1)) MB" -ForegroundColor Green
} catch {
    Write-Host "  ERROR: Download failed - $_" -ForegroundColor Red
    Write-Host "  Manual download: $zipUrl" -ForegroundColor Yellow
    exit 1
}

# 解压
Write-Host "`n[4/4] Extracting..."
try {
    Expand-Archive -Path $zipFile -DestinationPath $MAESTRO_DIR -Force
    Remove-Item $zipFile -Force

    # 验证安装
    $installedFiles = Get-ChildItem $MAESTRO_DIR -File
    Write-Host "  Installed files:" -ForegroundColor Green
    foreach ($f in $installedFiles) {
        Write-Host "    $($f.Name) ($([math]::Round($f.Length/1MB,1)) MB)"
    }
} catch {
    Write-Host "  ERROR: Extraction failed - $_" -ForegroundColor Red
    exit 1
}

# 添加到 PATH 提示
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($userPath -notlike "*$MAESTRO_DIR*") {
    Write-Host "`n==================== IMPORTANT ====================" -ForegroundColor Yellow
    Write-Host "  Add to your PATH:" -ForegroundColor Yellow
    Write-Host "    $MAESTRO_DIR" -ForegroundColor White
    Write-Host "  Run this command in admin PowerShell:" -ForegroundColor Yellow
    Write-Host '    [Environment]::SetEnvironmentVariable("Path", $env:Path + ";' + $MAESTRO_DIR + '", "User")' -ForegroundColor White
    Write-Host "====================================================" -ForegroundColor Yellow
}

Write-Host "`n  Installation complete!" -ForegroundColor Green
Write-Host "  Run: $MAESTRO_DIR\maestro.bat test maestro/" -ForegroundColor White
