import { test, expect, APIRequestContext } from '@playwright/test';
import { client, login, loginFull, createJob, unwrap, PREFIX } from '../fixtures/helpers';

interface Application {
  id: number;
  applicant_id: number;
  status: string;
}

let employer: APIRequestContext;
let seeker: APIRequestContext;

test.beforeAll(async () => {
  employer = await client(await login('sita@techcorp.com'));
  seeker = await client(await login('ram@gmail.com'));
});
test.afterAll(async () => {
  await employer.dispose();
  await seeker.dispose();
});

const apply = (job_id?: number) =>
  seeker.post('applications', { data: { job_id, cover_letter: `${PREFIX}cover` } });

test.describe('SC_API_09 Verify a job seeker can apply to an open job once, and invalid applications are rejected', () => {
  test('TC_API_13 apply once, reject a duplicate, a closed job and a missing job_id', { tag: '@smoke' }, async () => {
    const openId = await createJob(employer);
    const closedId = await createJob(employer, { status: 'closed' });
    try {
      expect((await apply(openId)).status(), 'first application').toBe(201);
      expect.soft((await apply(openId)).status(), 'duplicate application').toBe(409);
      expect.soft((await apply(closedId)).status(), 'job not open').toBe(404);
      expect.soft((await apply(undefined)).status(), 'missing job_id').toBe(400);
    } finally {
      await employer.delete(`jobs/${openId}`); // its applications are deleted with it (documented)
      await employer.delete(`jobs/${closedId}`);
    }
  });
});

test.describe('SC_API_10 Verify applications are visible to the right roles, and an employer can update their status', () => {
  test('TC_API_14 job seeker sees only own applications', { tag: '@smoke' }, async () => {
    const me = (await loginFull('ram@gmail.com')).body.user;
    const jobId = await createJob(employer);
    try {
      expect((await apply(jobId)).status(), 'setup apply').toBe(201);
      const res = await seeker.get('applications');
      expect(res.status()).toBe(200);
      // The doc does not describe this response body; these keys were observed on the running app.
      const body = (await res.json()) as { applications: Application[]; total: unknown };
      expect.soft(body.applications.length, 'has the new application').toBeGreaterThan(0);
      expect.soft(body.applications.every((a) => a.applicant_id === me.id), 'only own applications').toBe(true);
      // OBS: the jobs and users lists return a numeric total; this one returned null in the manual probe.
      expect.soft(typeof body.total, 'total is a number').toBe('number');
    } finally {
      await employer.delete(`jobs/${jobId}`);
    }
  });

  test('TC_API_15 employer updates application status, invalid value rejected', async () => {
    const jobId = await createJob(employer);
    try {
      const created = await apply(jobId);
      expect(created.status(), 'setup apply').toBe(201);
      const app = unwrap<Application>(await created.json(), 'application');

      const ok = await employer.put(`applications/${app.id}`, { data: { status: 'reviewed' } });
      expect.soft(ok.status(), 'valid status').toBe(200);
      expect.soft(unwrap<Application>(await ok.json(), 'application').status).toBe('reviewed');

      const bad = await employer.put(`applications/${app.id}`, { data: { status: 'approved' } });
      expect.soft(bad.status(), 'invalid status').toBe(400);
    } finally {
      await employer.delete(`jobs/${jobId}`);
    }
  });
});