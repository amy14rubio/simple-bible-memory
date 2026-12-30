-- Groups of collections on the home screen (off unless turned on in Settings). One level only, and a collection is in one group at most.
--   deck_group_members.deck_id has no link to decks on purpose: the account can tell this device about a group before it has all of its collections.
--   sort_order is the person's order on this device, like a collection's: it is not part of the account backup.
CREATE TABLE deck_groups (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  sort_order INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE deck_group_members (
  deck_id  TEXT PRIMARY KEY,
  group_id TEXT NOT NULL REFERENCES deck_groups(id) ON DELETE CASCADE
);
CREATE INDEX idx_deck_group_members_group ON deck_group_members(group_id);

-- An app from before groups skipped any the account sent it. Asking the account for everything once more brings them.
DELETE FROM account_sync_meta WHERE key LIKE 'fullpull:%';
