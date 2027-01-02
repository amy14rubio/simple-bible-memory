import { test, expect } from '@playwright/test';

for (const [name, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  test(`a screen sliding in never brings up a sideways scrollbar (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/#/');
    await expect(page.locator('main')).toBeVisible();
    for (const to of ['#/stats', '#/', '#/discover', '#/', '#/collections/all/cards', '#/']) {
      const moved = await page.evaluate(async (hash) => {
        const main = document.getElementById('app-scroll')!;
        location.hash = hash;
        let wider = 0;
        let bar = false;
        for (let f = 0; f < 15; f++) {
          await new Promise((r) => requestAnimationFrame(r));
          wider = Math.max(wider, main.scrollWidth - main.clientWidth);
          if (main.scrollWidth > main.clientWidth && getComputedStyle(main).overflowX !== 'hidden') bar = true;
        }
        return { wider, bar };
      }, to);
      expect(moved.bar, to).toBe(false);
    }
  });
}
