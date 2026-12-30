import { toast } from '../../components/shadcn/toast';
import { UndoTitle } from '../cards/UndoTitle';
import type { GroupRepository } from '../../data/repositories/groupRepository';
import type { MessageKey } from '../../i18n';

type Translate = (key: MessageKey, values?: Record<string, string | number>) => string;

const UNDO_FOR_MS = 20_000; // as long as for deleted cards

/** Deletes a group (its collections stay) and says so, with an Undo that brings it back with its collections in it. */
export async function deleteGroupWithUndo(groups: GroupRepository, id: string, t: Translate) {
  const deleted = await groups.delete(id);
  if (!deleted) return;
  const toastId = toast.add({
    title: <UndoTitle text={t('groups.deleted', { group: deleted.name })} hint={t('toast.undoHint')} />,
    description: deleted.deckIds.length > 0 ? t('groups.deletedStay') : undefined,
    type: 'success',
    timeout: UNDO_FOR_MS,
    actionProps: {
      children: t('toast.undo'),
      onClick: () => {
        toast.close(toastId);
        void groups.restore(deleted).then(() => toast.add({ title: t('groups.restored', { group: deleted.name }), type: 'success' }));
      },
    },
  });
}
