/**
 * How a verse is shown and practiced, as opposed to how it is saved (text someone typed or imported is never changed; a passage that
 * Autofill looks up is already filled in this way).
 *
 * A Bible's quotation marks belong to whole speeches: Acts 4:12 ends one that opened in verse 8, and John 5:24 opens one that
 * closes chapters later. On its own, such a verse has a mark with no partner, which reads like a typing mistake. So a quotation
 * mark whose partner is not in the same passage is left out. A pair that is all there is always kept, and whenever it is not
 * clear what a mark is (is this ’ a closing mark, or the apostrophe of "the Jews’ feast"?) it is kept too.
 */
type Group = 'double' | 'angle' | 'single' | 'corner' | 'cornerDouble';
type Role = 'open' | 'close' | /** a closing mark or an apostrophe: there is no way to tell */ 'maybe-close';
interface Mark { at: number; group: Group; role: Role }

const GROUPS: Record<string, Group> = {
  '“': 'double', '”': 'double', '„': 'double', '‟': 'double', '"': 'double', '«': 'angle', '»': 'angle',
  '‘': 'single', '’': 'single', '‚': 'single', "'": 'single', '「': 'corner', '」': 'corner', '『': 'cornerDouble', '』': 'cornerDouble',
};
const ALWAYS_OPEN = '„‟‚「『';
const ALWAYS_CLOSE = '」』';
const USUALLY_OPEN = '“«‘';

const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c);
const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}\p{M}]/u.test(c);
/** Something a quotation can start right after: the start, a space, a dash, or another opening mark. */
const canStartAfter = (c: string | undefined) => isSpace(c) || /[([{—–“„«‘‚¿¡]/.test(c!);
/** 'tis, 'twas, 'em: an apostrophe at the start of a word, not a quotation mark. */
const ELISION = /^['’‘](?:tis|twas|twere|twill|em|til|cause)\b/i;

function roleOf(text: string, i: number): Role | null {
  const c = text[i]!;
  const prev = text[i - 1];
  const next = text[i + 1];
  if (ALWAYS_OPEN.includes(c)) return 'open';
  if (ALWAYS_CLOSE.includes(c)) return 'close';
  if (GROUPS[c] === 'single') {
    if (isWord(prev) && isWord(next)) return null; // an apostrophe inside a word
    if (ELISION.test(text.slice(i, i + 8))) return null;
    if (c === '‘') return isWord(prev) && isSpace(next) ? 'close' : 'open';
    if (c === "'" && canStartAfter(prev) && !isSpace(next)) return 'open';
    if (isWord(prev)) return 'maybe-close';
    return isSpace(prev) && isWord(next) ? null : 'close'; // (’ before a word: a letter left out)
  }
  // Which way a mark faces depends on the language: “ opens in English and closes in German („so“), and » opens in Danish. Where it stands says which.
  if (USUALLY_OPEN.includes(c)) return !isSpace(prev) && !canStartAfter(prev) && !isWord(next) ? 'close' : 'open';
  return canStartAfter(prev) && next !== undefined && (isWord(next) || /[“„«‘‚'¿¡(]/.test(next)) ? 'open' : 'close';
}

/** Where the marks with no partner in this text are. */
function unpaired(text: string): Set<number> {
  const marks: Mark[] = [];
  for (let i = 0; i < text.length; i++) {
    const group = GROUPS[text[i]!];
    const role = group && roleOf(text, i);
    if (group && role) marks.push({ at: i, group, role });
  }
  const drop = new Set<number>();
  /** The quotations open right now, the innermost last. A speech that runs over several paragraphs opens again at each one, so one level can have several marks. */
  const open: { group: Group; at: number[]; maybeClosed: boolean }[] = [];
  const leave = (level: (typeof open)[number]) => { if (!level.maybeClosed) level.at.forEach((at) => drop.add(at)); };
  for (const m of marks) {
    if (m.role === 'open') {
      const top = open[open.length - 1];
      if (top?.group === m.group && !top.maybeClosed) top.at.push(m.at);
      else open.push({ group: m.group, at: [m.at], maybeClosed: false });
      continue;
    }
    const i = open.map((l) => l.group).lastIndexOf(m.group);
    if (m.role === 'maybe-close') { if (i >= 0) open[i]!.maybeClosed = true; continue; }
    if (i < 0) { drop.add(m.at); continue; }
    open.splice(i).slice(1).forEach(leave); // whatever was opened inside it and not closed has no partner
  }
  open.forEach(leave);
  return drop;
}

/** Leaves out the quotation marks whose partner is not in this passage, with the space that only separated them from the text. */
export function dropUnpairedQuotes(text: string): string {
  const drop = unpaired(text);
  if (drop.size === 0) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    if (!drop.has(i)) { out += text[i]; continue; }
    while (/[^\S\n]/.test(text[i + 1] ?? '') && (out === '' || /\s$/.test(out))) i++; // "“ Ask" (or a French « with its space): no gap is left behind
  }
  return out.replace(/[^\S\n]+$/gm, '');
}

/**
 * Slips in the spacing of a publisher's text, as it comes from the Bible service: a paragraph sign (¶), a space after an opening mark
 * ("“ Blessed are"), two spaces in a row, a space before a comma or a full stop. (A space before ; : ! ? is right in French, so it stays.)
 */
export function tidySpacing(text: string): string {
  const cleaned = text.replace(/¶[^\S\n]*/g, '').replace(/[^\S\n\u00a0\u202f]{2,}/g, ' ').replace(/([^.\s]) +([,.])(?!\s*\.)/g, '$1$2');
  let out = '';
  for (let i = 0; i < cleaned.length; i++) {
    const c = cleaned[i]!;
    if (c === ' ' && i > 0 && '“‘'.includes(cleaned[i - 1]!) && roleOf(cleaned, i - 1) === 'open' && isWord(cleaned[i + 1])) continue;
    out += c;
  }
  return out;
}

/** The verse as it is shown and practiced. */
export const displayText = (text: string): string => dropUnpairedQuotes(tidySpacing(text)).trim();

/** Verses of one passage that are kept apart (each with its own number): a quotation that opens in one and closes in the next is a pair. */
export const displayVerses = (verses: string[]): string[] => dropUnpairedQuotes(tidySpacing(verses.map((v) => v.replace(/\s*\n\s*/g, ' ')).join('\n'))).split('\n');

/** The same card with its verse as it is shown. */
export const withDisplayText = <C extends { verseText: string }>(card: C): C => {
  const verseText = displayText(card.verseText);
  return verseText === card.verseText ? card : { ...card, verseText };
};
