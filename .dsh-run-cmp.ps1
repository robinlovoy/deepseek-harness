# 一键导出所有相关库结构（本地 WQZY2026 / WQCB2026 + 远程 HRP_HC_HHBZ_2024/2026）
# 用法: powershell -NoProfile -ExecutionPolicy Bypass -File .dsh-run-cmp.ps1
# 结果 spool 到工作区（我可直接读取分析）:
#   .dsh-local-out.txt   = 本地 WQZY2026
#   .dsh-wqcb-out.txt    = 本地 WQCB2026
#   .dsh-remote-out.txt  = 远程 HRP_HC_HHBZ_2024（若连接失败自动尝试 2026）
$ErrorActionPreference = 'Continue'
$env:ORACLE_HOME = 'D:\app\john\product\11.2.0\dbhome_1'
$env:PATH = "$env:ORACLE_HOME\bin;$env:PATH"
$W = 'D:\p\deepseek-harness'

'=== 1. 本地 WQZY2026@orcl ==='
& sqlplus -S -L 'WQZY2026/1234@orcl' ('@' + "$W\.dsh-cmp-local.sql")

'=== 2. 本地 WQCB2026@orcl ==='
& sqlplus -S -L 'WQCB2026/1234@orcl' ('@' + "$W\.dsh-cmp-wqcb.sql")

'=== 3. 远程 HRP_HC_HHBZ_2024@192.168.31.10:1521/orcl ==='
Remove-Item "$W\.dsh-remote-out.txt" -Force -ErrorAction SilentlyContinue
& sqlplus -S -L 'HRP_HC_HHBZ_2024/1234@//192.168.31.10:1521/orcl' ('@' + "$W\.dsh-cmp-remote.sql")
if (-not (Test-Path "$W\.dsh-remote-out.txt")) {
    '--- 2024 未成功，尝试 HRP_HC_HHBZ_2026 ---'
    & sqlplus -S -L 'HRP_HC_HHBZ_2026/1234@//192.168.31.10:1521/orcl' ('@' + "$W\.dsh-cmp-remote.sql")
}

'=== 完成，spool 文件状态 ==='
foreach ($f in @("$W\.dsh-local-out.txt", "$W\.dsh-wqcb-out.txt", "$W\.dsh-remote-out.txt")) {
    if (Test-Path $f) { "存在: $f ($((Get-Item $f).Length) 字节)" } else { "缺失: $f" }
}
