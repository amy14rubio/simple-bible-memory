import type { Database, SqlValue } from '../database/Database';
import { requireText } from './util';

type Row = Record<string, SqlValue>;
export interface Group { id: string; name: string }
/** Everything a deleted group had, so deleting can be undone. */
export interface DeletedGroup extends Group { sortOrder: number | null; createdAt: number; updatedAt: number; deckIds: string[] }

/** Groups of collections on the home screen: one level, and a collection is in one group at most. */
export interface GroupRepository {
  /** In the person's order; a group never ordered by hand comes first, A to Z (as collections do). */
  list(): Promise<Group[]>;
  /** Which group each collection is in (collections in none are left out). */
  membership(): Promise<Record<string, string>>;
  create(name: string): Promise<Group>;
  rename(id: string, name: string): Promise<void>;
  /** Its collections stay: they are simply in no group. Returns what `restore` needs to undo it (nothing, if there was no such group). */
  delete(id: string): Promise<DeletedGroup | undefined>;
  /** Undoes a delete. A collection that has since been deleted, or put in another group, is left as it is. */
  restore(deleted: DeletedGroup): Promise<void>;
  /** Puts a collection in a group (taking it out of the one it was in), or in none. */
  move(deckId: string, groupId: string | null): Promise<void>;
  /** The home screen from top to bottom: groups and the collections in no group, mixed. What was never ordered by hand comes first: groups, then collections, A to Z. */
  top(): Promise<string[]>;
  /** The order of everything on the home screen: groups, each followed by its collections, and the collections in no group. */
  arrange(orderedIds: string[]): Promise<void>;
}

/** Says a group changed. Always later than before, even on a device whose clock is behind, so the change wins over the older version in the account. */
export const touchGroup = (tx: Database, id: string, now: number) => tx.run('UPDATE deck_groups SET updated_at = MAX(updated_at + 1, ?) WHERE id = ?', [now, id]);

export function createGroupRepository(db: Database, now: () => number = Date.now): GroupRepository {
  return {
    async list() {
      return (await db.query<Row>('SELECT id, name FROM deck_groups ORDER BY (sort_order IS NOT NULL), sort_order, name COLLATE NOCASE')).map((r) => ({ id: r.id as string, name: r.name as string }));
    },

    async membership() {
      return Object.fromEntries((await db.query<Row>('SELECT deck_id, group_id FROM deck_group_members')).map((r) => [r.deck_id as string, r.group_id as string]));
    },

    async create(name) {
      const group = { id: crypto.randomUUID(), name: requireText(name, 'Group name', 'group-name-required') };
      const t = now();
      await db.run('INSERT INTO deck_groups (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)', [group.id, group.name, t, t]);
      return group;
    },

    async rename(id, name) {
      const text = requireText(name, 'Group name', 'group-name-required');
      await db.transaction(async (tx) => {
        await tx.run('UPDATE deck_groups SET name = ? WHERE id = ?', [text, id]);
        await touchGroup(tx, id, now());
      });
    },

    async delete(id) {
      return db.transaction(async (tx) => {
        const [r] = await tx.query<Row>('SELECT * FROM deck_groups WHERE id = ?', [id]);
        if (!r) return undefined;
        const deckIds = (await tx.query<Row>('SELECT deck_id FROM deck_group_members WHERE group_id = ?', [id])).map((m) => m.deck_id as string);
        await tx.run('DELETE FROM deck_group_members WHERE group_id = ?', [id]);
        await tx.run('DELETE FROM deck_groups WHERE id = ?', [id]);
        return { id, name: r.name as string, sortOrder: r.sort_order as number | null, createdAt: r.created_at as number, updatedAt: r.updated_at as number, deckIds };
      });
    },

    async restore(g) {
      await db.transaction(async (tx) => {
        // It counts as just edited, so the person's other devices take it back too.
        await tx.run('INSERT OR IGNORE INTO deck_groups (id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [g.id, g.name, g.sortOrder, g.createdAt, Math.max(g.updatedAt + 1, now())]);
        for (const deckId of g.deckIds) await tx.run('INSERT OR IGNORE INTO deck_group_members (deck_id, group_id) SELECT id, ? FROM decks WHERE id = ?', [g.id, deckId]);
      });
    },

    async move(deckId, groupId) {
      await db.transaction(async (tx) => {
        const was = (await tx.query<Row>('SELECT group_id FROM deck_group_members WHERE deck_id = ?', [deckId]))[0]?.group_id as string | undefined;
        if ((was ?? null) === groupId) return;
        await tx.run('DELETE FROM deck_group_members WHERE deck_id = ?', [deckId]);
        if (groupId) await tx.run('INSERT INTO deck_group_members (deck_id, group_id) VALUES (?, ?)', [deckId, groupId]);
        const t = now();
        for (const g of [was, groupId]) if (g) await touchGroup(tx, g, t);
      });
    },

    async top() {
      return (await db.query<Row>(`SELECT id FROM (
          SELECT id, name AS title, sort_order, 0 AS kind FROM deck_groups
          UNION ALL
          SELECT id, title, sort_order, 1 AS kind FROM decks WHERE id NOT IN (SELECT deck_id FROM deck_group_members)
        ) ORDER BY (sort_order IS NOT NULL), sort_order, kind, title COLLATE NOCASE`)).map((r) => r.id as string);
    },

    async arrange(orderedIds) {
      // One numbering for both, so they can be mixed. Not touching updated_at: the order stays on this device.
      await db.transaction(async (tx) => {
        for (const [position, id] of orderedIds.entries()) for (const table of ['deck_groups', 'decks']) await tx.run(`UPDATE ${table} SET sort_order = ? WHERE id = ?`, [position, id]);
      });
    },
  };
}
