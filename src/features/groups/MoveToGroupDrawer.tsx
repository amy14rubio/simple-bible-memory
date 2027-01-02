import { useEffect, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/shadcn/drawer';
import { toast } from '../../components/shadcn/toast';
import { useRepositories } from '../../app/repositories';
import { useAsync } from '../../app/useAsync';
import { usePopupHistory } from '../../lib/usePopupHistory';
import { useI18n } from '../../i18n/I18nProvider';
import { NewGroupDrawer } from './NewGroupDrawer';

const row = 'flex min-h-14 w-full items-center gap-3 px-6 py-2 text-left font-serif text-lg hover:bg-foreground/[0.06]';

/** "Move to group": pick a group (or none) and the collection goes there straight away, or make a new group for it. */
export function MoveToGroupDrawer({ deck, onClose }: { deck: { id: string; title: string } | null; onClose: () => void }) {
  const { t } = useI18n();
  const { groups } = useRepositories();
  const open = deck !== null;
  usePopupHistory(open, onClose);
  const last = useRef(deck); // still named while the drawer slides away
  if (deck) last.current = deck;
  const [naming, setNaming] = useState(false);
  useEffect(() => { if (open) setNaming(false); }, [open]);
  const { data } = useAsync(async () => (deck ? { list: await groups.list(), current: (await groups.membership())[deck.id] ?? null } : null), [deck?.id, groups]);

  const move = async (group: { id: string; name: string } | null, isNew = false) => {
    if (!deck) return;
    if ((data?.current ?? null) !== (group?.id ?? null)) {
      await groups.move(deck.id, group?.id ?? null);
      toast.add({ title: group ? t(isNew ? 'groups.createdWith' : 'groups.moved', { title: deck.title, group: group.name }) : t('groups.movedOut', { title: deck.title }), type: 'success' });
    }
    onClose();
  };
  const choice = (group: { id: string; name: string } | null) => {
    const here = (data?.current ?? null) === (group?.id ?? null);
    return (
      <li key={group?.id ?? 'none'} className="border-b border-border">
        <button type="button" aria-current={here || undefined} onClick={() => void move(group)} className={row}>
          <span className={`min-w-0 flex-1 truncate ${group ? '' : 'text-muted'}`}>{group?.name ?? t('groups.none')}</span>
          {here && <Check size={20} aria-hidden className="shrink-0" />}
        </button>
      </li>
    );
  };

  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) onClose(); }} showSwipeHandle>
      <DrawerContent className="mx-auto max-w-2xl pb-[calc(0.75rem+var(--safe-bottom))]" closeLabel={t('common.cancel')}>
        <DrawerHeader className="px-6 pb-2 pt-1 group-data-[swipe-axis=y]/drawer-popup:text-left">
          <DrawerTitle className="font-serif text-xl font-medium tracking-tight">{t('groups.moveTitle', { title: last.current?.title ?? '' })}</DrawerTitle>
          <DrawerDescription className="sr-only">{t('groups.moveHelp')}</DrawerDescription>
        </DrawerHeader>
          <ul className="max-h-[60dvh] overflow-y-auto border-t border-border">
            {data?.list.map(choice)}
            {data && data.list.length > 0 && choice(null)}
            <li><button type="button" onClick={() => setNaming(true)} className={`${row} font-sans text-base font-medium`}><Plus size={20} aria-hidden className="shrink-0" />{t('groups.new')}</button></li>
          </ul>
        {/* Inside this drawer, so that this one draws back and peeks out from behind it (as with an "i" button's drawer). */}
        <NewGroupDrawer open={open && naming} onClose={() => setNaming(false)} onCreate={async (name) => { const group = await groups.create(name); setNaming(false); await move(group, true); }} />
      </DrawerContent>
    </Drawer>
  );
}
