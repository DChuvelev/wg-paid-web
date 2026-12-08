import adminStyles from '../../app/Admin.module.css';
import { useState, type ReactNode } from 'react';
import type { UserWorkspace } from '@wg-paid/api';
import { ReadOnlyQueryState } from '../../components/ReadOnlyQueryState';
import { PersonalMailStatus } from '../../components/PersonalMailCounts';
import { BillingReferralEvidence } from '../billing/BillingAccountEvidence';
import { BillingTimeline } from '../billing/BillingAccountDetail';
import { billingPresentation } from '../billing/billingDomain';
import { useUserWorkspace, type HistoryOffset } from './useUserWorkspace';
import styles from './UserWorkspace.module.css';

const sections = {
  payments_offset: { title: 'Платежи', rows: 'payments', truncated: 'payments_truncated' },
  mail_offset: { title: 'Персональная почта', rows: 'personal_mail', truncated: 'personal_mail_truncated' },
  events_offset: { title: 'Действия пользователя', rows: 'actor_events', truncated: 'actor_events_truncated' }
} as const;

export function WorkspaceHistory({ data, onSessionExpired }: {
  data: UserWorkspace; onSessionExpired: () => void;
}) {
  const { time, money, label } = billingPresentation();
  return <section aria-label="История">
    <h3>История</h3>
    <HistoryPage start={data} section="payments_offset" onSessionExpired={onSessionExpired}>
      {page => <ul>{page.payments.map(row => <li key={row.payment_id}>
        {time(row.succeeded_at_utc ?? row.created_at_utc)} · {money(row.amount_kopeks, row.currency)} · {label(row.kind)} · {label(row.status)}
      </li>)}</ul>}
    </HistoryPage>
    <HistoryPage start={data} section="mail_offset" onSessionExpired={onSessionExpired}
      explanation="Принятие SMTP не подтверждает доставку или прочтение.">
      {page => <ul>{page.personal_mail.map((row, index) => <li key={index}>
        <PersonalMailStatus kind={row.kind} state={row.state} ru /> · {time(row.created_at)} · попыток {row.attempt_count}
        {row.claimed_at ? ` · взято ${time(row.claimed_at)}` : ''}{row.completed_at ? ` · завершено ${time(row.completed_at)}` : ''}
        {row.error_code ? ` · ${row.error_code}` : ''}
      </li>)}</ul>}
    </HistoryPage>
    <HistoryPage start={data} section="events_offset" onSessionExpired={onSessionExpired}
      explanation="События с этим пользователем в роли актора. История действий над его аккаунтом может включать другие события.">
      {page => <ul>{page.actor_events.map((row, index) => <li key={index}>
        {time(row.occurred_at)} · {row.event_type} · {row.actor_kind}{row.object_type ? ` · ${row.object_type}` : ''}
      </li>)}</ul>}
    </HistoryPage>
    {data.billing ? <details><summary>Хронология Billing</summary><BillingTimeline data={data.billing} /></details> : null}
    {data.account_surface === 'commercial' && data.billing ? <BillingReferralEvidence data={data.billing} /> : null}
  </section>;
}

function HistoryPage({ start, section, onSessionExpired, explanation, children }: {
  start: UserWorkspace; section: HistoryOffset; onSessionExpired: () => void;
  explanation?: string; children: (data: UserWorkspace) => ReactNode;
}) {
  const [offsets, setOffsets] = useState([0]);
  const offset = offsets.at(-1)!;
  const query = useUserWorkspace(start.user.user_id, onSessionExpired, section, offset);
  const config = sections[section];
  const data = offset > 0 ? query.data : start;
  const count = data?.[config.rows].length ?? 0;
  const truncated = Boolean(data?.[config.truncated]);
  return <details>
    <summary>{config.title}</summary>
    {explanation ? <p>{explanation}</p> : null}
    {offset > 0 ? <ReadOnlyQueryState pending={query.isPending} error={query.error} retry={() => void query.refetch()} /> : null}
    {data ? count ? children(data) : <p>На этой странице записей нет.</p> : null}
    {truncated ? <p>Есть другие сохранённые записи.</p> : null}
    {offset || truncated ? <nav className={styles.actions} aria-label={`Страницы: ${config.title}`}>
      <button className={adminStyles.secondaryButton} type="button" disabled={!offset} onClick={() => setOffsets(value => value.slice(0, -1))}>Предыдущая</button>
      <span>Смещение {offset}</span>
      <button className={adminStyles.secondaryButton} type="button" disabled={!truncated || !count} onClick={() => setOffsets(value => [...value, data![section] + count])}>Следующая</button>
    </nav> : null}
  </details>;
}
