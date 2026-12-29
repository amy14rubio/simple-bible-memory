import { describe, expect, it } from 'vitest';
import { displayText, dropUnpairedQuotes, tidySpacing, withDisplayText, displayVerses } from './displayText';
import { STARTER_TEXT } from '../starter/starterText';
import { tokenize } from '../study/normalize';

describe('a quotation mark with no partner in the passage is left out', () => {
  const starter = (reference: string) => displayText(STARTER_TEXT.en.cards.find((c) => c.reference === reference)!.verseText);

  it('the end of a speech that began in an earlier verse (Acts 4:12)', () => {
    expect(starter('Acts 4:12')).toBe('There is salvation in no one else, for there is no other name under heaven that is given among men, by which we must be saved!');
  });
  it('the start of a speech that ends in a later verse (John 5:24, John 14:6)', () => {
    expect(starter('John 5:24')).toMatch(/^Most certainly I tell you, .* into life\.$/);
    expect(starter('John 14:6')).toMatch(/^Jesus said to him, I am the way/);
  });

  it.each([
    ['a whole quotation', 'Jesus said, “I am the bread of life.”'],
    ['two in one verse', '“Follow me,” he said. “Now!”'],
    ['one inside another', '“You have heard, ‘Don’t murder.’ But I tell you.”'],
    ['three deep', '“Go and tell them, ‘Isaiah said, “Prepare the way.” ’ ”'],
    ['a speech over several paragraphs, opened again at each', '“Blessed are the poor. “Blessed are the meek.”'],
    ['straight marks', 'He said, "Come and see."'],
    ['Spanish and French marks', 'Jesús dijo: «Yo soy». Il dit : « Je suis. »'],
    ['German marks', 'Jesus spricht: „Ich bin der Weg.“ Amen.'],
    ['Danish marks', 'Jesus sagde: »Jeg er vejen.«'],
    ['Swedish marks', 'Jesus sade: ”Jag är vägen.”'],
    ['Chinese marks', '耶稣说：“我就是道路。”'],
    ['Japanese marks', 'イエスは言われた。「わたしは道である。」'],
    ['no marks at all', 'For the wages of sin is death.'],
  ])('keeps %s', (_, text) => expect(dropUnpairedQuotes(text)).toBe(text));

  it.each([
    ['an inner one', 'It is written, ‘Man shall not live by bread alone.', 'It is written, Man shall not live by bread alone.'],
    ['both levels at the end', 'but by every word of God.’ ”', 'but by every word of God.'],
    ['both levels at the start', '“ ‘You shall love your neighbor.', 'You shall love your neighbor.'],
    ['only the one that is alone', 'saved!” They said, “What shall we do?”', 'saved! They said, “What shall we do?”'],
    ['an inner one left open in a whole quotation', '“It is written, ‘You shall not tempt.”', '“It is written, You shall not tempt.”'],
    ['a straight one', '"Most certainly I tell you.', 'Most certainly I tell you.'],
    ['Spanish and French', 'Dijo: «Yo soy el camino.', 'Dijo: Yo soy el camino.'],
    ['French with its space', '« Je suis le chemin.', 'Je suis le chemin.'],
    ['German, at the end', 'der Weg und das Leben.“', 'der Weg und das Leben.'],
    ['several paragraphs opened and never closed', '“Blessed are the poor.\n“Blessed are the meek.', 'Blessed are the poor.\nBlessed are the meek.'],
  ])('drops %s', (_, text, shown) => expect(dropUnpairedQuotes(text)).toBe(shown));

  it.each(['Now the Jews’ feast was near.', 'God’s love, the disciples’ feet', "don't, the Jews' feast", '’Tis written', "'Twas night", '“the Jews’ feast”'])('never touches an apostrophe: %s', (text) => {
    expect(dropUnpairedQuotes(text)).toBe(text);
  });
  it('keeps the closing mark after a possessive', () => {
    expect(dropUnpairedQuotes('He said, ‘It is the Jews’ feast.’')).toBe('He said, ‘It is the Jews’ feast.’');
  });
});

describe('slips in the spacing', () => {
  it.each([
    ['“ Blessed are the poor.”', '“Blessed are the poor.”'],
    ['were told, ‘ You shall not murder.’', 'were told, ‘You shall not murder.’'],
    ['pallet and walk.’  ” They asked', 'pallet and walk.’ ” They asked'],
    ['pottery. ¶Now then, you kings', 'pottery. Now then, you kings'],
    ['in the Lord , always .', 'in the Lord, always.'],
  ])('%s', (text, shown) => expect(tidySpacing(text)).toBe(shown));

  it.each(['Que ton nom soit sanctifié ; que ton règne vienne !', 'and he said . . . nothing', 'one line\nand the next', 'der Weg.“ Und er ging'])('leaves alone: %s', (text) => {
    expect(tidySpacing(text)).toBe(text);
  });
});

it('changes only marks and spaces, never a word', () => {
  for (const { cards } of Object.values(STARTER_TEXT)) for (const c of cards) {
    expect(tokenize(displayText(c.verseText)).map((t) => t.text)).toEqual(tokenize(c.verseText).map((t) => t.text));
  }
});

it('a card with nothing to change is handed back as it is', () => {
  const card = { id: 'a', verseText: 'Jesus wept.' };
  expect(withDisplayText(card)).toBe(card);
  expect(withDisplayText({ id: 'a', verseText: 'Rejoice!”' })).toEqual({ id: 'a', verseText: 'Rejoice!' });
});

it('verses kept apart: a quotation that runs from one into the next is a pair, and a mark with no partner in the passage goes', () => {
  expect(displayVerses(['He said, “Go.', 'Now!” They went.”'])).toEqual(['He said, “Go.', 'Now!” They went.']);
  expect(displayVerses(['', '“Truly I tell\nyou'])).toEqual(['', 'Truly I tell you']);
});
