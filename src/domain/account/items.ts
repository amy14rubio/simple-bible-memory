import { fingerprint } from '../../features/sharing/fingerprint';
import { isLicensed } from '../bible/sources';

/**
 * What is kept in a person's account: their decks, the groups they keep them in, their cards (and which deck each is in), the study schedule of each
 * card, and a few study settings. Review history is not kept. Each thing is one "item" with a fixed shape, so two devices
 * can compare them: the one changed most recently wins.
 */
export type Entity = 'deck' | 'group' | 'card' | 'schedule' | 'setting';
/** Decks first, then groups and cards (which point at decks), then schedules (which point at cards). */
export const ENTITY_ORDER: Entity[] = ['deck', 'group', 'card', 'schedule', 'setting'];
/**
 * Only study settings follow the account (how the app looks, in theme, font and language, stays per device), and so does having agreed to
 * the community rules (`terms_accepted`: the rules version agreed to; the item's own date says when), so signing in on a new phone does not ask again.
 * `started_at` is the day the person started (see below), so "Days since starting" is the same on every device.
 * `groups_on` (1 or 0): whether collections are shown in their groups, which are in the account too.
 */
export const GROUPS_ON_KEY = 'groups_on';
export const SETTING_KEYS = ['new_cards_per_day', 'card_kinds', 'blank_difficulty', 'terms_accepted', 'started_at', GROUPS_ON_KEY] as const;

/**
 * When the person started (ms). Between two devices the EARLIEST must win, not the one saved last. Items are settled by `updatedAt` (the larger wins, here
 * and in the account's own rules), so this one's `updatedAt` is not a clock time: it counts back from a fixed day, and an earlier start is a larger number.
 */
export const STARTED_KEY = 'started_at';
const FAR_AHEAD = Date.UTC(2100, 0, 1);
export const startedUpdatedAt = (startedAt: number): number => FAR_AHEAD - startedAt;
export const CARD_KINDS = ['recall', 'identify'] as const;

/**
 * The version of the format items are saved in (the shape of each deck, card, schedule and setting). Every item sent to the
 * account carries it as `v`. An item saved before there was a `v` counts as version 1.
 * RAISE IT whenever an item's shape changes in a way an older app would misread (see docs/data-compatibility.md).
 * 2: a card can carry its own `translation`, and a card in a licensed translation is saved WITHOUT its text (`verseText` is empty:
 *    the text is fetched again on each device from the publisher, never kept in the account).
 * (Groups did not raise it: a group is a new kind of item, which an app from before groups does not look at.)
 * An app that meets an item with a higher `v` than its own leaves that item completely alone, so it can never damage it.
 */
export const SCHEMA_VERSION = 2;
/** Marks, in the "last agreed" record, an item the account holds in a newer format than this app understands ("newer:2"). */
export const NEWER = 'newer:';

export type Doc = Record<string, string | number | boolean | null | string[] | { deckId: string; addedAt: number }[]>;
export interface Item { entity: Entity; id: string; updatedAt: number; doc: Doc; hash: string }

export const itemKey = (entity: Entity, id: string) => `${entity}~${id}`;
export function parseKey(key: string): { entity: Entity; id: string } | null {
  const i = key.indexOf('~');
  const entity = key.slice(0, i) as Entity;
  return i > 0 && ENTITY_ORDER.includes(entity) && i < key.length - 1 ? { entity, id: key.slice(i + 1) } : null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const strOrNull = (v: unknown) => (v === null || v === undefined ? null : typeof v === 'string' ? v : undefined);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : num(v));
const has = (o: Record<string, unknown>) => !Object.values(o).includes(undefined);

/**
 * Puts an item's data into its one canonical shape (fixed fields, fixed order), or returns null if it does not look right
 * (so something odd in the account can never crash or corrupt this device). The same function is used for what is on the
 * device and what comes from the account, so their fingerprints can be compared.
 */
