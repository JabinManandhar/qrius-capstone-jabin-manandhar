import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export type TableRow = string[];

export class DashboardPage extends BasePage {
  readonly title: Locator;
  readonly content: Locator;
  readonly postJobButton: Locator;

  constructor(page: Page) {
    super(page);
    this.title = page.locator('h2.page-title');
    this.content = page.locator('#dashContent');
    this.postJobButton = this.content.getByRole('button', { name: '+ Post a Job' });
  }

  async waitForLoaded(): Promise<void> {
    await expect(this.content.locator('.loading')).toHaveCount(0);
  }

  /** The heading reads "Dashboard - {full_name}". */
  async expectTitle(fullName: string): Promise<void> {
    await expect(this.title).toHaveText(`Dashboard - ${fullName}`);
  }

  private card(headingName: RegExp): Locator {
    return this.content.locator('.dash-card').filter({
      has: this.page.getByRole('heading', { level: 3, name: headingName }),
    });
  }

  /** Reads "(N)" from a card heading such as "My Applications (2)". */
  private async countFromHeading(headingName: RegExp): Promise<number> {
    const heading = this.content.getByRole('heading', { level: 3, name: headingName });
    const text = ((await heading.textContent()) ?? '').trim();
    const match = /\((\d+)\)/.exec(text);
    if (!match) throw new Error(`No count found in heading "${text}"`);
    return Number(match[1]);
  }

  /** Reads table body rows as text, keeping only the first `columns` cells (drops action cells). */
  private async readRows(card: Locator, columns: number): Promise<TableRow[]> {
    return card.locator('tbody tr').evaluateAll(
      (rows, count) =>
        rows.map((row) =>
          Array.from(row.querySelectorAll('td'))
            .slice(0, count)
            .map((cell) => cell.textContent?.trim() ?? ''),
        ),
      columns,
    );
  }

  // ---------- Jobseeker ----------
  async getMyApplicationsCount(): Promise<number> {
    return this.countFromHeading(/^My Applications/);
  }

  /** Rows: [job, company, status, applied date]. */
  async getMyApplications(): Promise<TableRow[]> {
    return this.readRows(this.card(/^My Applications/), 4);
  }

  // ---------- Employer ----------
  async getMyPostingsCount(): Promise<number> {
    return this.countFromHeading(/^My Job Postings/);
  }

  /** Rows: [title, location, status]. */
  async getMyPostings(): Promise<TableRow[]> {
    return this.readRows(this.card(/^My Job Postings/), 3);
  }

  async getReceivedApplicationsCount(): Promise<number> {
    return this.countFromHeading(/^Received Applications/);
  }

  /** Rows: [applicant, job, status]. */
  async getReceivedApplications(): Promise<TableRow[]> {
    return this.readRows(this.card(/^Received Applications/), 3);
  }

  // ---------- Admin ----------
  /** Returns { "Open Jobs": n, "Companies": n, "Applications": n, "Job Seekers": n }. */
  async getPlatformStats(): Promise<Record<string, number>> {
    const card = this.card(/^Platform Stats$/);
    // textContent, not innerText: CSS upper-cases the labels.
    const labels = await card.locator('.stat-label').allTextContents();
    const values = await card.locator('.stat-num').allTextContents();
    return Object.fromEntries(
      labels.map((label, index) => [label.trim(), Number((values[index] ?? '').trim())]),
    );
  }

  async getUsersCount(): Promise<number> {
    return this.countFromHeading(/^Users \(/);
  }

  /** Rows: [name, email, role, status]. */
  async getUsers(): Promise<TableRow[]> {
    return this.readRows(this.card(/^Users \(/), 4);
  }
}