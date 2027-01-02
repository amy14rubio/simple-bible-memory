import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bibliaTodoUrl, blueLetterUrl, commentarySite, commentaryUrl, lexiconGroups, strongsNumber, versesOfReference, wordForEnglish, type OriginalWord } from './wordData';
import { wordAt } from './useLongPressWord';

const w = (pos: number, gloss: string | null, strongs = 'G0001'): OriginalWord => ({ pos, language: 'greek', text: 'x', transliteration: 'x', parsingFull: null, strongs, gloss });

describe('which verses', () => {
  it('names the verses of one chapter, and nothing else', () => {
    expect(versesOfReference('John 3:16')?.map((v) => v.verse)).toEqual([16]);
    expect(versesOfReference('Philippians 4:6-7')?.map((v) => v.verse)).toEqual([6, 7]);
    expect(versesOfReference('Juan 3:16')?.[0]).toMatchObject({ book: 'John', code: 'JHN', chapter: 3 });
    expect(versesOfReference('John 3')).toBeNull(); // a whole chapter
    expect(versesOfReference('Romans 8:38-9:2')).toBeNull(); // across chapters
    expect(versesOfReference('Hello')).toBeNull();
  });
});

describe('links', () => {
  it('writes Strong numbers the way people know them', () => {
    expect(strongsNumber('G0649')).toBe('G649');
    expect(strongsNumber('H0430')).toBe('H430');
    expect(blueLetterUrl('G0025')).toBe('https://www.blueletterbible.org/lexicon/g25/kjv/tr/0-1/');
    expect(blueLetterUrl('H0430')).toBe('https://www.blueletterbible.org/lexicon/h430/kjv/wlc/0-1/');
  });
  it('points at the verse in Bible Hub for English and StudyLight for Spanish', () => {
    const at = (r: string) => versesOfReference(r)![0]!;
    expect(commentaryUrl(at('John 3:16'))).toBe('https://biblehub.com/commentaries/john/3-16.htm');
    expect(commentaryUrl(at('Psalm 23:1'))).toBe('https://biblehub.com/commentaries/psalms/23-1.htm');
    expect(commentaryUrl(at('1 Corinthians 13:4'))).toBe('https://biblehub.com/commentaries/1_corinthians/13-4.htm');
    expect(commentaryUrl(at('Song of Solomon 1:1'))).toBe('https://biblehub.com/commentaries/songs/1-1.htm');
    expect(commentaryUrl(at('Juan 3:16'), 'es')).toBe('https://www.studylight.org/commentaries/spa/mhm/john-3.html');
    expect(commentaryUrl(at('1 Corinthians 13:4'), 'es')).toBe('https://www.studylight.org/commentaries/spa/mhm/1-corinthians-13.html');
    // the StudyLight pages that were opened by hand, one per kind of book name
    for (const [reference, page] of [['Psalm 1:1', 'psalms-1'], ['1 Chronicles 1:1', '1-chronicles-1'], ['1 Corinthians 1:1', '1-corinthians-1'], ['Acts 1:1', 'acts-1'], ['Ecclesiastes 1:1', 'ecclesiastes-1'],
      ['Lamentations 1:1', 'lamentations-1'], ['Jude 1', 'jude-1'], ['Genesis 1:1', 'genesis-1'], ['Song of Solomon 1:1', 'song-of-solomon-1'], ['Romans 5:8', 'romans-5']] as const) {
      expect(commentaryUrl(versesOfReference(reference)![0]!, 'es')).toBe(`https://www.studylight.org/commentaries/spa/mhm/${page}.html`);
    }
    expect(commentarySite('en')).toBe('Bible Hub');
    expect(commentarySite('es')).toBe('StudyLight');
  });
});

describe('La Biblia Todo (Spanish)', () => {
  it('points at the verse\'s interlinear page, by the Spanish book name without accents', () => {
    const at = (r: string) => versesOfReference(r)![0]!;
    expect(bibliaTodoUrl(at('Romans 5:8'))).toBe('https://www.bibliatodo.com/interlineal/romanos-5-8?v=RV1960');
    expect(bibliaTodoUrl(at('Génesis 1:1'))).toBe('https://www.bibliatodo.com/interlineal/genesis-1-1?v=RV1960');
    expect(bibliaTodoUrl(at('1 Corintios 13:4'))).toBe('https://www.bibliatodo.com/interlineal/1corintios-13-4?v=RV1960');
    expect(bibliaTodoUrl(at('1 Juan 1:1'))).toBe('https://www.bibliatodo.com/interlineal/1juan-1-1?v=RV1960'); // the link that works on the site
    // the addresses the site itself uses, checked by hand
    for (const [ref, slug] of [['Cantares 1:1', 'cantares'], ['Éxodo 1:1', 'exodo'], ['2 Timoteo 1:1', '2timoteo'], ['Hechos 1:1', 'hechos'], ['Apocalipsis 1:1', 'apocalipsis']] as const) {
      expect(bibliaTodoUrl(at(ref))).toBe(`https://www.bibliatodo.com/interlineal/${slug}-1-1?v=RV1960`);
    }
    expect(bibliaTodoUrl(at('Salmos 23:1'))).toBe('https://www.bibliatodo.com/interlineal/salmos-23-1?v=RV1960');
  });
});

