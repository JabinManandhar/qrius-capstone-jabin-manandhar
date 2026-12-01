import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export interface JobDetails {
  title: string;
  companyLine: string;
  salary: string | null;
  description: string;
  requirements: string;
}

export class JobDetailModal extends BasePage {
  readonly modal: Locator;
  readonly content: Locator;
  readonly title: Locator;
  readonly companyLine: Locator;
  readonly salary: Locator;
  readonly description: Locator;
  readonly requirements: Locator;
  readonly coverLetterInput: Locator;
  readonly applyButton: Locator;
  readonly closeButton: Locator;
  readonly loginPrompt: Locator;

  constructor(page: Page) {
    super(page);
    this.modal = page.locator('#jobModal');
    this.content = page.locator('#modalContent');
    this.title = this.content.getByRole('heading', { level: 2 });
    this.companyLine = this.content.locator('.company');
    // The salary paragraph starts with "NPR"; the description paragraph is excluded by the anchor.
    this.salary = this.content.locator('p', { hasText: /^\s*NPR\s/ });
    this.description = this.section('Description');
    this.requirements = this.section('Requirements');
    this.coverLetterInput = this.content.getByLabel('Cover Letter');
    this.applyButton = this.content.getByRole('button', { name: 'Apply Now' });
    this.closeButton = this.modal.getByRole('button', { name: 'Close' });
    this.loginPrompt = this.content.getByRole('link', { name: 'Login as a job seeker' });
  }

  private section(headingName: string): Locator {
    return this.content
      .locator('.detail-section')
      .filter({ has: this.page.getByRole('heading', { name: headingName, exact: true }) })
      .locator('p');
  }

  async expectOpen(): Promise<void> {
    await expect(this.modal).toHaveClass(/\bactive\b/);
  }

  async expectClosed(): Promise<void> {
    await expect(this.modal).not.toHaveClass(/\bactive\b/);
  }

  async close(): Promise<void> {
    await this.closeButton.click();
  }

  async getDetails(): Promise<JobDetails> {
    const hasSalary = (await this.salary.count()) > 0;
    return {
      title: ((await this.title.textContent()) ?? '').trim(),
      companyLine: ((await this.companyLine.textContent()) ?? '').trim(),
      salary: hasSalary ? ((await this.salary.textContent()) ?? '').trim() : null,
      description: ((await this.description.textContent()) ?? '').trim(),
      requirements: ((await this.requirements.textContent()) ?? '').trim(),
    };
  }

  /** Jobseeker only: types an optional cover letter and clicks "Apply Now". */
  async apply(coverLetter?: string): Promise<void> {
    if (coverLetter !== undefined) await this.coverLetterInput.fill(coverLetter);
    await this.applyButton.click();
  }

  /**
   * The app has no URL route per job, so a job that does not exist cannot be opened by clicking.
   * This calls the app's own global viewJob(id) function (approved workaround for TC-UI-11, step 2).
   */
  async openById(jobId: number): Promise<void> {
    await this.page.evaluate(async (id) => {
      await (window as unknown as { viewJob: (jobId: number) => Promise<void> }).viewJob(id);
    }, jobId);
  }
}