import { expect, type Locator, type Page } from '@playwright/test';

export class NavBar {
  readonly loginLink: Locator;
  readonly registerLink: Locator;
  readonly jobsLink: Locator;
  readonly dashboardLink: Locator;
  readonly logoutButton: Locator;
  readonly userBadge: Locator;

  constructor(page: Page) {
    const links = page.locator('#navLinks');
    this.loginLink = page.locator('#loginBtn');
    this.registerLink = page.locator('#registerBtn');
    this.jobsLink = links.getByRole('link', { name: 'Jobs', exact: true });
    this.dashboardLink = links.getByRole('link', { name: 'Dashboard', exact: true });
    this.logoutButton = links.getByRole('button', { name: 'Logout', exact: true });
    this.userBadge = links.locator('.nav-user');
  }

  async openLogin(): Promise<void> {
    await this.loginLink.click();
  }

  async openRegister(): Promise<void> {
    await this.registerLink.click();
  }

  async openJobs(): Promise<void> {
    await this.jobsLink.click();
  }

  async openDashboard(): Promise<void> {
    await this.dashboardLink.click();
  }

  async logout(): Promise<void> {
    await this.logoutButton.click();
  }

  /** The badge reads "{full_name} ({role})". */
  async expectLoggedIn(fullName: string, role: string): Promise<void> {
    await expect(this.userBadge).toHaveText(`${fullName} (${role})`);
    await expect(this.dashboardLink).toBeVisible();
    await expect(this.logoutButton).toBeVisible();
  }

  async expectLoggedOut(): Promise<void> {
    await expect(this.loginLink).toBeVisible();
    await expect(this.registerLink).toBeVisible();
    await expect(this.userBadge).toHaveCount(0);
    await expect(this.dashboardLink).toHaveCount(0);
    await expect(this.logoutButton).toHaveCount(0);
  }
}