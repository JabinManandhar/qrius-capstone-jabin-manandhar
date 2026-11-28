import { test, expect } from '@playwright/test';
import { client, login, loginFull, uniqueEmail, PREFIX, PASSWORD } from '../fixtures/helpers';

test.describe('SC_API_11 Verify an admin can list users and deactivate an account, and non-admins are blocked', () => {
  test('TC_API_16 admin lists users and deactivates a test user, non-admin is blocked', { tag: '@smoke' }, async () => {
    const admin = await client(await login('admin@daihireme.com'));
    const seeker = await client(await login('ram@gmail.com'));
    const visitor = await client();
    try {
      expect((await admin.get('users')).status(), 'admin list').toBe(200);
      expect.soft((await seeker.get('users')).status(), 'job seeker (not admin)').toBe(403);
      expect.soft((await visitor.get('users')).status(), 'no token').toBe(401);

      // Deactivate a user created in this test (never a seed account), then confirm login is refused.
      const email = uniqueEmail();
      const reg = await visitor.post('auth/register', {
        data: { full_name: `${PREFIX}User`, email, password: PASSWORD, role: 'jobseeker' },
      });
      expect(reg.status(), 'setup register').toBe(201);
      const first = await loginFull(email);
      expect(first.status, 'login before deactivation').toBe(200);

      const off = await admin.put(`users/${first.body.user.id}/status`, { data: { is_active: false } });
      expect.soft(off.status(), 'deactivate user').toBe(200);
      expect.soft((await loginFull(email)).status, 'login while deactivated').toBe(403);
    } finally {
      await admin.dispose();
      await seeker.dispose();
      await visitor.dispose();
    }
  });
});