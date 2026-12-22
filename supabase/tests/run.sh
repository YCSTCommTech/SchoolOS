#!/bin/bash
# Usage: ./run.sh   (needs a local Postgres on /tmp/pg port 5544)
set -e
Q="psql -h /tmp/pg -p 5544 -U postgres -v ON_ERROR_STOP=1 -q -o /dev/null"
$Q -c "drop database if exists sotest" -c "create database sotest" >/dev/null
$Q -d sotest -c "drop role if exists anon; drop role if exists authenticated" >/dev/null 2>&1 || true
$Q -d sotest -f stub.sql >/dev/null 2>&1 || $Q -d sotest -c "create schema if not exists auth; create or replace function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('test.uid', true),'')::uuid \$\$; grant usage on schema auth to authenticated, anon; grant usage on schema public to authenticated, anon; alter default privileges in schema public grant all on tables to authenticated; alter default privileges in schema public grant usage, select on sequences to authenticated;"
$Q -d sotest -f ../schema.sql
$Q -d sotest -f tests.sql; psql -h /tmp/pg -p 5544 -U postgres -d sotest -At -F" | " -c "select case when ok then 'ok  ' else 'FAIL' end, name from results order by n"
