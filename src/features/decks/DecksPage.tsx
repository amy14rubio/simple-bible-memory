import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, EllipsisVertical, GripVertical, Search, Settings } from 'lucide-react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type Announcements, type CollisionDetection, type DragEndEvent, type KeyboardCoordinateGetter, type Modifier } from '@dnd-kit/core';
import { SortableContext, arrayMove, rectSortingStrategy, useSortable, verticalListSortingStrategy, type SortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { usePopupHistory } from '../../lib/usePopupHistory';
import { useRepositories } from '../../app/repositories';
import { useAsync } from '../../app/useAsync';
import { useRefreshOnWrites } from '../../app/useRefreshOnWrites';
import { AppBar, ButtonLink, EmptyState, ErrorMessage, IconButton, IconLink, SearchBar, Bar, useListMotion } from '../../components/ui';
import type { Group } from '../../data/repositories/groupRepository';
import { GroupMenu } from '../groups/GroupMenu';
import { loadFolded, loadGroupsOn, saveFolded } from '../groups/groupsSetting';
import { DeckMenu } from './DeckMenu';
import { loadCardKinds } from '../study/cardKinds';
import { loadNewPerDay } from '../study/newPerDay';
import { DEFAULT_PREFS, collectionPath, loadStudyPrefs, type StudyPrefs } from '../study/studyPrefs';
import { translate } from '../../i18n';
import { useWalkthroughPhase, walkthroughPhase } from '../onboarding/walkthrough';
import { useI18n } from '../../i18n/I18nProvider';

const STARTER_TITLES = [translate('en', 'starter.title'), translate('es', 'starter.title')];
type Row = { id: string; title: string; due: number; cardCount: number; group: string | null };

/** The width where decks sit two to a row (the same as the `wide:` style below). */
const WIDE = '(min-width: 1000px) and (min-height: 700px)';
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const m = window.matchMedia(WIDE);
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

const LONG_PRESS_MS = 450; // the same as pressing and holding a card
const MOVE_TOLERANCE_PX = 10;

function DueBadge({ due, done }: { due: number; done: boolean }) {
  const { t } = useI18n();
  return done ? (
    // Nothing left today: a check mark says "all done" better than a 0 (a deck with no cards at all still shows 0).
    <span className="shrink-0 text-muted"><Check size={20} aria-hidden /><span className="sr-only">{t('decks.doneToday')}</span></span>
  ) : (
    <span className={`shrink-0 text-sm tabular-nums ${due > 0 ? 'font-semibold' : 'text-muted'}`}>
      {due}
      <span className="sr-only"> {t('decks.dueSuffix')}</span>{/* the screen shows just the number; screen readers also hear what it counts */}
    </span>
  );
}

/** Touch and hold: the handlers to spread on the element, and `justHeld`, true while the click that ends a long press is still to come (it must not also open anything). */
function useHold(onHold: () => void, off: boolean) {
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const justHeld = useRef(false);
  const cancelPress = () => { if (press.current) { window.clearTimeout(press.current.timer); press.current = null; } };
  useEffect(() => cancelPress, []);
  const hold = {
    onPointerDown: (e: ReactPointerEvent) => {
      if (off || e.button > 0 || walkthroughPhase()) return; // (the walkthrough asks for a tap here: a slow one must still open the collection)
      press.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { press.current = null; justHeld.current = true; onHold(); }, LONG_PRESS_MS) };
    },
    onPointerMove: (e: ReactPointerEvent) => { if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > MOVE_TOLERANCE_PX) cancelPress(); },
    onPointerUp: () => { cancelPress(); if (justHeld.current) window.setTimeout(() => { justHeld.current = false; }, 0); },
    onPointerCancel: cancelPress,
    onPointerLeave: cancelPress,
    onContextMenu: (e: ReactMouseEvent) => e.preventDefault(), // the phone's "touch and hold a link" menu must not take over
  };
  return { hold, justHeld };
}

