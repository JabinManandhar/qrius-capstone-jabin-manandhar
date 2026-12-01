import { test as base, expect } from '@playwright/test';
import { DashboardPage } from '../pages/DashboardPage';
import { HomePage } from '../pages/HomePage';
import { JobDetailModal } from '../pages/JobDetailModal';
import { LoginPage } from '../pages/LoginPage';
import { NavBar } from '../pages/NavBar';
import { RegisterPage } from '../pages/RegisterPage';
import { createJob as createJobViaApi, loginAs, type Job, type LoginResult, type NewJob } from './apiHelper';
import { SESSION_STORAGE_KEY, TEST_PREFIX, type Role } from './constants';
import { closePool, deleteApplication, deleteJobById, deleteUserByEmail } from './dbHelper';

export interface TestData {
  /** Unique, prefixed email. It is tracked and the user is deleted after the test. */
  uniqueEmail(tag?: string): string;
  /** Unique, prefixed name for registration forms. */
  uniqueName(tag?: string): string;
  /**
   * Creates a prefixed job through the API as the seed employer (Sita) and deletes it after the test.
   * Default status is "draft" so it does not change the open-job counts or pagination of other tests;
   * pass { status: 'open' } when the job must appear in the listing.
   */
  createJob(overrides?: Partial<NewJob>): Promise<Job>;
  /** Deletes any existing application now (clean precondition) and again after the test. */
  trackApplication(jobId: number, applicantId: number): Promise<void>;
}

type TestFixtures = {
  navBar: NavBar;
  loginPage: LoginPage;
  registerPage: RegisterPage;
  homePage: HomePage;
  jobDetailModal: JobDetailModal;
  dashboardPage: DashboardPage;
  /** Logs in through the API and restores the session in the browser (no login UI). */
  authenticate: (role: Role) => Promise<LoginResult>;
  testData: TestData;
};

type WorkerFixtures = {
  dbConnection: void;
};

// Existing company, so test jobs do not change the "Companies" stat.
const TEST_JOB_COMPANY = 'F1Soft International';

export const test = base.extend<TestFixtures, WorkerFixtures>({
  // Closes the pg pool when the worker finishes.
  dbConnection: [
    async ({}, use) => {
      await use();
      await closePool();
    },
    { scope: 'worker', auto: true },
  ],

  navBar: async ({ page }, use) => {
    await use(new NavBar(page));
  },
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  registerPage: async ({ page }, use) => {
    await use(new RegisterPage(page));
  },
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  jobDetailModal: async ({ page }, use) => {
    await use(new JobDetailModal(page));
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },

  authenticate: async ({ page }, use) => {
    await use(async (role) => {
      const session = await loginAs(role);
      await page.goto('/');
      // Same shape the SPA writes on login: { user, token } under "dhm_session".
      await page.evaluate(
        ({ key, value }) => window.localStorage.setItem(key, value),
        { key: SESSION_STORAGE_KEY, value: JSON.stringify({ user: session.user, token: session.token }) },
      );
      // The SPA restores the session on load. A reload (not addInitScript) keeps logout tests valid.
      await page.reload();
      return session;
    });
  },

  testData: async ({}, use) => {
    const emails: string[] = [];
    const jobIds: number[] = [];
    const applications: Array<{ jobId: number; applicantId: number }> = [];
    let employerToken: string | undefined;

    const stamp = (): string => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const data: TestData = {
      uniqueEmail: (tag = 'user') => {
        const email = `${TEST_PREFIX}${tag}_${stamp()}@example.com`;
        emails.push(email);
        return email;
      },
      uniqueName: (tag = 'user') => `${TEST_PREFIX}${tag}_${stamp()}`,
      createJob: async (overrides = {}) => {
        employerToken ??= (await loginAs('employer')).token;
        const job = await createJobViaApi(employerToken, {
          title: `${TEST_PREFIX}job_${stamp()}`,
          company: TEST_JOB_COMPANY,
          location: 'Kathmandu',
          job_type: 'full-time',
          category: 'Quality Assurance',
          description: 'Test job created by the automation suite.',
          requirements: 'Test requirements created by the automation suite.',
          status: 'draft',
          ...overrides,
        });
        jobIds.push(job.id);
        return job;
      },
      trackApplication: async (jobId, applicantId) => {
        await deleteApplication(jobId, applicantId);
        applications.push({ jobId, applicantId });
      },
    };

    await use(data);

    // Teardown: only what this test created is removed, so parallel tests do not collide.
    for (const { jobId, applicantId } of applications) {
      await deleteApplication(jobId, applicantId);
    }
    for (const jobId of jobIds) {
      await deleteJobById(jobId);
    }
    for (const email of emails) {
      await deleteUserByEmail(email);
    }
  },
});

export { expect };