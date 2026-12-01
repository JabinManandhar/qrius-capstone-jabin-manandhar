import { Pool } from 'pg';

export type UserRow = {
  id: number;
  full_name: string;
  email: string;
  password: string;
  role: 'admin' | 'employer' | 'jobseeker';
  phone: string | null;
  company: string | null;
  bio: string | null;
  is_active: boolean;
};

export type ApplicationRow = {
  id: number;
  job_id: number;
  applicant_id: number;
  cover_letter: string | null;
  status: 'pending' | 'reviewed' | 'shortlisted' | 'rejected' | 'hired';
};

let pool: Pool | undefined;

function getPool(): Pool {
  pool ??= new Pool({
    connectionString:
      process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/dai_hire_me',
  });
  return pool;
}

/** Call once per worker when finished (the worker fixture in fixtures/index.ts does this). */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

export async function getUserByEmail(email: string): Promise<UserRow | null> {
  const result = await getPool().query<UserRow>('SELECT * FROM users WHERE email = $1', [email]);
  return result.rows[0] ?? null;
}

export async function countUsersByEmail(email: string): Promise<number> {
  const result = await getPool().query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM users WHERE email = $1',
    [email],
  );
  return result.rows[0]?.count ?? 0;
}

export async function getApplication(jobId: number, applicantId: number): Promise<ApplicationRow | null> {
  const result = await getPool().query<ApplicationRow>(
    'SELECT * FROM applications WHERE job_id = $1 AND applicant_id = $2',
    [jobId, applicantId],
  );
  return result.rows[0] ?? null;
}

export async function countApplications(jobId: number, applicantId: number): Promise<number> {
  const result = await getPool().query<{ count: number }>(
    'SELECT COUNT(*)::int AS count FROM applications WHERE job_id = $1 AND applicant_id = $2',
    [jobId, applicantId],
  );
  return result.rows[0]?.count ?? 0;
}

/** Cleanup: removes one application (used for seed users such as Ram, who have no test prefix). */
export async function deleteApplication(jobId: number, applicantId: number): Promise<void> {
  await getPool().query('DELETE FROM applications WHERE job_id = $1 AND applicant_id = $2', [
    jobId,
    applicantId,
  ]);
}

/** Cleanup: removes a test job (its applications are removed by ON DELETE CASCADE). */
export async function deleteJobById(jobId: number): Promise<void> {
  await getPool().query('DELETE FROM jobs WHERE id = $1', [jobId]);
}

/** Cleanup: removes a test user (their jobs and applications cascade). */
export async function deleteUserByEmail(email: string): Promise<void> {
  await getPool().query('DELETE FROM users WHERE email = $1', [email]);
}