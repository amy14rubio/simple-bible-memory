import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRepositories } from '../app/repositories';
import { X } from 'lucide-react';
import { Button, IconButton } from './ui';
import type { MessageKey } from '../i18n';
import { useI18n } from '../i18n/I18nProvider';
import { onboardingDisabledForTests } from '../features/onboarding/onboarding';
import { useWalkthroughPhase, walkthroughPhase } from '../features/onboarding/walkthrough';

/** The settings that remember a guide was seen (finished or closed). */
export const COACH_ADD_DONE = 'coach_add_done';
export const COACH_DECK_DONE = 'coach_deck_done';
export const COACH_SETTINGS_DONE = 'coach_settings_done';
export const COACH_FLASHCARD_DONE = 'coach_flashcard_done';
export const COACH_INTERLINEAR_DONE = 'coach_interlinear_done';
export const COACH_STATS_DONE = 'coach_stats_done';

export interface CoachStep { anchor: string; title: MessageKey; body: MessageKey; /** Only while Autofill is on (true) or off (false); a step with no value is always shown. */ autofill?: boolean }
/** In order down the screen. A step whose field is not on the screen (Autofill, when it is not offered) is left out. */
const ADD_STEPS: CoachStep[] = [
  { anchor: 'deck', title: 'coach.add.deck.title', body: 'coach.add.deck.body' },
  { anchor: 'verse', title: 'coach.add.verse.title', body: 'coach.add.verse.body' },
  { anchor: 'autofill', title: 'coach.add.autofill.title', body: 'coach.add.autofill.body' },
  { anchor: 'translation', title: 'coach.add.translation.title', body: 'coach.add.translation.body', autofill: true }, // Autofill is on: the version can be changed
  { anchor: 'passage', title: 'coach.add.passage.title', body: 'coach.add.passage.body', autofill: false }, // Autofill is off: add the verse yourself
  { anchor: 'save', title: 'coach.add.save.title', body: 'coach.add.save.body' },
];

/** The steps of the "New deck" guide: the name, the two optional fields that are only for publishing, then the check mark. */
export const DECK_STEPS: CoachStep[] = [
  { anchor: 'name', title: 'coach.deck.name.title', body: 'coach.deck.name.body' },
  { anchor: 'publish', title: 'coach.deck.publish.title', body: 'coach.deck.publish.body' },
  { anchor: 'save', title: 'coach.deck.save.title', body: 'coach.deck.save.body' },
];

/** The steps of the Settings guide, in order down the page: how it looks, the way to study, what is studied, how hard the blanks are, how many new cards, reminders, backup, the tour. */
export const SETTINGS_STEPS: CoachStep[] = [
  { anchor: 'look', title: 'coach.settings.look.title', body: 'coach.settings.look.body' },
  { anchor: 'study-with', title: 'coach.settings.studyWith.title', body: 'coach.settings.studyWith.body' },
  { anchor: 'kinds', title: 'coach.settings.kinds.title', body: 'coach.settings.kinds.body' },
  { anchor: 'blanks', title: 'coach.settings.blanks.title', body: 'coach.settings.blanks.body' },
  { anchor: 'new', title: 'coach.settings.new.title', body: 'coach.settings.new.body' },
  { anchor: 'reminders', title: 'coach.settings.reminders.title', body: 'coach.settings.reminders.body' },
  { anchor: 'backup', title: 'coach.settings.backup.title', body: 'coach.settings.backup.body' },
  { anchor: 'tour', title: 'coach.settings.tour.title', body: 'coach.settings.tour.body' },
];

/** The Interlinear guide: the Spanish text (only there when the app is in Spanish), the passage in English, then the table's rows. */
export const INTERLINEAR_STEPS: CoachStep[] = [
  { anchor: 'spanish', title: 'coach.interlinear.spanish.title', body: 'coach.interlinear.spanish.body' },
  { anchor: 'passage', title: 'coach.interlinear.passage.title', body: 'coach.interlinear.passage.body' },
  { anchor: 'row', title: 'coach.interlinear.row.title', body: 'coach.interlinear.row.body' },
];

/** The box that scrolls the element (the page itself, unless something around it has its own scrolling). */
const scrollParent = (el: HTMLElement): Element => {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const overflow = getComputedStyle(p).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement ?? document.documentElement;
};

/** An empty `form` looks across the whole screen (for a guide on a screen that is not a form). */
const find = (form: string, anchor: string) => document.querySelector<HTMLElement>(form ? `#${form} [data-coach="${anchor}"], header [data-coach="${anchor}"]` : `[data-coach="${anchor}"]`);