/** What a row is dragged by while reordering. */
function Handle({ title, sortable: { attributes, listeners, setActivatorNodeRef } }: { title: string; sortable: Pick<ReturnType<typeof useSortable>, 'attributes' | 'listeners' | 'setActivatorNodeRef'> }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      ref={setActivatorNodeRef}
      data-handle
      aria-label={t('decks.dragHandle', { title })}
      className="flex size-11 shrink-0 touch-none items-center justify-center rounded-lg text-muted hover:bg-surface"
      {...attributes}
      {...listeners}
    >
      <GripVertical size={22} aria-hidden />
    </button>
  );
}

/**
 * One deck in the list. Touch and hold it to start reordering (like pressing and holding a card to select it). While reordering, the
 * row has a handle to drag by, and tapping the deck does nothing, so a deck can never open by accident.
 */
function DeckRow({ d, to, inGroup = false, across = false, guide, wide, reordering, onMenu, onHold }: { d: Row; /** Where tapping it goes. */ to: string; /** Set in a little, under its group's name. */ inGroup?: boolean; /** Takes the whole width of a list of two to a row. */ across?: boolean; /** The one the walkthrough points at. */ guide: boolean; wide: boolean; reordering: boolean; onMenu: () => void; onHold: () => void }) {
  const { t } = useI18n();
  const sortable = useSortable({ id: d.id, disabled: !reordering, attributes: { roleDescription: t('decks.draggable') } });
  const { setNodeRef, transform, transition, isDragging } = sortable;
  // On a phone the list is one column, so a deck only moves up and down; two to a row it can move both ways.
  const moved = transform ? { ...transform, x: wide ? transform.x : 0 } : null;

  const { hold, justHeld } = useHold(onHold, reordering);
  const badge = <DueBadge due={d.due} done={d.due === 0 && d.cardCount > 0} />;
  const body = `flex min-h-16 min-w-0 flex-1 items-center justify-between gap-4 py-3 pr-2 ${inGroup ? 'pl-12 wide:pl-5' : 'pl-5'}`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(moved), transition }}
      {...hold}
      className={`flex select-none items-center border-b border-border bg-background pr-2 [-webkit-touch-callout:none] wide:rounded-xl wide:border ${across ? 'wide:col-span-2' : ''} ${reordering ? '' : 'hover:bg-surface'} ${isDragging ? 'relative z-10 opacity-90 shadow-lg' : ''}`}
    >
      {reordering ? (
        <>
          <div className={body}><span className="truncate font-serif text-lg">{d.title}</span>{badge}</div>
          <Handle title={d.title} sortable={sortable} />
        </>
      ) : (
        <>
          <Link
            to={to}
            data-coach={guide ? 'open-collection' : undefined}
            draggable={false}
            onClick={(e) => { if (justHeld.current) { justHeld.current = false; e.preventDefault(); } }}
            className={`${body} wide:rounded-l-xl`}
          >
            <span className="truncate font-serif text-lg">{d.title}</span>
            {badge}
          </Link>
          <IconButton className="hover:bg-foreground/10" label={t('decks.actionsFor', { title: d.title })} onClick={onMenu}><EllipsisVertical size={20} aria-hidden /></IconButton>
        </>
      )}
    </li>
  );
}

/** What is dragged stays inside its list. (Past the end it would make the screen longer, which would scroll on and on into nothing.) */
const insideList: Modifier = ({ transform, draggingNodeRect: me, containerNodeRect: list }) => (me && list ? {
  ...transform,
  x: Math.max(list.left - me.left, Math.min(list.right - me.right, transform.x)),
  y: Math.max(list.top - me.top, Math.min(list.bottom - me.bottom, transform.y)),
} : transform);

