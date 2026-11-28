import { test, expect } from '@playwright/test';
import { client } from '../fixtures/helpers';


//  visitor-> guest
test.describe('SC_API_01 Verify the platform reports its health and statistics correctly', () => {
  test('TC_API_01 health check, stats and category counts respond correctly', { tag: '@smoke' }, async () => {
    const visitor = await client();
    try {
      const health = await visitor.get('health');
      expect(health.status(), 'health status code').toBe(200);
      const body = (await health.json()) as { status: string; database: string };
      expect.soft(body.status, 'service status').toBe('healthy');
      expect.soft(body.database, 'database connection').toBe('connected');

      const stats = await visitor.get('stats');
      expect.soft(stats.status(), 'stats status code').toBe(200);
      // The doc lists four figures but doesn't name the fields, so check values, not names.
      const values = Object.values((await stats.json()) as Record<string, unknown>);
      expect.soft(values.length, 'at least four figures').toBeGreaterThanOrEqual(4);
      expect.soft(values.every((v) => typeof v === 'number'), 'figures are numbers').toBe(true);

      const cats = await visitor.get('stats/categories');
      expect.soft(cats.status(), 'categories status code').toBe(200);
      const list = (await cats.json()) as unknown[];
      expect.soft(Array.isArray(list) && list.length > 0, 'categories is a non-empty list').toBe(true);
    } finally {
      await visitor.dispose();
    }
  });
});