import { Client } from 'pg';

export type Row = Record<string, unknown>;

export async function openDb(): Promise<Client> {
  const db = new Client({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    database: process.env.DB_NAME ?? 'dai_hire_me',
    user: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD,
  });
  await db.connect();
  return db;
}

export async function rows(db: Client, sql: string, params: unknown[] = []): Promise<Row[]> {
  return (await db.query(sql, params)).rows as Row[];
}

export async function count(db: Client, sql: string, params: unknown[] = []): Promise<number> {
  return Number((await rows(db, sql, params))[0].count);
}

// Runs a statement that should fail and returns the Postgres error code (null if it succeeded).
export async function errorCode(db: Client, sql: string, params: unknown[] = []): Promise<string | null> {
  try {
    await db.query(sql, params);
    return null;
  } catch (e) {
    return (e as { code?: string }).code ?? 'unknown';
  }
}

// Removes only the users a test file created (case-insensitive), plus their applications.
export async function deleteUsers(db: Client, emails: string[]): Promise<void> {
  if (emails.length === 0) return;
  const lower = emails.map((e) => e.toLowerCase());
  await db.query(
    'DELETE FROM applications WHERE applicant_id IN (SELECT id FROM users WHERE LOWER(email) = ANY($1))',
    [lower],
  );
  await db.query('DELETE FROM users WHERE LOWER(email) = ANY($1)', [lower]);
}