import adminStyles from '../../app/Admin.module.css';
import { useEffect, useRef } from 'react';
import { ModalDialog } from '../../components/ModalDialog';
import { ReadOnlyQueryState } from '../../components/ReadOnlyQueryState';
import { invitedBy } from '../invitationSources/invitationSourceDomain';
import { InvitationCohortSummary } from '../invitationSources/InvitationCohortSummary';
import { formatTimestamp, runtimeConnectionsKey } from '../connections/connectionsDomain';
import { AccountFields } from '../billing/BillingRows';
import { useQuery } from '@tanstack/react-query';
import type { UserWorkspace } from '@wg-paid/api';
import { useUserWorkspace } from './useUserWorkspace';
import { loadRuntimeConnections } from '../../lib/adminApi';
import { isUserUuid } from './userUuid';
import { UserIdentityLink } from './UserIdentityLink';
import { WorkspaceConnections } from './WorkspaceConnections';
import { WorkspaceHistory } from './WorkspaceHistory';
import styles from './UserWorkspace.module.css';

export function UserWorkspaceDrawer({ id, close, onSessionExpired, observeConnections }: {
  id: string; close: () => void; onSessionExpired: () => void; observeConnections: boolean;
}) {
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = content.current?.parentElement;
    if (!scroller) return;
    scroller.querySelector<HTMLButtonElement>('[data-close-control]')?.focus({ preventScroll: true });
    scroller.scrollTop = 0;
  }, [id]);

  return <ModalDialog title="Карточка пользователя" closeLabel="Закрыть карточку" onClose={close}>
    <div ref={content} className={styles.workspace} lang="ru">
      {isUserUuid(id) ? <WorkspaceData key={id} id={id} onSessionExpired={onSessionExpired} observeConnections={observeConnections} />
        : <p role="alert">Неверный UUID пользователя.</p>}
    </div>
  </ModalDialog>;
}

function WorkspaceData({ id, onSessionExpired, observeConnections }: {
  id: string; onSessionExpired: () => void; observeConnections: boolean;
}) {
  const query = useUserWorkspace(id, onSessionExpired);
  const runtime = useQuery({ queryKey: runtimeConnectionsKey, queryFn: ({ signal }) => loadRuntimeConnections(signal), enabled: false });
  const latest = observeConnections && !runtime.isError ? runtime.data : undefined;
  const data = query.data;
  return <>
    <ReadOnlyQueryState pending={query.isPending} error={query.error} retry={() => void query.refetch()} />
    {data ? <>
      <WorkspaceIdentity data={data} />
      <button className={adminStyles.secondaryButton} type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Обновить карточку</button>
      <WorkspaceConnections data={data} latest={latest} />
      {data.billing ? <section aria-label="Billing"><h3>Billing</h3><AccountFields account={data.billing.account} workspace /></section>
        : <p>Данные Billing отсутствуют.</p>}
      <WorkspaceHistory data={data} onSessionExpired={onSessionExpired} />
      <InvitationCohortSummary data={data.direct_invitation_cohort} source={{
        source_id: id, label: data.user.display_name?.trim() || data.user.email, secondary_label: null
      }} />
    </> : null}
  </>;
}

function WorkspaceIdentity({ data }: { data: UserWorkspace }) {
  const { user } = data;
  const time = (value: string | null) => formatTimestamp(value, 'ru');
  return <section aria-label="Пользователь">
    <h3>{user.display_name?.trim() || user.email}</h3>
    {user.display_name?.trim() ? <p>{user.email}</p> : null}
    <p>Данные на {time(data.as_of_utc)}.</p>
    <dl className={styles.fields}>
      <div><dt>Тип аккаунта</dt><dd>{data.account_surface ?? 'Неизвестно'}</dd></div>
      <div><dt>Заметка администратора</dt><dd className={styles.note}>{user.admin_note?.trim() || '—'}</dd></div>
      <div><dt>Источник регистрации</dt><dd><UserIdentityLink id={user.invited_by_origin === 'user' ? user.invited_by_user_id : null}>{invitedBy(user)}</UserIdentityLink></dd></div>
      <div><dt>Аккаунт создан</dt><dd>{time(user.created_at)}</dd></div>
      <div><dt>Email подтверждён</dt><dd>{time(user.email_verified_at)}</dd></div>
      <div><dt>Приглашение выдано / погашено</dt><dd>{time(user.invite_issued_at)} / {time(user.invite_redeemed_at)}</dd></div>
      <div><dt>Право приглашать</dt><dd>{user.referrals_enabled ? 'Разрешено' : 'Отключено'} · {user.referral_limit || 'без лимита'}</dd></div>
      {user.deletion_requested_at ? <div><dt>Удаление запрошено</dt><dd>{time(user.deletion_requested_at)}</dd></div> : null}
    </dl>
    <h4>Доступ</h4>
    {user.grants.length ? <ul>{user.grants.map(grant => <li key={grant.id}>
      {grant.status} · срок {time(grant.valid_until)} · конфигурации {grant.configuration_count} / {grant.configuration_limit}
    </li>)}</ul> : <p>Записей о доступе нет.</p>}
  </section>;
}
