param(
  [string]$InstallDir = "$env:LOCALAPPDATA\Programs\freecode"
)

$ErrorActionPreference = "Stop"

$distDir = Join-Path $InstallDir "resources\app\dist"
$backupDir = Join-Path $distDir ".zh-backup"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$zhSource = Join-Path $scriptDir "zh-CN.js"
$mainPatcher = Join-Path $scriptDir "patch-main-menu.cjs"

if (-not (Test-Path $distDir)) {
  throw "未找到 FreeCode 资源目录: $distDir"
}
if (-not (Test-Path $zhSource)) {
  throw "未找到汉化脚本: $zhSource"
}

$targets = @(
  "index.html",
  "local.html",
  "cloud.html",
  "profile-menu.html",
  "rail-overlay.html",
  "permission-helper.html"
)

New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

Copy-Item -Path $zhSource -Destination (Join-Path $distDir "zh-CN.js") -Force

$tag = '    <script src="./zh-CN.js"></script>'
$patchedCount = 0

foreach ($name in $targets) {
  $file = Join-Path $distDir $name
  if (-not (Test-Path $file)) { continue }

  $backupFile = Join-Path $backupDir $name
  if (-not (Test-Path $backupFile)) {
    Copy-Item -Path $file -Destination $backupFile -Force
  }

  $content = Get-Content -Path $file -Raw -Encoding UTF8
  if ($content -match 'src="\./zh-CN\.js"') {
    Write-Host "[跳过] $name 已注入汉化脚本" -ForegroundColor DarkGray
    continue
  }

  if ($content -match '</body>') {
    $updated = $content -replace '</body>', "$tag
  </body>"
    [System.IO.File]::WriteAllText($file, $updated, [System.Text.UTF8Encoding]::new($false))
    $patchedCount++
    Write-Host "[完成] 已注入 $name" -ForegroundColor Green
  }
}

if (Test-Path $mainPatcher) {
  & node $mainPatcher $InstallDir
  if ($LASTEXITCODE -ne 0) { throw "main.cjs 菜单汉化失败" }
  Write-Host "[完成] 已汉化原生/右键菜单标签 (main.cjs)" -ForegroundColor Green
}

Write-Host ""
Write-Host "汉化注入完成（新注入 $patchedCount 个页面）。请完全退出并重新启动 FreeCode 客户端。" -ForegroundColor Cyan
Write-Host "如需恢复英文原版，请运行: .\restore-en.ps1" -ForegroundColor Gray
