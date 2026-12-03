import { Pool, type PoolConfig } from 'pg';
import type { Account, AccountPersistence } from './AccountStore';

export const CREATE_ACCOUNTS_TABLE = `CREATE TABLE IF NOT EXISTS public.aci_accounts (
  token_hash TEXT COLLATE "C" PRIMARY KEY CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  id UUID NOT NULL UNIQUE,
  career JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

export function postgresOptions(env: NodeJS.ProcessEnv): PoolConfig {
  const value = env.DATABASE_URL?.trim();
  if (!value) throw new Error('Set DATABASE_URL for PostgreSQL profile storage');
  let url: URL;
  try { url = new URL(value); } catch { throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username || !url.password || url.pathname.length < 2) {
    throw new Error('DATABASE_URL must include a PostgreSQL host, user, password and database');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const sslMode = url.searchParams.get('sslmode');
  if (sslMode === 'disable' && !local) throw new Error('DATABASE_URL may disable TLS only for local PostgreSQL');
  const useTls = sslMode !== 'disable';
  const enableChannelBinding = useTls && url.searchParams.get('channel_binding') !== 'disable';
  // URL-level SSL parameters override pg's explicit TLS options. Use verified TLS
  // for remote databases and pass only the connection address and credentials.
  url.search = '';
  url.hash = '';
  return {
    connectionString: url.toString(),
    ssl: useTls ? { rejectUnauthorized: true } : false,
    enableChannelBinding,
    max: 2,
    idleTimeoutMillis: 60_000,
    connectionTimeoutMillis: 15_000,
    query_timeout: 15_000,
  };
}

export function postgresPersistence(env: NodeJS.ProcessEnv = process.env): AccountPersistence {
  const pool = new Pool(postgresOptions(env));
  pool.on('error', () => console.error('An idle PostgreSQL profile connection closed. The pool will reconnect on demand.'));
  return {
    async load() {
      await pool.query(CREATE_ACCOUNTS_TABLE);
      const { rows } = await pool.query<{ id: string; token_hash: string; career: Account['career'] }>(
        'SELECT id, token_hash, career FROM public.aci_accounts');
      return rows.map(({ id, token_hash, career }) => ({ id, tokenHash: token_hash, career }));
    },
    async save(accounts) {
      // Absolute snapshots make retries safe if an earlier batch already committed.
      for (let i = 0; i < accounts.length; i += 64) {
        const batch = accounts.slice(i, i + 64).map(({ id, tokenHash, career }) => ({ id, token_hash: tokenHash, career }));
        await pool.query(`INSERT INTO public.aci_accounts (id, token_hash, career)
          SELECT id, token_hash, career FROM jsonb_to_recordset($1::jsonb) AS account(id UUID, token_hash TEXT, career JSONB)
          ON CONFLICT (token_hash) DO UPDATE SET career = EXCLUDED.career, updated_at = CURRENT_TIMESTAMP`, [JSON.stringify(batch)]);
      }
    },
    async close() { await pool.end(); },
  };
}
