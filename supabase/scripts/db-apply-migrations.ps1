# Pixora Funnel - apply the five pending migrations to the live database
# Run this YOURSELF in PowerShell from the project folder, only AFTER
# db-backup-and-inspect.ps1 succeeded and Claude reviewed the reports:
#   powershell -ExecutionPolicy Bypass -File supabase\scripts\db-apply-migrations.ps1
#
# Each migration file wraps its changes in BEGIN/COMMIT, and psql stops at the
# first error (ON_ERROR_STOP), so a failing migration is rolled back completely
# and later ones are not run. Output goes to backups\apply-<time>.log.

# Native tools (psql/pg_dump) print notices on stderr; check exit codes instead of
# letting PowerShell 5.1 treat stderr as fatal (which could abort mid-migration).
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$bin = 'C:\Program Files\PostgreSQL\17\bin'
$envFile = Join-Path $root 'web\.env.local'
$migrations = Join-Path $root 'supabase\migrations'
$out = Join-Path $root 'backups'
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$log = Join-Path $out "apply-$stamp.log"
New-Item -ItemType Directory -Force -Path $out | Out-Null

$files = @(
  '20261130000000_security_hardening_phase2a.sql',
  '20261130010000_cashfree_payments.sql',
  '20261201000000_partner_program_core.sql',
  '20261201010000_partner_attribution.sql',
  '20261201020000_partner_ledgers.sql'
)

if (-not (Get-ChildItem $out -Filter 'pixora-full-*.dump' -ErrorAction SilentlyContinue)) {
  throw 'No backup found in backups\. Run db-backup-and-inspect.ps1 first.'
}

$line = Get-Content $envFile | Where-Object { $_ -match '^SUPABASE_DB_URL=' } | Select-Object -First 1
if (-not $line) { throw 'SUPABASE_DB_URL is not in web\.env.local.' }
$url = $line.Substring('SUPABASE_DB_URL='.Length).Trim().Trim('"').Trim("'")
$env:PGSSLMODE = 'require'
$env:PGCONNECT_TIMEOUT = '20'

Write-Host 'This will change the LIVE database with these migrations, in order:'
$files | ForEach-Object { Write-Host "  $_" }
$answer = Read-Host 'Type APPLY to continue'
if ($answer -ne 'APPLY') { Write-Host 'Cancelled. Nothing was changed.'; exit 1 }

foreach ($f in $files) {
  $path = Join-Path $migrations $f
  if (-not (Test-Path $path)) { throw "Missing migration file: $f" }
  Write-Host "Applying $f ..."
  "===== $f =====" | Add-Content $log
  & "$bin\psql.exe" $url -X -v ON_ERROR_STOP=1 -f $path *>> $log
  if ($LASTEXITCODE -ne 0) {
    Write-Host "FAILED on $f. It was rolled back; later migrations were not run." -ForegroundColor Red
    Write-Host "Details are in $log. Tell Claude: `"apply failed`"."
    exit 1
  }
  $version = $f.Split('_')[0]
  $name = [IO.Path]::GetFileNameWithoutExtension($f).Substring($version.Length + 1)
  & "$bin\psql.exe" $url -X -q -c "do `$`$ begin if to_regclass('supabase_migrations.schema_migrations') is not null then insert into supabase_migrations.schema_migrations(version, name) values ('$version', '$name') on conflict (version) do nothing; end if; end `$`$;" *>> $log
  Write-Host "  done" -ForegroundColor Green
}

Write-Host ''
Write-Host "All five migrations applied. Log: $log"
Write-Host 'Tell Claude: "migrations applied".'
