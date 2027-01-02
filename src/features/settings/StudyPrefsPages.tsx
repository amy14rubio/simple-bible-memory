import { useEffect, useState } from 'react';
import { AppBar, BackButton, CheckList, Page } from '../../components/ui';
import { InfoLabel } from '../../components/InfoDrawer';
import { useRepositories } from '../../app/repositories';
import type { MessageKey } from '../../i18n';
import { useI18n } from '../../i18n/I18nProvider';
import { DEFAULT_PREFS, OPEN_TO, OPEN_TO_KEY, STUDY_WITH, STUDY_WITH_KEY, loadStudyPrefs, type OpenTo, type StudyWith } from '../study/studyPrefs';

export const openToLabel = (o: OpenTo): MessageKey => `openTo.${o}`;
export const studyWithLabel = (s: StudyWith): MessageKey => (s === 'ask' ? 'studyWith.ask' : `mode.${s}`);

/** Open collections to: the study screen, or the list of cards. */
export function OpenToPage() {
  const { t } = useI18n();
  const { settings } = useRepositories();
  const [value, setValue] = useState<OpenTo>(DEFAULT_PREFS.openTo);
  useEffect(() => { void loadStudyPrefs(settings).then((p) => setValue(p.openTo)); }, [settings]);
  const change = (v: OpenTo) => { setValue(v); void settings.set(OPEN_TO_KEY, v); };
  return (
    <>
      <AppBar title={<InfoLabel title={t('settings.openTo')} info={t('settings.openToHint')} />} back={<BackButton to="/settings" label={t('common.back')} />} />
      <Page flush>
        <CheckList label={t('settings.openTo')} name="open-to" value={value} options={OPEN_TO.map((o) => ({ value: o, label: t(openToLabel(o)) }))} onChange={change} />
      </Page>
    </>
  );
}

/** Study with: ask every time, or always start with the same way to study. */
export function StudyWithPage() {
  const { t } = useI18n();
  const { settings } = useRepositories();
  const [value, setValue] = useState<StudyWith>(DEFAULT_PREFS.studyWith);
  useEffect(() => { void loadStudyPrefs(settings).then((p) => setValue(p.studyWith)); }, [settings]);
  const change = (v: StudyWith) => { setValue(v); void settings.set(STUDY_WITH_KEY, v); };
  return (
    <>
      <AppBar title={<InfoLabel title={t('settings.studyWith')} info={t('settings.studyWithHint')} />} back={<BackButton to="/settings" label={t('common.back')} />} />
      <Page flush>
        <CheckList label={t('settings.studyWith')} name="study-with" value={value} options={STUDY_WITH.map((s) => ({ value: s, label: t(studyWithLabel(s)) }))} onChange={change} />
      </Page>
    </>
  );
}
