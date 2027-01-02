import { describe, expect, it } from 'vitest';
import { displayText, withDisplayText } from './displayText';
import { STARTER_TEXT } from '../starter/starterText';

describe('the text of a verse is never changed', () => {
  it.each([
    ['a speech that began in an earlier verse (Acts 4:12)', 'There is salvation in no one else, by which we must be saved!”'],
    ['a speech that ends in a later verse (John 5:24)', '“Most certainly I tell you, he who hears my word has eternal life.'],
    ['one quotation inside another', '“Go and tell them, ‘Isaiah said, “Prepare the way.”’”'],
    ['straight marks', '"Most certainly I tell you.'],
    ['French, with its spaces', 'Il dit : « Je suis le chemin ! »'],
    ['German', 'der Weg.“ Und er ging'],
    ['an apostrophe', 'Now the Jews’ feast was near.'],
    ['an ellipsis', 'and he said . . . nothing'],
    ['lines', 'one line\nand the next'],
  ])('%s', (_, text) => expect(displayText(text)).toBe(text));

  it('the starter collection: every mark and every word is there, in order', () => {
    const noSpaces = (s: string) => s.replace(/\s/g, '');
    for (const { cards } of Object.values(STARTER_TEXT)) for (const c of cards) expect(noSpaces(displayText(c.verseText))).toBe(noSpaces(c.verseText));
  });
});

describe('slips in the spacing are tidied', () => {
  it.each([
    ['“ Blessed are the poor.”', '“Blessed are the poor.”'],
    ['were told, ‘ You shall not murder.’', 'were told, ‘You shall not murder.’'],
    ['pallet and walk.’  ” They asked', 'pallet and walk.’ ” They asked'],
    ['pottery. ¶Now then, you kings', 'pottery. Now then, you kings'],
    ['in the Lord , always .', 'in the Lord, always.'],
  ])('%s', (text, shown) => expect(displayText(text)).toBe(shown));
});

it('a card with nothing to change is handed back as it is', () => {
  const card = { id: 'a', verseText: '“Jesus wept.' };
  expect(withDisplayText(card)).toBe(card);
  expect(withDisplayText({ id: 'a', verseText: 'Jesus  wept.”' })).toEqual({ id: 'a', verseText: 'Jesus wept.”' });
});
