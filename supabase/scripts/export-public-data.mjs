// Export every row of every public table to backups/data-<stamp>/<table>.json
// using the app's own server key from web/.env.local (never printed).
// Usage: node supabase/scripts/export-public-data.mjs <table1,table2,...>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const env = Object.fromEntries(
  readFileSync(join(root, 'web', '.env.local'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')]),
);
const base = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!base || !key) { console.error('Missing Supabase URL or server key in web/.env.local'); process.exit(1); }

const tables = (process.argv[2] || '').split(',').map((t) => t.trim()).filter(Boolean);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = join(root, 'backups', `data-${stamp}`);
mkdirSync(outDir, { recursive: true });

const manifest = { project: new URL(base).host, exportedAt: new Date().toISOString(), tables: {} };
const PAGE = 1000;
for (const table of tables) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const res = await fetch(`${base}/rest/v1/${encodeURIComponent(table)}?select=*`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + PAGE - 1}`, 'Range-Unit': 'items' },
    });
    if (!res.ok && res.status !== 206) {
      manifest.tables[table] = { error: `HTTP ${res.status}` };
      break;
    }
    const batch = await res.json();
    rows.push(...batch);
    if (batch.length < PAGE) break;
  }
  if (!manifest.tables[table]) {
    writeFileSync(join(outDir, `${table}.json`), JSON.stringify(rows, null, 1));
    manifest.tables[table] = { rows: rows.length };
  }
}
writeFileSync(join(outDir, '_manifest.json'), JSON.stringify(manifest, null, 2));
const failed = Object.entries(manifest.tables).filter(([, v]) => v.error);
console.log(`Exported ${tables.length - failed.length}/${tables.length} tables to backups/data-${stamp}`);
for (const [t, v] of Object.entries(manifest.tables)) console.log(`  ${t}: ${v.error ?? v.rows + ' rows'}`);