/** A list of only decks, which can be put in another order by dragging: all of them (when there are no groups), or one group's. Each keeps its dragging to itself. */
function DeckList({ decks, prefs, guideTo, inGroup = false, wide, reordering, onMenu, onHold, onOrder }: {
  decks: Row[]; prefs: StudyPrefs; guideTo: string | undefined; inGroup?: boolean; wide: boolean; reordering: boolean; onMenu: (d: Row) => void; onHold: () => void; onOrder: (ids: string[]) => void;
}) {
  const { t } = useI18n();
  const list = useRef<HTMLUListElement>(null);
  useListMotion(list, !reordering); // searching and clearing a search change the list smoothly (not while rows are being dragged: dragging moves them itself)
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('decks.dragPicked', { title: decks.find((d) => d.id === active.id)?.title ?? '' }),
    onDragOver: ({ active, over }) => over ? t('decks.dragOver', { title: decks.find((d) => d.id === active.id)?.title ?? '', position: decks.findIndex((d) => d.id === over.id) + 1, total: decks.length }) : undefined,
    onDragEnd: ({ active, over }) => t('decks.dragDropped', { title: decks.find((d) => d.id === active.id)?.title ?? '', position: (decks.findIndex((d) => d.id === (over ?? active).id)) + 1, total: decks.length }),
    onDragCancel: ({ active }) => t('decks.dragCancelled', { title: decks.find((d) => d.id === active.id)?.title ?? '' }),
  };

  // Every arrow key moves the deck one place along the list (Down and Right: later; Up and Left: earlier), whether the decks are in
  // one column or two to a row, so it never depends on how the screen happens to be laid out.
  const oneStep: KeyboardCoordinateGetter = (event, { context: { active, droppableRects, collisionRect } }) => {
    const forward = event.code === 'ArrowDown' || event.code === 'ArrowRight';
    if (!forward && event.code !== 'ArrowUp' && event.code !== 'ArrowLeft') return undefined;
    event.preventDefault(); // the page must not scroll instead
    if (!active || !collisionRect || decks.length === 0) return undefined;
    const centre = { x: collisionRect.left + collisionRect.width / 2, y: collisionRect.top + collisionRect.height / 2 };
    let at = -1;
    let nearest = Infinity;
    decks.forEach((d, i) => {
      const r = droppableRects.get(d.id);
      const away = r ? Math.hypot(r.left + r.width / 2 - centre.x, r.top + r.height / 2 - centre.y) : Infinity;
      if (away < nearest) { nearest = away; at = i; }
    });
    const next = droppableRects.get(decks[at + (forward ? 1 : -1)]?.id ?? '');
    return next ? { x: next.left, y: next.top } : undefined;
  };
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), // only the handle starts a drag, and it does not scroll (touch-none), so no waiting is needed
    useSensor(KeyboardSensor, { coordinateGetter: oneStep }), // Space on a handle, then the arrow keys, then Space
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = decks.findIndex((d) => d.id === active.id);
    const to = decks.findIndex((d) => d.id === over.id);
    if (from >= 0 && to >= 0) onOrder(arrayMove(decks, from, to).map((d) => d.id));
  };
  return (
    <DndContext sensors={sensors} modifiers={[insideList]} collisionDetection={closestCenter} onDragEnd={onDragEnd} accessibility={{ announcements, screenReaderInstructions: { draggable: t('decks.dragInstructions') } }}>
      <SortableContext items={decks.map((d) => d.id)} strategy={wide && decks.length > 1 ? rectSortingStrategy : verticalListSortingStrategy}>
        {/* On a wide screen one deck takes the whole width; more sit two to a row. */}
        <ul ref={list} className={`wide:grid wide:gap-3 ${inGroup ? 'wide:pb-2 wide:pl-9 wide:pt-1' : 'wide:p-5'} ${decks.length > 1 ? 'wide:grid-cols-2' : ''}`}>
          {decks.map((d) => <DeckRow key={d.id} d={d} to={collectionPath(d, prefs)} inGroup={inGroup} guide={d.id === guideTo} wide={wide} reordering={reordering} onMenu={() => onMenu(d)} onHold={onHold} />)}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

/**
 * One group: its name, how much there is to study in it, and its menu; under them, its collections. Tapping the name folds or unfolds them. Touch and
 * hold it to reorder, like a collection: then it has a handle, and the whole group moves by it.
 */
function GroupSection({ group, decks, open, reordering, alone, onToggle, onMenu, onHold, children }: { group: Group; decks: Row[]; open: boolean; reordering: boolean; /** The only thing in the list: there is nowhere to move it. */ alone: boolean; onToggle: () => void; onMenu: () => void; onHold: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const sortable = useSortable({ id: group.id, disabled: !reordering || alone, attributes: { roleDescription: t('groups.draggable') } });
  const { setNodeRef, transform, transition, isDragging } = sortable;
  const { hold, justHeld } = useHold(onHold, reordering);
  const due = decks.reduce((n, d) => n + d.due, 0);
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform ? { ...transform, x: 0 } : null), transition }} className={`bg-background wide:col-span-2 ${isDragging ? 'relative z-10 opacity-90 shadow-lg wide:rounded-xl' : ''}`}>
      <div {...hold} className="flex select-none items-center border-b border-border pr-2 [-webkit-touch-callout:none] hover:bg-surface wide:rounded-xl wide:border-b-0">
        <h2 className="min-w-0 flex-1">
          <button type="button" aria-expanded={open} onClick={() => { if (justHeld.current) justHeld.current = false; else onToggle(); }} className="flex min-h-14 w-full items-center gap-3 py-2 pl-4 pr-2 text-left wide:pl-2">
            <ChevronDown size={20} aria-hidden className={`shrink-0 text-muted motion-safe:transition-transform ${open ? '' : '-rotate-90'}`} />
            <span className="min-w-0 flex-1 truncate font-medium">{group.name}</span>
            <DueBadge due={due} done={due === 0 && decks.some((d) => d.cardCount > 0)} />
          </button>
        </h2>
        {reordering && !alone
          ? <Handle title={group.name} sortable={sortable} />
          // (hidden while reordering, but keeping its room so nothing moves)
          : <div className={reordering ? 'invisible' : ''}><IconButton className="hover:bg-foreground/10" label={t('groups.actionsFor', { group: group.name })} onClick={onMenu}><EllipsisVertical size={20} aria-hidden /></IconButton></div>}
      </div>
      {open && children}
    </li>
  );
}

