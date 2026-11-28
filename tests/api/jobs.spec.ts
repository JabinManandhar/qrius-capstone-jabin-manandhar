import { test, expect, APIRequestContext } from '@playwright/test';
import { client, login, createJob, jobBody, PREFIX } from '../fixtures/helpers';

interface Job {
  id: number;
  status: string;
  category: string;
  location: string;
  job_type: string;
  salary_min: number | null;
  salary_max: number | null;
}
interface JobList {
  jobs: Job[];
  total: number;
  page: number;
  limit: number;
}

let visitor: APIRequestContext;
let employer: APIRequestContext;
let seeker: APIRequestContext;

test.beforeAll(async () => {
  visitor = await client();
  employer = await client(await login('sita@techcorp.com'));
  seeker = await client(await login('ram@gmail.com'));
});
test.afterAll(async () => {
  await visitor.dispose();
  await employer.dispose();
  await seeker.dispose();
});

const getList = async (qs: string): Promise<JobList> =>
  (await (await visitor.get(`jobs${qs}`)).json()) as JobList;
const isSorted = (v: number[], dir: 'asc' | 'desc'): boolean =>
  v.every((x, i) => i === 0 || (dir === 'asc' ? v[i - 1] <= x : v[i - 1] >= x));
// The doc doesn't say which salary column the sort uses, so accept either one.
const sortedBySalary = (jobs: Job[], dir: 'asc' | 'desc'): boolean =>
  isSorted(jobs.map((j) => j.salary_min ?? 0), dir) || isSorted(jobs.map((j) => j.salary_max ?? 0), dir);

test.describe('SC_API_05 Verify a visitor can browse jobs using filters, sorting and pagination', () => {
  test('TC_API_06 default list returns open jobs, and filters match', { tag: '@smoke' }, async () => {
    const def = await getList('');
    expect.soft(def.page, 'default page is 1').toBe(1);
    expect.soft(def.limit, 'default limit is 10').toBe(10);
    expect.soft(def.jobs.length).toBeGreaterThan(0);
    expect.soft(def.jobs.every((j) => j.status === 'open'), 'status defaults to open').toBe(true);

    const f = await getList('?category=Quality%20Assurance&location=Kathmandu');
    expect.soft(f.jobs.length).toBeGreaterThan(0);
    expect.soft(
      f.jobs.every((j) => j.category === 'Quality Assurance' && j.location.toLowerCase().includes('kathmandu')),
      'category and location (partial match)',
    ).toBe(true);

    const t = await getList('?job_type=internship');
    expect.soft(t.jobs.length).toBeGreaterThan(0);
    expect.soft(t.jobs.every((j) => j.job_type === 'internship'), 'job_type').toBe(true);
  });

  test('TC_API_07 sort jobs by salary', async () => {
    const hi = await getList('?sort=salary_high&limit=50');
    expect.soft(sortedBySalary(hi.jobs, 'desc'), 'salary_high is descending').toBe(true);
    const lo = await getList('?sort=salary_low&limit=50');
    expect.soft(sortedBySalary(lo.jobs, 'asc'), 'salary_low is ascending').toBe(true);
  });

  // NOTE (@serial): this test goes through every page of the job list, so it may fail at random if another
  // test creates or deletes a job while it runs. Therefore, we need to exclude it from the normal parallel run
  // (npm run test:api) and must be run on its own AFTER that run finishes:
  //  We can use the command-> npm run test:api:serial
test('TC_API_08 [BUG-001] pagination is consistent and invalid paging does not crash', { tag: '@serial' }, async () => {    const seen: number[] = [];
    let total = -1;
    for (let page = 1; page <= 30; page++) {
      const body = await getList(`?limit=5&page=${page}`);
      if (page === 1) total = body.total;
      if (body.jobs.length === 0) break;
      seen.push(...body.jobs.map((j) => j.id));
    }
    expect.soft(new Set(seen).size, 'no job appears on two pages').toBe(seen.length);
    expect.soft(seen.length, 'rows across pages equal total').toBe(total);

    for (const qs of ['page=0', 'limit=-1', 'page=abc', 'limit=abc']) {
      const res = await visitor.get(`jobs?${qs}`);
      expect.soft(res.status(), `?${qs} must not be a 500`).toBeLessThan(500);
    }
  });
});

test.describe('SC_API_06 Verify a visitor can view a single job, and unknown jobs are handled safely', () => {
test('TC_API_09 [BUG-002] view one job, unknown id and non-numeric id', async () => {    const id = await createJob(employer);
    try {
      const ok = await visitor.get(`jobs/${id}`);
      expect(ok.status(), 'existing job').toBe(200);
      expect(JSON.stringify(await ok.json())).toContain(`"id":${id}`);

      expect.soft((await visitor.get('jobs/999999')).status(), 'unknown id').toBe(404);
      // The API documentation lists only 200 and 404 for this endpoint, so a non-numeric id must return 404
      expect.soft((await visitor.get('jobs/abc')).status(), 'non-numeric id').toBe(404);
    } finally {
      await employer.delete(`jobs/${id}`);
    }
  });
});

test.describe('SC_API_07 Verify an employer can create a job, and invalid or unauthorized creation is rejected', () => {
  test('TC_API_10 employer creates a job and reads it back', { tag: '@smoke' }, async () => {
    const title = `${PREFIX}created_${Date.now()}`;
    const id = await createJob(employer, { title });
    try {
      const res = await visitor.get(`jobs/${id}`);
      expect(res.status()).toBe(200);
      expect(JSON.stringify(await res.json())).toContain(title);
    } finally {
      await employer.delete(`jobs/${id}`);
    }
  });

  test('TC_API_11 creation rejected for wrong role, no token and missing field', async () => {
    expect.soft((await seeker.post('jobs', { data: jobBody() })).status(), 'job seeker (wrong role)').toBe(403);
    expect.soft((await visitor.post('jobs', { data: jobBody() })).status(), 'no token').toBe(401);
    const noTitle = jobBody();
    delete noTitle.title;
    expect.soft((await employer.post('jobs', { data: noTitle })).status(), 'missing title').toBe(400);
  });
});

test.describe('SC_API_08 Verify a job owner can update and delete their job', () => {
  test('TC_API_12 owner updates then deletes own job', async () => {
    const id = await createJob(employer);
    const newTitle = `${PREFIX}edited_${Date.now()}`;

    const noToken = await visitor.put(`jobs/${id}`, { data: jobBody({ title: newTitle }) });
    expect.soft(noToken.status(), 'update without token').toBe(401);

    const put = await employer.put(`jobs/${id}`, { data: jobBody({ title: newTitle }) });
    expect.soft(put.status(), 'owner update').toBe(200);
    expect.soft(JSON.stringify(await (await visitor.get(`jobs/${id}`)).json()), 'change persisted').toContain(newTitle);

    expect.soft((await employer.delete(`jobs/${id}`)).status(), 'owner delete').toBe(200);
    expect.soft((await visitor.get(`jobs/${id}`)).status(), 'get after delete').toBe(404);
    expect.soft((await employer.delete(`jobs/${id}`)).status(), 'delete again').toBe(404);
  });
});