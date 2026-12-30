import type { SettingsRepository } from '../../data/repositories/settingsRepository';
import { GROUPS_ON_KEY } from '../../domain/account/items';

/** Groups are off unless turned on in Settings. Turning them off only hides them: they are kept for when they are turned on again. */
export const loadGroupsOn = async (settings: SettingsRepository) => (await settings.get<number>(GROUPS_ON_KEY)) === 1;
export const saveGroupsOn = (settings: SettingsRepository, on: boolean) => settings.set(GROUPS_ON_KEY, on ? 1 : 0);

const FOLDED = 'sbm-folded-groups';
/** Which groups are folded: remembered on this device (a convenience only: if storage is unavailable they are simply open). */
export function loadFolded(): ReadonlySet<string> {
  try { const ids: unknown = JSON.parse(localStorage.getItem(FOLDED) ?? '[]'); return new Set(Array.isArray(ids) ? ids.filter((i) => typeof i === 'string') : []); } catch { return new Set(); }
}
export function saveFolded(ids: ReadonlySet<string>) {
  try { localStorage.setItem(FOLDED, JSON.stringify([...ids])); } catch { /* not remembered */ }
}
