import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './BasePage';

export interface RegistrationData {
  fullName: string;
  email: string;
  password: string;
  role: 'jobseeker' | 'employer';
  phone?: string;
  company?: string;
}

export class RegisterPage extends BasePage {
  readonly heading: Locator;
  readonly nameInput: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly roleSelect: Locator;
  readonly phoneInput: Locator;
  readonly companyInput: Locator;
  readonly submitButton: Locator;

  constructor(page: Page) {
    super(page);
    this.heading = page.getByRole('heading', { name: 'Create Account' });
    this.nameInput = page.getByLabel('Full Name', { exact: true });
    this.emailInput = page.getByLabel('Email', { exact: true });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.roleSelect = page.getByLabel('I am a', { exact: true });
    this.phoneInput = page.getByLabel('Phone', { exact: true });
    // Only visible after the role "employer" is selected.
    this.companyInput = page.getByLabel('Company', { exact: true });
    // The navbar also has a "Sign Up" link, but this one is a button.
    this.submitButton = page.getByRole('button', { name: 'Sign Up', exact: true });
  }

  async expectVisible(): Promise<void> {
    await expect(this.heading).toBeVisible();
  }

  async fillForm(data: RegistrationData): Promise<void> {
    await this.nameInput.fill(data.fullName);
    await this.emailInput.fill(data.email);
    await this.passwordInput.fill(data.password);
    await this.roleSelect.selectOption(data.role);
    if (data.phone !== undefined) await this.phoneInput.fill(data.phone);
    if (data.company !== undefined) {
      await expect(this.companyInput).toBeVisible();
      await this.companyInput.fill(data.company);
    }
  }

  async submit(): Promise<void> {
    await this.submitButton.click();
  }

  async register(data: RegistrationData): Promise<void> {
    await this.fillForm(data);
    await this.submit();
  }

  /** The password input has minlength="6": native validation blocks 5 characters before any API call. */
  async isPasswordTooShort(): Promise<boolean> {
    return this.passwordInput.evaluate((el: HTMLInputElement) => el.validity.tooShort);
  }

  /** Counts POST /api/auth/register requests sent by the page. */
  watchRegisterRequests(): () => number {
    return this.watchApiRequests('POST', '/api/auth/register');
  }
}