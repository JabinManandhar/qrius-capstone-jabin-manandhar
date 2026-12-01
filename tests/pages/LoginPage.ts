import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export class LoginPage extends BasePage {
  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Welcome Back' });
    this.emailInput = page.getByLabel('Email', { exact: true });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Login', exact: true });
  }

  async expectVisible(): Promise<void> {
    await expect(this.heading).toBeVisible();
  }

  /** Fills only the fields you pass, so empty-field cases (TC-UI-04) can leave one blank. */
  async fillCredentials(email?: string, password?: string): Promise<void> {
    if (email !== undefined) await this.emailInput.fill(email);
    if (password !== undefined) await this.passwordInput.fill(password);
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  async login(email: string, password: string): Promise<void> {
    await this.fillCredentials(email, password);
    await this.submit();
  }

  /** Native HTML5 validation (the inputs are "required"), so no API call and no toast. */
  async isEmailMissing(): Promise<boolean> {
    return this.emailInput.evaluate((el: HTMLInputElement) => el.validity.valueMissing);
  }

  async isPasswordMissing(): Promise<boolean> {
    return this.passwordInput.evaluate((el: HTMLInputElement) => el.validity.valueMissing);
  }

  /** Counts POST /api/auth/login requests sent by the page. */
  watchLoginRequests(): () => number {
    return this.watchApiRequests('POST', '/api/auth/login');
  }
}