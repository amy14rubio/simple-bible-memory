import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** The hands-on walkthrough, which starts after the welcome tour. It goes from screen to screen, pointing at the real buttons. */
const guide = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('#coach-title') });
const title = (page: Page) => guide(page).getByRole('heading', { level: 2 });
const press = (page: Page, name: string) => guide(page).getByRole('button', { name, exact: true }).click();
const inHeader = (page: Page, name: string) => page.locator('header').getByRole('button', { name });

test.use({ viewport: { width: 390, height: 800 } });
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('sbm-force-onboarding', '1')));

async function begin(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(title(page)).toHaveText('Open a collection'); // straight to the first step
}

/** Answers the card on the screen, whichever kind it is, with the guide's note put away first. */
async function answerCard(page: Page) {
  await expect(title(page)).toHaveText(/Fill in the blanks|Which verse is it\?/);
  await press(page, 'Got it');
  await expect(guide(page)).toHaveCount(0); // out of the way while they practice
  const options = page.locator('[data-coach="word-bank"] button, [data-coach="verse-options"] button:enabled');
  await expect(async () => {
    if (await options.count()) await options.first().click({ timeout: 1000 });
    await expect(page.locator('[data-coach="rate"]')).toBeVisible({ timeout: 50 });
  }).toPass({ timeout: 30_000, intervals: [50] });
}

for (const [screen, viewport] of [['a phone', { width: 390, height: 800 }], ['a computer', { width: 1280, height: 800 }]] as const) {
  test(`it walks through practicing a verse, then a collection, then a verse of your own, on the real buttons (${screen})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await begin(page);
    await expect(title(page)).toHaveText('Open a collection');
    await page.getByRole('link', { name: /Starter collection!/ }).click(); // the real button, through the dimmed screen
    await expect(title(page)).toHaveText('Choose how to practice');
    await page.getByRole('link', { name: /^Blanks/ }).click();
    await answerCard(page);

    await expect(title(page)).toHaveText('How well did you know it?');
    await expect(guide(page)).toContainText('You grade yourself here');
    await page.getByRole('button', { name: /^Good/ }).click();
    await expect(title(page)).toHaveText('That’s how you practice!');
    await press(page, 'Got it');
    await expect(guide(page)).toHaveCount(0); // they keep practicing for as long as they like
    await expect(page).toHaveURL(/\/study\/blanks/);
    await page.waitForTimeout(500);
    await expect(guide(page)).toHaveCount(0);
    await page.getByRole('link', { name: 'Exit study' }).click(); // leaving the review is what brings the next part

    await expect(title(page)).toHaveText('Make a collection');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(guide(page)).toHaveCount(0); // nothing drawn over the drawer
    await page.getByRole('dialog').getByRole('button', { name: 'New collection' }).click();
    await expect(title(page)).toHaveText('Name your collection'); // the form's own guide
    await press(page, 'Close');
    await page.getByLabel('Title').fill('My verses');
    await inHeader(page, 'Save').click();

    await expect(title(page)).toHaveText('Now add a verse');
    await page.getByRole('link', { name: 'New card' }).click();
    await expect(title(page)).toHaveText('Choose a collection'); // the form's own guide
    await press(page, 'Close');
    await page.goBack(); // leaving without saving is fine
    await expect(title(page)).toHaveText('You’re all set!');
    await press(page, 'Got it');
    await expect(guide(page)).toHaveCount(0);
  });
}

test('Next does the same as tapping the highlighted button, and forms seen before show their guide again', async ({ page }) => {
  await page.goto('/#/collections/new');
  await press(page, 'Close'); // the New collection guide has been seen
  await begin(page);
  await press(page, 'Next');
  await expect(title(page)).toHaveText('Choose how to practice');
  await press(page, 'Next');
  await answerCard(page);
  await press(page, 'Got it'); // the grading note
  await expect(guide(page)).toHaveCount(0);
  await page.getByRole('button', { name: /^Again/ }).click();
  await press(page, 'Got it');
  await page.getByRole('link', { name: 'Exit study' }).click();
  await expect(title(page)).toHaveText('Make a collection');
  await press(page, 'Next');
  await page.getByRole('dialog').getByRole('button', { name: 'New collection' }).click();
  await expect(title(page)).toHaveText('Name your collection');
  await press(page, 'Close');
  await page.goBack(); // left without saving
  await expect(title(page)).toHaveText('You’re all set!');
});

test('it can be closed with the X or Escape, and going somewhere else ends it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  await press(page, 'Close');
  await expect(guide(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Starter collection!')).toBeVisible();
  await expect(guide(page)).toHaveCount(0); // does not start again by itself

  for (const leave of [() => press(page, 'Close'), () => page.keyboard.press('Escape'), () => page.goto('/#/stats')]) {
    await page.goto('/#/welcome'); // How to use the app
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(title(page)).toHaveText('Open a collection');
    await leave();
    await expect(page.getByRole('dialog', { name: 'Open a collection' })).toHaveCount(0);
    await page.goto('/#/');
    await expect(page.getByText('Starter collection!')).toBeVisible();
    await expect(guide(page)).toHaveCount(0);
  }
});

test('with no collection to practice, it goes straight to making one', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  await press(page, 'Close');
  await page.getByRole('button', { name: /Actions for Starter|Starter collection!.*actions|actions/i }).first().click();
  await page.getByRole('button', { name: 'Delete collection' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete collection' }).click();
  await expect(page.getByText('No collections yet')).toBeVisible();
  await page.goto('/#/welcome');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(title(page)).toHaveText('Make a collection');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`no accessibility violations, and every note fits a small phone (${scheme})`, async ({ browser }) => {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.addInitScript(() => localStorage.setItem('sbm-force-onboarding', '1'));
    const check = async (heading: string | RegExp) => {
      await expect(title(page)).toHaveText(heading);
      await page.waitForTimeout(400);
      const box = (await guide(page).last().locator('xpath=.').boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(640);
      const results = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(results.violations.map((v) => v.id)).toEqual([]);
    };
    await page.goto('/');
    await page.getByRole('button', { name: 'Skip' }).click();
    await check('Open a collection');
    await press(page, 'Next');
    await check('Choose how to practice');
    await press(page, 'Next');
    await check(/Fill in the blanks|Which verse is it\?/);
    await answerCard(page);
    await check('How well did you know it?');
    await ctx.close();
  });
}
