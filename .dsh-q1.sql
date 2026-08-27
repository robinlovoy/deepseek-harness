set pagesize 5000
set linesize 200
set feedback off
set echo off
spool D:\p\deepseek-harness\.dsh-users.txt
prompt === USERS (2026 / HHBZ / WQ%) ===
select username from all_users where upper(username) like '%2026%' or upper(username) like '%HHBZ%' or upper(username) like 'WQ%' order by username;
spool off
exit;