/** Where each guide was when its screen was left for one of its own pages (kept only while the app is open). */
const resume = new Map<string, number>();

/**
 * The first time someone opens "Add card", a short guide points at the real fields: the deck, the verse, Autofill, the passage and
 * Save. It is five short steps with no Skip button: the X (or Escape) closes it, the last button ends it, and it is remembered.
 * The "?" on the screen starts it again.
 */
export function useCoach(isNew: boolean, doneSetting: string, resumeKey?: string, /** The walkthrough has reached this screen: show the guide even if it was seen before. */ guided = false) {
  const { settings } = useRepositories();
  // Open from the start if the guide was under way when the person went into one of its own pages (even if they had seen it before and
  // replayed it with the ? button): it carries on until they close it with the X.
  const [open, setOpen] = useState(() => !!resumeKey && resume.has(resumeKey));
  useEffect(() => {
    if (!isNew || onboardingDisabledForTests()) return;
    let cancelled = false;
    void settings.get<boolean>(doneSetting).then((done) => { if (!cancelled && !done) setOpen(true); });
    return () => { cancelled = true; };
  }, [isNew, settings, doneSetting]);
  useEffect(() => { if (guided) setOpen(true); }, [guided]);
  const start = useCallback(() => setOpen(true), []);
  const close = useCallback(() => { setOpen(false); void settings.set(doneSetting, true); }, [settings, doneSetting]);
  return { open, start, close };
}
export const useAddCoach = (isNewCard: boolean) => useCoach(isNewCard, COACH_ADD_DONE, undefined, useWalkthroughPhase() === 'card' && isNewCard);
export const useDeckCoach = (isNewDeck: boolean) => useCoach(isNewDeck, COACH_DECK_DONE, undefined, useWalkthroughPhase() === 'collection' && isNewDeck);
export const useSettingsCoach = () => useCoach(true, COACH_SETTINGS_DONE, 'settings');
/**
 * The Flashcard tip is not a spotlight but a note in the middle of the screen, and it comes up the first time an answer is shown (that is when
 * holding a word makes sense). The ? button brings it back at any time.
 */
export function useFlashcardCoach() {
  const { settings } = useRepositories();
  const [open, setOpen] = useState(false);
  const start = useCallback(() => setOpen(true), []);
  const close = useCallback(() => { setOpen(false); void settings.set(COACH_FLASHCARD_DONE, true); }, [settings]);
  const answerShown = useCallback(() => {
    if (onboardingDisabledForTests() || walkthroughPhase()) return; // (one guide at a time: it waits for another day)
    void settings.get<boolean>(COACH_FLASHCARD_DONE).then((done) => { if (!done) setOpen(true); });
  }, [settings]);
  return { open, start, close, answerShown };
}
export const useInterlinearCoach = () => useCoach(true, COACH_INTERLINEAR_DONE);
export const useStatsCoach = () => useCoach(true, COACH_STATS_DONE);

export const AddCoach = ({ onClose, autofill }: { onClose: () => void; autofill: boolean }) => <Coach form="card-form" all={ADD_STEPS} autofill={autofill} doneLabel="coach.add.done" onClose={onClose} />;
/**
 * The Settings guide. Tapping a row opens that setting's own page; coming back, the guide carries on at the step it was on. Leaving
 * Settings for anywhere else (the home screen, a deck) counts as closing the guide.
 */
