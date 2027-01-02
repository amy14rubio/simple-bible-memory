import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CoachNote, Spotlight } from '../../components/Coach';
import type { MessageKey } from '../../i18n';
import { phaseOnScreen, setWalkthrough, useWalkthroughPhase, type WalkthroughPhase } from './walkthrough';

/** The button (or group of them) each phase points at: a `data-coach` name. The first one found on the screen is used. */
const TARGETS: Partial<Record<WalkthroughPhase, string[]>> = {
  open: ['open-collection'], mode: ['blanks-mode'], answer: ['word-bank', 'verse-options'], rate: ['rate'], create: ['create'], add: ['first-card'],
};
/** A button that has not come this long after its screen has loaded is not going to (nothing left to practice today, for example): the walkthrough moves on without it. */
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
    let loaded = 0; // when the screen had something on it: on a slow phone that can take a while, and until then no button is missing
    const look = () => {
      if (phase === 'answer' || phase === 'answering') { if (onScreen('rate')) { setWalkthrough('rate'); return; } }
      else if (phase === 'rate' || phase === 'rating') { if (!onScreen('rate') && Date.now() - since > LOOK_EVERY_MS) { setWalkthrough('rated'); return; } }
      const names = TARGETS[phase];
      if (!names) return;
      const found = names.find(onScreen) ?? null;
      setTarget(found);
      if (!loaded && document.querySelector('main')?.innerText.trim()) loaded = Date.now();
      if (!found && loaded && Date.now() - loaded > GIVE_UP_MS) {
        if (phase === 'open') setWalkthrough('create');
        else if (phase === 'mode') { setWalkthrough('practicing'); navigate('/'); }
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

  if (phase === 'rated') return <CoachNote title="walk.rated.title" body="walk.rated.body" action="coach.add.done" onAction={() => setWalkthrough('practicing')} onClose={end} />;
  if (phase === 'done') return <CoachNote title="walk.done.title" body="walk.done.body" action="coach.add.done" onAction={end} onClose={end} />;
  if (!target) return null;

  /** With `onRead` a step explains something and has a Got it button; without it, the step is done by tapping the highlighted button itself. */
  const steps: Partial<Record<WalkthroughPhase, { title: MessageKey; body: MessageKey; onRead?: () => void }>> = {
    open: { title: 'walk.open.title', body: 'walk.open.body' },
    mode: { title: 'walk.mode.title', body: 'walk.mode.body' },
    answer: target === 'word-bank'
      ? { title: 'walk.word.title', body: 'walk.word.body', onRead: () => setWalkthrough('answering') }
      : { title: 'walk.verse.title', body: 'walk.verse.body', onRead: () => setWalkthrough('answering') },
    rate: { title: 'walk.rate.title', body: 'walk.rate.body', onRead: () => setWalkthrough('rating') },
    create: { title: 'walk.create.title', body: 'walk.create.body' },
    add: { title: 'walk.add.title', body: 'walk.add.body' },
  };
  const step = steps[phase];
  // (keyed by where it points, so each step measures its own button from the start)
  return step ? <Spotlight key={`${phase}:${target}`} anchor={target} title={step.title} body={step.body} doneLabel={step.onRead && 'coach.add.done'} onDone={step.onRead} onClose={end} /> : null;
}
