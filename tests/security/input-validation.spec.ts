import { test, expect, send, withDb } from '../fixtures/security';
import { count } from '../fixtures/db';
import { jobBody, PASSWORD, PREFIX, uniqueEmail, unwrap } from '../fixtures/helpers';

const register = (email: string, password: string, role: string) => (api: import('@playwright/test').APIRequestContext) =>
  api.post('auth/register', { data: { full_name: `${PREFIX}User`, email, password, role } });

test.describe('SEC-S04 Input validation and privilege escalation', () => {
  for (const role of ['admin', 'superuser']) {
    test(`TC-SEC-07: registration with role "${role}" is rejected`, async ({ createdEmails }) => {
      const email = uniqueEmail();
      createdEmails.push(email);

      const { status } = await send(undefined, register(email, PASSWORD, role));
      expect(status).toBe(400);

      const rows = await withDb((db) =>
        count(db, 'SELECT COUNT(*) FROM users WHERE LOWER(email) = $1', [email.toLowerCase()]),
      );
      expect(rows, 'no user row should be created').toBe(0);
    });
  }

  test('TC-SEC-08: employer cannot create a job owned by another employer', async ({ sessions, trackedJobs }) => {
    const { status, body } = await send(sessions.employerA.token, (api) =>
      api.post('jobs', { data: jobBody({ employer_id: sessions.employerB.id }) }),
    );
    const job = unwrap<{ id?: number; employer_id?: number }>(body, 'job');
    if (job.id) trackedJobs.push(job.id);

    // A7: docs do not define the response. Either reject, or create it owned by the caller.
    if (status === 201) {
      expect(job.employer_id, 'job must belong to the caller, not the spoofed id').toBe(sessions.employerA.id);
    } else {
      expect([400, 403]).toContain(status);
    }
  });
});

test.describe('SEC-S05 Injection handling', () => {
  const SQLI = [
    { label: "OR '1'='1' in email", email: "' OR '1'='1' --", password: 'anything' },
    { label: 'comment-out on admin email', email: "admin@daihireme.com' --", password: 'anything' },
    { label: 'OR 1=1 in email', email: "' OR 1=1 --", password: 'anything' },
    { label: "OR '1'='1 in password", email: 'ram@gmail.com', password: "' OR '1'='1" },
  ];

  for (const c of SQLI) {
    test(`TC-SEC-09: SQL injection (${c.label}) in login is handled safely`, async () => {
      const { status, body } = await send(undefined, (api) =>
        api.post('auth/login', { data: { email: c.email, password: c.password } }),
      );
      expect(status).toBe(401);
      expect(JSON.stringify(body)).not.toContain('token');
    });
  }
});

test.describe('SEC-S06 Password strength', () => {
  test('TC-SEC-11 (control): strong password is accepted', async ({ createdEmails }) => {
    const email = uniqueEmail();
    createdEmails.push(email);
    const { status } = await send(undefined, register(email, PASSWORD, 'jobseeker'));
    expect(status).toBe(201);
  });

  //  common/short passwords must be rejected.
  for (const weak of ['12345', '123456', 'password', 'abcdef']) {
    test(`TC-SEC-10: weak password "${weak}" is rejected`, async ({ createdEmails }) => {
      const email = uniqueEmail();
      createdEmails.push(email);
      const { status } = await send(undefined, register(email, weak, 'jobseeker'));
      expect(status).toBe(400);
    });
  }
});