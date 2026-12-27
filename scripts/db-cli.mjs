import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const MIGRATIONS_DIR = path.join(ROOT_DIR, 'db');
const ADVISORY_LOCK_KEY = 73521004;

function loadEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key && value) vars[key] = value;
  }
  return vars;
}

function getDirectConnectionString() {
  const fileVars = loadEnvFile(ENV_PATH);
  const direct = process.env.DATABASE_URL_DIRECT || fileVars.DATABASE_URL_DIRECT || '';
  if (direct) return direct;
  const pooled = process.env.DATABASE_URL || fileVars.DATABASE_URL || '';
  if (!pooled) {
    throw new Error('DATABASE_URL ou DATABASE_URL_DIRECT não configurado em .env');
  }
  const u = new URL(pooled);
  if (u.hostname.includes('-pooler.')) {
    u.hostname = u.hostname.replace('-pooler.', '.');
  }
  return u.toString();
}

function safeHostSummary(connStr) {
  const u = new URL(connStr);
  return `${u.hostname}/${u.pathname.slice(1)}`;
}

function sha256Hex(text) {
  return crypto.createHash('sha256').update(text.replace(/\r\n/g, '\n'), 'utf8').digest('hex');
}

function listMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_.+\.sql$/.test(f))
    .sort();
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

async function runStatus(client) {
  await ensureMigrationsTable(client);
  const appliedRes = await client.query(
    'SELECT filename, checksum, applied_at FROM schema_migrations ORDER BY filename',
  );
  const applied = new Map(appliedRes.rows.map((r) => [r.filename, r]));
  const files = listMigrationFiles();

  console.log(`Migrations (${files.length} files):`);
  let pending = 0;
  for (const file of files) {
    const row = applied.get(file);
    if (row) {
      const content = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const expected = sha256Hex(content);
      const status = row.checksum === expected ? 'APPLIED' : 'CHECKSUM_MISMATCH';
      console.log(`  [${status}] ${file}`);
    } else {
      pending++;
      console.log(`  [PENDING] ${file}`);
    }
  }
  const roleRes = await client.query("SELECT rolname, rolbypassrls FROM pg_roles WHERE rolname = 'rekfy_app'");
  const role = roleRes.rows[0];
  console.log(`Role rekfy_app: ${role ? `OK (bypassrls=${role.rolbypassrls})` : 'MISSING'}`);
  console.log(`Pending: ${pending}`);
}

async function runMigrate(client) {
  await client.query('SELECT pg_advisory_lock($1)', [ADVISORY_LOCK_KEY]);
  try {
    await ensureMigrationsTable(client);
    const appliedRes = await client.query('SELECT filename, checksum FROM schema_migrations');
    const applied = new Map(appliedRes.rows.map((r) => [r.filename, r.checksum]));
    const files = listMigrationFiles();

    let count = 0;
    for (const file of files) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const checksum = sha256Hex(sql);
      const prev = applied.get(file);
      if (prev) {
        if (prev !== checksum) {
          throw new Error(`Checksum divergente na migration já aplicada: ${file}`);
        }
        continue;
      }

      console.log(`Applying ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)',
          [file, checksum],
        );
        await client.query('COMMIT');
        count++;
        console.log(`  Applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      }
    }
    console.log(`Migrations complete. Applied: ${count}`);
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [ADVISORY_LOCK_KEY]).catch(() => {});
  }
}