type Item = { id: string; title: string; group: Group } | { id: string; title: string; group?: undefined; deck: Row };
type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };

/** Does it take the whole width? (A group always does; a collection does on a phone, or when it is the only one outside the groups.) */
const isAcross = (r: Box, all: Box[]) => r.width > 0.6 * (Math.max(...all.map((b) => b.right)) - Math.min(...all.map((b) => b.left)));

/** Where each box goes when they are laid out in this order, as the list does it: one below the other, or, on a wide screen, collections two to a row. */
function layOut(boxes: Box[], gap: number) {
  const left = Math.min(...boxes.map((b) => b.left));
  const right = Math.max(...boxes.map((b) => b.right));
  let y = Math.min(...boxes.map((b) => b.top));
  let waiting = 0; // the height of a row with only its first collection so far
  return boxes.map((b) => {
    if (isAcross(b, boxes)) {
      if (waiting) { y += waiting + gap; waiting = 0; }
      const at = { x: left, y };
      y += b.height + gap;
      return at;
    }
    if (!waiting) { waiting = b.height; return { x: left, y }; }
    const at = { x: right - b.width, y };
    y += Math.max(waiting, b.height) + gap;
    waiting = 0;
    return at;
  });
}

/** The home screen's list when there are groups: groups and the collections in none, mixed in any order by dragging. A group's own collections have their dragging inside it (see DeckList). */
function MixedList({ items, wide, onOrder, children }: { items: Item[]; wide: boolean; onOrder: (ids: string[]) => void; children: ReactNode }) {
  const { t } = useI18n();
  const place = (id: unknown) => items.findIndex((g) => g.id === id);
  const title = (id: unknown) => items[place(id)]?.title ?? '';
  const byKey = useRef<string | null>(null); // with the keyboard, the arrow keys say the place outright
  const gap = () => (wide ? 0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize) : 0); // (wide:gap-3, below)
  const announcements: Announcements = {
    onDragStart: ({ active }) => t('decks.dragPicked', { title: title(active.id) }),
    onDragOver: ({ active, over }) => over ? t('decks.dragOver', { title: title(active.id), position: place(over.id) + 1, total: items.length }) : undefined,
    onDragEnd: ({ active, over }) => t('decks.dragDropped', { title: title(active.id), position: place((over ?? active).id) + 1, total: items.length }),
    onDragCancel: ({ active }) => t('decks.dragCancelled', { title: title(active.id) }),
  };

  // Groups and collections differ a lot in size, so the others move to where the list would really put them.
  const strategy: SortingStrategy = ({ rects, activeIndex, overIndex, index }) => {
    const me = rects[index];
    if (!me || rects.some((r) => !r)) return null;
    const order = arrayMove([...rects.keys()], activeIndex, overIndex);
    const at = layOut(order.map((i) => rects[i]!), gap())[order.indexOf(index)]!;
    return { x: at.x - me.left, y: at.y - me.top, scaleX: 1, scaleY: 1 };
  };

  // For the same reason it is not the nearest middle that gives way: something as wide as the list gives way once the leading edge of what is dragged passes its middle.
  const collision: CollisionDetection = ({ active, collisionRect: at, droppableRects }) => {
    if (byKey.current) return [{ id: byKey.current }];
    const boxes = items.map((i) => droppableRects.get(i.id));
    const from = place(active.id);
    const start = boxes[from];
    if (!start || boxes.some((b) => !b)) return [];
    const all = boxes as Box[];
    const middle = (b: Box) => b.top + b.height / 2;
    let to = from;
    if (isAcross(start, all)) {
      if (at.top > start.top) all.forEach((b, i) => { if (i > from && at.bottom > middle(b)) to = i; });
      else { const first = all.findIndex((b, i) => i < from && at.top < middle(b)); if (first >= 0) to = first; }
    } else {
      const x = at.left + at.width / 2;
      const y = at.top + at.height / 2;
      const away = all.map((b) => Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)));
      to = away.indexOf(Math.min(...away));
      const near = all[to]!;
      if (to !== from && isAcross(near, all)) {
        if (to > from && at.bottom <= middle(near)) to -= 1;
        else if (to < from && at.top >= middle(near)) to += 1;
      }
    }
    return [{ id: items[to]!.id }];
  };

  /** Down and Right: one place later; Up and Left: one place earlier. */
  const oneStep: KeyboardCoordinateGetter = (event, { context: { active, droppableRects } }) => {
    const forward = event.code === 'ArrowDown' || event.code === 'ArrowRight';
    if (!forward && event.code !== 'ArrowUp' && event.code !== 'ArrowLeft') return undefined;
    event.preventDefault(); // the page must not scroll instead
    const boxes = items.map((i) => droppableRects.get(i.id));
    const from = place(active?.id);
    const to = place(byKey.current ?? active?.id) + (forward ? 1 : -1);
    if (from < 0 || !items[to] || boxes.some((b) => !b)) return undefined;
    byKey.current = items[to].id;
    return layOut(arrayMove(boxes as Box[], from, to), gap())[to];
  };
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: oneStep }));
  const forget = () => { byKey.current = null; };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    forget();
    if (over && active.id !== over.id) onOrder(arrayMove(items, place(active.id), place(over.id)).map((i) => i.id));
  };
  return (
    <DndContext sensors={sensors} modifiers={[insideList]} collisionDetection={collision} onDragStart={forget} onDragEnd={onDragEnd} onDragCancel={forget} accessibility={{ announcements, screenReaderInstructions: { draggable: t('groups.dragInstructions') } }}>
      <SortableContext items={items.map((i) => i.id)} strategy={strategy}><ul className="wide:grid wide:grid-cols-2 wide:gap-3 wide:p-5">{children}</ul></SortableContext>
    </DndContext>
  );
}

