#Requires -Version 5.1
# 每天创建当天的工作状态 / 工作小结模板（若不存在）
# 用法: powershell -NoProfile -ExecutionPolicy Bypass -File init-daily.ps1 [-Dir <目录>]
param(
    [string]$Dir = (Join-Path $env:USERPROFILE '工作状态')
)
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Path $Dir -Force | Out-Null
$date = Get-Date -Format 'yyyy-MM-dd'
$statusPath = Join-Path $Dir ("工作状态-$date.md")
$summaryPath = Join-Path $Dir ("工作小结-$date.md")
if (-not (Test-Path -LiteralPath $statusPath)) {
@"
# 工作状态 $date

## 进行中
- 

## 待办
- 

## 备注
- 
"@ | Out-File -LiteralPath $statusPath -Encoding utf8
    "已创建: $statusPath"
}
if (-not (Test-Path -LiteralPath $summaryPath)) {
@"
# 工作小结 $date

## 完成事项
- 

## 遇到的问题与解决
- 

## 遗留事项
- 
"@ | Out-File -LiteralPath $summaryPath -Encoding utf8
    "已创建: $summaryPath"
}
