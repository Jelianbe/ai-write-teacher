Add-Type -AssemblyName System.Drawing

$dir = "D:\teacher\yuesheng-android\screenshots"

# Expected colors
$expected = @{
    bg      = @(247, 248, 246)  # #F7F8F6 page background
    brand   = @(45, 90, 82)     # #2D5A52 brand color
    card    = @(255, 255, 255)  # #FFFFFF card background
    border  = @(224, 228, 224)  # #E0E4E0 border
    text    = @(31, 36, 33)     # #1F2421 text
}

function Get-Pixel($img, $x, $y) {
    $c = $img.GetPixel($x, $y)
    return @($c.R, $c.G, $c.B)
}

function Format-Hex($rgb) {
    return "#{0:X2}{1:X2}{2:X2}" -f $rgb[0], $rgb[1], $rgb[2]
}

function Color-Match($actual, $expected, $tolerance = 15) {
    $dr = [Math]::Abs($actual[0] - $expected[0])
    $dg = [Math]::Abs($actual[1] - $expected[1])
    $db = [Math]::Abs($actual[2] - $expected[2])
    return ($dr -le $tolerance -and $dg -le $tolerance -and $db -le $tolerance)
}

function Scan-Purple($img) {
    $purpleCount = 0
    $w = $img.Width
    $h = $img.Height
    $purpleCoords = @()
    for ($y = 0; $y -lt $h; $y += 4) {
        for ($x = 0; $x -lt $w; $x += 4) {
            $c = $img.GetPixel($x, $y)
            # Old purple #4B3FE3 = (75, 63, 227) - check with tolerance
            if ($c.R -ge 40 -and $c.R -le 130 -and $c.G -ge 30 -and $c.G -le 110 -and $c.B -ge 190) {
                if (-not ($c.R -lt 30 -and $c.G -lt 30 -and $c.B -lt 30)) {
                    $purpleCount++
                    if ($purpleCoords.Count -lt 10) {
                        $purpleCoords += "($x,$y)=#{$c.R:X2}{$c.G:X2}{$c.B:X2}"
                    }
                }
            }
        }
    }
    return @{Count = $purpleCount; Coords = $purpleCoords}
}

$samples = @{
    "audit_home.png" = @(
        @{name="page_bg_empty"; x=540; y=500; expected="bg"},
        @{name="title_text"; x=97; y=87; expected="text"},
        @{name="empty_state_text"; x=540; y=940; expected="text"},
        @{name="start_writing_btn"; x=540; y=1745; expected="brand"},
        @{name="navbar_bg"; x=540; y=1810; expected="card"},
        @{name="selected_tab_writing"; x=540; y=1855; expected="brand"},
        @{name="unselected_tab_bookshelf"; x=180; y=1855; expected="text"},
        @{name="chat_btn_icon"; x=1023; y=103; expected="text"}
    )
    "audit_bookshelf.png" = @(
        @{name="page_bg_empty"; x=540; y=500; expected="bg"},
        @{name="title_text"; x=540; y=81; expected="text"},
        @{name="empty_icon_area"; x=540; y=840; expected="bg"},
        @{name="new_work_btn"; x=540; y=1051; expected="brand"},
        @{name="navbar_bg"; x=540; y=1810; expected="card"},
        @{name="selected_tab_bookshelf"; x=180; y=1855; expected="brand"},
        @{name="back_btn_icon"; x=45; y=81; expected="text"},
        @{name="plus_btn_icon"; x=1035; y=81; expected="text"}
    )
    "audit_growth.png" = @(
        @{name="page_bg_top"; x=540; y=30; expected="bg"},
        @{name="user_card_bg"; x=540; y=200; expected="card"},
        @{name="avatar_area"; x=81; y=124; expected="brand"},
        @{name="username_text"; x=200; y=105; expected="text"},
        @{name="stat_number_area"; x=540; y=210; expected="text"},
        @{name="settings_entry"; x=190; y=731; expected="card"},
        @{name="diagnosis_entry"; x=540; y=731; expected="card"},
        @{name="navbar_bg"; x=540; y=1810; expected="card"},
        @{name="selected_tab_growth"; x=900; y=1855; expected="brand"}
    )
    "audit_chat.png" = @(
        @{name="page_bg"; x=540; y=400; expected="bg"},
        @{name="title_text"; x=114; y=338; expected="text"},
        @{name="question_text"; x=200; y=455; expected="text"},
        @{name="option_btn"; x=540; y=585; expected="card"},
        @{name="option_text"; x=300; y=585; expected="text"},
        @{name="next_btn_disabled"; x=801; y=1829; expected="border"},
        @{name="skip_text"; x=1014; y=338; expected="text"}
    )
    "audit_questionnaire_selected.png" = @(
        @{name="page_bg"; x=540; y=400; expected="bg"},
        @{name="selected_option_bg"; x=60; y=585; expected="brand"},
        @{name="selected_option_text"; x=300; y=585; expected="card"},
        @{name="unselected_option_bg"; x=60; y=684; expected="card"},
        @{name="next_btn_enabled"; x=801; y=1829; expected="brand"},
        @{name="skip_text"; x=1014; y=338; expected="text"}
    )
}

