import { test, expect, APIRequestContext } from '@playwright/test';
import { client, login, loginFull, uniqueEmail, PREFIX, PASSWORD } from '../fixtures/helpers';

let visitor: APIRequestContext;
let seeker: APIRequestContext;

test.beforeAll(async () => {
  visitor = await client();
  seeker = await client(await login('ram@gmail.com'));
});
test.afterAll(async () => {
  await visitor.dispose();
  await seeker.dispose();
});

const newUser = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  full_name: `${PREFIX}User`,
  email: uniqueEmail(),
  password: PASSWORD,
  role: 'jobseeker',
  ...over,
});

test.describe('SC_API_02 Verify a new user can register an account, and invalid or duplicate registrations are rejected', () => {
  test('TC_API_02 register a job seeker with valid data', { tag: '@smoke' }, async () => {
    const data = newUser();
    const res = await visitor.post('auth/register', { data });
    expect(res.status(), 'register').toBe(201);
    // The doc shows no register response body, so prove the account exists by logging in.
    const { status } = await loginFull(data.email as string);
    expect.soft(status, 'login with the new account').toBe(200);
  });

  test('TC_API_03 reject missing fields and a duplicate email', async () => {
    for (const field of ['full_name', 'email', 'password', 'role']) {
      const data = newUser();
      delete data[field];
      const res = await visitor.post('auth/register', { data });
      expect.soft(res.status(), `missing ${field}`).toBe(400);
    }
    const dup = await visitor.post('auth/register', { data: newUser({ email: 'ram@gmail.com' }) });
    expect.soft(dup.status(), 'duplicate email').toBe(409);
  });
});

test.describe('SC_API_03 Verify a registered user can log in, and wrong credentials are rejected', () => {
  test('TC_API_04 login succeeds with valid credentials and fails with a wrong password', { tag: '@smoke' }, async () => {
    const ok = await visitor.post('auth/login', { data: { email: 'ram@gmail.com', password: PASSWORD } });
    expect(ok.status(), 'valid login').toBe(200);
    const body = (await ok.json()) as { message: string; token: string; user: { id: number; full_name: string; role: string } };
    expect.soft(body.message, 'message').toBe('Login successful');
    expect.soft(body.token, 'token').toBeTruthy();
    expect.soft(body.user.id, 'user.id').toBeGreaterThan(0);
    expect.soft(body.user.full_name, 'user.full_name').toBeTruthy();
    expect.soft(body.user.role, 'user.role').toBe('jobseeker');

    const wrong = await visitor.post('auth/login', { data: { email: 'ram@gmail.com', password: 'wrong' } });
    expect.soft(wrong.status(), 'wrong password').toBe(401);
    const empty = await visitor.post('auth/login', { data: {} });
    expect.soft(empty.status(), 'empty body').toBe(400);
  });
});

test.describe('SC_API_04 Verify a logged-in user can view their profile, and missing or invalid tokens are rejected', () => {
  test('TC_API_05 profile with a valid, missing and invalid token', async () => {
    const ok = await seeker.get('auth/me');
    expect(ok.status(), 'valid token').toBe(200);
    expect(JSON.stringify(await ok.json())).toContain('ram@gmail.com');

    expect.soft((await visitor.get('auth/me')).status(), 'no token').toBe(401);
    const bad = await visitor.get('auth/me', { headers: { Authorization: 'Bearer not.a.token' } });
    expect.soft(bad.status(), 'invalid token').toBe(403);
  });
});