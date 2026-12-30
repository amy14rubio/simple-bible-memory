import { useId, useState } from 'react';
import { Button, ErrorMessage, useErrorState } from '../../components/ui';
import { BACKUP_LIMITS } from '../../domain/account/items';
import { useI18n } from '../../i18n/I18nProvider';

/** The name of a group: a new one, or another name for one that is there. */
export function GroupNameForm({ name = '', action, onSave, onCancel }: { name?: string; action: string; onSave: (name: string) => Promise<void>; onCancel: () => void }) {
  const { t, describeError } = useI18n();
  const id = useId();
  const [value, setValue] = useState(name);
  const [error, setError] = useErrorState();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSave(value).catch((err: unknown) => setError(describeError(err))); }}>
      <div className="space-y-1.5">
        <label htmlFor={id} className="text-sm font-medium">{t('groups.name')}</label>
        <input id={id} value={value} maxLength={BACKUP_LIMITS.name} autoFocus autoComplete="off" placeholder={t('groups.namePlaceholder')} onChange={(e) => setValue(e.target.value)} className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base placeholder:text-muted" />
      </div>
      {error && <ErrorMessage error={error} />}
      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{action}</Button>
      </div>
    </form>
  );
}
