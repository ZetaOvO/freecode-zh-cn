param(
  [string]$InstallDir = "$env:LOCALAPPDATA\Programs\freecode"
)

$ErrorActionPreference = "Stop"

$distDir = Join-Path $InstallDir "resources\app\dist"
$backupDir = Join-Path $distDir ".zh-backup"
$zhTarget = Join-Path $distDir "zh-CN.js"
$desktopDir = Join-Path $InstallDir "resources\app\desktop"
$mainBackupDir = Join-Path $desktopDir ".zh-backup"
$mainBackupFile = Join-Path $mainBackupDir "main.cjs"

if (Test-Path $backupDir) {
  Get-ChildItem -Path $backupDir -File | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination (Join-Path $distDir $_.Name) -Force
    Write-Host "[还原] $($_.Name)" -ForegroundColor Green
  }
  Remove-Item -Path $backupDir -Recurse -Force
} else {
  Write-Host "[提示] 未找到 HTML 备份目录，跳过。" -ForegroundColor Yellow
}

if (Test-Path $mainBackupFile) {
  Copy-Item -Path $mainBackupFile -Destination (Join-Path $desktopDir "main.cjs") -Force
  Remove-Item -Path $mainBackupDir -Recurse -Force
  Write-Host "[还原] main.cjs 菜单标签" -ForegroundColor Green
}

if (Test-Path $zhTarget) {
  Remove-Item -Path $zhTarget -Force
  Write-Host "[删除] zh-CN.js" -ForegroundColor Green
}

Write-Host ""
Write-Host "已恢复为原版英文界面，请重启 FreeCode 客户端生效。" -ForegroundColor Cyan
