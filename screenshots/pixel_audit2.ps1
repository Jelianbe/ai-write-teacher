Add-Type -AssemblyName System.Drawing

$dir = "D:\teacher\yuesheng-android\screenshots"

function Get-Pixel($img, $x, $y) {
    $c = $img.GetPixel($x, $y)
    return @($c.R, $c.G, $c.B)
}

function Format-Hex($rgb) {
    return "#{0:X2}{1:X2}{2:X2}" -f $rgb[0], $rgb[1], $rgb[2]
}

function Color-Match($actual, $expected, $tolerance = 20) {
    $dr = [Math]::Abs($actual[0] - $expected[0])
    $dg = [Math]::Abs($actual[1] - $expected[1])
    $db = [Math]::Abs($actual[2] - $expected[2])
    return ($dr -le $tolerance -and $dg -le $tolerance -and $db -le $tolerance)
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

$expected = @{
    bg      = @(247, 248, 246)
    brand   = @(45, 90, 82)
    card    = @(255, 255, 255)
    border  = @(224, 228, 224)
    text    = @(31, 36, 33)
}

# Editor page samples (audit_editor.png) - new work creation form
$editorSamples = @(
    @{name="page_bg"; x=540; y=30; expected="bg"},
    @{name="title_new_work"; x=540; y=110; expected="text"},
    @{name="breadcrumb_text"; x=140; y=170; expected="text"},
    @{name="section_title"; x=100; y=219; expected="text"},
    @{name="label_work_name"; x=100; y=277; expected="text"},
    @{name="input_field_bg"; x=540; y=332; expected="card"},
    @{name="label_genre"; x=100; y=392; expected="text"},
    @{name="genre_btn_novel"; x=91; y=447; expected="brand"},
    @{name="genre_btn_novella"; x=238; y=447; expected="card"},
    @{name="genre_btn_short"; x=364; y=447; expected="card"},
    @{name="label_synopsis"; x=100; y=507; expected="text"},
    @{name="synopsis_field_bg"; x=540; y=594; expected="card"},
    @{name="label_language"; x=100; y=762; expected="text"},
    @{name="lang_btn_chinese"; x=70; y=817; expected="brand"},
    @{name="lang_btn_english"; x=189; y=817; expected="card"},
    @{name="cancel_btn"; x=194; y=939; expected="card"},
    @{name="create_btn"; x=719; y=939; expected="brand"}
)

# Chat page samples (audit_new_work.png) - conversation interface
$chatSamples = @(
    @{name="page_bg"; x=540; y=150; expected="bg"},
    @{name="title_session"; x=456; y=76; expected="text"},
    @{name="subtitle_free_chat"; x=530; y=76; expected="text"},
    @{name="avatar_circle"; x=540; y=234; expected="brand"},
    @{name="greeting_text_area"; x=540; y=330; expected="bg"},
    @{name="suggestion_btn_1"; x=103; y=1798; expected="card"},
    @{name="suggestion_btn_2"; x=274; y=1798; expected="card"},
    @{name="suggestion_btn_3"; x=445; y=1798; expected="card"},
    @{name="input_field_bg"; x=540; y=1881; expected="card"},
    @{name="send_btn_disabled"; x=1035; y=1882; expected="border"}
)

foreach ($entry in @(
    @{file="audit_editor.png"; samples=$editorSamples; label="EDITOR (New Work Form)"},
    @{file="audit_new_work.png"; samples=$chatSamples; label="CHAT (Conversation)"}
)) {
    $path = Join-Path $dir $entry.file
    if (-not (Test-Path $path)) {
        Write-Output "[SKIP] $($entry.file) not found"
        continue
    }
    $img = [System.Drawing.Image]::FromFile($path)
    $bmp = New-Object System.Drawing.Bitmap($img)

    Write-Output ""
    Write-Output "========== $($entry.label) - $($entry.file) ($($bmp.Width)x$($bmp.Height)) =========="

    foreach ($s in $entry.samples) {
        $x = $s.x; $y = $s.y
        if ($x -ge $bmp.Width) { $x = $bmp.Width - 1 }
        if ($y -ge $bmp.Height) { $y = $bmp.Height - 1 }
        $rgb = Get-Pixel $bmp $x $y
        $hex = Format-Hex $rgb
        $expColor = $expected[$s.expected]
        $expHex = Format-Hex $expColor
        $matched = Color-Match $rgb $expColor 20
        $status = if ($matched) { "OK" } else { "MISMATCH" }
        Write-Output ("  {0,-28} ({1,4},{2,4}) => {3} expect:{4} [{5}]" -f $s.name, $x, $y, $hex, $expHex, $status)
    }

    $purpleCount = Scan-Purple $bmp
    Write-Output ("  [PURPLE_SCAN] old_purple_pixels: {0}" -f $purpleCount)

    $bmp.Dispose()
    $img.Dispose()
}

# Also do a horizontal line scan on the home page to verify navbar colors more precisely
Write-Output ""
Write-Output "========== HORIZONTAL LINE SCAN: audit_home.png (y=1855, navbar tab area) =========="
$img = [System.Drawing.Image]::FromFile("$dir\audit_home.png")
$bmp = New-Object System.Drawing.Bitmap($img)
for ($x = 0; $x -lt 1080; $x += 60) {
    $rgb = Get-Pixel $bmp $x 1855
    $hex = Format-Hex $rgb
    Write-Output ("  x={0,4} => {1}" -f $x, $hex)
}
$bmp.Dispose()
$img.Dispose()

# Scan the growth page header card area
Write-Output ""
Write-Output "========== HORIZONTAL LINE SCAN: audit_growth.png (y=200, user card area) =========="
$img = [System.Drawing.Image]::FromFile("$dir\audit_growth.png")
$bmp = New-Object System.Drawing.Bitmap($img)
for ($x = 0; $x -lt 1080; $x += 60) {
    $rgb = Get-Pixel $bmp $x 200
    $hex = Format-Hex $rgb
    Write-Output ("  x={0,4} => {1}" -f $x, $hex)
}
$bmp.Dispose()
$img.Dispose()

# Scan the questionnaire header area
Write-Output ""
Write-Output "========== HORIZONTAL LINE SCAN: audit_chat.png (y=338, title area) =========="
$img = [System.Drawing.Image]::FromFile("$dir\audit_chat.png")
$bmp = New-Object System.Drawing.Bitmap($img)
for ($x = 0; $x -lt 1080; $x += 60) {
    $rgb = Get-Pixel $bmp $x 338
    $hex = Format-Hex $rgb
    Write-Output ("  x={0,4} => {1}" -f $x, $hex)
}
$bmp.Dispose()
$img.Dispose()
