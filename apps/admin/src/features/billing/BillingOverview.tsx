import type { Overview } from '@wg-paid/api/billing';
import { ReferralAnalytics } from './ReferralAnalytics';
import { money, time } from './billingDomain';
import styles from './Billing.module.css';
export function BillingOverview({ data: d }: { data: Overview }) {
  const dueLabel = d.scope === 'review' ? 'Срок в ближайшие 3 дня'
    : d.scope === 'all' ? 'Ближайшие 3 дня: покрытие Commercial / срок Review' : 'Покрытие Commercial до ближайших 3 дней';
  const metrics = [['Сейчас active_paid', d.accounts_by_status.active_paid ?? 'Нет данных'], [dueLabel, d.active_paid_due_within_3_days], ['Когда-либо платили', d.ever_paid_accounts], ['Подтверждённые платежи', d.succeeded_count], ['Поступления gross', money(d.succeeded_gross_kopeks)], ['Созданы / ожидаются / отменены', `${d.created_count} / ${d.pending_count} / ${d.canceled_count}`], ['Зафиксированные отправки напоминаний', d.reminder_sent_count], ['Unattributed: подтверждения / сумма', `${d.unattributed_succeeded_count ?? 'Нет данных'} / ${money(d.unattributed_succeeded_kopeks)}`]];
  return <><dl className={styles.metrics}>{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p>Сумма подтверждённых платежей до возвратов, chargebacks и комиссий; не net revenue.</p><p>active_paid — сохранённый billing status, не показатель доступности VPN. Trial не является paid; исторические плательщики показаны отдельно.</p>
    <p>Период: {time(d.period_start_utc)} — {time(d.period_end_utc)} · Scope: {d.scope}</p>
    {d.scope !== 'review' && d.commercial_active_period_sources ? <dl className={styles.metrics}>
      {(['paid', 'earned', 'trial'] as const).map(source =>
        <div key={source}><dt>Текущий период · {source}</dt><dd>{d.commercial_active_period_sources?.[source] ?? 'Нет данных'}</dd></div>)}
    </dl> : null}
    {d.scope !== 'review' && d.settlement_by_severity ? <dl className={styles.metrics}>
      {(['info', 'warning', 'critical'] as const).map(severity =>
        <div key={severity}><dt>Сверка · {severity.toUpperCase()}</dt><dd>{d.settlement_by_severity?.[severity] ?? 'Нет данных'}</dd></div>)}
    </dl> : null}
    {d.scope !== 'review' && d.referral_analytics ? <ReferralAnalytics data={d.referral_analytics} /> : null}
    </>;
}
