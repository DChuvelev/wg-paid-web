import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AccountMeResponse } from '@wg-paid/api';
import { useLocale } from '../../i18n/localeContext';
import { updateClaudePreference } from '../../lib/accessApi';
import { accountKey } from './queryKeys';
import styles from './Account.module.css';

export function ClaudePreference({ account, onError }: {
  account: AccountMeResponse;
  onError: (error: unknown) => void;
}) {
  const { t } = useLocale();
  const descriptionId = useId();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: updateClaudePreference,
    onSuccess: (updated) => {
      client.setQueryData<AccountMeResponse>(accountKey, (current) =>
        current?.user_id === updated.user_id ? { ...current, prefer_claude: updated.prefer_claude } : current);
    },
    onError
  });

  if (typeof account.prefer_claude !== 'boolean') return null;

  return <section className={styles.identityCard} aria-label={t('claudePreferenceLabel')}>
    <label className={styles.preferenceToggle}>
      <input type="checkbox" checked={account.prefer_claude} disabled={mutation.isPending}
        aria-describedby={descriptionId}
        onChange={(event) => mutation.mutate(event.currentTarget.checked)} />
      <strong>{t('claudePreferenceLabel')}</strong>
    </label>
    <p id={descriptionId}>{t('claudePreferenceDescription')}</p>
    {mutation.isPending ? <p role="status">{t('saving')}</p> : null}
    {mutation.isError ? <p role="alert" className={styles.error}>{t('claudePreferenceSaveFailed')}</p> : null}
  </section>;
}
