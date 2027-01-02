import { test, expect, type Page } from '@playwright/test';
import { createDeck } from './helpers';

// Scrollbars that take up room, as on a computer with a mouse (the test browser's own take none).
test.use({ viewport: { width: 1200, height: 800 }, launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });
const withScrollbars = (page: Page) => page.addStyleTag({ content: '#app-scroll::-webkit-scrollbar { width: 15px } #app-scroll::-webkit-scrollbar-thumb { background: gray }' });
/** Where the page's content starts and ends, side to side. */
const sides = (page: Page) => page.evaluate(() => { const r = document.querySelector('#app-scroll > div')!.getBoundingClientRect(); return [r.left, r.right]; });

test('opening and closing a popup never moves the page sideways, on a short page or a long one', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sbm-fake-cloud', JSON.stringify({ user: null, offline: false, decks: { a: { ownerId: 'someone', createdAt: 1, meta: { title: 'Alpha', description: '', translation: 'KJV', language: 'en', cardCount: 1 }, cards: { x: { id: 'x', position: 0, reference: 'John 3:16', verseText: 'Verse text.' } } } } })));
  await createDeck(page, 'Short page');
  await page.goto('/#/');
  await withScrollbars(page);
  const check = async (label: string, scrolls: boolean, open: () => Promise<void>) => {
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => { const a = document.getElementById('app-scroll')!; return a.offsetWidth - a.clientWidth > 0; }), `${label}: has a scrollbar`).toBe(scrolls);
    const before = await sides(page);
    await open();
    await expect(page.getByRole('dialog').filter({ visible: true }).first()).toBeVisible();
    expect(await sides(page), `${label}: open`).toEqual(before);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog').filter({ visible: true })).toHaveCount(0);
    expect(await sides(page), `${label}: closed`).toEqual(before);
  };
  await check('home (menu)', false, () => page.getByRole('button', { name: 'Actions for Short page' }).click());
  await check('home (Add drawer)', false, () => page.getByRole('button', { name: 'Add', exact: true }).click());
  await page.goto('/#/discover');
  await page.locator('a[href*="/discover/"]').first().click();
  await check('a public collection (Report)', false, () => page.getByRole('button', { name: 'Report this collection' }).click());
  await page.goto('/#/settings');
  await check('settings', true, () => page.getByRole('button', { name: 'New cards per day' }).click());
});

test('a long drawer scrolls all the way without any scrollbar: a word of the Interlinear table', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.goto('/#/word-study?ref=Matthew%204%3A4');
  const row = page.locator('table tbody tr', { hasText: 'written' }).first();
  await expect(row).toBeVisible();
  await page.waitForTimeout(500);
  const guide = page.getByRole('button', { name: 'Close', exact: true });
  if (await guide.count()) await guide.first().click();
  await row.click();
  const credit = page.getByRole('dialog').getByRole('link', { name: 'CC BY 4.0' });
  await expect(credit).toBeAttached();
  await page.waitForTimeout(600);
  const scrolling = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-slot='drawer-popup'], [data-slot='drawer-popup'] *")].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map((e) => ({ what: e.dataset.slot, bar: e.offsetWidth - e.clientWidth, top: e.scrollTop })));
  expect(await scrolling()).toEqual([{ what: 'drawer-content', bar: 0, top: 0 }]); // one thing scrolls, and shows no bar
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 5000);
  await expect(credit).toBeInViewport({ ratio: 1 });
});
