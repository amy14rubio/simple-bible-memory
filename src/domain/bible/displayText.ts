/**
 * How a verse is shown and practiced: exactly as its publisher has it, quotation marks included, even one whose partner is in another verse
 * (Acts 4:12, John 5:24). The words and the punctuation of Scripture are never changed. Only slips in the spacing are tidied, as they come from the
 * Bible service: a paragraph sign (¶), a space after an opening mark ("“ Blessed are"), two spaces in a row, a space before a comma or a full stop.
 * (A space before ; : ! ? is right in French, so it stays.) Text someone typed or imported is saved as it is; this is only how it is shown.
 */
export const displayText = (text: string): string =>
  text
    .replace(/¶[^\S\n]*/g, '')
    .replace(/[^\S\n\u00a0\u202f]{2,}/g, ' ')
    .replace(/([^.\s]) +([,.])(?!\s*\.)/g, '$1$2') // (not the dots of ". . .")
    .replace(/(^|[\s([{—–“‘«¿¡])([“‘]) (?=[\p{L}\p{N}])/gu, '$1$2') // (only where the mark opens: in German “ closes)
    .trim();

/** The same card with its verse as it is shown. */
export const withDisplayText = <C extends { verseText: string }>(card: C): C => {
  const verseText = displayText(card.verseText);
  return verseText === card.verseText ? card : { ...card, verseText };
};
