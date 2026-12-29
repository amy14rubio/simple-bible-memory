import { expect, it } from 'vitest';
import { phaseOnScreen } from './walkthrough';

it('after practicing, the next part waits for the home page', () => {
  expect(phaseOnScreen('rated', '/collections/a')).toBe('practicing');
  expect(phaseOnScreen('practicing', '/collections/a')).toBe('practicing');
  expect(phaseOnScreen('practicing', '/collections/a/study/blanks')).toBe('practicing');
  expect(phaseOnScreen('practicing', '/')).toBe('create');
  expect(phaseOnScreen('create', '/collections/new')).toBe('collection');
});
it('going somewhere else entirely ends it', () => {
  for (const phase of ['open', 'mode', 'practicing', 'create', 'add'] as const) expect(phaseOnScreen(phase, '/settings')).toBeNull();
});
