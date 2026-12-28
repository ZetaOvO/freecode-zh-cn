param(
  [string]$InstallDir = "$env:LOCALAPPDATA\Programs\freecode"
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$patcher = Join-Path $scriptDir "patch-zh.cjs"

if (-not (Test-Path $patcher)) {
  throw "未找到汉化补丁脚本: $patcher"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "未找到 Node.js。请先安装 Node.js 并确保 node 在 PATH 中，然后重新运行本脚本。"
}

& node $patcher --restore $InstallDir
if ($LASTEXITCODE -ne 0) {
  throw "还原失败（退出码 $LASTEXITCODE）。若提示客户端仍在运行，请先完全退出 FreeCode（包括托盘图标和后台进程）后再重试。"
}
