/** The id used in the address for "All collections": /collections/all/cards. */
export const ALL_DECKS = 'all';

/**
 * Is this the Cards side of the first bottom tab: every card, or one collection picked from there (the mark travels with the address)? A collection's card
 * list opened from its menu is not: it is a screen of its own, with a back arrow.
 */
export function inCardsTab({ pathname, state }: { pathname: string; state: unknown }): boolean {
  if (pathname === `/collections/${ALL_DECKS}/cards`) return true;
  return /^\/collections\/[^/]+\/cards$/.test(pathname) && !!(state as { cardsTab?: boolean } | null)?.cardsTab;
}