export function SettingsCoach({ onClose }: { onClose: () => void }) {
  const close = useCallback(() => { resume.delete('settings'); onClose(); }, [onClose]);
  useEffect(() => () => {
    const hash = window.location.hash;
    if (hash === '#/settings' || hash.startsWith('#/settings/')) return; // still here (or only re-rendered), or on a setting's page: it waits
    close();
  }, [close]);
  return <Coach form="settings-page" all={SETTINGS_STEPS} resumeKey="settings" doneLabel="coach.add.done" onClose={close} />;
}
/** A guide's note in the middle of the screen, for what is not about one button. */
export function CoachNote({ title, body, action, onAction, onClose }: { title: MessageKey; body: MessageKey; action: MessageKey; onAction: () => void; onClose: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return createPortal(
    <div className="coach-fade fixed inset-0 z-50 flex items-center justify-center bg-black/55 px-4">
      <div role="dialog" aria-labelledby="coach-title" aria-describedby="coach-body" className="relative w-[min(21rem,100%)] space-y-5 rounded-2xl border border-border bg-background px-5 pb-5 pt-6 shadow-lg">
        <IconButton label={t('common.close')} onClick={onClose} className="absolute right-2 top-2"><X size={20} aria-hidden /></IconButton>
        <div className="space-y-2 pr-8">
          <h2 id="coach-title" className="font-serif text-lg font-medium leading-tight">{t(title)}</h2>
          <p id="coach-body" className="text-[0.9375rem] leading-snug text-muted">{t(body)}</p>
        </div>
        <Button autoFocus className="w-full" onClick={onAction}>{t(action)}</Button>
      </div>
    </div>,
    document.body,
  );
}
export const FlashcardCoach = ({ onClose }: { onClose: () => void }) => <CoachNote title="coach.flashcard.reveal.title" body="coach.flashcard.reveal.body" action="coach.add.done" onAction={onClose} onClose={onClose} />;
export const InterlinearCoach = ({ onClose }: { onClose: () => void }) => <Coach form="interlinear-page" all={INTERLINEAR_STEPS} doneLabel="coach.add.done" onClose={onClose} />;
/** Statistics: one short note about what the numbers are for, not about any one of them. */
export const StatsCoach = ({ onClose }: { onClose: () => void }) => <CoachNote title="coach.stats.title" body="coach.stats.body" action="coach.add.done" onAction={onClose} onClose={onClose} />;
export const DeckCoach = ({ onClose }: { onClose: () => void }) => <Coach form="deck-form" all={DECK_STEPS} doneLabel="coach.add.done" onClose={onClose} />;

/**
 * One step of the walkthrough (see features/onboarding/walkthrough.ts): it points at one real button anywhere on the screen. With a `doneLabel` it explains
 * something, and that button says it was read. Without one it asks for an action: there is no button, and only the highlighted part can be tapped.
 */
export const Spotlight = ({ anchor, title, body, doneLabel, onDone, onClose }: CoachStep & { doneLabel?: MessageKey; onDone?: () => void; onClose: () => void }) => {
  const all = useMemo(() => [{ anchor, title, body }], [anchor, title, body]);
  return <Coach form="" all={all} doneLabel={doneLabel} onDone={onDone} onClose={onClose} />;
};

/**
 * The guide is drawn outside the screen (on the page itself), so it never slides with it, and it appears once the screen has finished arriving (300 ms),
 * so its spotlight is measured on a screen that is standing still.
 */
function Coach(props: Parameters<typeof CoachSteps>[0]) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 320); return () => clearTimeout(t); }, []);
  return ready ? createPortal(<CoachSteps {...props} />, document.body) : null;
}

