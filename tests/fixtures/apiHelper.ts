import { ACCOUNTS, API_URL, DEFAULT_PASSWORD, type Role } from './constants';

export interface ApiUser {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  company: string | null;
}

export interface LoginResult {
  token: string;
  user: ApiUser;
}

export type JobStatus = 'open' | 'closed' | 'draft';
export type JobType = 'full-time' | 'part-time' | 'contract' | 'internship' | 'remote';

export interface Job {
  id: number;
  title: string;
  company: string;
  location: string;
  job_type: JobType;
  category: string;
  salary_min: number | null;
  salary_max: number | null;
  description: string;
  requirements: string;
  employer_id: number;
  status: JobStatus;
  deadline: string | null;
}

export interface NewJob {
  title: string;
  company: string;
  location: string;
  job_type: JobType;
  category: string;
  description: string;
  requirements: string;
  salary_min?: number;
  salary_max?: number;
  status?: JobStatus;
  deadline?: string;
}

export interface JobsResponse {
  jobs: Job[];
  total: number;
  page: number;
  limit: number;
}

export interface StatsResponse {
  open_jobs: number;
  companies: number;
  total_applications: number;
  registered_jobseekers: number;
}

export interface ApplicationRecord {
  id: number;
  job_id: number;
  applicant_id: number;
  cover_letter: string | null;
  status: 'pending' | 'reviewed' | 'shortlisted' | 'rejected' | 'hired';
  job_title: string;
  job_company: string;
  applicant_name?: string;
  applicant_email?: string;
}

export interface ApplicationsResponse {
  applications: ApplicationRecord[];
  total: number;
  page: number;
  limit: number;
}

export type JobQuery = {
  search?: string;
  location?: string;
  job_type?: string;
  category?: string;
  status?: string;
  sort?: string;
  page?: number;
  limit?: number;
};

interface ApiResponse<T> {
  status: number;
  ok: boolean;
  body: T;
}

function toQueryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

async function apiRequest<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;

  const res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const body = (await res.json()) as T;
  return { status: res.status, ok: res.ok, body };
}

function assertOk<T>(res: ApiResponse<T>, action: string): void {
  if (!res.ok) {
    throw new Error(`${action} failed with status ${res.status}: ${JSON.stringify(res.body)}`);
  }
}

/** POST /api/auth/login with explicit credentials. */
export async function loginWithCredentials(email: string, password: string): Promise<LoginResult> {
  const res = await apiRequest<LoginResult>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assertOk(res, 'POST /auth/login');
  return { token: res.body.token, user: res.body.user };
}

/** Log in as one of the seed accounts (admin, employer, jobseeker). */
export async function loginAs(role: Role): Promise<LoginResult> {
  return loginWithCredentials(ACCOUNTS[role].email, DEFAULT_PASSWORD);
}

/** GET /api/jobs (public). Used to compare the UI listing with the API. */
export async function getJobs(query: JobQuery = {}): Promise<JobsResponse> {
  const res = await apiRequest<JobsResponse>(`/jobs${toQueryString(query)}`);
  assertOk(res, 'GET /jobs');
  return res.body;
}

/** GET /api/stats (public). Used to compare the UI stats bar with the API. */
export async function getStats(): Promise<StatsResponse> {
  const res = await apiRequest<StatsResponse>('/stats');
  assertOk(res, 'GET /stats');
  return res.body;
}

/** GET /api/applications (filtered by the role of the token). */
export async function getApplications(
  token: string,
  query: { status?: string; job_id?: number; page?: number; limit?: number } = {},
): Promise<ApplicationsResponse> {
  const res = await apiRequest<ApplicationsResponse>(`/applications${toQueryString(query)}`, { token });
  assertOk(res, 'GET /applications');
  return res.body;
}

/** POST /api/jobs as the owner of the token (employer or admin). */
export async function createJob(token: string, job: NewJob): Promise<Job> {
  const res = await apiRequest<{ message: string; job: Job }>('/jobs', {
    method: 'POST',
    token,
    body: job,
  });
  assertOk(res, 'POST /jobs');
  return res.body.job;
}