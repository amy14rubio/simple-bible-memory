import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CoachNote, Spotlight } from '../../components/Coach';
import type { MessageKey } from '../../i18n';
import { phaseOnScreen, setWalkthrough, useWalkthroughPhase, type WalkthroughPhase } from './walkthrough';

/** The button (or group of them) each phase points at: a `data-coach` name. The first one found on the screen is used. */
const TARGETS: Partial<Record<WalkthroughPhase, string[]>> = {
  open: ['open-collection'], mode: ['blanks-mode'], answer: ['word-bank', 'verse-options'], rate: ['rate'], create: ['create'], add: ['first-card'],
};
/** A button that has not come by now is not going to (nothing left to practice today, for example): the walkthrough moves on without it. */
const GIVE_UP_MS = 3000;
const LOOK_EVERY_MS = 120;

const onScreen = (name: string) => document.querySelector<HTMLElement>(`[data-coach="${name}"]`);

/** Draws the walkthrough over whichever screen is showing (see walkthrough.ts). `creating`: the + drawer is open, so nothing is drawn over it. */
export function WalkthroughGuide({ creating }: { creating: boolean }) {
  const phase = useWalkthroughPhase();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => { if (phase) setWalkthrough(phaseOnScreen(phase, pathname)); }, [phase, pathname]);

  // The button may still be on its way (the screen is loading), and the rating buttons come and go: look for them while a phase needs it.
  useEffect(() => {
    setTarget(null);
    if (!phase) return;
    const since = Date.now();
    const look = () => {
      if (phase === 'answer' || phase === 'answering') { if (onScreen('rate')) { setWalkthrough('rate'); return; } }
      else if (phase === 'rate' || phase === 'rating') { if (!onScreen('rate') && Date.now() - since > LOOK_EVERY_MS) { setWalkthrough('rated'); return; } }
      const names = TARGETS[phase];
      if (!names) return;
      const found = names.find(onScreen) ?? null;
      setTarget(found);
      if (!found && Date.now() - since > GIVE_UP_MS) {
        if (phase === 'open' || phase === 'mode') { setWalkthrough('create'); navigate('/'); }
        else if (phase === 'create' && pathname !== '/') navigate('/');
        else if (phase === 'answer') setWalkthrough('answering');
        else if (phase === 'add' || phase === 'create') setWalkthrough('done');
      }
    };
    look();
    const timer = setInterval(look, LOOK_EVERY_MS);
    return () => clearInterval(timer);
  }, [phase, pathname, navigate]);

  if (!phase || creating || pathname === '/welcome') return null;
  const end = () => setWalkthrough(null);

  if (phase === 'offer') return <CoachNote title="walk.offer.title" body="walk.offer.body" action="walk.offer.start" onAction={() => setWalkthrough('open')} second="walk.offer.later" onClose={end} />;
  if (phase === 'rated') return <CoachNote title="walk.rated.title" body="walk.rated.body" action="onboarding.next" onAction={() => { setWalkthrough('create'); navigate('/'); }} onClose={end} />;
  if (phase === 'done') return <CoachNote title="walk.done.title" body="walk.done.body" action="coach.add.done" onAction={end} onClose={end} />;
  if (!target) return null;

  /** "Next" does what tapping the highlighted button would do, for someone who would rather keep tapping Next. */
  const press = () => { const el = onScreen(target); (el?.matches('a, button') ? el : el?.querySelector<HTMLElement>('a, button'))?.click(); };
  const steps: Partial<Record<WalkthroughPhase, { title: MessageKey; body: MessageKey; onNext: () => void }>> = {
    open: { title: 'walk.open.title', body: 'walk.open.body', onNext: press },
    mode: { title: 'walk.mode.title', body: 'walk.mode.body', onNext: press },
    answer: target === 'word-bank'
      ? { title: 'walk.word.title', body: 'walk.word.body', onNext: () => setWalkthrough('answering') }
      : { title: 'walk.verse.title', body: 'walk.verse.body', onNext: () => setWalkthrough('answering') },
    rate: { title: 'walk.rate.title', body: 'walk.rate.body', onNext: () => setWalkthrough('rating') },
    create: { title: 'walk.create.title', body: 'walk.create.body', onNext: press },
    add: { title: 'walk.add.title', body: 'walk.add.body', onNext: press },
  };
  const step = steps[phase];
  // (keyed by where it points, so each step measures its own button from the start)
  return step ? <Spotlight key={`${phase}:${target}`} anchor={target} title={step.title} body={step.body} doneLabel={phase === 'answer' || phase === 'rate' ? 'coach.add.done' : 'onboarding.next'} onDone={step.onNext} onClose={end} /> : null;
}
