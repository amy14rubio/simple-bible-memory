import { test, expect } from '@playwright/test';
import { addCard, createDeck, setCardKinds, closeWithEscape } from './helpers';

const number = (page: import('@playwright/test').Page, label: string) =>
  page.getByRole('term').filter({ hasText: new RegExp(`^${label}$`) }).locator('xpath=preceding-sibling::dd[1]');

test('statistics: empty state before any collection exists', async ({ page }) => {
  await page.goto('/#/stats');
  await expect(page.getByText('Nothing to show yet')).toBeVisible();
});

test('statistics: totals, books progress and card counts, and the collection scope switcher', async ({ page }) => {
  const a = await createDeck(page, 'Alpha');
  await addCard(page, a, 'John 3:16', 'Sample text.');
  await addCard(page, a, 'Salmos 23:1', 'Sample text.');
  const b = await createDeck(page, 'Beta');
  await addCard(page, b, 'Genesis 1:1', 'Sample text.');

  // study one card with Easy so it graduates to Review
  await page.goto(`/#/collections/${a}/study/flashcard`);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /^Easy/ }).click();
  // The review is saved before the next card appears, so the counters moving on means it is stored.
  await expect(page.getByRole('list', { name: 'Cards remaining' })).toContainText('New: 3');

  await page.goto('/');
  await page.getByRole('link', { name: 'Statistics' }).click();
  await expect(page.getByRole('heading', { name: 'Statistics' })).toBeAttached();
  await expect(number(page, 'Verses added')).toHaveText('3');
  await expect(number(page, 'Verses memorized')).toHaveText('0'); // both of a verse's cards must be learned
  await expect(number(page, 'Verses mastered')).toHaveText('0');
  await expect(number(page, 'Days since starting')).toHaveText('0');

  const books = page.getByRole('region', { name: 'Books progress' });
  await expect(books.getByText('Genesis')).toBeVisible();
  await expect(books.getByText('Psalm')).toBeVisible(); // "Salmos" is shown under its English name
  await expect(books.getByText('John')).toBeVisible();
  await expect(books.getByRole('img', { name: '0 of 1 memorized' }).first()).toBeVisible();

  // 3 verses x 2 cards = 6 study cards; one recall card was studied
  const counts = page.getByRole('img', { name: /Cards by stage: 5 new, 0 learning, 1 young, 0 mature/ });
  await expect(counts).toBeVisible();

  // the explanations live behind a small "i" next to the titles, in a drawer, not as small print on the page
  await expect(page.getByText('Not studied yet.')).toHaveCount(0);
  await expect(page.getByText('A verse counts as memorized once it graduates from learning.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Card counts', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Card counts' });
  await expect(drawer.getByText('Each verse counts as two cards')).toBeVisible(); // why the chart adds up to twice the verses
  for (const [stage, text] of [['New', 'Not studied yet.'], ['Learning', 'Still being learned, or forgotten and being learned again.'], ['Young', 'Remembered, and the next review is less than 3 weeks away.'], ['Mature', 'Remembered well, and the next review is 3 weeks or more away.']]) {
    await expect(drawer.getByRole('term').filter({ hasText: new RegExp(`^${stage}$`) })).toBeVisible();
    await expect(drawer.getByText(text!)).toBeVisible();
  }
  await drawer.getByRole('button', { name: 'Close' }).dispatchEvent('click');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Books progress', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Books progress' }).getByText('A verse counts as memorized once it graduates from learning.')).toBeVisible();
  await closeWithEscape(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // scope to a single deck
  await page.getByRole('button', { name: /^Show statistics for:/ }).click();
  await page.getByRole('dialog', { name: 'Select a collection' }).getByRole('button', { name: 'Beta' }).click();
  await expect(number(page, 'Verses added')).toHaveText('1');
  await expect(number(page, 'Verses memorized')).toHaveText('0');
});

test('statistics: with only recall cards in use, one studied card makes a verse memorized', async ({ page }) => {
  const a = await createDeck(page, 'Alpha');
  await addCard(page, a, 'John 3:16', 'Sample text.');
  await setCardKinds(page, 'Recall the passage');
  await page.goto(`/#/collections/${a}/study/flashcard`);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /^Easy/ }).click();
  await expect(page.getByRole('heading', { name: "You're done for today!" })).toBeVisible();
  await page.goto('/#/stats');
  await expect(number(page, 'Verses memorized')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Card counts', exact: true })).toBeVisible(); // the stage explanations apply whichever cards you study
  await page.getByRole('button', { name: 'Card counts', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Card counts' }).getByText('Not studied yet.')).toBeVisible();
  await expect(page.getByText('Each verse counts as two cards')).toHaveCount(0); // here it is one card for each verse
  await closeWithEscape(page);
  await expect(page.getByRole('button', { name: 'Books progress', exact: true })).toBeVisible();
});

test('statistics: the first time, a short note says what the numbers are for; the ? button brings it back', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('sbm-force-onboarding', '1'));
  await page.goto('/#/collections/new');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByLabel('Title').fill('Psalms');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.waitForURL(/#\/collections\/[0-9a-f-]{36}$/);
  await page.goto('/#/stats');
  const note = page.getByRole('dialog', { name: 'Your progress' });
  await expect(note).toContainText('They help you see how well the verses are sticking.');
  await page.waitForTimeout(400);
  const box = (await note.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(10); // in the middle of the screen, pointing at nothing
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(10);
  await expect(page.locator('#coach-hole')).toHaveCount(0);
  await note.getByRole('button', { name: 'Got it' }).click();
  await expect(note).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Card counts')).toBeVisible();
  await expect(note).toHaveCount(0); // once
  await page.getByRole('button', { name: 'What these numbers mean' }).click();
  await expect(note).toBeVisible();
});

test('statistics: card counts come before books progress', async ({ page }) => {
  await createDeck(page, 'Psalms');
  await page.goto('/#/stats');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([/Card counts/, /Books progress/]);
});
