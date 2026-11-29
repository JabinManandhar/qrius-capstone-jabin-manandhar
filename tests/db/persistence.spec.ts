import { test, expect, APIRequestContext } from '@playwright/test';
import { Client } from 'pg';
import { client, login, loginFull, createJob, jobBody, uniqueEmail, unwrap, PREFIX, PASSWORD } from '../fixtures/helpers';
import { openDb, rows, deleteUsers } from '../fixtures/db';

let db: Client;
let visitor: APIRequestContext;
let employer: APIRequestContext;
let seeker: APIRequestContext;
let admin: APIRequestContext;
const createdEmails: string[] = [];

test.beforeAll(async () => {
  db = await openDb();
  visitor = await client();
  employer = await client(await login('sita@techcorp.com'));
  seeker = await client(await login('ram@gmail.com'));
  admin = await client(await login('admin@daihireme.com'));
});
test.afterAll(async () => {
  await deleteUsers(db, createdEmails);
  await db.end();
  for (const c of [visitor, employer, seeker, admin]) await c.dispose();
});

const register = async (name: string): Promise<string> => {
  const email = uniqueEmail();
  createdEmails.push(email);
  const res = await visitor.post('auth/register', {
    data: { full_name: name, email, password: PASSWORD, role: 'jobseeker' },
  });
  expect(res.status(), 'setup register').toBe(201);
  return email;
};

test.describe('SC_DB_01 Verify data created through the API is stored correctly in the database', () => {
  test('TC_DB_01 registered user is stored correctly', { tag: '@smoke' }, async () => {
    const name = `${PREFIX}DbUser`;
    const email = await register(name);
    const r = await rows(db, 'SELECT full_name, role, is_active FROM users WHERE email = $1', [email]);
    expect(r, 'one row for the new user').toHaveLength(1);
    expect.soft(r[0].full_name, 'full_name').toBe(name);
    expect.soft(r[0].role, 'role').toBe('jobseeker');
    expect.soft(r[0].is_active, 'is_active').toBe(true);
  });

  test('TC_DB_02 created job is stored with the creator as owner', async () => {
    const title = `${PREFIX}db_job_${Date.now()}`;
    const id = await createJob(employer, { title });
    const employerId = (await loginFull('sita@techcorp.com')).body.user.id;
    try {
      const r = await rows(
        db,
        'SELECT title, job_type, category, salary_min, salary_max, status, employer_id FROM jobs WHERE id = $1',
        [id],
      );
      expect(r, 'one row for the new job').toHaveLength(1);
      expect.soft(r[0].title, 'title').toBe(title);
      expect.soft(r[0].job_type, 'job_type').toBe('full-time');
      expect.soft(r[0].category, 'category').toBe('Quality Assurance');
      expect.soft(Number(r[0].salary_min), 'salary_min').toBe(50000);
      expect.soft(Number(r[0].salary_max), 'salary_max').toBe(90000);
      expect.soft(r[0].status, 'status').toBe('open');
      expect.soft(Number(r[0].employer_id), 'employer_id is the creator').toBe(employerId);
    } finally {
      await employer.delete(`jobs/${id}`);
    }
  });

  test('TC_DB_03 application is stored as pending', async () => {
    const jobId = await createJob(employer);
    const seekerId = (await loginFull('ram@gmail.com')).body.user.id;
    try {
      const res = await seeker.post('applications', { data: { job_id: jobId, cover_letter: `${PREFIX}cover` } });
      expect(res.status(), 'apply').toBe(201);
      const r = await rows(db, 'SELECT applicant_id, status FROM applications WHERE job_id = $1', [jobId]);
      expect(r, 'one application row').toHaveLength(1);
      expect.soft(r[0].status, 'status').toBe('pending');
      expect.soft(Number(r[0].applicant_id), 'applicant_id').toBe(seekerId);
    } finally {
      await employer.delete(`jobs/${jobId}`);
    }
  });
});

test.describe('SC_DB_02 Verify passwords are stored securely', () => {
  test('TC_DB_04 password is stored as a salted bcrypt hash', async () => {
    const a = await register(`${PREFIX}HashA`);
    const b = await register(`${PREFIX}HashB`);
    const r = await rows(db, 'SELECT password FROM users WHERE email = ANY($1)', [[a, b]]);
    expect(r, 'both users found').toHaveLength(2);
    const hashes = r.map((x) => String(x.password));
    for (const h of hashes) {
      expect.soft(h, 'is a bcrypt hash').toMatch(/^\$2[aby]\$/);
      expect.soft(h, 'is not the plain text').not.toBe(PASSWORD);
    }
    expect.soft(hashes[0], 'same password gives different hashes (salted)').not.toBe(hashes[1]);
  });
});

test.describe('SC_DB_03 Verify updates made through the API are persisted', () => {
  test('TC_DB_05 job, application status and user status updates are persisted', async () => {
    const jobId = await createJob(employer);
    const email = await register(`${PREFIX}UpdUser`);
    try {
      const newTitle = `${PREFIX}db_edited_${Date.now()}`;
      expect((await employer.put(`jobs/${jobId}`, { data: jobBody({ title: newTitle }) })).status(), 'job update').toBe(200);
      const j = await rows(db, 'SELECT title FROM jobs WHERE id = $1', [jobId]);
      expect.soft(j[0]?.title, 'job title stored').toBe(newTitle);

      const apply = await seeker.post('applications', { data: { job_id: jobId, cover_letter: `${PREFIX}cover` } });
      expect(apply.status(), 'setup apply').toBe(201);
      const app = unwrap<{ id: number }>(await apply.json(), 'application');
      expect((await employer.put(`applications/${app.id}`, { data: { status: 'reviewed' } })).status(), 'status update').toBe(200);
      const a = await rows(db, 'SELECT status FROM applications WHERE id = $1', [app.id]);
      expect.soft(a[0]?.status, 'application status stored').toBe('reviewed');

      // A user created in this test, never a seed user.
      const userId = (await loginFull(email)).body.user.id;
      expect((await admin.put(`users/${userId}/status`, { data: { is_active: false } })).status(), 'deactivate').toBe(200);
      const u = await rows(db, 'SELECT is_active FROM users WHERE id = $1', [userId]);
      expect.soft(u[0]?.is_active, 'is_active stored').toBe(false);
    } finally {
      await employer.delete(`jobs/${jobId}`);
    }
  });
});