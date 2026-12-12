// Manual/agent-initiated Pantry backup. See docs/BACKUPS.md for the Drive handoff.
// Never print a database URL, role password, table contents or provider error body.
import { spawnSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ref = 'uyuswprxolsktmiraala';
const destination = '/var/backups/pantry-pg';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 180000, ...options });
  if (result.status !== 0) throw new Error(`${command} failed (status ${result.status}, signal ${result.signal})`);
  return result.stdout.trim();
}

async function dump(file, ca) {
  const certificate = await fetch('https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt', {
    signal: AbortSignal.timeout(30000), redirect: 'error',
  });
  if (!certificate.ok) throw new Error('Could not fetch the Supabase CA');
  const pem = await certificate.text();
  if (new X509Certificate(pem).fingerprint256 !== '80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA') {
    throw new Error('Unexpected Supabase CA');
  }
  writeFileSync(ca, pem);
  const raw = run('/usr/bin/security', ['find-generic-password', '-s', 'Supabase CLI', '-a', 'supabase', '-w']);
  const prefix = 'go-keyring-base64:';
  const token = raw.startsWith(prefix) ? Buffer.from(raw.slice(prefix.length), 'base64').toString() : raw;
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}/cli/login-role`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ read_only: true }),
  });
  if (!response.ok) throw new Error(`Read-only session unavailable (${response.status})`);
  const { role, password } = await response.json();
  if (role !== 'cli_login_supabase_read_only_user' || !password) throw new Error('Unexpected backup role');
  run('pg_dump', ['-w', '-Fc', '--role=supabase_read_only_user', '--no-owner', '--no-acl', '-f', file], {
    env: {
      PATH: process.env.PATH, PGUSER: role + '.' + ref, PGPASSWORD: password,
      PGHOST: 'aws-0-us-west-2.pooler.supabase.com', PGDATABASE: 'postgres', PGPORT: '5432',
      PGSSLMODE: 'verify-full', PGSSLROOTCERT: ca, PGCONNECT_TIMEOUT: '10',
    },
  });
}

async function main() {
  const [mode, folder] = process.argv.slice(2);
  if (mode !== '--preflight' && (mode !== '--production' || !folder)) {
    throw new Error('Expected --preflight or --production and verified Pantry Drive folder ID');
  }
  const ssh = ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=10', 'g5'];
  const asBackup = 'sudo -n runuser -u pantry-backup --';
  // Return just the Pantry destination. Never return rclone tokens or other sections.
  const configured = run('ssh', [...ssh, `${asBackup} test -w ${destination} && sudo -n awk '
    /^\\[/ { pantry = ($0 == "[pantry-drive]") }
    pantry && $1 == "root_folder_id" && $2 == "=" { print $3 }
  ' /etc/pantry-backup/rclone.conf`]);
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(configured)) throw new Error('Missing or ambiguous Pantry Drive folder ID');
  if (mode === '--preflight') {
    console.log(JSON.stringify({ folder: configured }));
    return;
  }
  if (folder !== configured) throw new Error('Verified folder does not match G5');
  process.umask(0o077);
  const dir = mkdtempSync(join(tmpdir(), 'pantry-archive-'));
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const name = 'pantry-supabase-' + stamp + '.dump';
  const file = join(dir, name);
  const ca = join(dir, 'ca.crt');
  try {
    await dump(file, ca);
    const catalog = run('pg_restore', ['--list', file]);
    if (!['auth users', 'public households', 'public recipes', 'public household_members'].every(
      table => catalog.includes(' TABLE DATA ' + table + ' '))) throw new Error('Required table data missing');
    run('pg_restore', ['--file=/dev/null', file]);
    const input = readFileSync(file);
    const hash = createHash('sha256').update(input).digest('hex');
    // Publish with a hard link only after the transfer has been verified.
    run('ssh', [...ssh, `${asBackup} bash -euc '
      umask 077
      cd ${destination}
      part=$(mktemp .pantry.XXXXXX)
      trap "rm -f -- $part" EXIT
      cat > "$part"
      echo "${hash}  $part" | sha256sum --check --status
      pg_restore --list "$part" > /dev/null
      ln "$part" ${name}
    '`], { input });
    rmSync(ca);
    console.log(JSON.stringify({ file, folder, name, bytes: input.length, sha256: hash, driveVerified: false }));
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}
await main();
