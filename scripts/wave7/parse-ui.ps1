# 从 UI dump xml 提取所有 text / content-desc 文本
param(
    [Parameter(Mandatory=$true)]
    [string]$XmlPath
)
$xml = Get-Content -LiteralPath $XmlPath -Raw -Encoding UTF8
$pattern = '(?:text|content-desc)="([^"]{2,})"'
$m = [regex]::Matches($xml, $pattern)
$seen = @{}
foreach ($match in $m) {
    $v = $match.Groups[1].Value
    if (-not $seen.ContainsKey($v)) {
        $seen[$v] = $true
        Write-Output $v
    }
}
