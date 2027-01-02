import { useCallback, useEffect, useState } from 'react';
import { prefersReducedMotion } from './motion';

const KEY = 'sbm-cards-tab-used';
const used = () => { try { return localStorage.getItem(KEY) === 'yes'; } catch { return true; } }; // (nowhere to remember it: better never than forever)
/** When the icon moves, after the home screen opens: a few times, then it rests until the next visit. */
const TIMES_MS = [1500, 6500, 11500];
const LENGTH_MS = 800;

/**
 * The Collections tab also shows the cards, which nothing on it says. Until the person has switched to the cards once, its icon gives a small wiggle a few
 * times whenever the home screen opens; after that, never again on this device. `ready`: the tab is on the screen with nothing over it.
 */
export function useTabHint(ready: boolean): { wiggling: boolean; found: () => void } {
  const [wiggling, setWiggling] = useState(false);
  useEffect(() => {
    if (!ready || used() || prefersReducedMotion()) return;
    const timers = TIMES_MS.flatMap((at) => [setTimeout(() => setWiggling(true), at), setTimeout(() => setWiggling(false), at + LENGTH_MS)]);
    return () => { timers.forEach(clearTimeout); setWiggling(false); };
  }, [ready]);
  const found = useCallback(() => { try { localStorage.setItem(KEY, 'yes'); } catch { /* not remembered */ } }, []);
  return { wiggling, found };
}
