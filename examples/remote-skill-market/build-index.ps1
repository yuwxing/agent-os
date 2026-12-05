$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Definition
$SkillDir = Join-Path $Root "sample-skill"
$ZipDir = Join-Path $Root "skills"
$Zip = Join-Path $ZipDir "sample-skill.zip"

New-Item -ItemType Directory -Force -Path $ZipDir | Out-Null
if (Test-Path $Zip) { Remove-Item -Force $Zip }

Push-Location $SkillDir
tar.exe -a -c -f $Zip *
Pop-Location

$Hash = (Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash.ToLower()
$Size = (Get-Item -LiteralPath $Zip).Length

$Index = [ordered]@{
  name = "Agent OS 示例技能市场"
  version = 1
  skills = @(
    [ordered]@{
      id = "sample-skill"
      name = "远程市场示例技能"
      version = "1.0.0"
      description = "远程技能市场示例，输出一段文字。"
      url = "./skills/sample-skill.zip"
      sha256 = $Hash
      size = $Size
      permissions = @("script")
      requiresBins = @("python")
      author = "Agent OS"
      homepage = ""
    }
  )
}

$Index | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Root "index.json") -Encoding UTF8
Write-Host "index.json generated"
Write-Host "sha256=$Hash size=$Size"
