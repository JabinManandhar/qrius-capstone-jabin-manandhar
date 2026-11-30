import { test, expect, APIRequestContext } from '@playwright/test';
import { Client } from 'pg';
import { client, login, loginFull, createJob, uniqueEmail, PREFIX, PASSWORD } from '../fixtures/helpers';
import { openDb, count, errorCode, deleteUsers } from '../fixtures/db';

let db: Client;
let visitor: APIRequestContext;
let employer: APIRequestContext;
let employerB: APIRequestContext;
const createdEmails: string[] = [];

test.beforeAll(async () => {
  db = await openDb();
  visitor = await client();
  employer = await client(await login('sita@techcorp.com'));
  employerB = await client(await login('ramesh@leapfrog.com'));
});
test.afterAll(async () => {
  await deleteUsers(db, createdEmails);
  await db.end();
  for (const c of [visitor, employer, employerB]) await c.dispose();
});

const registerSeeker = async (): Promise<{ id: number; email: string; api: APIRequestContext }> => {
  const email = uniqueEmail();
  createdEmails.push(email);
  const res = await visitor.post('auth/register', {
    data: { full_name: `${PREFIX}User`, email, password: PASSWORD, role: 'jobseeker' },
  });
  expect(res.status(), 'setup register').toBe(201);
  const { body } = await loginFull(email);
  return { id: body.user.id, email, api: await client(body.token) };
};

test.describe('SC_DB_04 Verify the database enforces integrity through unique constraints and cascading deletes', () => {
  test('TC_DB_06 duplicate emails and duplicate applications are rejected by the database', async () => {
    const user = await registerSeeker();
    const jobId = await createJob(employer);
    try {
      const insertUser = (emailExpr: string) =>
        `INSERT INTO users (full_name, email, password, role) SELECT full_name, ${emailExpr}, password, role FROM users WHERE id = $1`;

      expect.soft(await errorCode(db, insertUser('email'), [user.id]), 'same email').toBe('23505');
      createdEmails.push(user.email.toUpperCase()); // cleanup is case-insensitive, so a row that slips through is removed
      expect.soft(await errorCode(db, insertUser('UPPER(email)'), [user.id]), 'same email in upper case').toBe('23505');

      const apply = await user.api.post('applications', { data: { job_id: jobId, cover_letter: `${PREFIX}cover` } });
      expect(apply.status(), 'setup apply').toBe(201);
      const dupApp = await errorCode(
        db,
        'INSERT INTO applications (job_id, applicant_id, status) SELECT job_id, applicant_id, status FROM applications WHERE job_id = $1 AND applicant_id = $2',
        [jobId, user.id],
      );
      expect.soft(dupApp, 'second application for the same job and user').toBe('23505');
    } finally {
      await employer.delete(`jobs/${jobId}`);
      await user.api.dispose();
    }
  });

  test('TC_DB_07 deleting a job deletes its applications', async () => {
    const user = await registerSeeker();
    const jobId = await createJob(employer);
    try {
      expect((await user.api.post('applications', { data: { job_id: jobId } })).status(), 'setup apply').toBe(201);
      expect(await count(db, 'SELECT COUNT(*) FROM applications WHERE job_id = $1', [jobId]), 'before delete').toBe(1);

      expect((await employer.delete(`jobs/${jobId}`)).status(), 'delete job').toBe(200);
      expect.soft(await count(db, 'SELECT COUNT(*) FROM applications WHERE job_id = $1', [jobId]), 'orphan applications').toBe(0);
    } finally {
      await user.api.dispose();
    }
  });
});

test.describe("SC_DB_05 Verify each role's application data matches the database", () => {
  test('TC_DB_08 role-scoped application lists match the database', async () => {
    const user = await registerSeeker();
    const job1 = await createJob(employer);
    const job2 = await createJob(employer);
    try {
      for (const id of [job1, job2]) {
        expect((await user.api.post('applications', { data: { job_id: id } })).status(), 'setup apply').toBe(201);
      }

      const mine = (await (await user.api.get('applications?limit=100')).json()) as { applications: { applicant_id: number }[] };
      const sqlMine = await count(db, 'SELECT COUNT(*) FROM applications WHERE applicant_id = $1', [user.id]);
      expect.soft(mine.applications.length, 'seeker list size equals database count').toBe(sqlMine);
      expect.soft(mine.applications.every((a) => a.applicant_id === user.id), 'only own rows').toBe(true);

      // Employer B: no other test creates jobs for this account, so the count is stable.
      const bId = (await loginFull('ramesh@leapfrog.com')).body.user.id;
      const theirs = (await (await employerB.get('applications?limit=100')).json()) as { applications: unknown[] };
      const sqlB = await count(
        db,
        'SELECT COUNT(*) FROM applications a JOIN jobs j ON j.id = a.job_id WHERE j.employer_id = $1',
        [bId],
      );
      expect.soft(theirs.applications.length, 'employer list size equals database count').toBe(sqlB);
    } finally {
      await employer.delete(`jobs/${job1}`);
      await employer.delete(`jobs/${job2}`);
      await user.api.dispose();
    }
  });
});