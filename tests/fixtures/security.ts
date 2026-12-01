import { test as base, expect, APIRequestContext, APIResponse } from '@playwright/test';
import { createHmac } from 'node:crypto';
import type { Client } from 'pg';
import { client, loginFull } from './helpers';
import { openDb, deleteUsers } from './db';

export { expect };

// ACCOUNTS
export const ACCOUNTS = {
  admin: 'admin@daihireme.com',
  employerA: 'sita@techcorp.com',
  employerB: 'ramesh@leapfrog.com',
  jobseeker: 'ram@gmail.com',
} as const;
export type RoleKey = keyof typeof ACCOUNTS;

export interface Session {
  email: string;
  id: number;
  role: string;
  token: string;
}

// Run one request and then read the body before the context is disposed.
export async function send(
  token: string | undefined,
  run: (api: APIRequestContext) => Promise<APIResponse>,
): Promise<{ status: number; body: unknown }> {
  const api = await client(token);
  try {
    const res = await run(api);
    const text = await res.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: res.status(), body };
  } finally {
    await api.dispose();
  }
}

export async function withDb<T>(fn: (db: Client) => Promise<T>): Promise<T> {
  const db = await openDb();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

// JWT 
const b64url = (v: string): string => Buffer.from(v).toString('base64url');

function secret(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET is missing from .env (see .env.example)');
  return s;
}

function signJwt(payload: Record<string, unknown>): string {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', secret()).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function forge(s: Session, iatOffset: number, expOffset: number): string {
  const now = Math.floor(Date.now() / 1000);
  return signJwt({ id: s.id, email: s.email, role: s.role, iat: now + iatOffset, exp: now + expOffset });
}

/** Correctly signed and expires in 1 hour */
export const validToken = (s: Session): string => forge(s, 0, 3600);
/** Correctly signed, but expired 1 hour ago. */
export const expiredToken = (s: Session): string => forge(s, -7200, -3600);

/** Change the role claim but keeps the original signature (attacker has no secret). */
export function withRole(token: string, role: string): string {
  const [h, p, s] = token.split('.');
  const payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as Record<string, unknown>;
  return [h, b64url(JSON.stringify({ ...payload, role })), s].join('.');
}

/** Change the first signature character so that the signature no longer matches. */
export function corruptSignature(token: string): string {
  const [h, p, s] = token.split('.');
  return `${h}.${p}.${(s[0] === 'A' ? 'B' : 'A') + s.slice(1)}`;
}

// Fixtures
type Sessions = Record<RoleKey, Session>;

export const test = base.extend<
  { createdEmails: string[]; trackedJobs: number[] },
  { sessions: Sessions }
>({
  // Log in each role once per worker.
  sessions: [
    async ({}, use) => {
      const entries = await Promise.all(
        (Object.keys(ACCOUNTS) as RoleKey[]).map(async (key) => {
          const email = ACCOUNTS[key];
          const { status, body } = await loginFull(email);
          expect(status, `login failed for ${email}`).toBe(200);
          const session: Session = { email, id: body.user.id, role: body.user.role, token: body.token };
          return [key, session] as const;
        }),
      );
      await use(Object.fromEntries(entries) as Sessions);
    },
    { scope: 'worker' },
  ],

  // Push any email a test registers. delete users afterwards.
  createdEmails: async ({}, use) => {
    const emails: string[] = [];
    await use(emails);
    if (emails.length > 0) await withDb((db) => deleteUsers(db, emails));
  },

  // Push any job id a test creates. delete jobs afterwards via admin.
  trackedJobs: async ({ sessions }, use) => {
    const ids: number[] = [];
    await use(ids);
    for (const id of ids) {
      await send(sessions.admin.token, (api) => api.delete(`jobs/${id}`));
    }
  },
});