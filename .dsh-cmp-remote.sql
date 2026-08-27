set pagesize 5000
set linesize 300
set feedback off
set echo off
spool D:\p\deepseek-harness\.dsh-remote-out.txt
prompt === REMOTE SCHEMA DUMP ===
select user as CUR_USER from dual;
prompt === TABLE COUNT ===
select count(*) as TABLE_COUNT from user_tables;
prompt === TABLE LIST ===
select table_name from user_tables order by table_name;
prompt === CLASS COLUMNS ===
select table_name, column_name, data_type from user_tab_columns where column_name like '%CLASS%' order by table_name, column_name;
prompt === DICT_INCLASS ===
select count(*) as DICT_INCLASS_ROWS from DICT_INCLASS;
spool off
exit;
