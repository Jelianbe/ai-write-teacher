param(
    [Parameter(Mandatory=$true)][string]$XmlPath,
    [Parameter(Mandatory=$true)][string]$FindText
)
$xml = Get-Content -LiteralPath $XmlPath -Raw -Encoding UTF8
$idx = $xml.IndexOf($FindText)
if ($idx -lt 0) {
    Write-Host "[not found] $FindText"
    exit 1
}
$start = [Math]::Max(0, $idx - 600)
$len = [Math]::Min(1500, $xml.Length - $start)
$chunk = $xml.Substring($start, $len)
Write-Output $chunk
