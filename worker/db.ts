import { Client } from 'pg';

export interface DbEnv {
  readonly HYPERDRIVE?: Hyperdrive;
  readonly __dbRunner?: <T>(
    userId: string | null,
    fn: (client: QueryableClient) => Promise<T>,
  ) => Promise<T>;
}

export interface QueryableClient {
  query<R extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    params?: readonly unknown[],
  ): Promise<{ rows: R[]; rowCount?: number | null }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function hasDatabase(env: DbEnv): boolean {
  return Boolean(env.HYPERDRIVE?.connectionString || typeof env.__dbRunner === 'function');
}

export async function withUserTransaction<T>(
  env: DbEnv,
  userId: string,
  fn: (client: QueryableClient) => Promise<T>,
): Promise<T> {
  if (!isUuid(userId)) {
    throw new Error('invalid_user_id');
  }
  if (typeof env.__dbRunner === 'function') {
    return env.__dbRunner(userId, fn);
  }
  const connectionString = env.HYPERDRIVE?.connectionString;
  if (!connectionString) {
    throw new Error('db_not_configured');
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE rekfy_app');
    await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [userId]);
    const result = await fn(client as unknown as QueryableClient);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

export async function withPublicShareRead<T>(
  env: DbEnv,
  fn: (client: QueryableClient) => Promise<T>,
): Promise<T> {
  if (typeof env.__dbRunner === 'function') {
    return env.__dbRunner(null, fn);
  }
  const connectionString = env.HYPERDRIVE?.connectionString;
  if (!connectionString) {
    throw new Error('db_not_configured');
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE rekfy_app');
    const result = await fn(client as unknown as QueryableClient);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    await client.end().catch(() => {});
  }
}

export async function checkDbHealth(env: DbEnv): Promise<{
  db: 'connected' | 'unconfigured' | 'error';
  rekfyAppRole: boolean;
}> {
  if (!hasDatabase(env)) {
    return { db: 'unconfigured', rekfyAppRole: false };
  }
  try {
    const result = await withPublicShareRead(env, async (client) => {
      const res = await client.query<{ ok: number; role_name: string }>(
        'SELECT 1 AS ok, current_user::text AS role_name',
      );
      const row = res.rows[0];
      return { ok: row?.ok === 1, role: row?.role_name ?? '' };
    });
    return {
      db: result.ok ? 'connected' : 'error',
      rekfyAppRole: result.role === 'rekfy_app',
    };
  } catch {
    return { db: 'error', rekfyAppRole: false };
  }
}
