import { expect, it } from 'vitest';
import { createTestDatabase } from '../../test/db';
import { createDeckRepository } from './deckRepository';
import { createGroupRepository } from './groupRepository';

it('puts groups and the collections in no group in one order, as the person arranges them', async () => {
  const db = await createTestDatabase();
  const decks = createDeckRepository(db);
  const groups = createGroupRepository(db);
  const [acts, john, psalms] = [await decks.create({ title: 'Acts' }), await decks.create({ title: 'John' }), await decks.create({ title: 'Psalms' })];
  const [poetry, gospels] = [await groups.create('Poetry'), await groups.create('Gospels')];
  await groups.move(john.id, gospels.id);
  expect(await groups.top()).toEqual([gospels.id, poetry.id, acts.id, psalms.id]); // never ordered: groups, then collections, A to Z

  await groups.arrange([acts.id, gospels.id, john.id, psalms.id, poetry.id]);
  expect(await groups.top()).toEqual([acts.id, gospels.id, psalms.id, poetry.id]);
  expect((await decks.list()).map((d) => d.title)).toEqual(['Acts', 'John', 'Psalms']);
  expect((await decks.get(acts.id))!.updatedAt).toBe(acts.updatedAt); // not an edit: it is not sent anywhere

  await groups.delete(gospels.id);
  expect(await groups.top()).toEqual([acts.id, john.id, psalms.id, poetry.id]); // its collection stays where the group was
});

it('undoes a delete: the group is back in its place with its collections, except those deleted or put in another group since', async () => {
  const db = await createTestDatabase();
  let clock = 1000;
  const decks = createDeckRepository(db, () => clock);
  const groups = createGroupRepository(db, () => clock);
  const [a, b, c] = [await decks.create({ title: 'A' }), await decks.create({ title: 'B' }), await decks.create({ title: 'C' })];
  const [one, two] = [await groups.create('One'), await groups.create('Two')];
  for (const d of [a, b, c]) await groups.move(d.id, one.id);
  await groups.arrange([two.id, one.id, a.id, b.id, c.id]);
  const deleted = (await groups.delete(one.id))!;
  expect(await groups.membership()).toEqual({});
  await decks.delete(b.id);
  await groups.move(c.id, two.id);
  clock = 500; // a clock that goes back must not make the group look older than its deletion
  await groups.restore(deleted);
  expect(await groups.membership()).toEqual({ [a.id]: one.id, [c.id]: two.id });
  expect(await groups.top()).toEqual([two.id, one.id]);
  const [row] = await db.query<{ updated_at: number }>('SELECT updated_at FROM deck_groups WHERE id = ?', [one.id]);
  expect(row!.updated_at).toBeGreaterThan(deleted.updatedAt);
  expect(await groups.delete('nope')).toBeUndefined();
});