export function canonical(entity: Entity, id: string, raw: unknown): Doc | null {
  if (!isObj(raw)) return null;
  let doc: Record<string, unknown>;
  if (entity === 'deck') {
    doc = { title: str(raw.title), description: strOrNull(raw.description), translation: strOrNull(raw.translation), language: strOrNull(raw.language), publishId: strOrNull(raw.publishId), importedFrom: strOrNull(raw.importedFrom), createdAt: num(raw.createdAt), updatedAt: num(raw.updatedAt) };
  } else if (entity === 'group') {
    const decks = Array.isArray(raw.decks) && raw.decks.every((d) => typeof d === 'string') ? [...new Set(raw.decks as string[])].sort() : undefined;
    doc = { name: str(raw.name), decks, createdAt: num(raw.createdAt), updatedAt: num(raw.updatedAt) };
  } else if (entity === 'card') {
    const decks = Array.isArray(raw.decks)
      ? raw.decks.map((d) => (isObj(d) && str(d.deckId) !== undefined && num(d.addedAt) !== undefined ? { deckId: d.deckId as string, addedAt: d.addedAt as number } : undefined))
      : undefined;
    const translation = strOrNull(raw.translation);
    // A licensed text is never part of the account, whatever the device (or the account) holds: only the reference and translation are.
    const verseText = isLicensed(translation) ? '' : str(raw.verseText);
    doc = { reference: str(raw.reference), verseText, note: strOrNull(raw.note), createdAt: num(raw.createdAt), updatedAt: num(raw.updatedAt), decks: decks && !decks.includes(undefined) ? [...(decks as { deckId: string; addedAt: number }[])].sort((a, b) => (a.deckId < b.deckId ? -1 : a.deckId > b.deckId ? 1 : 0)) : undefined };
    if (translation) doc.translation = translation; // only when set, so cards saved before this existed keep their fingerprint
  } else if (entity === 'schedule') {
    const kind = str(raw.kind);
    doc = {
      cardId: str(raw.cardId), kind: kind && (CARD_KINDS as readonly string[]).includes(kind) ? kind : undefined,
      due: num(raw.due), stability: num(raw.stability), difficulty: num(raw.difficulty), state: num(raw.state), reps: num(raw.reps), lapses: num(raw.lapses),
      learningSteps: num(raw.learningSteps), scheduledDays: num(raw.scheduledDays), lastReview: numOrNull(raw.lastReview), version: str(raw.version), updatedAt: num(raw.updatedAt),
    };
    if (doc.cardId !== undefined && itemKey('schedule', `${doc.cardId}~${doc.kind}`) !== itemKey('schedule', id)) return null;
  } else {
    const value = typeof raw.value === 'string' || typeof raw.value === 'number' ? raw.value : undefined;
    doc = { key: str(raw.key), value, updatedAt: num(raw.updatedAt) };
    if (!(SETTING_KEYS as readonly string[]).includes(doc.key as string) || doc.key !== id) return null;
  }
  return has(doc) ? (doc as Doc) : null;
}

export const hashOf = (doc: Doc) => fingerprint(JSON.stringify(doc));

export function makeItem(entity: Entity, id: string, raw: unknown): Item | null {
  const doc = canonical(entity, id, raw);
  return doc ? { entity, id, doc, updatedAt: doc.updatedAt as number, hash: hashOf(doc) } : null;
}

/** Which of two versions of the same thing wins: the one changed most recently; if exactly equal, the larger fingerprint (so every device picks the same). */
export function remoteWins(remote: { updatedAt: number; hash: string }, local: { updatedAt: number; hash: string }): boolean {
  return remote.updatedAt !== local.updatedAt ? remote.updatedAt > local.updatedAt : remote.hash > local.hash;
}

/**
 * What the account's rules (firestore.rules, "A person's own backup") accept. They are a mirror of those rules, so that when the account refuses
 * something this device can say WHICH thing and WHY, instead of the whole backup quietly stopping. (A test checks these numbers against the rules file.)
 */
export const BACKUP_LIMITS = { name: 200, description: 2000, reference: 200, verseText: 20000, note: 2000, collectionsPerCard: 50, collectionsPerGroup: 500 } as const;
export type BackupProblem = 'name-empty' | 'name-too-long' | 'description-too-long' | 'reference-empty' | 'reference-too-long' | 'text-empty' | 'text-too-long' | 'note-too-long' | 'too-many-collections' | 'other';

/** Why the account would refuse this item (the first reason found), or null when nothing about it breaks a rule that can be checked here. */
export function backupProblem(entity: Entity, doc: Doc): BackupProblem | null {
  const len = (v: unknown) => (typeof v === 'string' ? v.length : 0);
  if (entity === 'deck') {
    if (len(doc.title) < 1) return 'name-empty';
    if (len(doc.title) > BACKUP_LIMITS.name) return 'name-too-long';
    if (len(doc.description) > BACKUP_LIMITS.description) return 'description-too-long';
  } else if (entity === 'group') {
    if (len(doc.name) < 1) return 'name-empty';
    if (len(doc.name) > BACKUP_LIMITS.name) return 'name-too-long';
    if (Array.isArray(doc.decks) && doc.decks.length > BACKUP_LIMITS.collectionsPerGroup) return 'too-many-collections';
  } else if (entity === 'card') {
    if (len(doc.reference) < 1) return 'reference-empty';
    if (len(doc.reference) > BACKUP_LIMITS.reference) return 'reference-too-long';
    if (len(doc.verseText) > BACKUP_LIMITS.verseText) return 'text-too-long';
    if (len(doc.verseText) < 1 && !isLicensed(typeof doc.translation === 'string' ? doc.translation : null)) return 'text-empty';
    if (len(doc.note) > BACKUP_LIMITS.note) return 'note-too-long';
    if (Array.isArray(doc.decks) && doc.decks.length > BACKUP_LIMITS.collectionsPerCard) return 'too-many-collections';
  }
  return null;
}
