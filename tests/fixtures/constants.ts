/**
 * Shared constants for the Dai Hire Me test suite.
 */

// Environment 
export const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000';
export const API_URL = `${BASE_URL}/api`;

// Test data isolation with prefix for all test-created data) 
export const TEST_PREFIX = 'test_jabin_manandhar_';


export const SESSION_STORAGE_KEY = 'dhm_session';

// Credentials (How_To_Run.md: all seed passwords are Test@123) ----------
export const DEFAULT_PASSWORD = 'Test@123';

export type Role = 'admin' | 'employer' | 'jobseeker';

export interface SeedAccount {
  readonly id: number;
  readonly fullName: string;
  readonly email: string;
  readonly role: Role;
}

export const ACCOUNTS = {
  admin: { id: 1, fullName: 'Anil Sharma', email: 'admin@daihireme.com', role: 'admin' },
  employer: { id: 2, fullName: 'Sita Poudel', email: 'sita@techcorp.com', role: 'employer' },
  jobseeker: { id: 6, fullName: 'Ram Maharjan', email: 'ram@gmail.com', role: 'jobseeker' },
} as const satisfies Record<Role, SeedAccount>;

// ---------- Seed expectations (db_seed.sql) ----------
export const SEED = {
  stats: {
    openJobs: 8,
    companies: 4,
    applications: 10,
    jobSeekers: 5,
  },
  totalUsers: 10,
  totalApplications: 10,
  /** Ram (id 6) has applied to jobs 1 and 3. */
  ramApplicationCount: 2,
  /** Sita (id 2) owns jobs 1, 5 and 9; applications to them: 2 + 1 + 0. */
  sitaReceivedApplicationCount: 3,
  jobs: {
    /** QA Automation Engineer, F1Soft International (open). Ram has already applied. */
    alreadyAppliedByRam: {
      id: 1,
      title: 'QA Automation Engineer',
      company: 'F1Soft International',
      location: 'Kathmandu',
      salaryMin: 60000,
      salaryMax: 90000,
    },
    /** Junior Software Developer, Leapfrog Technology (open). Ram has NOT applied. */
    notAppliedByRam: { id: 2, title: 'Junior Software Developer' },
    closedTitle: 'Mobile App Developer',
    draftTitle: 'Business Analyst Intern',
    qualityAssurance: {
      category: 'Quality Assurance',
      /** Open QA jobs when sorted by "Salary: High to Low". */
      titlesBySalaryHigh: ['Senior SDET', 'QA Automation Engineer', 'Manual QA Tester'],
      topSalaryMax: 150000,
      secondSalaryMax: 90000,
    },
  },
} as const;

// ---------- Pagination (index.html: loadJobs() sends limit=5) ----------
export const PAGE_SIZE = 5;
export const EXPECTED_PAGES = Math.ceil(SEED.stats.openJobs / PAGE_SIZE); // 2
export const EXPECTED_LAST_PAGE_COUNT = SEED.stats.openJobs % PAGE_SIZE; // 3

// ---------- Inputs for search and validation cases ----------
export const SEARCH = {
  withResults: 'QA',
  noResults: 'zzzzxq',
} as const;

export const MISSING_JOB_ID = 99999;

export const PASSWORDS = {
  fiveChars: 'Ab@12', // boundary: below minimum
  sixChars: 'Ab@123', // boundary: at minimum
  weak: '123456', // TC-UI-07: expected to be rejected, but the app accepts it (bug)
} as const;

// ---------- Messages shown by the UI (index.html toasts and empty states) ----------
export const MESSAGES = {
  welcome: (fullName: string): string => `Welcome, ${fullName}!`,
  accountCreated: 'Account created!',
  loggedOut: 'Logged out',
  applicationSubmitted: 'Application submitted!',
  jobLoadFailed: 'Could not load job details',
  noJobsFound: 'No jobs found',
  // Messages passed through from the API (server.js)
  invalidCredentials: 'Invalid email or password',
  emailAlreadyRegistered: 'Email already registered',
  alreadyApplied: 'You have already applied for this job',
} as const;