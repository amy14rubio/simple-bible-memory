import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/shadcn/drawer';
import { usePopupHistory } from '../../lib/usePopupHistory';
import { useI18n } from '../../i18n/I18nProvider';
import { GroupNameForm } from './GroupNameForm';

/** Names a new group. Put it inside the drawer it is asked for in: it opens on top of that one, which draws back, and Cancel (or Back) goes back to that one. */
export function NewGroupDrawer({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const { t } = useI18n();
  usePopupHistory(open, onClose);
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) onClose(); }} showSwipeHandle>
      <DrawerContent className="mx-auto max-w-2xl pb-[calc(0.75rem+var(--safe-bottom))]" closeLabel={t('common.cancel')}>
        <DrawerHeader className="px-6 pb-3 pt-1 group-data-[swipe-axis=y]/drawer-popup:text-left">
          <DrawerTitle className="font-serif text-xl font-medium tracking-tight">{t('groups.new')}</DrawerTitle>
          <DrawerDescription className="sr-only">{t('groups.newHelp')}</DrawerDescription>
        </DrawerHeader>
        <div className="px-6 pb-2"><GroupNameForm action={t('groups.create')} onCancel={onClose} onSave={onCreate} /></div>
        <div className="h-6" />
      </DrawerContent>
    </Drawer>
  );
}