$results = @()
$purpleResults = @()

foreach ($file in $samples.Keys | Sort-Object) {
    $path = Join-Path $dir $file
    if (-not (Test-Path $path)) {
        Write-Output "  [SKIP] $file not found"
        continue
    }
    $img = [System.Drawing.Image]::FromFile($path)
    $bmp = New-Object System.Drawing.Bitmap($img)

    Write-Output ""
    Write-Output "========== $file ($($bmp.Width)x$($bmp.Height)) =========="

    foreach ($s in $samples[$file]) {
        $x = $s.x
        $y = $s.y
        if ($x -ge $bmp.Width) { $x = $bmp.Width - 1 }
        if ($y -ge $bmp.Height) { $y = $bmp.Height - 1 }
        $rgb = Get-Pixel $bmp $x $y
        $hex = Format-Hex $rgb
        $expColor = $expected[$s.expected]
        $expHex = Format-Hex $expColor
        $matched = Color-Match $rgb $expColor 20
        $status = if ($matched) { "OK" } else { "MISMATCH" }
        Write-Output ("  {0,-30} ({1,4},{2,4}) => {3} expect:{4} [{5}]" -f $s.name, $x, $y, $hex, $expHex, $status)
        $results += [PSCustomObject]@{
            File = $file
            Sample = $s.name
            X = $x
            Y = $y
            Actual = $hex
            Expected = $expHex
            Status = $status
        }
    }

    $purpleScan = Scan-Purple $bmp
    Write-Output ("  [PURPLE_SCAN] old_purple_pixels: {0}" -f $purpleScan.Count)
    if ($purpleScan.Coords.Count -gt 0) {
        Write-Output ("    sample_coords: {0}" -f ($purpleScan.Coords -join ", "))
    }
    $purpleResults += [PSCustomObject]@{
        File = $file
        PurplePixels = $purpleScan.Count
        SampleCoords = ($purpleScan.Coords -join "; ")
    }

    $bmp.Dispose()
    $img.Dispose()
}

Write-Output ""
Write-Output "========== OLD PURPLE (#4B3FE3) SCAN SUMMARY =========="
foreach ($pr in $purpleResults) {
    $flag = if ($pr.PurplePixels -gt 5) { " *** NEED ATTENTION ***" } else { " OK" }
    Write-Output ("  {0,-40} purple_pixels: {1}{2}" -f $pr.File, $pr.PurplePixels, $flag)
}

Write-Output ""
Write-Output "========== COLOR MATCH SUMMARY =========="
$okCount = ($results | Where-Object { $_.Status -eq "OK" }).Count
$mismatchCount = ($results | Where-Object { $_.Status -eq "MISMATCH" }).Count
Write-Output ("  total_samples: {0}  matched: {1}  mismatched: {2}" -f $results.Count, $okCount, $mismatchCount)
if ($mismatchCount -gt 0) {
    Write-Output "  MISMATCH DETAILS:"
    $results | Where-Object { $_.Status -eq "MISMATCH" } | ForEach-Object {
        Write-Output ("    {0} | {1} | ({2},{3}) => {4} (expected {5})" -f $_.File, $_.Sample, $_.X, $_.Y, $_.Actual, $_.Expected)
    }
}
