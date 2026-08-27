set pagesize 5000
set linesize 300
set feedback off
set echo off
spool D:\p\deepseek-harness\.dsh-htmlphp.txt
prompt === SCHEMA HTMLPHPHTTPZ2026 ===
prompt === TABLE COUNT ===
select count(*) as TABLE_COUNT from user_tables;
prompt === TABLE LIST ===
select table_name from user_tables order by table_name;
prompt === COLUMNS WITH CLASS ===
select table_name, column_name, data_type from user_tab_columns where column_name like '%CLASS%' order by table_name, column_name;
prompt === DICT_INCLASS ===
select * from DICT_INCLASS order by 1;
spool off
exit;
