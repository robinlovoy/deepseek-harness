# 对比两个库导出文件（.dsh-local-out.txt vs .dsh-remote-out.txt）
# 输出: 表差异 + CLASS 列差异 + DICT_INCLASS 行数
$ErrorActionPreference = 'Stop'
$local = 'D:\p\deepseek-harness\.dsh-local-out.txt'
$remote = 'D:\p\deepseek-harness\.dsh-remote-out.txt'
foreach ($f in @($local, $remote)) { if (-not (Test-Path $f)) { throw "缺少文件: $f（先运行 .dsh-run-cmp.ps1）" } }
function Get-Tables([string]$path) {
    $in = $false
    $tables = @()
    foreach ($line in Get-Content $path -Encoding UTF8) {
        if ($line -match '^=== TABLE LIST ===') { $in = $true; continue }
        if ($line -match '^=== .* ===' -and $in) { break }
        if ($in -and $line.Trim()) { $tables += $line.Trim() }
    }
    $tables
}
function Get-ClassCols([string]$path) {
    $in = $false
    $cols = @()
    foreach ($line in Get-Content $path -Encoding UTF8) {
        if ($line -match '^=== CLASS COLUMNS ===') { $in = $true; continue }
        if ($line -match '^=== .* ===' -and $in) { break }
        if ($in -and $line.Trim()) { $cols += $line.Trim() }
    }
    $cols
}
function Get-Count([string]$path, [string]$section) {
    $in = $false
    foreach ($line in Get-Content $path -Encoding UTF8) {
        if ($line -match "^=== $section ===") { $in = $true; continue }
        if ($in -and $line -match '\d+') { return $line.Trim() }
    }
    return '?'
}
$lt = Get-Tables $local; $rt = Get-Tables $remote
$lc = Get-ClassCols $local; $rc = Get-ClassCols $remote
'================ 对比结果 ================'
"本地 表数: $($lt.Count)   远程 表数: $($rt.Count)"
"本地 DICT_INCLASS 行数: $(Get-Count $local 'DICT_INCLASS')   远程 DICT_INCLASS 行数: $(Get-Count $remote 'DICT_INCLASS')"
'--- 本地有、远程没有的表（远程缺失 = 需在远程创建？按"不新增表"要求需评估）---'
$lt | Where-Object { $_ -notin $rt } | ForEach-Object { "  [缺失] $_" }
'--- 远程有、本地没有的表（新库新增的表）---'
$rt | Where-Object { $_ -notin $lt } | ForEach-Object { "  [新增] $_" }
'--- CLASS 相关列差异 ---'
'[本地 CLASS 列]'
$lc | ForEach-Object { "  $_" }
'[远程 CLASS 列]'
$rc | ForEach-Object { "  $_" }
'================ 结束 ================'
