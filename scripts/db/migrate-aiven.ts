import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Pool } from 'pg';
import { type Account } from '../../server/AccountStore';
import { CREATE_ACCOUNTS_TABLE, postgresOptions } from '../../server/PostgresPersistence';

interface ExportedAccount extends Account { updatedAt: string }

class MigrationError extends Error {}

function validateBackup(backup: unknown): ExportedAccount[] {
  const data = backup as { version?: unknown; accounts?: ExportedAccount[] } | null;
  if (data?.version !== 1 || !Array.isArray(data.accounts)) throw new MigrationError('Unsupported Aiven backup format.');
  for (const [index, row] of data.accounts.entries()) {
    if (typeof row?.id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(row.id) ||
      typeof row.tokenHash !== 'string' || !/^[a-f0-9]{64}$/.test(row.tokenHash) || row.career?.version !== 1 ||
      typeof row.updatedAt !== 'string' || !Number.isFinite(Date.parse(row.updatedAt))) {
      throw new MigrationError(`Invalid account in backup at row ${index + 1}.`);
    }
  }
  return data.accounts;
}

async function exportAiven(path: string) {
  const { createConnection } = await import('mysql2/promise');
  const { MYSQL_HOST, MYSQL_PORT, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE, MYSQL_SSL_CA } = process.env;
  if (!MYSQL_HOST || !MYSQL_PORT || !MYSQL_USER || !MYSQL_PASSWORD || !MYSQL_DATABASE || !MYSQL_SSL_CA) {
    throw new MigrationError('Set all six MYSQL_* values in .env.migration to export Aiven profiles.');
  }
  const port = Number(MYSQL_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new MigrationError('MYSQL_PORT must be a valid port.');
  const ca = MYSQL_SSL_CA.replace(/\\n/g, '\n');
  if (!ca.includes('-----BEGIN CERTIFICATE-----') || !ca.includes('-----END CERTIFICATE-----')) {
    throw new MigrationError('Paste the Aiven CA certificate text into MYSQL_SSL_CA.');
  }
  const source = await createConnection({
    host: MYSQL_HOST, port, user: MYSQL_USER, password: MYSQL_PASSWORD, database: MYSQL_DATABASE,
    connectTimeout: 15_000, charset: 'utf8mb4', ssl: { ca, rejectUnauthorized: true, verifyIdentity: true },
  });
  try {
    await source.query("SET time_zone = '+00:00'");
    const [rows] = await source.query<import('mysql2/promise').RowDataPacket[]>({ sql: `SELECT id, token_hash, career,
      DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updated_at FROM aci_accounts`, timeout: 60_000 });
    const backup = { version: 1, accounts: rows.map(({ id, token_hash, career, updated_at }) => ({
      id, tokenHash: token_hash, career: typeof career === 'string' ? JSON.parse(career) : career, updatedAt: updated_at,
    })) };
    validateBackup(backup);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(backup), { flag: 'wx', mode: 0o600 });
    console.log(`Exported ${rows.length} profiles from Aiven to ${path}.`);
  } finally { await source.end(); }
}

async function importNeon(path: string) {
  const accounts = validateBackup(JSON.parse(await readFile(path, 'utf8')));
  if (!process.env.DATABASE_URL?.trim()) throw new MigrationError('Set the direct Neon DATABASE_URL in .env.migration.');
  const pool = new Pool(postgresOptions(process.env));
  try {
    const target = await pool.connect();
    try {
      await target.query('BEGIN');
      await target.query("SET LOCAL statement_timeout = '10s'");
      await target.query(CREATE_ACCOUNTS_TABLE);
      await target.query('LOCK TABLE public.aci_accounts IN SHARE ROW EXCLUSIVE MODE');
      const existing = await target.query('SELECT 1 FROM public.aci_accounts LIMIT 1');
      if (existing.rowCount) throw new MigrationError('The destination already has profiles. Use an empty PostgreSQL database.');
      for (let i = 0; i < accounts.length; i += 64) {
        const batch = accounts.slice(i, i + 64);
        await target.query(`INSERT INTO public.aci_accounts (id, token_hash, career, updated_at)
          SELECT id, "tokenHash", career, "updatedAt" FROM jsonb_to_recordset($1::jsonb)
          AS account(id UUID, "tokenHash" TEXT, career JSONB, "updatedAt" TIMESTAMPTZ)`, [JSON.stringify(batch)]);
      }
      const { rows } = await target.query<{ count: string }>('SELECT COUNT(*) FROM public.aci_accounts');
      if (Number(rows[0].count) !== accounts.length) throw new MigrationError('Import row count did not match the Aiven backup.');
      await target.query('COMMIT');
      console.log(`Imported and verified ${accounts.length} profiles in PostgreSQL.`);
    } catch (error) {
      await target.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { target.release(); }
  } finally { await pool.end(); }
}

const [action, path = 'server-data/aiven-accounts.json'] = process.argv.slice(2);
try {
  if (action === 'export') await exportAiven(path);
  else if (action === 'import') await importNeon(path);
  else throw new MigrationError('Use npm run db:migrate-aiven -- export|import [backup-path].');
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  const detail = code && /^[A-Z0-9_]+$/.test(code) ? ` (${code})` : '';
  console.error(error instanceof MigrationError ? error.message : `Database migration failed${detail}. Check .env.migration and the backup path.`);
  process.exitCode = 1;
}
