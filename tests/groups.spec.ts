import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { addCard, createDeck } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const main = (page: Page) => page.locator('main');
const collection = (page: Page, name: string) => main(page).getByRole('link', { name: new RegExp(`^${name}`) });
const heading = (page: Page, name: string) => main(page).getByRole('heading', { level: 2 }).getByRole('button', { name: new RegExp(`^${name}`) });
/** What the screen lists, top to bottom: group names and collections. */
const listed = async (page: Page) => (await main(page).locator('h2:not(dialog *), li a span.font-serif, li div span.font-serif').allTextContents()).map((s) => s.replace(/\d.*$/, '').replace('Done for today', '').trim());

async function turnOn(page: Page) {
  await page.goto('/#/settings');
  const toggle = page.getByRole('switch', { name: 'Groups' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await page.waitForTimeout(200);
  await page.goto('/#/');
}
const openMove = async (page: Page, title: string) => {
  await page.getByRole('button', { name: `Actions for ${title}`, exact: true }).click();
  await page.getByRole('button', { name: 'Move to group' }).click();
  return page.getByRole('dialog', { name: `Move ${title} to` });
};
async function intoNew(page: Page, title: string, group: string) {
  await (await openMove(page, title)).getByRole('button', { name: 'New group' }).click();
  await page.getByLabel('Group name').fill(group);
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText(`Group ${group} created with ${title} in it`)).toBeVisible();
  await expect(page.locator('[data-slot="drawer-popup"]')).toHaveCount(0);
}
async function into(page: Page, title: string, group: string) {
  await (await openMove(page, title)).getByRole('button', { name: group, exact: true }).click();
  await expect(page.locator('[data-slot="drawer-popup"]')).toHaveCount(0);
}
async function four(page: Page) {
  for (const t of ['Acts', 'John', 'Psalms', 'Romans']) await createDeck(page, t);
  await turnOn(page);
}

test('off until turned on: no groups on the home screen or in a collection\'s menu', async ({ page }) => {
  await createDeck(page, 'John');
  await page.goto('/#/settings');
  await expect(page.getByRole('switch', { name: 'Groups' })).toHaveAttribute('aria-checked', 'false');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Actions for John', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Edit collection' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move to group' })).toHaveCount(0);
});

test('collections go into groups from their menu, move between them and out again; turning groups off only hides them', async ({ page }) => {
  await four(page);
  await intoNew(page, 'John', 'New Testament');
  await into(page, 'Romans', 'New Testament');
  await intoNew(page, 'Psalms', 'Poetry');
  expect(await listed(page)).toEqual(['New Testament', 'John', 'Romans', 'Poetry', 'Psalms', 'Acts']);
  const drawer = await openMove(page, 'Romans');
  await expect(drawer.getByRole('button', { name: 'New Testament' })).toHaveAttribute('aria-current', 'true');
  await drawer.getByRole('button', { name: 'Poetry' }).click();
  await expect.poll(() => listed(page)).toEqual(['New Testament', 'John', 'Poetry', 'Psalms', 'Romans', 'Acts']);
  await into(page, 'Romans', 'No group');
  await expect.poll(() => listed(page)).toEqual(['New Testament', 'John', 'Poetry', 'Psalms', 'Acts', 'Romans']);
  await page.reload();
  await expect(heading(page, 'Poetry')).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);

  await page.goto('/#/settings');
  const toggle = page.getByRole('switch', { name: 'Groups' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true'); // (what was saved has been read)
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.goto('/#/');
  await expect.poll(() => listed(page)).toEqual(['Acts', 'John', 'Psalms', 'Romans']);
  await turnOn(page);
  await expect(heading(page, 'Poetry')).toBeVisible();
});

test('a group folds and unfolds, stays that way, shows what is due in it, and a search still finds what is folded', async ({ page }) => {
  const john = await createDeck(page, 'John');
  await addCard(page, john, 'John 3:16', 'For God so loved the world.');
  await turnOn(page);
  await intoNew(page, 'John', 'Gospels');
  await expect(heading(page, 'Gospels')).toHaveAttribute('aria-expanded', 'true');
  await expect(heading(page, 'Gospels')).toContainText('2');
  await heading(page, 'Gospels').click();
  await expect(collection(page, 'John')).toHaveCount(0);
  await expect(heading(page, 'Gospels')).toContainText('2');
  await page.reload();
  await expect(heading(page, 'Gospels')).toHaveAttribute('aria-expanded', 'false');
  await page.getByRole('button', { name: 'Search collections' }).click();
  await page.getByRole('searchbox').or(page.getByRole('textbox')).first().fill('joh');
  await expect(collection(page, 'John')).toBeVisible();
});

test('a group is renamed, put in another place, and deleted without its collections', async ({ page }) => {
  await four(page);
  await intoNew(page, 'John', 'Gospels');
  await intoNew(page, 'Psalms', 'Poetry');
  const menu = (g: string) => page.getByRole('button', { name: `Actions for the group ${g}` }).click();
  await page.getByText('Reorder collections').focus();
  await page.keyboard.press('Enter');
  const handle = page.getByRole('button', { name: 'Move Gospels', exact: true });
  await handle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect.poll(() => listed(page)).toEqual(['Poetry', 'Psalms', 'Gospels', 'John', 'Acts', 'Romans']);
  await page.waitForTimeout(400);
  // And back up by dragging the handle, with a finger or the mouse.
  const from = (await handle.boundingBox())!;
  const top = (await heading(page, 'Poetry').boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y - 20, { steps: 4 });
  await page.mouse.move(from.x + 20, top.y + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => listed(page)).toEqual(['Gospels', 'John', 'Poetry', 'Psalms', 'Acts', 'Romans']);
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await expect(heading(page, 'Gospels')).toBeVisible();
  expect(await listed(page)).toEqual(['Gospels', 'John', 'Poetry', 'Psalms', 'Acts', 'Romans']);
  await menu('Poetry');
  await page.getByRole('button', { name: 'Rename group' }).click();
  await page.getByLabel('Group name').fill(' ');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Give your group a name.')).toBeVisible();
  await page.getByLabel('Group name').fill('Wisdom');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(heading(page, 'Wisdom')).toBeVisible();
  await expect(page.getByText('Changes saved')).toBeVisible();
  await menu('Wisdom');
  await page.getByRole('button', { name: 'Delete group' }).click();
  await expect.poll(() => listed(page)).toEqual(['Gospels', 'John', 'Psalms', 'Acts', 'Romans']); // (where the group was)
  // Undo brings it back, in its place and with its collection in it.
  await expect(page.getByText('Group Wisdom deleted')).toBeVisible();
  await expect(page.getByText('Its collections are still here.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('Group Wisdom restored')).toBeVisible();
  await expect.poll(() => listed(page)).toEqual(['Gospels', 'John', 'Wisdom', 'Psalms', 'Acts', 'Romans']);
});

test('dragging changes the order inside a group and leaves everything else where it was', async ({ page }) => {
  await four(page);
  await intoNew(page, 'John', 'New Testament');
  await into(page, 'Romans', 'New Testament');
  const at = (await collection(page, 'John').boundingBox())!;
  await page.mouse.move(at.x + 60, at.y + at.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
  const handle = page.getByRole('button', { name: /John/ }).and(page.locator('[data-handle]'));
  await handle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await expect.poll(() => listed(page)).toEqual(['New Testament', 'Romans', 'John', 'Acts', 'Psalms']);
  await page.waitForTimeout(300);
  await page.reload();
  await expect(heading(page, 'New Testament')).toBeVisible();
  expect(await listed(page)).toEqual(['New Testament', 'Romans', 'John', 'Acts', 'Psalms']);
});

test('touching and holding a group starts reordering, without folding it', async ({ page }) => {
  await four(page);
  await intoNew(page, 'John', 'Gospels');
  await intoNew(page, 'Psalms', 'Poetry');
  const at = (await heading(page, 'Poetry').boundingBox())!;
  await page.mouse.move(at.x + 60, at.y + at.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(page.getByRole('button', { name: 'Move Poetry', exact: true })).toBeVisible();
  await expect(heading(page, 'Poetry')).toHaveAttribute('aria-expanded', 'true');
});

test('the plus button makes a group too, but only when groups are on', async ({ page }, info) => {
  await createDeck(page, 'John');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: 'New collection' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New group' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await turnOn(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  // Its drawer opens on top: Cancel, or Back, goes back to the first one.
  const drawers = page.locator('[data-slot="drawer-popup"]');
  await expect(drawers.getByRole('button').nth(0)).toHaveText('New group'); // first in the list
  await page.getByRole('button', { name: 'New group' }).click();
  await expect(drawers).toHaveCount(2);
  await page.getByRole('dialog', { name: 'New group' }).getByRole('button', { name: 'Cancel' }).last().click();
  await expect(drawers).toHaveCount(1);
  await page.getByRole('button', { name: 'New group' }).click();
  await expect(drawers).toHaveCount(2);
  await page.waitForTimeout(600);
  await page.screenshot({ path: info.outputPath('stacked.png') });
  await expect(drawers.first()).toHaveAttribute('data-nested-drawer-open', ''); // the first one draws back behind it
  await page.goBack();
  await expect(drawers).toHaveCount(1);
  await page.getByRole('button', { name: 'New group' }).click();
  await page.getByLabel('Group name').fill('Gospels');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Group Gospels created')).toBeVisible();
  await expect(heading(page, 'Gospels')).toBeVisible();
  await expect(page.getByText('To add a collection, tap its three dots')).toBeVisible();
  await into(page, 'John', 'Gospels');
  await expect.poll(() => listed(page)).toEqual(['Gospels', 'John']);
});

test('made from another screen, a new group shows the collections screen, and Back returns in one step', async ({ page }) => {
  await createDeck(page, 'John');
  await turnOn(page);
  await page.goto('/#/stats');
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'New group' }).click();
  await page.getByLabel('Group name').fill('Gospels');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(heading(page, 'Gospels')).toBeVisible();
  await page.waitForTimeout(500);
  await page.goBack();
  await expect(page).toHaveURL(/#\/stats$/);
});

for (const [name, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  test(`groups and collections can be mixed in any order (${name})`, async ({ page }, info) => {
    await four(page);
    await intoNew(page, 'John', 'Gospels');
    await intoNew(page, 'Psalms', 'Poetry');
    await page.setViewportSize({ width, height });
    await expect.poll(() => listed(page)).toEqual(['Gospels', 'John', 'Poetry', 'Psalms', 'Acts', 'Romans']);
    await page.getByText('Reorder collections').focus();
    await page.keyboard.press('Enter');
    const handle = (n: string) => page.getByRole('button', { name: `Move ${n}`, exact: true });
    // By keyboard: a group goes between the two collections.
    await handle('Poetry').focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(300);
    await page.screenshot({ path: info.outputPath(`${name}-middle.png`) });
    await page.keyboard.press('Space');
    await expect.poll(() => listed(page)).toEqual(['Gospels', 'John', 'Acts', 'Poetry', 'Psalms', 'Romans']);
    await page.waitForTimeout(400);
    // By dragging: a collection goes above a group, and a group to the very bottom.
    const length = () => page.evaluate(() => document.getElementById('app-scroll')!.scrollHeight);
    const drag = async (what: string, to: number) => {
      const before = await length();
      const b = (await handle(what).boundingBox())!;
      const x = b.x + b.width / 2;
      const y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + Math.sign(to - y) * 20, { steps: 4 });
      await page.mouse.move(x, to, { steps: 12 });
      await page.waitForTimeout(300);
      await page.waitForTimeout(700); // held at the edge: the list must not scroll away
      expect(await length() - before, 'how much longer the screen got').toBeLessThan(120); // (at most the row that a group opens up between two collections side by side)
      await page.screenshot({ path: info.outputPath(`${name}-${what}.png`) });
      await page.mouse.up();
      await page.waitForTimeout(400);
    };
    await drag('Acts', (await handle('Gospels').boundingBox())!.y + 10);
    await expect.poll(() => listed(page)).toEqual(['Acts', 'Gospels', 'John', 'Poetry', 'Psalms', 'Romans']);
    await drag('Gospels', height - 30);
    await expect.poll(() => listed(page)).toEqual(['Acts', 'Poetry', 'Psalms', 'Romans', 'Gospels', 'John']);
    await page.getByRole('button', { name: 'Done' }).click();
    await page.reload();
    await expect(heading(page, 'Gospels')).toBeVisible();
    expect(await listed(page)).toEqual(['Acts', 'Poetry', 'Psalms', 'Romans', 'Gospels', 'John']);
  });
}

for (const [name, width, height] of [['phone', 390, 844], ['computer', 1280, 800]] as const) {
  test(`everything fits (${name})`, async ({ page }, info) => {
    await four(page);
    await intoNew(page, 'John', 'New Testament');
    await into(page, 'Romans', 'New Testament');
    await intoNew(page, 'Psalms', 'A group with quite a long name that does not fit on one line of a phone');
    await page.setViewportSize({ width, height });
    await expect(collection(page, 'John')).toBeVisible();
    expect(await page.evaluate(() => { const m = document.getElementById('app-scroll')!; return m.scrollWidth - m.clientWidth; })).toBeLessThanOrEqual(0);
    await page.waitForTimeout(5500); // the message about the move has gone
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
    await page.getByText('Reorder collections').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath(`${name}-reorder.png`) });
    await page.getByRole('button', { name: 'Done' }).click();
    await openMove(page, 'Acts');
    await page.waitForTimeout(600);
    await page.screenshot({ path: info.outputPath(`${name}-move.png`) });
  });
}

test('in Spanish, in dark colors and with the biggest text, everything still fits and reads well', async ({ browser }, info) => {
  test.setTimeout(60_000);
  const ctx = await browser.newContext({ colorScheme: 'dark', viewport: { width: 360, height: 740 } });
  const page = await ctx.newPage();
  await four(page);
  await intoNew(page, 'John', 'Nuevo Testamento');
  await into(page, 'Romans', 'Nuevo Testamento');
  await page.goto('/#/settings/font');
  await page.getByLabel('Text size').fill('200');
  await page.waitForTimeout(500); // saved shortly after
  await page.goto('/#/settings/language');
  await page.getByRole('radio', { name: 'Español', exact: true }).click();
  const calm = async () => { await page.waitForTimeout(700); return (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`); };
  const fits = () => page.evaluate(() => { const m = document.getElementById('app-scroll')!; return m.scrollWidth - m.clientWidth; });
  await page.goto('/#/');
  await expect(heading(page, 'Nuevo Testamento')).toBeVisible();
  expect(await fits()).toBeLessThanOrEqual(0);
  expect(await calm()).toEqual([]);
  await page.screenshot({ path: info.outputPath('home.png') });
  await page.getByRole('button', { name: 'Acciones del grupo Nuevo Testamento' }).click();
  expect(await calm()).toEqual([]);
  await page.screenshot({ path: info.outputPath('menu.png') });
  await page.goto('/#/settings');
  await expect(page.getByRole('switch', { name: 'Grupos' })).toBeVisible();
  expect(await fits()).toBeLessThanOrEqual(0);
  await page.getByRole('switch', { name: 'Grupos' }).scrollIntoViewIfNeeded();
  expect(await calm()).toEqual([]);
  await page.screenshot({ path: info.outputPath('settings.png') });
  await ctx.close();
});
