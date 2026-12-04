import type { BillingAccountSummary } from '@wg-paid/api';
import { configurationQuantity } from '../../i18n/deviceQuantity';
import { useLocale } from '../../i18n/localeContext';
import { classifyCurrentQuantityPeriod, settlementBlocked } from './billingIntent';
import styles from './Billing.module.css';

export function CommercialBillingSummary({ billing }: { billing: BillingAccountSummary }) {
  const { locale, t } = useLocale();
  const c = billing.commercial;
  const source = classifyCurrentQuantityPeriod(billing);
  const inactive = c?.coverage_state === 'inactive';
  const covered = c?.coverage_state === 'covered' || c?.coverage_state === 'trial';
  const trial = source === 'trial' && (covered || !c);
  const date = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleDateString(locale === 'ru' ? 'ru-RU' : 'en-US') : '';
  const service = date(c?.service_through);
  const paid = date(c?.paid_through);
  const due = date(c?.next_payment_due_at);
  const quantity = configurationQuantity(billing.slot_quantity, locale);
  const amount = new Intl.NumberFormat(locale === 'ru' ? 'ru-RU' : 'en-US', { style: 'currency', currency: billing.currency }).format(billing.monthly_amount_kopeks / 100);
  const status = settlementBlocked(billing) ? t('coverageSettlement')
    : inactive ? t('billingStatus_expired')
      : c?.coverage_state === 'cancel_at_period_end' ? t('coverageCancel')
        : c?.coverage_state === 'transition_pending' ? t('coverageTransition')
          : c?.coverage_state === 'review_required' ? t('coverageReview')
            : trial ? t('billingStatus_trial')
              : covered && source === 'earned' ? t('coverageEarned')
                : covered && source === 'paid' ? t('billingStatus_active_paid') : t('coverageUnknown');

  return <article className={styles.card}>
    <h3>{t(trial ? 'billingCurrentTrialTitle' : 'billingCurrentTitle')}</h3>
    <strong>{status}</strong>
    {trial || !c ? <p>{quantity}</p> : null}
    {!trial ? <p>{t('billingTerms', { amount, configurations: quantity })}</p> : null}
    {service && !inactive ? <p>{t('coverageServiceThrough', { date: service })}</p> : null}
    {!service && !inactive ? <p>{t('coverageDateUnavailable')}</p> : null}
    {paid ? <p>{t('billingPaidThrough', { date: paid })}</p> : null}
    {due && !settlementBlocked(billing) ? <p>{t('coverageNextDue', { date: due })}</p> : null}
    {date(billing.quantity_period_start) && date(billing.quantity_period_end)
      ? <p>{t('billingCurrentQuantityPeriod', { start: date(billing.quantity_period_start), end: date(billing.quantity_period_end) })}</p> : null}
    {c?.paid_reactivation_required ? <p>{t('bonusReactivation')}</p> : null}
    {c ? <>
      {c.available_months > 0 || c.program_active ? <p><strong>{t('bonusAvailable', { count: c.available_months })}</strong></p> : null}
      <details>
        <summary>{t('bonusDetails')}</summary>
        <p>{t('bonusCounters', { available: c.available_months, earned: c.earned_months_total, used: c.consumed_months_total })}</p>
        <p>{t('bonusRegistrations', { direct: c.direct_registrations, program: c.program_registrations })}</p>
        {c.program_active ? <p>{t('bonusProgram')}</p> : null}
        {billing.bonus_history?.length ? <ul>
          {billing.bonus_history.map((row, index) => <li key={index}>
            <strong>{row.invitee_display_name?.trim() || t('bonusUnnamed')}</strong>{' · '}
            {t('bonusEarnedAt', { date: date(row.earned_at) || t('coverageDateUnavailable') })}
            {row.consumed_at ? <> · {t('bonusUsedAt', { date: date(row.consumed_at) || t('coverageDateUnavailable') })}</> : null}
          </li>)}
        </ul> : <p>{t('bonusNoHistory')}</p>}
      </details>
    </> : null}
  </article>;
}