export function DecksPage() {
  const { t } = useI18n();
  const { decks, groups, reviews, settings } = useRepositories();
  const guided = useWalkthroughPhase() !== null; // the walkthrough goes through the collection's own screen, whatever the settings say
  const { data: home, error, loading, reload, refresh } = useAsync(async () => {
    const list = await decks.list();
    const due = await reviews.dueCounts({ newPerDay: await loadNewPerDay(settings), kinds: await loadCardKinds(settings) });
    const groupsOn = await loadGroupsOn(settings);
    const members = groupsOn ? await groups.membership() : {};
    return {
      decks: list.map((d): Row => ({ ...d, due: due[d.id] ?? 0, group: members[d.id] ?? null })),
      groups: groupsOn ? await groups.list() : [],
      top: groupsOn ? await groups.top() : [],
      prefs: await loadStudyPrefs(settings),
    };
  }, [decks, groups, reviews, settings]);
  const data = home?.decks;
  const prefs = guided ? DEFAULT_PREFS : home?.prefs ?? DEFAULT_PREFS;
  useRefreshOnWrites(refresh);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState<{ id: string; title: string } | null>(null);

  const wide = useWide();
  // The order the person just chose is shown straight away, then replaced by what the database says once it is saved.
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [chosenTop, setChosenTop] = useState<string[] | null>(null);
  useEffect(() => { setChosen(null); setChosenTop(null); }, [data]);
  const ordered = useMemo(() => {
    if (!data || !chosen) return data;
    const byId = new Map(data.map((d) => [d.id, d]));
    return chosen.flatMap((id) => byId.get(id) ?? []);
  }, [data, chosen]);

  const q = query.trim().toLowerCase();
  const shown = ordered?.filter((d) => d.title.toLowerCase().includes(q));
  // The walkthrough points at the starter collection, or (if it is gone, or done for today) at the first one with something to practice.
  const ready = ordered?.filter((d) => d.due > 0);
  const guideTo = (ready?.find((d) => STARTER_TITLES.includes(d.title)) ?? ready?.[0])?.id;
  // A search shows only some decks, so it cannot be used to move them.
  const canReorder = !q && !searching && ((ordered?.length ?? 0) > 1 || (home?.groups.length ?? 0) > 1);
  // Reordering is a mode, like selecting cards: touch and hold a deck to start it, "Done" (or Back) to leave it.
  const [reordering, setReordering] = useState(false);
  const stopReordering = () => setReordering(false);
  usePopupHistory(reordering, stopReordering); // Back leaves reordering instead of the screen
  useEffect(() => { if (reordering && !canReorder) setReordering(false); }, [reordering, canReorder]); // for example, one deck was deleted
  // Tapping anywhere outside the decks (or pressing Escape) also leaves the mode, like tapping outside a menu closes it.
  useEffect(() => {
    if (!reordering) return;
    const outside = (e: PointerEvent) => { if (e.target instanceof Element && !e.target.closest('li, [role="dialog"], header button')) stopReordering(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') stopReordering(); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [reordering]);
  const wasReordering = useRef(false);
  const [announce, setAnnounce] = useState('');
  useEffect(() => {
    if (reordering) {
      setAnnounce(t('decks.reorderStatus'));
      document.querySelector<HTMLElement>('[data-handle]')?.focus({ preventScroll: true });
    } else if (wasReordering.current) {
      setAnnounce(t('decks.reorderEnded'));
      // Back to the screen's heading (not a control that comes and goes, which would shift the list under the pointer).
      const heading = document.querySelector<HTMLElement>('main h1, h1');
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    }
    wasReordering.current = reordering;
  }, [reordering, t]);
  // A search looks through every collection, and the walkthrough points at one of them, so both show one plain list, whatever is folded.
  const grouped = !q && !guided && home ? home.groups : [];
  const [folded, setFolded] = useState(loadFolded);
  const toggleGroup = (id: string) => {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFolded(next);
    saveFolded(next);
  };
  const [groupMenu, setGroupMenu] = useState<Group | null>(null);
  const items = (grouped.length > 0 ? chosenTop ?? home?.top ?? [] : []).flatMap((id): Item[] => {
    const group = grouped.find((g) => g.id === id);
    if (group) return [{ id, title: group.name, group }];
    const deck = ordered?.find((d) => d.id === id);
    return deck ? [{ id, title: deck.title, deck }] : [];
  });
  /** Saves the order of the whole screen: `top`, what is in the list itself, and in each group its decks, in the order they have in `all`. */
  const arrange = (top: string[], all: Row[]) => {
    const ids = top.flatMap((id) => (grouped.some((g) => g.id === id) ? [id, ...all.filter((d) => d.group === id).map((d) => d.id)] : [id]));
    setChosenTop(top);
    setChosen(ids.filter((id) => all.some((d) => d.id === id)));
    void groups.arrange(ids);
  };
  /** `ids`: the new order of the decks of one list (a group's, or all of them). They swap places among themselves; every other deck stays where it is. */
  const save = (ids: string[]) => {
    const moved = new Set(ids);
    let next = 0;
    const everything = (ordered ?? []).map((d) => (moved.has(d.id) ? ids[next++]! : d.id));
    if (items.length > 0) { arrange(items.map((i) => i.id), everything.map((id) => ordered!.find((d) => d.id === id)!)); return; }
    setChosen(everything);
    void decks.reorder(everything);
  };
  const lists = { prefs, guideTo, wide, reordering, onMenu: (d: Row) => setMenuFor(d), onHold: () => { if (canReorder) setReordering(true); }, onOrder: save };
  return (
    <>
      {reordering ? (
        <AppBar title={t('decks.reorderTitle')} actions={<IconButton label={t('decks.reorderDone')} onClick={stopReordering}><Check size={22} aria-hidden /></IconButton>} />
      ) : searching ? (
        <SearchBar label={t('decks.search')} placeholder={t('decks.search')} value={query} onChange={setQuery} backLabel={t('decks.searchClose')} onClose={() => { setSearching(false); setQuery(''); }} actions={<IconLink to="/settings" label={t('common.settings')}><Settings size={20} aria-hidden /></IconLink>} />
      ) : (
        <AppBar
          title={t('app.name')}
          actions={
            <>
              <IconButton label={t('decks.search')} onClick={() => setSearching(true)}><Search size={20} aria-hidden /></IconButton>
              <IconLink to="/settings" label={t('common.settings')}><Settings size={20} aria-hidden /></IconLink>
            </>
          }
        />
      )}
      {error && <div className="p-5"><ErrorMessage error={error} /></div>}
      {/* While the list loads, the shapes of its rows, so nothing pops in. */}
      {loading && !data && !error && (
        <ul aria-hidden className={`wide:grid wide:gap-3 wide:p-5 ${wide ? 'wide:grid-cols-2' : ''}`}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <li key={i} className="flex items-center justify-between gap-4 border-b border-border py-3 pl-5 pr-7 min-h-16 wide:rounded-xl wide:border">
              <Bar className="h-5 w-40" /><Bar className="h-5 w-6" />
            </li>
          ))}
        </ul>
      )}
      {!loading && data?.length === 0 && grouped.length === 0 && (
        <EmptyState title={t('decks.emptyTitle')} action={<ButtonLink to="/collections/new">{t('decks.emptyAction')}</ButtonLink>}>
          {t('decks.emptyBody')}
        </EmptyState>
      )}
      {shown && data && data.length > 0 && shown.length === 0 && <p className="px-5 py-10 text-center text-muted">{t('decks.noMatch', { query })}</p>}
      <p role="status" className="sr-only">{announce}</p>
      {canReorder && !reordering && <button type="button" onClick={() => setReordering(true)} className="sr-only focus:not-sr-only focus:m-3 focus:rounded-lg focus:border focus:border-border focus:px-4 focus:py-2">{t('decks.reorder')}</button>}
      {items.length > 0 ? (
        <MixedList items={items} wide={wide} onOrder={(ids) => arrange(ids, ordered ?? [])}>
          {items.map((i) => {
            if (!i.group) return <DeckRow key={i.id} d={i.deck} to={collectionPath(i.deck, prefs)} across={items.filter((o) => !o.group).length === 1} guide={false} wide={wide} reordering={reordering} onMenu={() => setMenuFor(i.deck)} onHold={lists.onHold} />;
            const mine = ordered?.filter((d) => d.group === i.id) ?? [];
            return (
              <GroupSection key={i.id} group={i.group} decks={mine} open={!folded.has(i.id)} reordering={reordering} alone={items.length === 1} onToggle={() => toggleGroup(i.id)} onMenu={() => setGroupMenu(i.group)} onHold={lists.onHold}>
                {mine.length > 0
                  ? <DeckList decks={mine} inGroup {...lists} />
                  : <p className="border-b border-border py-4 pl-12 pr-5 text-muted wide:border-b-0 wide:pl-9">{t('groups.empty')}</p>}
              </GroupSection>
            );
          })}
        </MixedList>
      ) : shown && shown.length > 0 && <DeckList decks={shown} {...lists} />}
      <GroupMenu group={groupMenu} onClose={() => setGroupMenu(null)} />
      <DeckMenu deck={menuFor} onClose={() => setMenuFor(null)} onDeleted={reload} />
    </>
  );
}
