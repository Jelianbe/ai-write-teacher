Add-Type -AssemblyName System.Drawing
$img = [System.Drawing.Image]::FromFile("D:\teacher\yuesheng-android\screenshots\audit_dark_home.png")
$bmp = New-Object System.Drawing.Bitmap($img)
Write-Output "Dark mode screenshot size: $($bmp.Width)x$($bmp.Height)"
$points = @(
    @(540,30),@(540,500),@(540,940),@(540,1745),
    @(540,1810),@(540,1855),@(180,1855),@(900,1855),
    @(97,87),@(1023,103)
)
foreach ($p in $points) {
    $c = $bmp.GetPixel($p[0], $p[1])
    $hex = "#{0:X2}{1:X2}{2:X2}" -f $c.R, $c.G, $c.B
    Write-Output "  ($($p[0]),$($p[1])) => $hex"
}
$bmp.Dispose()
$img.Dispose()