describe('the word that was pressed', () => {
  const verse = [w(1, 'For'), w(2, null), w(3, 'God', 'G2316'), w(4, 'so'), w(5, 'loved', 'G0025'), w(6, 'the'), w(7, 'He gave', 'G1325'), w(8, 'the'), w(9, 'world')];
  it('finds the original word whose English holds it', () => {
    expect(wordForEnglish(verse, 'loved', 0.3)?.strongs).toBe('G0025');
    expect(wordForEnglish(verse, 'gave', 0.6)?.strongs).toBe('G1325'); // "He gave" is one word
    expect(wordForEnglish(verse, 'Zebra', 0.5)).toBeNull();
  });
  it('picks the nearer one when the English word is there twice', () => {
    expect(wordForEnglish(verse, 'the', 0.05)?.pos).toBe(6);
    expect(wordForEnglish(verse, 'the', 0.95)?.pos).toBe(8);
  });
});

describe('the word under a finger', () => {
  it('finds the word around a character, even at its end', () => {
    expect(wordAt('For God so loved', 9)?.word).toBe('so');
    expect(wordAt('For God so loved', 3)?.word).toBe('For');
    expect(wordAt('the world, that', 9)?.word).toBe('world');
    expect(wordAt('a  b', 2)).toBeNull();
  });
});

describe('the Spanish Greek dictionary file (UBS, CC BY-SA 4.0)', () => {
  const file = JSON.parse(readFileSync('web-data/ubs-es/greek.json', 'utf8')) as { license: string; entries: Record<string, { l: string; s: { g?: string[]; d?: string }[] }> };
  it('has the Greek words by Strong number, in Spanish, under the UBS license', () => {
    expect(file.license).toBe('CC BY-SA 4.0');
    expect(Object.keys(file.entries).length).toBeGreaterThan(5300);
    expect(file.entries['G0025']!.l.normalize('NFC')).toBe('ἀγαπάω'.normalize('NFC'));
    expect(file.entries['G0025']!.s[0]!.g).toContain('amar');
    expect(file.entries['G2316']!.s[0]!.g).toContain('Dios');
  });
  it('has no leftover UBS markup, and every entry has a sense', () => {
    for (const [code, entry] of Object.entries(file.entries)) {
      expect(code).toMatch(/^G\d{4}[a-z]?$/);
      expect(entry.s.length).toBeGreaterThan(0);
    }
    expect(JSON.stringify(file.entries)).not.toMatch(/\{[A-Z]:|\bS:\d|\d{12,}/);
  });
});

describe('the meanings of a dictionary entry', () => {
  const sense = (lemma: string, gloss: string, definition: string) => ({ lemma, transliteration: lemma, partOfSpeech: null, gloss, definition });
  const groups = (...senses: ReturnType<typeof sense>[]) => lexiconGroups({ id: 'H7462', language: 'hebrew', senses });

  it('keeps every meaning, in order, not only the first (Psalm 23:1, "my shepherd")', () => {
    const found = groups(sense('bet', 'House of Shepherds', 'a place'), sense('raah', 'to pasture', '1) to tend'), sense('raah', 'to accompany', '1) to be a friend'));
    expect(found.map((g) => [g.lemma, g.meanings.map((m) => m.gloss), g.definition])).toEqual([
      ['bet', ['House of Shepherds'], 'a place'], ['raah', ['to pasture'], '1) to tend'], ['raah', ['to accompany'], '1) to be a friend'],
    ]);
  });
  it('writes a definition that several meanings share once, with the first line of each', () => {
    expect(groups(sense('paneh', 'face: before', ': before/front\n\n1) face\n\n1a) faces'), sense('paneh', 'face', ': face\n\n1) face\n\n1a) faces'))).toEqual([
      { lemma: 'paneh', transliteration: 'paneh', meanings: [{ gloss: 'face: before', note: 'before/front' }, { gloss: 'face', note: 'face' }], definition: '1) face\n\n1a) faces' },
    ]);
  });
  it('does not list the very same meaning twice', () => {
    expect(groups(sense('Iesous', 'Jesus', 'x'), sense('Iesous', 'Jesus', 'x'), sense('Iesous', 'Joshua', 'x'))[0]!.meanings.map((m) => m.gloss)).toEqual(['Jesus', 'Joshua']);
  });
});