async function runVerifyRls(client) {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const tokenVideo = 'a'.repeat(43);
  const tokenTrail = 'b'.repeat(43);

  const checks = [];
  const assertCheck = (name, ok, detail) => {
    checks.push({ name, ok, detail });
    console.log(`  [${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` (${detail})` : ''}`);
  };

  await client.query('BEGIN');
  try {
    // Seed test rows as owner inside rollback-only transaction.
    const connA = (
      await client.query(
        `INSERT INTO drive_connections (owner_user_id, google_account_ref, root_folder_id)
         VALUES ($1, 'acct-a', 'root-a') RETURNING id`,
        [userA],
      )
    ).rows[0].id;
    const connB = (
      await client.query(
        `INSERT INTO drive_connections (owner_user_id, google_account_ref, root_folder_id)
         VALUES ($1, 'acct-b', 'root-b') RETURNING id`,
        [userB],
      )
    ).rows[0].id;

    const trailA = (
      await client.query(
        `INSERT INTO trails (owner_user_id, connection_id, folder_id, title)
         VALUES ($1, $2, 'folder-a', 'Trilha A') RETURNING id`,
        [userA, connA],
      )
    ).rows[0].id;
    const trailB = (
      await client.query(
        `INSERT INTO trails (owner_user_id, connection_id, folder_id, title)
         VALUES ($1, $2, 'folder-b', 'Trilha B') RETURNING id`,
        [userB, connB],
      )
    ).rows[0].id;

    const videoAPub = (
      await client.query(
        `INSERT INTO videos (owner_user_id, connection_id, trail_id, provider_file_id, title, publication_state)
         VALUES ($1, $2, $3, 'file-a1', 'Video Publicado', 'published_anyone') RETURNING id`,
        [userA, connA, trailA],
      )
    ).rows[0].id;
    await client.query(
      `INSERT INTO videos (owner_user_id, connection_id, trail_id, provider_file_id, title, publication_state)
       VALUES ($1, $2, $3, 'file-a2', 'Video Privado', 'private')`,
      [userA, connA, trailA],
    );
    await client.query(
      `INSERT INTO videos (owner_user_id, connection_id, trail_id, provider_file_id, title, publication_state)
       VALUES ($1, $2, $3, 'file-b1', 'Video B', 'private')`,
      [userB, connB, trailB],
    );

    await client.query(
      `INSERT INTO video_shares (owner_user_id, video_id, token_digest, access_mode, status)
       VALUES ($1, $2, $3, 'anyone', 'active')`,
      [userA, videoAPub, tokenVideo],
    );
    const trailShareId = (
      await client.query(
        `INSERT INTO trail_shares (owner_user_id, trail_id, token_digest, access_mode, status)
         VALUES ($1, $2, $3, 'anyone', 'active') RETURNING id`,
        [userA, trailA, tokenTrail],
      )
    ).rows[0].id;
    await client.query(
      `INSERT INTO trail_share_videos (trail_share_id, video_id, owner_user_id, position)
       VALUES ($1, $2, $3, 0)`,
      [trailShareId, videoAPub, userA],
    );

    // Switch to restricted runtime role.
    await client.query('SET LOCAL ROLE rekfy_app');

    // 1. Anonymous context sees 0 rows.
    await client.query(`SELECT set_config('app.current_user_id', '', true)`);
    const anonTrails = await client.query('SELECT count(*)::int AS c FROM trails');
    const anonVideos = await client.query('SELECT count(*)::int AS c FROM videos');
    assertCheck(
      'anonymous_sees_zero_rows',
      anonTrails.rows[0].c === 0 && anonVideos.rows[0].c === 0,
      `trails=${anonTrails.rows[0].c}, videos=${anonVideos.rows[0].c}`,
    );

    // 2. Owner A sees only own trails and videos.
    await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [userA]);
    const ownTrails = await client.query('SELECT title FROM trails ORDER BY title');
    const ownVideos = await client.query('SELECT count(*)::int AS c FROM videos');
    assertCheck(
      'owner_sees_only_own_trails_and_videos',
      ownTrails.rows.length === 1 && ownTrails.rows[0].title === 'Trilha A' && ownVideos.rows[0].c === 2,
      `trails=${ownTrails.rows.length}, videos=${ownVideos.rows[0].c}`,
    );

    // 3. Cross-user insert blocked by WITH CHECK.
    let crossInsertBlocked = false;
    await client.query('SAVEPOINT sp_cross_insert');
    try {
      await client.query(
        `INSERT INTO playlists (owner_user_id, title) VALUES ($1, 'Ataque')`,
        [userB],
      );
    } catch (err) {
      crossInsertBlocked = err.code === '42501';
      await client.query('ROLLBACK TO SAVEPOINT sp_cross_insert');
    }
    await client.query('RELEASE SAVEPOINT sp_cross_insert');
    assertCheck('cross_user_insert_blocked', crossInsertBlocked);

    // 4. Cross-user update affects 0 rows.
    const upd = await client.query(
      `UPDATE trails SET title = 'Hacked' WHERE id = $1`,
      [trailB],
    );
    assertCheck('cross_user_update_blocked', upd.rowCount === 0, `rowCount=${upd.rowCount}`);

    // 5. Public video share resolves active only (revoked returns 0).
    await client.query(`SELECT set_config('app.current_user_id', '', true)`);
    const pubActive = await client.query('SELECT * FROM resolve_public_video_share($1)', [tokenVideo]);
    await client.query('RESET ROLE');
    await client.query("UPDATE video_shares SET status = 'revoked', revoked_at = now() WHERE token_digest = $1", [tokenVideo]);
    await client.query('SET LOCAL ROLE rekfy_app');
    const pubRevoked = await client.query('SELECT * FROM resolve_public_video_share($1)', [tokenVideo]);
    assertCheck(
      'public_video_share_resolves_active_only',
      pubActive.rows.length === 1 && pubRevoked.rows.length === 0,
      `active=${pubActive.rows.length}, revoked=${pubRevoked.rows.length}`,
    );

    // 6. Public trail share returns ONLY explicitly published videos.
    const trailPub = await client.query('SELECT video_id, video_title FROM resolve_public_trail_share($1)', [tokenTrail]);
    assertCheck(
      'public_trail_share_returns_only_explicitly_published_videos',
      trailPub.rows.length === 1 && trailPub.rows[0].video_id === videoAPub,
      `rows=${trailPub.rows.length}`,
    );

    // 7. Moving a published video out of a trail immediately removes it from old trail share.
    await client.query('RESET ROLE');
    await client.query('UPDATE videos SET trail_id = NULL WHERE id = $1', [videoAPub]);
    await client.query('SET LOCAL ROLE rekfy_app');
    const afterMove = await client.query('SELECT video_id FROM resolve_public_trail_share($1)', [tokenTrail]);
    assertCheck(
      'moved_video_excluded_from_old_trail_share',
      afterMove.rows.length === 0,
      `rows=${afterMove.rows.length}`,
    );

    // 8. Public share rate limit enforces cap.
    const rl1 = (await client.query('SELECT check_public_share_rate_limit($1, 2, 60) AS ok', ['test-rl-hash'])).rows[0].ok;
    const rl2 = (await client.query('SELECT check_public_share_rate_limit($1, 2, 60) AS ok', ['test-rl-hash'])).rows[0].ok;
    const rl3 = (await client.query('SELECT check_public_share_rate_limit($1, 2, 60) AS ok', ['test-rl-hash'])).rows[0].ok;
    assertCheck(
      'public_share_rate_limit_enforces_cap',
      rl1 === true && rl2 === true && rl3 === false,
      `results=${rl1},${rl2},${rl3}`,
    );

    // 9. Saved playlist items are isolated per user and resolve active state without raw share_token.
    await client.query('RESET ROLE');
    const tokenSaved = 'c'.repeat(43);
    const savedShareId = (
      await client.query(
        `INSERT INTO video_shares (owner_user_id, video_id, token_digest, access_mode, status)
         VALUES ($1, $2, $3, 'anyone', 'active') RETURNING id`,
        [userA, videoAPub, tokenSaved],
      )
    ).rows[0].id;
    const plB = (
      await client.query(
        `INSERT INTO playlists (owner_user_id, title) VALUES ($1, 'Playlist B') RETURNING id`,
        [userB],
      )
    ).rows[0].id;
    const itemB = (
      await client.query(
        `INSERT INTO playlist_items (owner_user_id, playlist_id, target_kind, video_share_id, share_token, resolved_title)
         VALUES ($1, $2, 'video_share', $3, NULL, 'Video Publicado') RETURNING id`,
        [userB, plB, savedShareId],
      )
    ).rows[0].id;

    await client.query('SET LOCAL ROLE rekfy_app');
    await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [userB]);
    const listBActive = await client.query('SELECT id, share_active FROM list_user_playlist_items()');
    const resolveBActive = await client.query('SELECT * FROM resolve_saved_playlist_item($1)', [itemB]);

    await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [userA]);
    const listA = await client.query('SELECT id, share_active FROM list_user_playlist_items()');
    const resolveA = await client.query('SELECT * FROM resolve_saved_playlist_item($1)', [itemB]);

    await client.query('RESET ROLE');
    await client.query("UPDATE video_shares SET status = 'revoked', revoked_at = now() WHERE id = $1", [savedShareId]);

    await client.query('SET LOCAL ROLE rekfy_app');
    await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [userB]);
    const listBRevoked = await client.query('SELECT id, share_active FROM list_user_playlist_items()');
    const resolveBRevoked = await client.query('SELECT * FROM resolve_saved_playlist_item($1)', [itemB]);

    assertCheck(
      'saved_playlist_items_isolated_and_active_check',
      listBActive.rows.length === 1 &&
        listBActive.rows[0].share_active === true &&
        resolveBActive.rows.length === 1 &&
        listA.rows.length === 0 &&
        resolveA.rows.length === 0 &&
        listBRevoked.rows.length === 1 &&
        listBRevoked.rows[0].share_active === false &&
        resolveBRevoked.rows.length === 0,
      `bAct=${listBActive.rows.length}/${listBActive.rows[0]?.share_active}, resBAct=${resolveBActive.rows.length}, a=${listA.rows.length}/${resolveA.rows.length}, bRev=${listBRevoked.rows.length}/${listBRevoked.rows[0]?.share_active}, resBRev=${resolveBRevoked.rows.length}`,
    );
  } finally {
    await client.query('ROLLBACK');
  }

  const passed = checks.filter((c) => c.ok).length;
  console.log(`RLS Verification: ${passed}/${checks.length} PASS (rolled back cleanly)`);
  if (passed !== checks.length) {
    process.exitCode = 1;
  }
}

async function main() {
  const command = process.argv[2] || 'status';
  if (!['status', 'migrate', 'verify-rls'].includes(command)) {
    throw new Error('Uso: node scripts/db-cli.mjs <status|migrate|verify-rls>');
  }
  const connStr = getDirectConnectionString();
  console.log(`Neon target: ${safeHostSummary(connStr)}`);
  const client = new Client({
    connectionString: connStr,
    ssl: true,
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  try {
    if (command === 'status') await runStatus(client);
    else if (command === 'migrate') await runMigrate(client);
    else if (command === 'verify-rls') await runVerifyRls(client);
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('DB CLI error:', err.message);
  process.exit(1);
});
