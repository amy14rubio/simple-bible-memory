import { test, expect } from '@playwright/test';
import { createDeck } from './helpers';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ viewport: { width: 1280, height: 850 }, colorScheme });

    test('the whole collection row lights up, also with the mouse on its three dots', async ({ page }) => {
      await createDeck(page, 'Hover me');
      await page.goto('/#/');
      const row = page.locator('main li', { hasText: 'Hover me' });
      const colour = () => row.evaluate((e) => getComputedStyle(e).backgroundColor);
      await page.mouse.move(0, 0);
      const rest = await colour();
      await row.getByRole('link').hover();
      const lit = await colour();
      expect(lit).not.toBe(rest);
      await row.getByRole('button').hover();
      expect(await colour()).toBe(lit);
    });

    test('a settings row lights up from edge to edge of its panel', async ({ page }) => {
      await page.goto('/#/settings');
      const row = page.getByRole('link', { name: /^Theme/ });
      await row.hover();
      const m = await row.evaluate((e) => {
        const s = getComputedStyle(e, '::before');
        return { width: parseFloat(s.width), panel: e.closest('.bg-panel')!.clientWidth, colour: s.backgroundColor };
      });
      expect(Math.abs(m.width - m.panel)).toBeLessThanOrEqual(1);
      expect(m.colour).not.toBe('rgba(0, 0, 0, 0)');
    });
  });
}
