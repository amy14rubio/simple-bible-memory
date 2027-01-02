import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { scroller } from '../../app/scroller';
import { Attribution } from '../bible/Attribution';
import type { Card } from '../../domain/types';
import { checkReference } from '../../domain/study/identify';
import { paintComparison } from '../../domain/study/compare';
import { buildCitationChoices } from '../../domain/study/choices';
import type { Rating } from '../../domain/study/rating';
import { Button, GrowingTextarea } from '../../components/ui';
import { ActionBar, RatingBar } from './RatingBar';
import { useI18n } from '../../i18n/I18nProvider';
import { PaintedText } from './PaintedText';
import { AnswerRegion } from './AnswerRegion';
import { useVerseLang } from './verseLang';
import { keepCaretInView } from './keepInView';
import { CARD_PROMPT_ID, CardPrompt } from './cardPosition';
import { useCardWordStudy } from '../wordstudy/useCardWordStudy';

interface ModeProps {
  card: Card;
  intervals?: Record<Rating, string>;
  onRate: (r: Rating) => void;
}

/** The passage. With `study`, holding a word of it opens word study (only offered once the reference has been shown, which the drawer would give away). */
const Passage = ({ text, code, study }: { text: string; code: string | null; study?: ReturnType<typeof useCardWordStudy> }) => {
  const lang = useVerseLang();
  return (
    <>
      <blockquote lang={lang} {...study?.press} className={`scripture whitespace-pre-line text-center text-xl`}>{text}</blockquote>
      <Attribution code={code} compact className="text-center" />
    </>
  );
};

/** Identify card, Flashcard mode: see the passage, recall the verse, reveal, rate. */
export function IdentifyFlashcard({ card, intervals, onRate }: ModeProps) {
  const { t } = useI18n();
  const study = useCardWordStudy(card);
  const [revealed, setRevealed] = useState(study.reopened);
  const lang = useVerseLang();
  return (
    <>
      <CardPrompt prompt={t('study.promptName')} />
      <div className="flex flex-1 flex-col items-center justify-center gap-8 py-8 text-center">
        <Passage text={card.verseText} code={card.translationCode} study={revealed ? study : undefined} />
        {revealed && (
          <AnswerRegion labelOnly label={`${t('study.answer')}: ${card.reference}`} className="space-y-1">
            <p lang={lang} className="font-serif text-3xl font-medium tracking-tight">{card.reference}</p>
          </AnswerRegion>
        )}
      </div>
      {study.drawer}
      <ActionBar>
        {revealed ? <RatingBar intervals={intervals} onRate={onRate} /> : <Button className="w-full" onClick={() => setRevealed(true)} autoFocus aria-describedby={CARD_PROMPT_ID}>{t('study.showAnswer')}</Button>}
      </ActionBar>
    </>
  );
}

type TypeResult = { typed: string; correct: boolean; suggestedRating: Rating; painted: ReturnType<typeof paintComparison> } | { revealedOnly: true };

const grade = (reference: string, typed: string): TypeResult => (typed.trim() ? { typed: typed.trim(), ...checkReference(reference, typed), painted: paintComparison(reference, typed) } : { revealedOnly: true });

/** Longer than any phone takes to bring its keyboard up and settle. */
const KEYBOARD_OPENS_MS = 2000;

