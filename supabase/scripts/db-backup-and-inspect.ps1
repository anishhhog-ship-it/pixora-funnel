# Pixora Funnel - live database backup + structure report
# Run this YOURSELF in PowerShell from the project folder:
#   powershell -ExecutionPolicy Bypass -File supabase\scripts\db-backup-and-inspect.ps1
#
# Reads SUPABASE_DB_URL from web\.env.local (never prints it) and writes to backups\:
#   pixora-full-<time>.dump        full backup (public, auth, storage: structure + data)
#   schema-public-<time>.sql       structure only, for review
#   columns-public-<time>.csv      table/column inventory
#   applied-migrations-<time>.txt  migrations Supabase recorded as applied
#   summary-<time>.txt             row counts and backup check
# None of these files contain the database password. Nothing in the database is changed.

# Native tools (psql/pg_dump) print notices on stderr; check exit codes instead of
# letting PowerShell 5.1 treat stderr as fatal (which could abort mid-migration).
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$bin = 'C:\Program Files\PostgreSQL\17\bin'
$envFile = Join-Path $root 'web\.env.local'
$out = Join-Path $root 'backups'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
New-Item -ItemType Directory -Force -Path $out | Out-Null

$line = Get-Content $envFile | Where-Object { $_ -match '^SUPABASE_DB_URL=' } | Select-Object -First 1
if (-not $line) { throw 'SUPABASE_DB_URL is not in web\.env.local. Add it and save the file.' }
$url = $line.Substring('SUPABASE_DB_URL='.Length).Trim().Trim('"').Trim("'")
if ($url -match '\[|\]') { throw 'Remove the [ ] brackets around the password in SUPABASE_DB_URL.' }
if ($url -match '#') { throw 'The password contains #. Write it as %23 in SUPABASE_DB_URL, or reset to a password without symbols.' }
$env:PGSSLMODE = 'require'
$env:PGCONNECT_TIMEOUT = '20'

Write-Host 'Testing connection...'
$version = & "$bin\psql.exe" $url -X -A -t -c "select current_setting('server_version') || ' / ' || pg_size_pretty(pg_database_size(current_database()))"
if ($LASTEXITCODE -ne 0) { throw 'Could not connect. Check the password and that you used the Session pooler URI.' }
Write-Host "Connected. Server version / size: $version"

$dump = Join-Path $out "pixora-full-$stamp.dump"
Write-Host "Taking full backup to $dump ..."
& "$bin\pg_dump.exe" $url --format=custom --no-owner --no-privileges --schema=public --schema=auth --schema=storage --file=$dump
if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed. Nothing was changed.' }

Write-Host 'Checking the backup can be read...'
$entries = (& "$bin\pg_restore.exe" --list $dump | Where-Object { $_ -and -not $_.StartsWith(';') }).Count
if ($LASTEXITCODE -ne 0 -or $entries -lt 10) { throw "Backup looks incomplete ($entries entries)." }

Write-Host 'Writing structure reports...'
& "$bin\pg_dump.exe" $url --schema-only --no-owner --no-privileges --schema=public --file=(Join-Path $out "schema-public-$stamp.sql")
& "$bin\psql.exe" $url -X -A -F ',' -c "select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position" -o (Join-Path $out "columns-public-$stamp.csv")
& "$bin\psql.exe" $url -X -A -t -c "select coalesce(string_agg(version || ' ' || coalesce(name, ''), E'\n' order by version), '(none recorded)') from supabase_migrations.schema_migrations" -o (Join-Path $out "applied-migrations-$stamp.txt") 2>$null
if ($LASTEXITCODE -ne 0) { 'supabase_migrations.schema_migrations not found (migrations were run by hand in the SQL editor)' | Set-Content (Join-Path $out "applied-migrations-$stamp.txt") }

$counts = & "$bin\psql.exe" $url -X -A -t -c "select string_agg(relname || ': ' || n_live_tup, E'\n' order by relname) from pg_stat_user_tables where schemaname = 'public'"
@(
  "Backup file: pixora-full-$stamp.dump",
  "Backup entries: $entries",
  "Server version / size: $version",
  '',
  'Approximate rows per public table:',
  $counts
) | Set-Content (Join-Path $out "summary-$stamp.txt")

Write-Host ''
Write-Host "Done. Backup and reports are in $out (git-ignored)."
Write-Host 'Nothing in the database was changed. Tell Claude: "backup done".'
