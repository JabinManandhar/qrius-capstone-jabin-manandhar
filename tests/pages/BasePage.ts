import { expect, type Locator, type Page } from '@playwright/test';

export type ToastType = 'success' | 'error';

export abstract class BasePage {
  readonly toast: Locator;

  constructor(protected readonly page: Page) {
    this.toast = page.locator('#toast');
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  /**
   * The SPA shows messages in #toast (class "toast success|error show") for 3 seconds.
   * Auto-retrying assertions catch it while it is visible.
   */
  async expectToast(message: string | RegExp, type?: ToastType): Promise<void> {
    await expect(this.toast).toContainText(message);
    await expect(this.toast).toHaveClass(/\bshow\b/);
    if (type) {
      await expect(this.toast).toHaveClass(new RegExp(`\\b${type}\\b`));
    }
  }

  /** Returns a function that reports how many matching API requests the page has sent so far. */
  watchApiRequests(method: string, path: string): () => number {
    let count = 0;
    this.page.on('request', (request) => {
      if (request.method() === method && request.url().endsWith(path)) count += 1;
    });
    return () => count;
  }
}