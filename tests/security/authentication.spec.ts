import { APIRequestContext, APIResponse } from '@playwright/test';
import { test, expect, send, withRole, corruptSignature, expiredToken, validToken } from '../fixtures/security';
import { jobBody } from '../fixtures/helpers';

type Call = (api: APIRequestContext) => Promise<APIResponse>;

const PROTECTED: ReadonlyArray<{ name: string; call: Call }> = [
  { name: 'GET /auth/me', call: (api) => api.get('auth/me') },
  { name: 'GET /users', call: (api) => api.get('users') },
  { name: 'GET /applications', call: (api) => api.get('applications') },
  { name: 'POST /jobs', call: (api) => api.post('jobs', { data: jobBody() }) },
];

test.describe('SEC-S01 Authentication and token validation', () => {
  for (const ep of PROTECTED) {
    test(`TC-SEC-01: ${ep.name} rejects a request with no token`, async () => {
      const { status } = await send(undefined, ep.call);
      expect(status).toBe(401);
    });
  }

  const TAMPERED = [
    { label: 'role claim changed to admin', forge: (t: string) => withRole(t, 'admin') },
    { label: 'signature corrupted', forge: corruptSignature },
  ];

  for (const c of TAMPERED) {
    test(`TC-SEC-02: tampered token (${c.label}) is rejected`, async ({ sessions }) => {
      const forged = c.forge(sessions.jobseeker.token);
      const { status, body } = await send(forged, (api) => api.get('users'));
      expect(status).toBe(403);
      expect(JSON.stringify(body)).not.toContain('"users"');
    });
  }

  test('TC-SEC-03: expired token is rejected', async ({ sessions }) => {
    // same signer with a future expiry must be accepted.
    const control = await send(validToken(sessions.employerA), (api) => api.get('auth/me'));
    expect(control.status, 'JWT_SECRET in .env must match the running server').toBe(200);

    const expired = await send(expiredToken(sessions.employerA), (api) => api.get('auth/me'));
    expect([401, 403]).toContain(expired.status);
  });
});