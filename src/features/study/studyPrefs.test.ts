import { describe, expect, it } from 'vitest';
import type { SettingsRepository } from '../../data/repositories/settingsRepository';
import { collectionPath, loadStudyPrefs, studyPath } from './studyPrefs';

const saved = (values: Record<string, unknown>) => ({ get: async (key: string) => values[key] }) as unknown as SettingsRepository;
const deck = { id: 'a', due: 3, cardCount: 5 };

describe('study preferences', () => {
  it('start as they always were: the study screen, asking every time', async () => {
    expect(await loadStudyPrefs(saved({}))).toEqual({ openTo: 'study', studyWith: 'ask' });
    expect(await loadStudyPrefs(saved({ open_collections_to: 'nonsense', study_with: 7 }))).toEqual({ openTo: 'study', studyWith: 'ask' });
    expect(await loadStudyPrefs(saved({ open_collections_to: 'cards', study_with: 'type' }))).toEqual({ openTo: 'cards', studyWith: 'type' });
  });
  it('decide where a collection opens', () => {
    expect(collectionPath(deck, { openTo: 'study', studyWith: 'ask' })).toBe('/collections/a');
    expect(collectionPath(deck, { openTo: 'study', studyWith: 'type' })).toBe('/collections/a/study/type');
    expect(collectionPath(deck, { openTo: 'cards', studyWith: 'type' })).toBe('/collections/a/cards');
  });
  it('never start a session with nothing in it', () => {
    expect(collectionPath({ ...deck, due: 0 }, { openTo: 'study', studyWith: 'type' })).toBe('/collections/a');
    expect(collectionPath({ id: 'a', due: 0, cardCount: 0 }, { openTo: 'cards', studyWith: 'type' })).toBe('/collections/a');
    expect(studyPath('a', 0, { openTo: 'cards', studyWith: 'type' })).toBe('/collections/a');
  });
});
