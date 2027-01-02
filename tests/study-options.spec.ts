import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addCard, createDeck, setCardKinds } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

/** Chooses an option on one of the two settings pages (again if the saved value loads after the click). */
async function choose(page: Page, where: 'open-to' | 'study-with', name: string) {
  await page.goto(`/#/settings/${where}`);
  const radio = page.getByRole('radio', { name, exact: true });
  await expect(async () => {
    await radio.check();
    await page.waitForTimeout(150);
    await expect(radio).toBeChecked({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
}
async function collection(page: Page, verses = 1) {
  const id = await createDeck(page, 'Gospels');
  for (let i = 1; i <= verses; i++) await addCard(page, id, `John 3:${i}`, 'For God so loved the world.');
  await setCardKinds(page, 'Recall the passage');
  return id;
}
const open = async (page: Page) => { await page.goto('/#/'); await page.locator('main').getByRole('link', { name: /Gospels/ }).click(); };
const how = (page: Page) => page.getByRole('heading', { name: 'How do you want to study?' });
const studyButton = (page: Page) => page.getByRole('main').getByRole('link', { name: 'Study', exact: true });

test('as they come, collections ask how to study, and their card list has no Study button', async ({ page }) => {
  const id = await collection(page);
  await page.goto('/#/settings');
  await expect(page.getByRole('link', { name: /Open collections to\s*Study/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Study with\s*Ask every time/ })).toBeVisible();
  await open(page);
  await expect(how(page)).toBeVisible();
  await page.goto(`/#/collections/${id}/cards`);
  await expect(page.getByRole('link', { name: 'John 3:1' })).toBeVisible();
  await expect(studyButton(page)).toHaveCount(0);
});

test('with a way to study chosen, tapping a collection starts it; the back arrow leads to the other ways', async ({ page }) => {
  const id = await collection(page);
  await choose(page, 'study-with', 'Type');
  await page.goto('/#/settings');
  await expect(page.getByRole('link', { name: /Study with\s*Type/ })).toBeVisible();
  await open(page);
  await expect(page).toHaveURL(new RegExp(`${id}/study/type$`));
  await expect(page.getByPlaceholder(/./)).toBeFocused();
  await page.locator('header').getByRole('link').first().click();
  await expect(how(page)).toBeVisible();
  await page.getByRole('link', { name: 'Back to collections' }).click();
  await expect(page).toHaveURL(/#\/$/);
  // nothing left today: the collection's own screen says so
  await open(page);
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: /^Easy/ }).click();
  await expect(page.getByRole('heading', { name: "You're done for today!" })).toBeVisible();
  await open(page);
  await expect(page).toHaveURL(new RegExp(`collections/${id}$`));
  await expect(page.getByRole('heading', { name: "You're done for today!" })).toBeVisible();
});

test('opening to the cards: the floating Study button leads on, and the arrows lead back the same way', async ({ page }) => {
  const id = await collection(page);
  await choose(page, 'open-to', 'Cards');
  await open(page);
  await expect(page).toHaveURL(new RegExp(`${id}/cards$`));
  const box = (await studyButton(page).boundingBox())!;
  expect(box.y + box.height).toBeGreaterThan(780); // at the bottom, even under a short list
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  await studyButton(page).click();
  await expect(how(page)).toBeVisible();
  await page.getByRole('link', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${id}/cards$`));
  await page.getByRole('link', { name: 'Back to collections' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await choose(page, 'study-with', 'Blanks');
  await open(page);
  await studyButton(page).click();
  await expect(page).toHaveURL(new RegExp(`${id}/study/blanks$`));
});

test('under a long list the Study button floats, never hides the last card, and steps aside while selecting', async ({ page }) => {
  await collection(page, 14);
  await choose(page, 'open-to', 'Cards');
  await open(page);
  await expect(studyButton(page)).toBeInViewport({ ratio: 1 });
  await page.locator('main').evaluate((m) => { m.scrollTop = m.scrollHeight; });
  const last = (await page.locator('tbody tr').last().boundingBox())!;
  const button = (await studyButton(page).boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(button.y);
  await page.getByRole('button', { name: 'Select cards' }).focus();
  await page.keyboard.press('Enter');
  await expect(studyButton(page)).toHaveCount(0);
});

test('an empty collection still opens where its first card is added, whatever the settings', async ({ page }) => {
  const id = await createDeck(page, 'Gospels');
  await choose(page, 'open-to', 'Cards');
  await choose(page, 'study-with', 'Type');
  await open(page);
  await expect(page).toHaveURL(new RegExp(`collections/${id}$`));
  await expect(page.locator('main').getByRole('link', { name: 'New card' })).toBeVisible();
});