function CoachSteps({ form, all, autofill, doneLabel, onDone, onClose, resumeKey }: { form: string; all: CoachStep[]; autofill?: boolean; /** Left out: the step is done by tapping the highlighted part, and nothing else can be tapped. */ doneLabel?: MessageKey; /** The last button, when it does more than close the guide. */ onDone?: () => void; onClose: () => void; resumeKey?: string }) {
  const { t } = useI18n();
  // Which steps there are follows the screen: a field that is not there is left out, and so is the advice for the other Autofill setting.
  const steps = all.filter((s) => (s.autofill === undefined || s.autofill === autofill) && find(form, s.anchor));
  const [i, setI] = useState(() => (resumeKey ? resume.get(resumeKey) ?? 0 : 0));
  useEffect(() => { if (resumeKey) resume.set(resumeKey, i); }, [resumeKey, i]);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [tipHeight, setTipHeight] = useState(0);
  const tip = useRef<HTMLDivElement>(null);
  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;

  const measure = useCallback(() => {
    const el = step && find(form, step.anchor);
    if (!el) return;
    let r = el.getBoundingClientRect();
    // A row inside a grey panel is lit across the whole panel (its sides, not just the row's text), so the highlight reads as the panel's row.
    const panel = el.closest<HTMLElement>('.bg-panel');
    if (panel && panel !== el) { const pr = panel.getBoundingClientRect(); r = new DOMRect(pr.left, r.top, pr.width, r.height); }
    setRect(r);
    if (tip.current) setTipHeight(tip.current.offsetHeight);
  }, [step, form]);

  // Bring the field into view, then keep the highlight on it (the screen can scroll or resize, e.g. when a keyboard opens).
  useLayoutEffect(() => {
    const el = step && find(form, step.anchor);
    el?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [step, measure]);

  // The box measured as soon as it is on the screen, and again for each step (its text, so its height, changes).
  useLayoutEffect(() => { if (tip.current) setTipHeight(tip.current.offsetHeight); }, [rect === null, step]);

  // If the box would not fit under the highlighted part, scroll a little further (when there is room to), so it stays below, where it is
  // read next, rather than jumping above. The highlighted part is kept clear of the top bar.
  useLayoutEffect(() => {
    const el = step && rect && tipHeight ? find(form, step.anchor) : null;
    if (!el || !tip.current) return;
    const at = el.getBoundingClientRect(); // (as they are now: `rect` and `tipHeight` can still be the previous step's)
    const viewport = window.visualViewport?.height ?? window.innerHeight;
    const shortfall = at.bottom + 6 + 12 + tip.current.offsetHeight - (viewport - 8);
    if (shortfall <= 0) return;
    const parent = scrollParent(el);
    const room = parent.scrollHeight - parent.clientHeight - parent.scrollTop;
    const by = Math.min(shortfall, room, Math.max(0, at.top - 6 - 72)); // 72: the top bar and a little space
    if (by <= 0) return;
    const before = parent.scrollTop;
    parent.scrollBy({ top: by, behavior: 'instant' as ScrollBehavior });
    // Measured at once, before anything is drawn: waiting for the scroll event would show the box above the part for a moment, then jump it below.
    // (Not when nothing moved, being at the end already give or take part of a pixel: that would go round for ever.)
    if (parent.scrollTop !== before) measure();
  }, [rect, tipHeight, step, form, measure]);

  // After a step change the button takes focus (so a screen reader reads the new step, and a keyboard opened by the verse box closes).
  // (With no button to press, the note itself takes it.)
  useEffect(() => { (doneLabel ? tip.current?.querySelector<HTMLButtonElement>('button:last-of-type') : tip.current)?.focus({ preventScroll: true }); }, [i, rect === null, doneLabel]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!step || !rect) return steps.length === 0 ? null : <div aria-hidden className="coach-fade fixed inset-0 z-40 bg-black/50" />;

  const pad = 6;
  const viewport = window.visualViewport?.height ?? window.innerHeight;
  const below = rect.bottom + pad + 12 + tipHeight <= viewport - 8;
  const top = below ? rect.bottom + pad + 12 : Math.max(8, rect.top - pad - 12 - tipHeight);

  return (
    <>
      {/* The dimmed screen with a rounded hole over the highlighted part. (Not a huge box-shadow around the hole: Safari rounds such a shadow's far corners and leaves part of a big screen undimmed.) */}
      <svg aria-hidden className="coach-fade pointer-events-none fixed inset-0 z-40 h-full w-full">
        <defs>
          <mask id="coach-hole">
            <rect width="100%" height="100%" fill="white" />
            <rect x={rect.left - pad} y={rect.top - pad} width={rect.width + pad * 2} height={rect.height + pad * 2} rx="12" fill="black" />
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(0,0,0,0.55)" mask="url(#coach-hole)" />
      </svg>
      {!doneLabel && ( // four clear panes around the hole take the taps meant for anything else
        <div aria-hidden data-coach-block>
          <div className="fixed inset-x-0 top-0 z-40" style={{ height: Math.max(0, rect.top - pad) }} />
          <div className="fixed inset-x-0 bottom-0 z-40" style={{ top: rect.bottom + pad }} />
          <div className="fixed left-0 z-40" style={{ top: rect.top - pad, height: rect.height + pad * 2, width: Math.max(0, rect.left) }} />
          <div className="fixed right-0 z-40" style={{ top: rect.top - pad, height: rect.height + pad * 2, left: rect.right }} />
        </div>
      )}
      <div
        ref={tip}
        tabIndex={-1}
        role="dialog"
        aria-labelledby="coach-title"
        aria-describedby="coach-body"
        className="coach-fade fixed left-1/2 z-50 w-[min(21rem,calc(100vw-2rem))] -translate-x-1/2 space-y-5 rounded-2xl border border-border bg-background px-5 pb-5 pt-6 shadow-lg outline-none"
        style={{ top }}
      >
        <IconButton label={t('common.close')} onClick={onClose} className="absolute right-2 top-2"><X size={20} aria-hidden /></IconButton>
        <div className="space-y-2 pr-8">
          <p className="sr-only">{t('onboarding.step', { n: i + 1, total: steps.length })}</p> {/* not shown: five short steps do not need a counter, but a screen reader still hears where it is */}
          <h2 id="coach-title" className="font-serif text-lg font-medium leading-tight">{t(step.title)}</h2>
          <p id="coach-body" className="text-[0.9375rem] leading-snug text-muted">{t(step.body)}</p>
        </div>
        {doneLabel && (
          <div className="flex items-center gap-2">
            <Button className="flex-1" onClick={() => (last ? (onDone ?? onClose)() : setI(i + 1))}>{last ? t(doneLabel) : t('onboarding.next')}</Button>
          </div>
        )}
      </div>
    </>
  );
}
