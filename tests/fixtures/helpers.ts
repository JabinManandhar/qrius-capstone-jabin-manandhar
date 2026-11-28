import { request, expect, APIRequestContext } from '@playwright/test';

export const PREFIX = process.env.TEST_PREFIX ?? 'test_jabin_';
export const PASSWORD = process.env.TEST_PASSWORD ?? 'Test@123';
const API = (process.env.API_URL ?? 'http://localhost:3000/api').replace(/\/?$/, '/');

export interface LoginBody {
  message: string;
  token: string;
  user: { id: number; full_name: string; role: string };
}

// API client. Pass the token only for a logged-in client 
export function client(token?: string): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: API,
    extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export async function loginFull(
  email: string,
  password: string = PASSWORD,
): Promise<{ status: number; body: LoginBody }> {
  const api = await client();
  const res = await api.post('auth/login', { data: { email, password } });
  const status = res.status();
  const body = (await res.json()) as LoginBody;
  await api.dispose();
  return { status, body };
}

export async function login(email: string): Promise<string> {
  const { status, body } = await loginFull(email);
  expect(status, `login failed for ${email}`).toBe(200);
  return body.token;
}

export const uniqueEmail = (): string =>
  `${PREFIX}${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`;

export const jobBody = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  title: `${PREFIX}QA Engineer`,
  company: `${PREFIX}Co`,
  location: 'Kathmandu',
  job_type: 'full-time',
  category: 'Quality Assurance',
  description: 'desc',
  requirements: 'req',
  salary_min: 50000,
  salary_max: 90000,
  status: 'open',
  ...over,
});


export function unwrap<T>(body: unknown, key: string): T {
  const b = body as Record<string, unknown>;
  return (b[key] ?? b) as T;
}

// Creates a job and return its id. The test fails here if setup fails.
export async function createJob(api: APIRequestContext, over: Record<string, unknown> = {}): Promise<number> {
  const res = await api.post('jobs', { data: jobBody(over) });
  expect(res.status(), 'job setup failed').toBe(201);
  return unwrap<{ id: number }>(await res.json(), 'job').id;
}