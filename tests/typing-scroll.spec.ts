import { test, expect } from '@playwright/test';
import { addCard, createDeck } from './helpers';

test.use({ viewport: { width: 360, height: 520 } });

/** Where the screen is scrolled to: the page and every scrolling box on it, added up. */
const scrolled = (page: import('@playwright/test').Page) => page.evaluate(() => [...document.querySelectorAll('*')].reduce((sum, e) => sum + e.scrollTop, 0) + window.scrollY);

test('typing a long verse does not make the screen jump back up', async ({ page }) => {
  const id = await createDeck(page, 'Long');
  await addCard(page, id, 'Example 1:1', 'A verse.');
  await page.goto(`/#/collections/${id}/study/type`);
  const box = page.getByLabel('Type the verse from memory');
  await box.fill(Array.from({ length: 40 }, (_, i) => `line ${i} of a long verse typed from memory`).join('\n'));
  await box.focus();
  await page.keyboard.press('Control+End');
  await page.evaluate(() => { document.querySelectorAll('*').forEach((e) => { e.scrollTop = e.scrollHeight; }); window.scrollTo(0, document.body.scrollHeight); });
  const before = await scrolled(page);
  expect(before, 'the verse is long enough that the screen scrolls').toBeGreaterThan(50);
  for (const ch of 'and more words') {
    await page.keyboard.type(ch);
    expect(await scrolled(page), `after typing "${ch}"`).toBeGreaterThanOrEqual(before - 2);
  }
});

test('a very long verse: the box grows, and the screen follows the line being written, above the button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const id = await createDeck(page, 'Long');
  await addCard(page, id, 'Example 1:1', 'A verse.');
  await page.goto(`/#/collections/${id}/study/type`);
  const box = page.getByLabel('Type the verse from memory');
  await box.click();
  const measure = () => box.evaluate((e: HTMLTextAreaElement) => ({ inner: e.scrollHeight - e.clientHeight, bottom: e.getBoundingClientRect().bottom, top: e.getBoundingClientRect().top, bar: document.querySelector('[data-action-bar]')!.getBoundingClientRect().top, header: document.querySelector('header')!.getBoundingClientRect().bottom }));
  for (let i = 0; i < 30; i++) {
    await page.keyboard.type(`line ${i}`);
    await page.keyboard.press('Enter');
    const m = await measure();
    expect(m.inner, 'nothing scrolls inside the box').toBeLessThanOrEqual(1);
    expect(m.bottom, `line ${i}: the last line is above the button`).toBeLessThanOrEqual(m.bar);
  }
  // A keyboard opening makes the screen shorter: the last line comes back above the button.
  await page.setViewportSize({ width: 390, height: 420 });
  await expect.poll(async () => { const m = await measure(); return m.bottom - m.bar; }).toBeLessThanOrEqual(0);
  // Correcting the first line: the screen goes to it.
  await box.evaluate((e: HTMLTextAreaElement) => e.setSelectionRange(0, 0));
  await page.keyboard.type('x');
  const m = await measure();
  expect(m.top).toBeGreaterThanOrEqual(m.header);
  expect(m.top).toBeLessThan(m.bar);
});
