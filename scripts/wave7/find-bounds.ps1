# 定位指定文本/描述的 bounds
param(
    [Parameter(Mandatory=$true)]
    [string]$XmlPath,
    [Parameter(Mandatory=$true)]
    [string]$FindText
)
$xml = Get-Content -LiteralPath $XmlPath -Raw -Encoding UTF8
$pattern = '<node[^>]*?(?:text|content-desc)="' + [regex]::Escape($FindText) + '"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"'
$m = [regex]::Matches($xml, $pattern)
foreach ($match in $m) {
    $x1 = [int]$match.Groups[1].Value
    $y1 = [int]$match.Groups[2].Value
    $x2 = [int]$match.Groups[3].Value
    $y2 = [int]$match.Groups[4].Value
    $cx = [math]::Round(($x1 + $x2) / 2)
    $cy = [math]::Round(($y1 + $y2) / 2)
    Write-Output "bbox=[$x1,$y1][$x2,$y2] center=($cx,$cy)"
}
