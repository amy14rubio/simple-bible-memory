import { useSyncExternalStore } from 'react';

/**
 * The hands-on walkthrough: it follows the person from screen to screen and points at the real buttons, one at a time. First they practice a verse
 * (open a collection, Fill in the blanks, rate themselves), then they make a collection and add a verse to it. It joins up the guides those two forms
 * already have. It starts by itself after the welcome tour, which is what "How to use the app" in Settings opens.
 *
 * Where it is now. It lives only while the app is open: closing the app, the X, or going somewhere else entirely ends it.
 */
export type WalkthroughPhase =
  | 'open' // home: tap a collection
  | 'mode' // the collection: tap Fill in the blanks
  | 'answer' // practicing: pick the word (or the verse)
  | 'answering' // nothing on the screen until the rating buttons come
  | 'rate' // how well did you know it?
  | 'rating' // nothing on the screen until they have rated it
  | 'rated' // that is all there is to it
  | 'practicing' // nothing on the screen for as long as they keep practicing, and until they are back home
  | 'create' // home: the + button
  | 'collection' // the New collection form (its own guide runs)
  | 'add' // the new collection: tap New card
  | 'card' // the Add card form (its own guide runs)
  | 'done';

let phase: WalkthroughPhase | null = null;
const listeners = new Set<() => void>();

export const walkthroughPhase = () => phase;
export function setWalkthrough(next: WalkthroughPhase | null) {
  if (next === phase) return;
  phase = next;
  listeners.forEach((l) => l());
}
export const useWalkthroughPhase = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, walkthroughPhase);

const HOME = /^\/$/;
const NEW_COLLECTION = /^\/collections\/new$/;
const COLLECTION = /^\/collections\/(?!new$)[^/]+$/;
const STUDY = /^\/collections\/[^/]+\/study\/[^/]+$/;
const NEW_CARD = /^\/cards\/new$/;

/** Where the walkthrough goes when the person arrives on a screen: the same phase (it carries on), another one, or null (they went elsewhere, so it ends). */
export function phaseOnScreen(now: WalkthroughPhase, pathname: string): WalkthroughPhase | null {
  switch (now) {
    case 'open':
      if (pathname === '/welcome') return now; // (it begins on the last slide, on its way home)
      return HOME.test(pathname) ? now : COLLECTION.test(pathname) ? 'mode' : STUDY.test(pathname) ? 'answer' : null;
    case 'mode':
      if (HOME.test(pathname)) return 'open';
      if (COLLECTION.test(pathname)) return 'mode';
      return STUDY.test(pathname) ? 'answer' : null;
    case 'answer':
    case 'answering':
    case 'rate':
    case 'rating':
    case 'rated':
    case 'practicing':
      if (HOME.test(pathname)) return 'create'; // done practicing: on to the next part
      return STUDY.test(pathname) ? now : COLLECTION.test(pathname) ? 'practicing' : null;
    case 'create':
      if (HOME.test(pathname)) return now;
      if (COLLECTION.test(pathname) || STUDY.test(pathname)) return 'practicing'; // (back in a collection: it waits for them to come home)
      return NEW_COLLECTION.test(pathname) ? 'collection' : NEW_CARD.test(pathname) ? 'card' : null;
    case 'collection':
      if (NEW_COLLECTION.test(pathname)) return now;
      return COLLECTION.test(pathname) ? 'add' : HOME.test(pathname) ? 'done' : null; // saved, or left without saving
    case 'add':
      if (COLLECTION.test(pathname)) return now;
      return NEW_CARD.test(pathname) ? 'card' : HOME.test(pathname) ? 'done' : null;
    case 'card':
      if (NEW_CARD.test(pathname)) return now;
      return COLLECTION.test(pathname) || HOME.test(pathname) ? 'done' : null;
    case 'done':
      return HOME.test(pathname) || COLLECTION.test(pathname) ? now : null;
  }
}
