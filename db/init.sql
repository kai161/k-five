-- Run with psql against the postgres maintenance database.
\set ON_ERROR_STOP on
\if :{?db_name}
\else
  \set db_name k_five_local
\endif

SELECT format('CREATE DATABASE %I ENCODING ''UTF8'' TEMPLATE template0', :'db_name')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = :'db_name')
\gexec

\connect -reuse-previous=on :db_name
\ir schema.sql
