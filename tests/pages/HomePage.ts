import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type SortOption = 'newest' | 'oldest' | 'salary_high' | 'salary_low';

export interface Stats {
  openJobs: number;
  companies: number;
  applications: number;
  jobSeekers: number;
}

export interface JobCardInfo {
  title: string;
  company: string;
  salary: string;
}

export class HomePage extends BasePage {
  readonly searchInput: Locator;
  readonly searchButton: Locator;
  readonly locationFilter: Locator;
  readonly typeFilter: Locator;
  readonly categoryFilter: Locator;
  readonly sortSelect: Locator;
  readonly statsBar: Locator;
  readonly jobList: Locator;
  readonly jobCards: Locator;
  readonly emptyState: Locator;
  readonly pagination: Locator;
  readonly prevButton: Locator;
  readonly nextButton: Locator;
  readonly activePageButton: Locator;

  constructor(page: Page) {
    super(page);
    // The search input has no <label> in the app (known accessibility issue), so use its id.
    this.searchInput = page.locator('#searchInput');
    this.searchButton = page.getByRole('button', { name: 'Search', exact: true });
    // The location select has both a <label> and an aria-label, so use its id.
    this.locationFilter = page.locator('#filterLocation');
    this.typeFilter = page.getByLabel('Type', { exact: true });
    this.categoryFilter = page.getByLabel('Category', { exact: true });
    this.sortSelect = page.getByLabel('Sort', { exact: true });
    this.statsBar = page.locator('#statsBar');
    this.jobList = page.locator('#jobList');
    this.jobCards = page.locator('#jobList .job-card');
    this.emptyState = page.locator('#jobList .empty');
    this.pagination = page.locator('#pagination');
    this.prevButton = this.pagination.getByRole('button', { name: 'Prev', exact: true });
    this.nextButton = this.pagination.getByRole('button', { name: 'Next', exact: true });
    this.activePageButton = this.pagination.locator('button.active');
  }

  async open(): Promise<void> {
    await this.goto();
    await this.waitForJobsLoaded();
  }

  async waitForJobsLoaded(): Promise<void> {
    await expect(this.jobList.locator('.loading')).toHaveCount(0);
  }

  async waitForStatsLoaded(): Promise<void> {
    await expect(this.statsBar.locator('.loading')).toHaveCount(0);
  }

  async expectNoLoadErrors(): Promise<void> {
    await expect(this.page.getByText('Could not load stats')).toHaveCount(0);
    await expect(this.page.getByText('Error loading jobs')).toHaveCount(0);
  }

  // ---------- Search, filter, sort ----------
  async search(keyword: string): Promise<void> {
    await this.searchInput.fill(keyword);
    await this.searchButton.click();
    await this.waitForJobsLoaded();
  }

  async filterByLocation(location: string): Promise<void> {
    await this.locationFilter.selectOption(location);
    await this.waitForJobsLoaded();
  }

  async filterByType(type: string): Promise<void> {
    await this.typeFilter.selectOption(type);
    await this.waitForJobsLoaded();
  }

  async filterByCategory(category: string): Promise<void> {
    await this.categoryFilter.selectOption(category);
    await this.waitForJobsLoaded();
  }

  async sortBy(sort: SortOption): Promise<void> {
    await this.sortSelect.selectOption(sort);
    await this.waitForJobsLoaded();
  }

  // ---------- Reading the listing ----------
  async getJobTitles(): Promise<string[]> {
    const titles = await this.jobCards.locator('h3').allTextContents();
    return titles.map((title) => title.trim());
  }

  async getJobCards(): Promise<JobCardInfo[]> {
    return this.jobCards.evaluateAll((cards) =>
      cards.map((card) => ({
        title: card.querySelector('h3')?.textContent?.trim() ?? '',
        company: card.querySelector('.company')?.textContent?.trim() ?? '',
        // The first child of .job-salary is the text node, e.g. "NPR 60,000 - 90,000".
        salary: card.querySelector('.job-salary')?.firstChild?.textContent?.trim() ?? '',
      })),
    );
  }

  getJobCard(title: string): Locator {
    return this.jobCards.filter({
      has: this.page.getByRole('heading', { name: title, exact: true }),
    });
  }

  async openJob(title: string): Promise<void> {
    await this.getJobCard(title).click();
  }

  /** Reads the four stat tiles. textContent is used because CSS upper-cases the labels. */
  async getStats(): Promise<Stats> {
    const entries = await this.statsBar.locator('.stat-item').evaluateAll((items) =>
      items.map((item) => ({
        label: item.querySelector('.stat-label')?.textContent?.trim() ?? '',
        value: Number(item.querySelector('.stat-num')?.textContent?.trim()),
      })),
    );
    const byLabel = new Map(entries.map((entry) => [entry.label, entry.value] as const));
    return {
      openJobs: byLabel.get('Open Jobs') ?? Number.NaN,
      companies: byLabel.get('Companies') ?? Number.NaN,
      applications: byLabel.get('Applications') ?? Number.NaN,
      jobSeekers: byLabel.get('Job Seekers') ?? Number.NaN,
    };
  }

  // ---------- Pagination ----------
  pageButton(pageNumber: number): Locator {
    return this.pagination.getByRole('button', { name: String(pageNumber), exact: true });
  }

  async goToPage(pageNumber: number): Promise<void> {
    await this.pageButton(pageNumber).click();
    await this.waitForJobsLoaded();
  }

  async goToNextPage(): Promise<void> {
    await this.nextButton.click();
    await this.waitForJobsLoaded();
  }

  async goToPreviousPage(): Promise<void> {
    await this.prevButton.click();
    await this.waitForJobsLoaded();
  }

  async getActivePage(): Promise<number> {
    const text = await this.activePageButton.textContent();
    return Number(text?.trim());
  }
}