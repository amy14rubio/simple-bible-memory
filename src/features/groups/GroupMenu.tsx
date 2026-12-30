import { useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { Group } from '../../data/repositories/groupRepository';
import { useRepositories } from '../../app/repositories';
import { Dialog } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { toast } from '../../components/shadcn/toast';
import { GroupNameForm } from './GroupNameForm';
import { deleteGroupWithUndo } from './undoDeleteGroup';

const item = 'flex min-h-12 w-full items-center gap-3 border-b border-border text-left text-base row-hover [--bleed:1.5rem]'; // (the same rows as a collection's menu)
const icon = 'shrink-0 text-muted';

/** A group's three-dot menu: another name, and deleting it (its collections stay, and there is an Undo, so it does not ask first). Its place is changed by dragging. */
export function GroupMenu({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const { t } = useI18n();
  const { groups } = useRepositories();
  const last = useRef(group); // still named while the popup fades away
  if (group) last.current = group;
  const shown = group ?? last.current;
  const [step, setStep] = useState<'menu' | 'rename'>('menu');
  const close = () => { setStep('menu'); onClose(); };
  return (
    <Dialog open={!!group} onClose={close} title={step === 'rename' ? t('groups.rename') : shown?.name ?? ''}>
      {step === 'rename' && shown ? (
        <GroupNameForm name={shown.name} action={t('common.save')} onCancel={close} onSave={async (name) => { await groups.rename(shown.id, name); close(); toast.add({ title: t('toast.changesSaved'), type: 'success' }); }} />
      ) : (
        <nav aria-label={t('groups.actions')} className="flex flex-col border-t border-border">
          <button type="button" className={item} onClick={() => setStep('rename')}><Pencil size={20} aria-hidden className={icon} />{t('groups.rename')}</button>
          <button type="button" className={`${item} text-danger`} onClick={() => { if (group) void deleteGroupWithUndo(groups, group.id, t); close(); }}><Trash2 size={20} aria-hidden className="shrink-0" />{t('groups.delete')}</button>
        </nav>
      )}
    </Dialog>
  );
}
