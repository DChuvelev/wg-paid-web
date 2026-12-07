import type { Overview } from '@wg-paid/api/billing';
import { ReferralAnalytics } from './ReferralAnalytics';
import { billingPresentation } from './billingDomain';
import styles from './Billing.module.css';
export function BillingOverview({ data: d }: { data: Overview }) {
  const { t, time, money, label } = billingPresentation();
  const dueLabel = d.scope === 'review' ? t("Срок в ближайшие 3 дня", "Due in the next 3 days")
    : d.scope === 'all' ? t("Ближайшие 3 дня: коммерческое покрытие / срок Review", "Next 3 days: Commercial coverage / Review due") : t("Граница коммерческого покрытия в ближайшие 3 дня", "Commercial coverage due in the next 3 days");
  const metrics = [[t("Активные подписки", "Active subscriptions now"), d.accounts_by_status.active_paid ?? t("Нет данных", "Unavailable")], [dueLabel, d.active_paid_due_within_3_days], [t("Когда-либо платили", "Ever paid"), d.ever_paid_accounts], [t("Подтверждённые платежи", "Confirmed payments"), d.succeeded_count], [t("Валовые поступления", "Gross receipts"), money(d.succeeded_gross_kopeks)], [t("Созданы / ожидаются / отменены", "Created / pending / canceled"), `${d.created_count} / ${d.pending_count} / ${d.canceled_count}`], [t("Зафиксированные отправки напоминаний", "Recorded reminder sends"), d.reminder_sent_count], [t("Без привязки: подтверждения / сумма", "Unattributed: confirmations / amount"), `${d.unattributed_succeeded_count ?? t("Нет данных", "Unavailable")} / ${money(d.unattributed_succeeded_kopeks)}`]];
  return <><dl className={styles.metrics}>{metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p>{t("Сумма подтверждённых платежей до возвратов, оспариваний и комиссий, без расчёта чистой выручки.", "Confirmed payments before refunds, chargebacks, and fees. Net revenue is excluded.")}</p><p>{t("Статус подписки отражает данные учёта. Доступность VPN оценивается отдельно. Пробные периоды и пользователи, ранее вносившие оплату, показаны отдельно.", "Billing reports the subscription status. VPN availability is assessed separately. Trial periods and historical payers are reported separately.")}</p>
    <p>{t("Период:", "Period:")} {time(d.period_start_utc)} — {time(d.period_end_utc)} · {t("Область:", "Scope:")} {label(d.scope)}</p>
    {d.scope !== 'review' && d.commercial_active_period_sources ? <dl className={styles.metrics}>
      {(['paid', 'earned', 'trial'] as const).map(source =>
        <div key={source}><dt>{t('Текущий период', 'Current period')} · {label(source)}</dt><dd>{d.commercial_active_period_sources?.[source] ?? t("Нет данных", "Unavailable")}</dd></div>)}
    </dl> : null}
    {d.scope !== 'review' && d.settlement_by_severity ? <dl className={styles.metrics}>
      {(['info', 'warning', 'critical'] as const).map(severity =>
        <div key={severity}><dt>{t('Сверка', 'Reconciliation')} · {label(severity)}</dt><dd>{d.settlement_by_severity?.[severity] ?? t("Нет данных", "Unavailable")}</dd></div>)}
    </dl> : null}
    {d.scope !== 'review' && d.referral_analytics ? <ReferralAnalytics data={d.referral_analytics} /> : null}
    </>;
}
