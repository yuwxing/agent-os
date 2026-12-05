param(
    [Parameter(Mandatory = $true)][string]$Installer,
    [Parameter(Mandatory = $true)][string]$Version,
    [string]$Notes = "修复若干问题，优化体验。"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition
$InstallerPath = Resolve-Path -LiteralPath $Installer
$Hash = (Get-FileHash -LiteralPath $InstallerPath -Algorithm SHA256).Hash.ToLower()
$Size = (Get-Item -LiteralPath $InstallerPath).Length
$Name = Split-Path -Leaf $InstallerPath
$PublishedAt = (Get-Date).ToString("yyyy-MM-dd")

$Manifest = [ordered]@{
    version     = $Version
    url         = "./$Name"
    sha256      = $Hash
    size        = $Size
    publishedAt = $PublishedAt
    notes       = $Notes
}

$Manifest | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $Root "update.json") -Encoding UTF8
Write-Host "update.json generated"
Write-Host "version=$Version size=$Size"
Write-Host "sha256=$Hash"
