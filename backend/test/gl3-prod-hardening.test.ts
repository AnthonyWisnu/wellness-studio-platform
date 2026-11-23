import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { INLINE_IMAGE_CSP, setInlineImageSecurityHeaders } from '../src/shared/media-storage';

const repoRoot = join(process.cwd(), '..');

test('REL-02 & OPS-02: compose.prod.yaml menetapkan name, image eksplisit, mem_limit, dan rotasi log db', () => {
  const compose = readFileSync(join(repoRoot, 'deploy', 'compose.prod.yaml'), 'utf8');

  assert.match(compose, /^name:\s*wellness-studio\b/m);
  assert.match(compose, /image:\s*wellness-studio-backend:latest/);
  assert.match(compose, /image:\s*wellness-studio-frontend:latest/);

  // Pastikan setiap layanan (db, backend, frontend) memiliki mem_limit
  const memMatches = compose.match(/^\s{4}mem_limit:/gm) ?? [];
  assert.equal(memMatches.length, 3);

  // Pastikan setiap layanan memiliki konfigurasi logging json-file dengan max-size dan max-file
  const loggingMatches = compose.match(/^\s{4}logging:/gm) ?? [];
  assert.equal(loggingMatches.length, 3);

  // Selaraskan ROLLBACK.md dan RUNBOOK.md (nol referensi wellness-butique-backend/frontend usang)
  const rollback = readFileSync(join(repoRoot, 'deploy', 'ROLLBACK.md'), 'utf8');
  const runbook = readFileSync(join(repoRoot, 'docs', '06_go_live', 'RUNBOOK.md'), 'utf8');
  assert.match(rollback, /wellness-studio-backend:latest/);
  assert.match(rollback, /wellness-studio-frontend:latest/);
  assert.doesNotMatch(rollback, /wellness-butique-(backend|frontend)/);
  assert.match(runbook, /wellness-studio-backend:latest/);
  assert.doesNotMatch(runbook, /wellness-butique-(backend|frontend)/);
});

test('PERF-01, SEC-01, & SEC-02: Nginx mengaktifkan gzip, cache /images/, edge rate-limit, dan memisahkan CSP SPA vs API', () => {
  const hostNginx = readFileSync(join(repoRoot, 'deploy', 'nginx', 'wellness.conf'), 'utf8');
  const feNginx = readFileSync(join(repoRoot, 'frontend', 'nginx.conf'), 'utf8');

  // PERF-01: gzip aktif di kedua konfigurasi dan cache /images/ 7 hari di frontend
  for (const cfg of [hostNginx, feNginx]) {
    assert.match(cfg, /\bgzip on;/);
    assert.match(cfg, /\bgzip_comp_level 5;/);
    assert.match(cfg, /\bgzip_types[\s\S]*application\/javascript/);
    assert.match(cfg, /\bgzip_types[\s\S]*application\/json/);
  }
  assert.match(feNginx, /location \/images\/\s*\{[\s\S]*expires 7d;/);

  // SEC-02: edge rate-limit dan connection-limit aktif dengan status 429
  assert.match(hostNginx, /limit_req_zone \$binary_remote_addr zone=wellness_api:/);
  assert.match(hostNginx, /limit_req_zone \$binary_remote_addr zone=wellness_auth:/);
  assert.match(hostNginx, /limit_req_zone \$binary_remote_addr zone=wellness_webhook:/);
  assert.match(hostNginx, /limit_conn_zone \$binary_remote_addr zone=wellness_conn:/);
  assert.match(hostNginx, /limit_conn wellness_conn \d+;/);
  assert.match(hostNginx, /limit_req_status 429;/);
  assert.match(hostNginx, /limit_conn_status 429;/);

  // SEC-01: CSP SPA hanya berada di dalam blok location /, tidak terduplikasi pada blok /api/
  const cspMatches = hostNginx.match(/add_header Content-Security-Policy\b/g) ?? [];
  assert.equal(cspMatches.length, 1);

  const locationApiIndex = hostNginx.indexOf('location /api/');
  const locationRootIndex = hostNginx.indexOf('location / {', locationApiIndex);
  const cspIndex = hostNginx.indexOf('add_header Content-Security-Policy');
  assert.ok(locationApiIndex > 0 && locationRootIndex > locationApiIndex);
  assert.ok(cspIndex > locationRootIndex, 'CSP SPA harus berada di dalam blok location / agar tidak menimpa/menduplikasi Helmet API');

  // Hindari duplikasi Strict-Transport-Security pada respons proxy /api/
  const hideHstsMatches = hostNginx.match(/proxy_hide_header Strict-Transport-Security;/g) ?? [];
  assert.ok(hideHstsMatches.length >= 3);
});

test('DATA-03: backup-prod.sh mendukung sinkronisasi offsite rclone, validasi biner, checksum, dan heartbeat opsional', () => {
  const backupScript = readFileSync(join(repoRoot, 'deploy', 'scripts', 'backup-prod.sh'), 'utf8');

  assert.match(backupScript, /umask 077/);
  assert.match(backupScript, /OFFSITE_RCLONE_REMOTE=/);
  assert.match(backupScript, /command -v rclone/);
  assert.match(backupScript, /rclone copy "\$\{ARCHIVE_PATH\}"/);
  assert.match(backupScript, /rclone copy "\$\{ARCHIVE_PATH\}\.sha256"/);
  assert.match(backupScript, /OFFSITE_PRUNE/);
  assert.match(backupScript, /HEARTBEAT_URL/);
});

test('SEC-01: setInlineImageSecurityHeaders menyetel header gambar inline aman termasuk CSP img-src self', () => {
  const headers: Record<string, string> = {};
  setInlineImageSecurityHeaders(
    {
      setHeader(name: string, value: string) {
        headers[name] = value;
      },
    },
    'image/webp',
    'private, no-store',
  );

  assert.equal(headers['Content-Type'], 'image/webp');
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Content-Disposition'], 'inline');
  assert.equal(headers['Cache-Control'], 'private, no-store');
  assert.equal(headers['Content-Security-Policy'], INLINE_IMAGE_CSP);
  assert.match(headers['Content-Security-Policy'], /img-src 'self'/);
  assert.match(headers['Content-Security-Policy'], /frame-ancestors 'none'/);
});
