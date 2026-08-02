Add-Type -AssemblyName System.Drawing

$dir = "D:\teacher\yuesheng-android\screenshots"

function Format-Hex($rgb) {
    return "#{0:X2}{1:X2}{2:X2}" -f $rgb[0], $rgb[1], $rgb[2]
}

function Get-Pixel($img, $x, $y) {
    $c = $img.GetPixel($x, $y)
    return @($c.R, $c.G, $c.B)
}

function Scan-Purple($img) {
    $purpleCount = 0
    $w = $img.Width
    $h = $img.Height
    for ($y = 0; $y -lt $h; $y += 4) {
        for ($x = 0; $x -lt $w; $x += 4) {
            $c = $img.GetPixel($x, $y)
            if ($c.R -ge 40 -and $c.R -le 130 -and $c.G -ge 30 -and $c.G -le 110 -and $c.B -ge 190) {
                if (-not ($c.R -lt 30 -and $c.G -lt 30 -and $c.B -lt 30)) {
                    $purpleCount++
                }
            }
        }
    }
    return $purpleCount
}

# Profile page analysis
$img = [System.Drawing.Image]::FromFile("$dir\audit_profile.png")
$bmp = New-Object System.Drawing.Bitmap($img)

Write-Output "========== PROFILE PAGE - audit_profile.png ($($bmp.Width)x$($bmp.Height)) =========="

$expected = @{
    bg      = @(247, 248, 246)
    brand   = @(45, 90, 82)
    card    = @(255, 255, 255)
    border  = @(224, 228, 224)
    text    = @(31, 36, 33)
}

$profileSamples = @(
    @{name="page_bg_top"; x=540; y=30; expected="bg"},
    @{name="page_bg_mid"; x=540; y=500; expected="bg"},
    @{name="page_bg_lower"; x=540; y=1000; expected="bg"},
    @{name="page_bg_bottom"; x=540; y=1500; expected="bg"}
)

foreach ($s in $profileSamples) {
    $rgb = Get-Pixel $bmp $s.x $s.y
    $hex = Format-Hex $rgb
    $expColor = $expected[$s.expected]
    $expHex = Format-Hex $expColor
    $dr = [Math]::Abs($rgb[0] - $expColor[0])
    $dg = [Math]::Abs($rgb[1] - $expColor[1])
    $db = [Math]::Abs($rgb[2] - $expColor[2])
    $matched = ($dr -le 20 -and $dg -le 20 -and $db -le 20)
    $status = if ($matched) { "OK" } else { "MISMATCH" }
    Write-Output ("  {0,-20} ({1,4},{2,4}) => {3} expect:{4} [{5}]" -f $s.name, $s.x, $s.y, $hex, $expHex, $status)
}

# Horizontal scan at y=200
Write-Output ""
Write-Output "  Horizontal scan at y=200:"
for ($x = 0; $x -lt 1080; $x += 120) {
    $rgb = Get-Pixel $bmp $x 200
    $hex = Format-Hex $rgb
    Write-Output ("    x={0,4} => {1}" -f $x, $hex)
}

# Horizontal scan at y=600
Write-Output "  Horizontal scan at y=600:"
for ($x = 0; $x -lt 1080; $x += 120) {
    $rgb = Get-Pixel $bmp $x 600
    $hex = Format-Hex $rgb
    Write-Output ("    x={0,4} => {1}" -f $x, $hex)
}

$purpleCount = Scan-Purple $bmp
Write-Output ""
Write-Output ("  [PURPLE_SCAN] old_purple_pixels: {0}" -f $purpleCount)

$bmp.Dispose()
$img.Dispose()

# Contrast ratio calculations
Write-Output ""
Write-Output "========== CONTRAST RATIO ANALYSIS =========="
Write-Output "  (WCAG AA requires >= 4.5:1 for normal text, >= 3:1 for large text)"
Write-Output ""

function Relative-Luminance($r, $g, $b) {
    $rs = $r / 255.0
    $gs = $g / 255.0
    $bs = $b / 255.0
    $rl = if ($rs -le 0.03928) { $rs / 12.92 } else { [Math]::Pow(($rs + 0.055) / 1.055, 2.4) }
    $gl = if ($gs -le 0.03928) { $gs / 12.92 } else { [Math]::Pow(($gs + 0.055) / 1.055, 2.4) }
    $bl = if ($bs -le 0.03928) { $bs / 12.92 } else { [Math]::Pow(($bs + 0.055) / 1.055, 2.4) }
    return 0.2126 * $rl + 0.7152 * $gl + 0.0722 * $bl
}

function Contrast-Ratio($rgb1, $rgb2) {
    $l1 = Relative-Luminance $rgb1[0] $rgb1[1] $rgb1[2]
    $l2 = Relative-Luminance $rgb2[0] $rgb2[1] $rgb2[2]
    $lighter = [Math]::Max($l1, $l2)
    $darker = [Math]::Min($l1, $l2)
    return ($lighter + 0.05) / ($darker + 0.05)
}

$pairs = @(
    @{name="Text #1F2421 on BG #F7F8F6"; fg=@(31,36,33); bg=@(247,248,246)},
    @{name="Text #1F2421 on Card #FFFFFF"; fg=@(31,36,33); bg=@(255,255,255)},
    @{name="White #FFFFFF on Brand #2D5A52"; fg=@(255,255,255); bg=@(45,90,82)},
    @{name="Text #1F2421 on Input #F0F2F0"; fg=@(31,36,33); bg=@(240,242,240)},
    @{name="Brand #2D5A52 on BG #F7F8F6"; fg=@(45,90,82); bg=@(247,248,246)},
    @{name="Text #1F2421 on Tint #E8F0ED"; fg=@(31,36,33); bg=@(232,240,237)},
    @{name="White #FFFFFF on Brand-dark #244943"; fg=@(255,255,255); bg=@(36,73,67)}
)

foreach ($pair in $pairs) {
    $ratio = Contrast-Ratio $pair.fg $pair.bg
    $aaNormal = if ($ratio -ge 4.5) { "PASS" } else { "FAIL" }
    $aaLarge = if ($ratio -ge 3.0) { "PASS" } else { "FAIL" }
    Write-Output ("  {0,-42} ratio={1:F2}:1  AA_normal={2}  AA_large={3}" -f $pair.name, $ratio, $aaNormal, $aaLarge)
}
