import { test, expect } from '@playwright/test';

test('New cards per day: the small arrows still change the number', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 760 });
  await page.goto('/#/settings');
  const field = page.getByRole('spinbutton', { name: 'New cards per day' });
  await expect(field).toHaveValue('5');
  await field.hover();
  const box = (await field.boundingBox())!;
  const x = box.x + box.width - 14;
  await page.mouse.click(x, box.y + box.height * 0.3);
  await expect(field).toHaveValue('6');
  await page.mouse.click(x, box.y + box.height * 0.7);
  await page.mouse.click(x, box.y + box.height * 0.7);
  await expect(field).toHaveValue('4');
});
