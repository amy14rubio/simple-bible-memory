import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card } from '../../domain/types';
import { buildWordBank, checkCloze, generateCloze, hashSeed, isCorrectWord, wordsOf, type BankWord, type Difficulty, EXTREME_BLANK_WIDTH } from '../../domain/study/cloze';
import type { Rating } from '../../domain/study/rating';
import { ActionBar, RatingBar } from './RatingBar';
import { AnswerRegion } from './AnswerRegion';
import { useVerseLang } from './verseLang';
import { useCardPosition } from './cardPosition';
import { keepInView } from './keepInView';
import { Attribution } from '../bible/Attribution';
import { useCardWordStudy } from '../wordstudy/useCardWordStudy';
import { useI18n } from '../../i18n/I18nProvider';

/**
 * Fill in the blanks with a word bank. Blanks are filled one at a time, in order: the current blank is highlighted
 * and you tap a word. A right word simply fills in. A wrong tap fills in the CORRECT word in red, and you move on.
 * The bank always shows 8 words and is reshuffled for every blank; earlier words may come back, nothing is used up.
 * The difficulty (how many words are hidden) is set in Settings, not here.
 */
/** How many words before the blank are read aloud (the whole verse could be long). */
const SPOKEN_WORDS = 14;

export function BlanksMode({ card, sessionSeed: thisSession, difficulty, deckPassages, intervals, onRate }: {
  card: Card; sessionSeed: string; difficulty: Difficulty; deckPassages: string[]; intervals?: Record<Rating, string>; onRate: (r: Rating) => void;
}) {
  const { t } = useI18n();
  // Back from this card's Interlinear page the blanks are as they were left: the same ones (they come from the session's seed), filled in the same way.
  const answer = useRef<{ sessionSeed: string; picked: string[] }>(undefined);
  const word = useCardWordStudy(card, () => answer.current);
  const sessionSeed = word.kept?.sessionSeed ?? thisSession;
  // Blanks and bank are generated on the fly: same card + difficulty + session => same exercise, nothing stored.
  const seed = `${sessionSeed}:${card.id}:${difficulty}`;
  const segments = useMemo(() => generateCloze(card.verseText, difficulty, hashSeed(seed)), [card.verseText, difficulty, seed]);
  const blanks = useMemo(() => segments.filter((s): s is Extract<typeof s, { type: 'blank' }> => s.type === 'blank'), [segments]);
  const deckWords = useMemo(() => wordsOf(deckPassages.filter((p) => p !== card.verseText)), [deckPassages, card.verseText]);

  const [picked, setPicked] = useState<string[]>(word.kept?.picked ?? []); // the word tapped for each finished blank
  answer.current = { sessionSeed, picked };
  const [announcement, setAnnouncement] = useState('');
  const activeBlank = useRef<HTMLSpanElement>(null);
  const bankBox = useRef<HTMLDivElement>(null);
  const lang = useVerseLang();
  const position = useCardPosition();
  const step = picked.length;
  const done = step >= blanks.length;
  // A fresh, reshuffled bank for each blank.
  const bank = useMemo(() => buildWordBank({ segments, step, extraWords: deckWords, seed }), [segments, step, deckWords, seed]);

  // The verse up to the blank (what has been filled in so far, as it should read), for saying aloud.
  const textBefore = (blankId: number) => {
    let out = '';
    for (const s of segments) {
      if (s.type === 'blank') { if (s.id === blankId) break; out += s.answer; } else out += s.text;
    }
    const words = out.trim().split(/\s+/).filter(Boolean);
    return words.length > SPOKEN_WORDS ? `… ${words.slice(-SPOKEN_WORDS).join(' ')}` : words.join(' ');
  };

  // Said out loud for each blank: whether the last word was right, the verse up to the blank ("… is my, blank"), then the
  // word bank. A screen reader user hears the whole question without hunting for it. (A live region only speaks changes,
  // so it is filled in after the card is drawn; the first one waits a moment so the screen's own name is heard first.)
  const [verdict, setVerdict] = useState('');
  useEffect(() => {
    if (done) { setAnnouncement(verdict); return; }
    const intro = step === 0 && position ? `${t('study.cardPrompt', { n: position.n, total: position.total, prompt: card.reference })}. ` : '';
    const say = () => setAnnouncement(`${intro}${verdict ? `${verdict}. ` : ''}${textBefore(step)} ${t('blanks.blankWord')}. ${t('blanks.bank')}: ${bank.map((w) => w.text).join(', ')}.`.replace(/\s+/g, ' ').trim());
    const id = setTimeout(say, step === 0 ? 700 : 150);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  // A long verse does not fit on the screen next to the word bank, so each time the blank moves on, the page follows it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => keepInView(activeBlank.current)); // after the new bank has been drawn
    return () => cancelAnimationFrame(frame);
  }, [step]);

  // Each blank has brand-new buttons (see their key), so the one that was tapped is gone. Focus goes to the bank itself, never to one of its words:
  // on a word it would look like a hint.
  useEffect(() => { if (step > 0) bankBox.current?.focus({ preventScroll: true }); }, [step]);

  const tap = (chosen: BankWord) => {
    const correct = blanks[step]!.answer;
    setPicked((p) => [...p, chosen.text]);
    setVerdict(isCorrectWord(chosen.text, correct) ? t('blanks.correct', { answer: correct }) : t('blanks.wrong', { answer: correct }));
  };

  const result = done ? checkCloze(segments, picked) : null;

  return (
    <>
      {/* Nothing here can be selected: a long press would bring up the phone's copy menu over the exercise. */}
      <div className="flex-1 select-none space-y-6 pt-6 [-webkit-touch-callout:none]">
        <p lang={lang} className="text-center font-serif text-2xl font-medium tracking-tight">{card.reference}</p>
        <p lang={lang} {...(done ? word.press : {})} className="scripture whitespace-pre-line text-xl leading-[2.4]">
          {segments.map((s, i) => {
            if (s.type === 'text') return <span key={i}>{s.text}</span>;
            const width = { width: `${difficulty === 'extreme' ? EXTREME_BLANK_WIDTH : Math.max(4, s.answer.length)}ch` }; // (at Extreme every blank is the same size: its width would give away the word's length)
            if (s.id < step) {
              return isCorrectWord(picked[s.id]!, s.answer) ? (
                <span key={i}>{s.answer}</span>
              ) : (
                <span key={i} className="font-semibold text-again underline decoration-2 underline-offset-4">
                  {s.answer}<span className="sr-only">{t('blanks.youChose', { word: picked[s.id] ?? '' })}</span>
                </span>
              );
            }
            return s.id === step ? (
              <span key={i} ref={activeBlank} aria-current="step" style={width} className="mx-0.5 inline-block rounded-md border-2 border-foreground bg-surface align-baseline">
                &nbsp;<span className="sr-only">{t('blanks.current', { n: s.id + 1 })}</span>
              </span>
            ) : (
              <span key={i} style={width} className="mx-0.5 inline-block border-b-2 border-dashed border-muted align-baseline">
                &nbsp;<span className="sr-only">{t('blanks.blank', { n: s.id + 1 })}</span>
              </span>
            );
          })}
        </p>
        <Attribution code={card.translationCode} compact className="text-center" />
        <p role="status" className="sr-only">{announcement}</p>
        {result && <AnswerRegion label={t('blanks.done', { right: result.correctCount, total: result.total })} />}
      </div>

      {word.drawer}
      <ActionBar>
        {result ? (
          <RatingBar suggested={result.suggestedRating} intervals={intervals} onRate={onRate} />
        ) : (
          <>
            <div data-coach="word-bank" ref={bankBox} tabIndex={-1} role="group" aria-label={t('blanks.bank')} className="flex select-none outline-none [-webkit-touch-callout:none] max-h-[40dvh] flex-wrap justify-center gap-2 overflow-y-auto">
              {bank.map((w) => (
                <button
                  key={`${step}:${w.id}`} // new buttons for every blank: a button that lived on would finish its press animation on a word of the next bank
                  type="button"
                  onClick={() => tap(w)}
                  className="press min-h-11 rounded-lg border border-border bg-background px-3.5 font-serif text-lg hover:border-foreground"
                >
                  {w.text}
                </button>
              ))}
            </div>
          </>
        )}
      </ActionBar>
    </>
  );
}
