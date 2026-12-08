import { lazy, Suspense, useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccountMeResponse } from '@wg-paid/api';
import { useLocation, useNavigate } from 'react-router';
import { AppShell } from '../../app/AppShell';
import { useLocale } from '../../i18n/localeContext';
import { AccessApiError, loadAccount, loadConfigurations, logout } from '../../lib/accessApi';
import { clearEarnedQuantityAttempt } from '../billing/earnedQuantityAttempt';
import { clearPaymentAttemptForUser } from '../billing/paymentAttempt';
import { CommercialAccountPage } from './CommercialAccountPage';
import { configurationPollingInterval, configurationPollTimeoutMs, hasTransitionalConfiguration } from './profileState';
import { PilotAccountPage } from './PilotAccountPage';
import { accessRootKey, accountKey, configurationsKey } from './queryKeys';
import { reviewProjection } from './reviewProjection';
import styles from './Account.module.css';
const ReviewAccountPage = lazy(() => import('./ReviewAccountPage').then((module) => ({ default: module.ReviewAccountPage })));

function isUnauthorized(error: unknown) { return error instanceof AccessApiError && error.status === 401; }

function isAccessDenied(error: unknown) {
  return error instanceof AccessApiError && (error.status === 401 || error.status === 403);
}

export function AccountPage() {
  const { t } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pollStartedAt = useRef<number | null>(null);
  const earnedWaiting = useRef<{ ids: string[]; deadline: number } | null>(null);
  const pollInterval = (data: Parameters<typeof configurationPollingInterval>[0], error = false) => {
    const account = queryClient.getQueryData<AccountMeResponse>(accountKey);
    const reviewAccount = account?.account_surface === 'review';
    const waiting = earnedWaiting.current;
    if (waiting && account?.account_surface === 'commercial') {
      if (error || Date.now() >= waiting.deadline) return false;
      const allVisible = waiting.ids.every(id => data?.some(configuration => configuration.configuration_id === id));
      if (!allVisible || hasTransitionalConfiguration(data)) return 3000;
      earnedWaiting.current = null;
    }
    const shouldPoll = reviewAccount && account && data
      ? reviewProjection(account, data).state === 'provisioning'
      : hasTransitionalConfiguration(data);
    if (!shouldPoll) { pollStartedAt.current = null; return false; }
    pollStartedAt.current ??= Date.now();
    return configurationPollingInterval(data, pollStartedAt.current, Date.now(), reviewAccount ? 'review' : 'ordinary');
  };
  const configurationsQuery = useQuery({ queryKey: configurationsKey, queryFn: loadConfigurations,
    refetchInterval: ({ state }) => pollInterval(state.data, state.status === 'error'), refetchOnWindowFocus: true, retry: false });
  const accountQuery = useQuery({ queryKey: accountKey, queryFn: loadAccount,
    refetchInterval: ({ state }) => pollInterval(configurationsQuery.data, state.status === 'error' || configurationsQuery.isError),
    refetchOnWindowFocus: true, retry: false });

  const clearSession = async () => {
    const userId = accountQuery.data?.user_id;
    await queryClient.cancelQueries({ queryKey: accessRootKey });
    queryClient.removeQueries({ queryKey: accessRootKey });
    if (userId) {
      clearPaymentAttemptForUser(userId);
      clearEarnedQuantityAttempt(userId);
    }
    navigate('/', { replace: true });
  };
  useEffect(() => { if (isUnauthorized(accountQuery.error) || isUnauthorized(configurationsQuery.error)) void clearSession();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountQuery.error, configurationsQuery.error]);
  const onError = (error: unknown) => { if (isUnauthorized(error)) void clearSession(); };
  const onChanged = async () => { pollStartedAt.current = null; await Promise.all([queryClient.invalidateQueries({ queryKey: accountKey }), queryClient.invalidateQueries({ queryKey: configurationsKey })]); };
  const onEarnedChanged = async () => {
    await Promise.all([accountKey, configurationsKey].map(queryKey =>
      queryClient.invalidateQueries({ queryKey }, { throwOnError: true })));
  };
  const onEarnedAccepted = async (ids: string[]) => {
    const started = Date.now();
    earnedWaiting.current = { ids, deadline: started + configurationPollTimeoutMs };
    pollStartedAt.current = started;
    await onEarnedChanged();
  };
  const logoutMutation = useMutation({ mutationFn: logout, onSuccess: clearSession, onError: (error) => { if (isUnauthorized(error)) void clearSession(); } });

  if (accountQuery.isPending || configurationsQuery.isPending) return <AppShell title={t('account')}><p>{t('loadingAccount')}</p></AppShell>;
  if (!accountQuery.data || !configurationsQuery.data) return <AppShell title={t('account')}><p className={styles.error}>{t('accountLoadFailed')}</p></AppShell>;
  const common = {
    helpReady: accountQuery.isSuccess && configurationsQuery.isSuccess,
    historyAvailable: !logoutMutation.isPending && !isAccessDenied(accountQuery.error) && !isAccessDenied(configurationsQuery.error),
    account: accountQuery.data,
    configurations: configurationsQuery.data,
    notice: (location.state as { noticeKey?: string } | null)?.noticeKey === 'signedIn',
    logoutPending: logoutMutation.isPending,
    logoutError: logoutMutation.isError && !isUnauthorized(logoutMutation.error),
    onChanged,
    onError,
    onLogout: () => logoutMutation.mutate()
  };
  if (accountQuery.data.account_surface === 'pilot') return <PilotAccountPage {...common} />;
  if (accountQuery.data.account_surface === 'commercial') return <CommercialAccountPage {...common} onEarnedAccepted={onEarnedAccepted} onEarnedChanged={onEarnedChanged} />;
  if (accountQuery.data.account_surface === 'review') return <Suspense fallback={<AppShell title={t('account')}><p>{t('loadingAccount')}</p></AppShell>}><ReviewAccountPage {...common} /></Suspense>;
  return <AppShell title={t('account')}><p className={styles.error} role="alert">{t('accountSurfaceUnsupported')}</p></AppShell>;
}
