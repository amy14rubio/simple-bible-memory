import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addCard, createDeck } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });
const bar = (page: Page) => page.getByRole('navigation', { name: 'Main' });
const toCards = (page: Page) => bar(page).getByRole('button', { name: 'Collections. Show all cards' });
const toCollections = (page: Page) => bar(page).getByRole('button', { name: 'Cards. Show collections' });

async function twoCollections(page: Page) {
  const a = await createDeck(page, 'Gospels');
  await addCard(page, a, 'John 3:16', 'For God so loved the world.');
  const b = await createDeck(page, 'Letters');
  await addCard(page, b, 'Romans 8:1', 'There is therefore now no condemnation.');
  await page.goto('/#/');
  return { a, b };
}

test('the Collections tab switches to every card and back', async ({ page }) => {
  await twoCollections(page);
  await toCards(page).click();
  await expect(page.getByRole('link', { name: 'John 3:16' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Romans 8:1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to collections' })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await toCollections(page).click();
  await expect(page.locator('main').getByRole('link', { name: /Gospels/ })).toBeVisible();
  // the phone's Back button leads from the cards to the collections
  await toCards(page).click();
  await expect(toCollections(page)).toBeVisible();
  await page.goBack();
  await expect(toCards(page)).toBeVisible();
});

test('a card opens to be edited from there, and Back returns to the cards with the tab still there', async ({ page }) => {
  await twoCollections(page);
  await toCards(page).click();
  await page.getByRole('link', { name: 'John 3:16' }).click();
  await expect(page).toHaveURL(/cards\/.*\/edit/);
  await page.goBack();
  await expect(toCollections(page)).toBeVisible();
});

test('one collection can be picked there, and the tab stays', async ({ page }) => {
  await twoCollections(page);
  await toCards(page).click();
  await page.getByRole('button', { name: /All collections/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Letters' }).click();
  await expect(page.getByRole('link', { name: 'John 3:16' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Romans 8:1' })).toBeVisible();
  await toCollections(page).click();
  await expect(toCards(page)).toBeVisible();
});

test('the card list opened from a collection is its own screen, with a back arrow and no tabs', async ({ page }) => {
  const { a } = await twoCollections(page);
  await page.goto(`/#/collections/${a}/cards`);
  await expect(page.getByRole('link', { name: 'John 3:16' })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await expect(page.locator('header').getByRole('link').first()).toBeVisible();
});

test('until it has been pressed once, the tab wiggles its icon now and then; after that never again', async ({ page }) => {
  await twoCollections(page);
  const wiggle = toCards(page).locator('svg.tab-hint');
  await expect(wiggle).toHaveCount(1, { timeout: 4000 });
  await expect(wiggle).toHaveCount(0, { timeout: 2000 }); // short, then it rests
  await toCards(page).click();
  await toCollections(page).click();
  await expect(toCards(page)).toBeVisible();
  await page.reload();
  await expect(toCards(page)).toBeVisible();
  await page.waitForTimeout(1900); // the first wiggle would be on now
  await expect(wiggle).toHaveCount(0);
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('the tab never wiggles', async ({ page }) => {
    await page.goto('/#/');
    await expect(toCards(page)).toBeVisible();
    await page.waitForTimeout(1900);
    await expect(toCards(page).locator('svg.tab-hint')).toHaveCount(0);
  });
});

test('holding a link does not pick it up to drag it', async ({ page }) => {
  await page.goto('/#/settings');
  const allowed = await page.getByRole('link', { name: /^Theme/ }).evaluate((e) => e.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true })));
  expect(allowed).toBe(false);
});
