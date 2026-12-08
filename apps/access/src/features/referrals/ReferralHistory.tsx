import { useEffect, useId, useMemo, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { ReferralInviteHistoryItem } from '@wg-paid/api';
import { useLocale } from '../../i18n/localeContext';
import { AccessApiError, loadReferralHistory } from '../../lib/accessApi';
import { referralHistoryKey } from '../account/queryKeys';
import styles from './Referrals.module.css';

interface Props {
  ownerId: string;
  commercial: boolean;
  standalone: boolean;
  onUnauthorized: (error: unknown) => void;
}

function HistoryRow({ invite, commercial }: { invite: ReferralInviteHistoryItem; commercial: boolean }) {
  const { locale, t } = useLocale();
  const formatDate = (date: string) => new Date(date).toLocaleDateString(locale);
  const { outcome } = invite;
  const registered = outcome.registration === 'registered';
  const name = registered ? outcome.invitee_display_name?.trim() : undefined;

  return (
    <li>
      <div className={styles.cardHeading}>
        <strong>{t(`referralStatus_${invite.state}`)}</strong>
        <time dateTime={invite.created_at}>{formatDate(invite.created_at)}</time>
      </div>
      {invite.expires_at ? <p>{t('referralExpires', { date: formatDate(invite.expires_at) })}</p> : null}
      <dl className={styles.outcomes}>
        <div>
          <dt>{t('historyRegistration')}</dt>
          <dd>
            {t(`historyRegistration_${outcome.registration}`)}
            {name ? <span className={styles.inviteeName}>{name}</span> : null}
            {registered && outcome.registered_at
              ? <time className={styles.inviteeName} dateTime={outcome.registered_at}>{formatDate(outcome.registered_at)}</time>
              : null}
          </dd>
        </div>
        {outcome.first_full_payment !== 'not_applicable' ? <div>
          <dt>{t('historyPayment')}</dt>
          <dd>{t(`historyPayment_${outcome.first_full_payment}`)}</dd>
        </div> : null}
        {commercial && outcome.bonus !== 'not_applicable' ? <div>
          <dt>{t('historyBonus')}</dt>
          <dd>{t(`historyBonus_${outcome.bonus}`)}</dd>
        </div> : null}
      </dl>
    </li>
  );
}

export function ReferralHistory({ ownerId, commercial, standalone, onUnauthorized }: Props) {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const id = useId();
  const queryKey = useMemo(() => referralHistoryKey(ownerId), [ownerId]);
  const [expanded, setExpanded] = useState(false);
  const [accessError, setAccessError] = useState<AccessApiError | null>(null);
  const history = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => loadReferralHistory(50, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.next_offset ?? undefined,
    enabled: expanded && !accessError,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  });

  useEffect(() => () => queryClient.removeQueries({ queryKey, exact: true }), [queryClient, queryKey]);
  const error = history.error;
  const denied = error instanceof AccessApiError && (error.status === 401 || error.status === 403);
  useEffect(() => {
    if (!denied || accessError) return;
    setAccessError(error);
    queryClient.removeQueries({ queryKey, exact: true });
    if (error.status === 401) onUnauthorized(error);
  }, [accessError, denied, error, onUnauthorized, queryClient, queryKey]);

  const toggle = () => {
    if (expanded) {
      queryClient.removeQueries({ queryKey, exact: true });
      setAccessError(null);
    }
    setExpanded(!expanded);
  };
  const refresh = () => {
    if (accessError) setAccessError(null);
    else void queryClient.resetQueries({ queryKey, exact: true });
  };
  const rows = new Map<string, ReferralInviteHistoryItem>();
  if (expanded && !denied && !accessError) {
    for (const page of history.data?.pages ?? []) {
      for (const invite of page.items) {
        if (!rows.has(invite.invite_id)) rows.set(invite.invite_id, invite);
      }
    }
  }

  return (
    <section className={standalone ? styles.section : styles.history} aria-labelledby={`${id}-toggle`}>
      <h2 className={styles.historyTitle}>
        <button id={`${id}-toggle`} type="button" className={styles.disclosure} aria-expanded={expanded} aria-controls={id} onClick={toggle}>
          {t('myInvitations')}
        </button>
      </h2>
      <div id={id} hidden={!expanded}>
        {expanded ? <div className={styles.historyBody}>
          <div className={styles.heading}>
            <button type="button" disabled={history.isPending && history.isFetching && !accessError} onClick={refresh}>
              {t(accessError || (history.isError && !history.data) ? 'historyRetry' : 'historyRefresh')}
            </button>
          </div>
          {denied || accessError ? <p className={styles.error} role="alert">{t('historyDenied')}</p>
            : history.isPending ? <p role="status">{t('loadingReferrals')}</p>
            : history.isError && !history.data ? <p className={styles.error} role="alert">{t('historyFailed')}</p>
            : rows.size === 0 ? <p role="status">{t('historyEmpty')}</p>
            : <ul className={styles.list}>
                {[...rows.values()].map((invite) => <HistoryRow key={invite.invite_id} invite={invite} commercial={commercial} />)}
              </ul>}
          {!denied && !accessError && history.hasNextPage ? <div className={styles.heading}>
            <button type="button" disabled={history.isFetching} onClick={() => void history.fetchNextPage()}>
              {t(history.isFetchNextPageError ? 'historyRetryMore' : 'historyLoadMore')}
            </button>
            {history.isFetchingNextPage ? <span role="status">{t('loadingReferrals')}</span> : null}
          </div> : null}
          {!denied && !accessError && history.isFetchNextPageError
            ? <p className={styles.error} role="alert">{t('historyPageFailed')}</p> : null}
        </div> : null}
      </div>
    </section>
  );
}
