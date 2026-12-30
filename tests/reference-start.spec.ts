import { test, expect, type Page } from '@playwright/test';
import { addCard, createDeck, setCardKinds } from './helpers';

const LONG = 'The LORD is my shepherd; I shall lack nothing. He makes me lie down in green pastures. '.repeat(14).trim();
const scrollTop = (page: Page) => page.evaluate(() => document.getElementById('app-scroll')!.scrollTop);

async function open(page: Page, passage: string) {
  const id = await createDeck(page, 'Names');
  await addCard(page, id, 'Psalm 23:1', passage);
  await setCardKinds(page, 'Identify the verse');
  await page.goto(`/#/collections/${id}/study/type`);
  const box = page.getByLabel('Type the verse reference');
  await expect(box).toBeVisible();
  await page.waitForTimeout(400); // a screen that jumped would have done so by now
  return box;
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('a long passage opens at its start with the keyboard ready; the first letter brings the box below it into view', async ({ page }) => {
    const box = await open(page, LONG);
    await expect(box).toBeFocused();
    expect(await scrollTop(page)).toBe(0);
    // the keyboard opens, and the phone scrolls to the box: the screen stays at the top
    await page.setViewportSize({ width: 390, height: 440 });
    await box.evaluate((e) => e.scrollIntoView());
    await expect.poll(() => scrollTop(page)).toBe(0);
    await expect(box).not.toBeInViewport();
    await page.keyboard.type('P');
    const clear = async () => (await page.locator('[data-action-bar]').boundingBox())!.y - ((await box.boundingBox())!.y + (await box.boundingBox())!.height);
    await expect(box).toBeInViewport({ ratio: 1 });
    expect(await clear()).toBeGreaterThanOrEqual(0);
    await page.keyboard.type('salm 23:1');
    await page.getByRole('button', { name: 'Show answer' }).tap();
    await expect(page.getByRole('button', { name: /Good/ })).toBeVisible();
  });

  test('the person can scroll a long passage straight away', async ({ page }) => {
    await open(page, LONG);
    await page.touchscreen.tap(200, 300);
    await page.evaluate(() => { document.getElementById('app-scroll')!.scrollTop = 150; });
    await page.waitForTimeout(200);
    expect(await scrollTop(page)).toBe(150);
  });

  test('under a short passage the box is ready to write in straight away', async ({ page }) => {
    const box = await open(page, 'The LORD is my shepherd.');
    expect(await scrollTop(page)).toBe(0);
    await expect(box).toBeFocused();
  });
});

test('on a computer a long passage also opens at its start, and typing goes into the box', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 500 });
  const box = await open(page, LONG);
  expect(await scrollTop(page)).toBe(0);
  await expect(box).toBeFocused();
  await page.keyboard.type('Psalm');
  await expect(box).toHaveValue('Psalm');
  await expect(box).toBeInViewport();
});