/** Identify card, Type mode: see the passage and type which verse it is. One "Show answer" button. */
export function IdentifyType({ card, intervals, onRate }: ModeProps) {
  const { t } = useI18n();
  const answer = useRef<string>(undefined); // kept while the person is at this card's Interlinear page
  const study = useCardWordStudy(card, () => answer.current);
  const [typed, setTyped] = useState(study.kept ?? '');
  answer.current = typed;
  const [result, setResult] = useState<TypeResult | undefined>(() => (study.reopened ? grade(card.reference, typed) : undefined));
  const lang = useVerseLang();
  const box = useRef<HTMLDivElement>(null);
  // The card opens at the start of its passage, ready to write in (on a phone the keyboard opens). The box is below the passage, so under a long one it is
  // out of sight, and as the keyboard opens the phone would scroll down to it: the screen is held at the top until that is over, or the person does something.
  const release = useRef(() => {});
  useLayoutEffect(() => {
    const area = scroller();
    area.scrollTop = 0;
    box.current?.querySelector('textarea')?.focus({ preventScroll: true });
    const hold = () => { if (area.scrollTop > 0) area.scrollTop = 0; };
    const theirs = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;
    const stop = () => { clearTimeout(timer); area.removeEventListener('scroll', hold); theirs.forEach((e) => window.removeEventListener(e, stop, true)); };
    const timer = setTimeout(stop, KEYBOARD_OPENS_MS);
    area.addEventListener('scroll', hold);
    theirs.forEach((e) => window.addEventListener(e, stop, { capture: true, passive: true }));
    release.current = stop;
    return stop;
  }, []);
  // Writing brings the box into view.
  useLayoutEffect(() => { if (typed) { release.current(); keepCaretInView(box.current?.querySelector('textarea') ?? null); } }, [typed]);

  const check = () => setResult(grade(card.reference, typed));

  return (
    <>
      <div className="flex flex-1 flex-col gap-6 pt-6">
        <CardPrompt prompt={t('study.promptName')} />
        <Passage text={card.verseText} code={card.translationCode} study={result ? study : undefined} />
        {!result ? (
          <div ref={box} className="space-y-2">
            <label htmlFor="typed-reference" className="sr-only">{t('identify.inputLabel')}</label>
            <GrowingTextarea
              id="typed-reference"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); check(); } }}
              placeholder={t('identify.placeholder')}
              aria-describedby={CARD_PROMPT_ID}
              autoCapitalize="words"
              autoCorrect="off"
              spellCheck={false}
              className="text-center"
            />
          </div>
        ) : (
          <AnswerRegion
            labelOnly
            className="space-y-5 text-center"
            label={
              'correct' in result
                ? result.correct ? `${t('common.correct')}. ${card.reference}` : t('identify.wrongSummary', { typed: result.typed, answer: card.reference })
                : `${t('study.answer')}: ${card.reference}`
            }
          >
            {'correct' in result && !result.correct && (
              <div className="space-y-1">
                <h2 className="text-sm font-medium text-muted">{t('identify.yourAnswer')}</h2>
                <p lang={lang} className="font-serif text-3xl font-medium tracking-tight"><PaintedText segments={result.painted.typed} side="typed" /></p>
              </div>
            )}
            <div className="space-y-1">
              {'correct' in result && !result.correct && <h2 className="text-sm font-medium text-muted">{t('type.correctVerse')}</h2>}
              <p lang={lang} className="font-serif text-3xl font-medium tracking-tight">
                {'correct' in result ? (
                  result.correct ? <span className="text-good">{card.reference}</span> : <PaintedText segments={result.painted.expected} side="expected" />
                ) : card.reference}
              </p>
            </div>
          </AnswerRegion>
        )}
      </div>
      {study.drawer}
      <ActionBar>
        {!result ? (
          <Button className="w-full" onClick={check}>{t('study.showAnswer')}</Button>
        ) : (
          <RatingBar suggested={'correct' in result ? result.suggestedRating : 1} intervals={intervals} onRate={onRate} />
        )}
      </ActionBar>
    </>
  );
}

/**
 * Identify card, Blanks mode: the verse is the blank, and you choose it from several options.
 * Falls back to typing when there are not enough options to make a fair choice.
 */
export function IdentifyChoice({ card, references, sessionSeed: thisSession, intervals, onRate }: ModeProps & { references: string[]; sessionSeed: string }) {
  const { t } = useI18n();
  // Back from this card's Interlinear page: the same options in the same order, with the one that was chosen.
  const answer = useRef<{ sessionSeed: string; picked?: string }>(undefined);
  const study = useCardWordStudy(card, () => answer.current);
  const sessionSeed = study.kept?.sessionSeed ?? thisSession;
  const choices = useMemo(
    () => buildCitationChoices({ correct: card.reference, others: references.filter((r) => r !== card.reference), seed: `${sessionSeed}:${card.id}` }),
    [card, references, sessionSeed],
  );
  const [picked, setPicked] = useState(study.kept?.picked);
  answer.current = { sessionSeed, picked };
  const lang = useVerseLang();
  if (!choices) return <IdentifyType card={card} intervals={intervals} onRate={onRate} />;

  const correct = picked === card.reference;
  return (
    <>
      <div className="flex flex-1 flex-col gap-6 pt-6">
        <CardPrompt prompt={t('study.promptChoose')} />
        <Passage text={card.verseText} code={card.translationCode} study={picked === undefined ? undefined : study} />
      </div>
      {study.drawer}
      {picked !== undefined && <AnswerRegion label={correct ? `${t('common.correct')}. ${card.reference}` : t('identify.wrongChoice', { answer: card.reference })} />}
      {/* The options are pinned at the bottom (like the word bank), so a long passage scrolls above them and they never sit against the edge. */}
      <ActionBar>
        <div data-coach="verse-options" role="group" aria-label={t('identify.choose')} aria-describedby={CARD_PROMPT_ID} className="grid max-h-[45dvh] gap-2 overflow-y-auto">
          {choices.map((c) => {
            const isRight = c === card.reference;
            const state = picked === undefined ? 'idle' : isRight ? 'right' : c === picked ? 'wrong' : 'other';
            return (
              <button
                key={c}
                type="button"
                disabled={picked !== undefined}
                aria-pressed={c === picked}
                onClick={() => setPicked(c)}
                className={`flex min-h-12 items-center justify-between gap-3 rounded-lg border px-4 text-left font-serif text-lg disabled:opacity-100 ${
                  state === 'right' ? 'border-2 border-good text-good' : state === 'wrong' ? 'border-2 border-again text-again' : 'border-border'
                } ${state === 'idle' ? 'hover:bg-surface' : ''} ${state === 'other' ? 'text-muted' : ''}`}
              >
                <span lang={lang}>{c}</span>
                {/* color is the visible signal; screen readers get the words */}
                {state === 'right' && <span className="sr-only">{t('common.correct')}</span>}
                {state === 'wrong' && <span className="sr-only">{t('identify.yourAnswer')}</span>}
              </button>
            );
          })}
        </div>
        {picked !== undefined && <RatingBar suggested={correct ? 3 : 1} intervals={intervals} onRate={onRate} />}
      </ActionBar>
    </>
  );
}
