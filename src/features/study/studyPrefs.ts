import type { SettingsRepository } from '../../data/repositories/settingsRepository';

/** What tapping a collection shows: the study screen, or its list of cards (with a Study button floating over it). */
export const OPEN_TO = ['study', 'cards'] as const;
export type OpenTo = (typeof OPEN_TO)[number];
/** The way to study that starts by itself, or "ask": the "How do you want to study?" screen every time. */
export const STUDY_WITH = ['ask', 'flashcard', 'type', 'blanks', 'speak'] as const;
export type StudyWith = (typeof STUDY_WITH)[number];
export interface StudyPrefs { openTo: OpenTo; studyWith: StudyWith }

/** Both are kept on this device only (not in the account): a phone may be for Speak and a computer for typing. */
export const OPEN_TO_KEY = 'open_collections_to';
export const STUDY_WITH_KEY = 'study_with';
export const DEFAULT_PREFS: StudyPrefs = { openTo: 'study', studyWith: 'ask' };

export async function loadStudyPrefs(settings: SettingsRepository): Promise<StudyPrefs> {
  const [openTo, studyWith] = await Promise.all([settings.get<OpenTo>(OPEN_TO_KEY), settings.get<StudyWith>(STUDY_WITH_KEY)]);
  return {
    openTo: OPEN_TO.find((o) => o === openTo) ?? DEFAULT_PREFS.openTo,
    studyWith: STUDY_WITH.find((s) => s === studyWith) ?? DEFAULT_PREFS.studyWith,
  };
}

/** Where studying a collection starts. With nothing left for today it is always the collection's own screen, which says so and offers more practice. */
export const studyPath = (id: string, due: number, { studyWith }: StudyPrefs) => (studyWith === 'ask' || due === 0 ? `/collections/${id}` : `/collections/${id}/study/${studyWith}`);

/** Where tapping a collection goes. An empty one always opens its own screen, which asks for a first card. */
export function collectionPath(d: { id: string; due: number; cardCount: number }, prefs: StudyPrefs): string {
  if (d.cardCount === 0) return `/collections/${d.id}`;
  return prefs.openTo === 'cards' ? `/collections/${d.id}/cards` : studyPath(d.id, d.due, prefs);
}
