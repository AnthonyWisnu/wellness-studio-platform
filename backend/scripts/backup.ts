import { execFileSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { isAbsolute } from 'node:path';

function main() {
  const target = process.env.WELLNESS_BACKUP_FILE;
  if (!target || !isAbsolute(target) || !target.endsWith('.dump')) {
    throw new Error('Target backup absolut .dump wajib diberikan pada WELLNESS_BACKUP_FILE');
  }
  const url = new URL(process.env.DATABASE_URL ?? '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('DATABASE_URL tidak valid');
  }
  const env = {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
  };
  execFileSync('pg_dump', ['--format=custom', '--no-owner', '--file', target], {
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  chmodSync(target, 0o600);
  execFileSync('pg_restore', ['--list', target], {
    env,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  process.stdout.write('Backup arsip berhasil dibuat dan dibaca. Uji restore data secara terpisah.\n');
}

try {
  main();
} catch {
  process.stderr.write(
    'Backup gagal. Periksa akses dan utilitas PostgreSQL tanpa mencetak kredensial.\n',
  );
  process.exitCode = 1;
}
