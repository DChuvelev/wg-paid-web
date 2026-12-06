import type { Overview } from '@wg-paid/api/billing';
import { billingPresentation, utcDay } from './billingDomain';
import styles from './Billing.module.css';

export function ReferralAnalytics({ data }: { data: NonNullable<Overview['referral_analytics']> }) {
  const { t, time, locale } = billingPresentation();
  const phaseLabel = { before: t('До запуска', 'Before launch'), after: t('После запуска', 'After launch'), mixed: t('Неделя запуска', 'Launch week') };
  const scale = Math.max(1, ...data.first_payment_weeks.map(week => week.first_full_paid_accounts));
  const conversion = data.qualified_conversion === null ? t("Нет данных", "Unavailable")
    : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }).format(data.qualified_conversion);

  return <section aria-label={t("Реферальная программа", "Referral program")}>
    <h3>{t("Реферальная программа", "Referral program")}</h3>
    <p>{data.activated_at ? t(`Когорта с запуска: ${time(data.activated_at)}. Период просмотра Billing на эти итоги не влияет.`, `Cohort since launch: ${time(data.activated_at)}. The Billing lookback does not affect these totals.`)
      : t("Программа ещё не запущена.", "The program has not launched.")} {data.awards_enabled ? t("Начисления включены.", "Awards enabled.") : t("Начисления выключены.", "Awards disabled.")}</p>
    <dl className={styles.metrics}>
      <div><dt>{t("Регистрации / первые полные платежи", "Registrations / first full payments")}</dt><dd>{data.registered} / {data.qualified_first_payments}</dd></div>
      <div><dt>{t("Конверсия", "Conversion")}</dt><dd>{data.activated_at ? conversion : t("Нет данных", "Unavailable")}</dd></div>
      <div><dt>{t("Месяцы начислены / использованы / доступны", "Months earned / used / available")}</dt><dd>{data.earned_months} / {data.consumed_months} / {data.available_months}</dd></div>
    </dl>
    <h4 className={styles.weekChartTitle}>{t("Первые полные платежи по неделям UTC", "First full payments by UTC week")}</h4>
    <ul className={styles.weekChart}>{data.first_payment_weeks.map(week =>
      <li key={week.start_utc}>
        <span>
          <span className={styles.weekDates}><time dateTime={week.start_utc}>{utcDay(week.start_utc, locale)}</time> – <time dateTime={week.end_utc}>{utcDay(week.end_utc, locale)}</time></span>
          {' · '}{phaseLabel[week.phase]}{week.complete ? '' : t(" · неполная неделя", " · incomplete week")}</span>
        <span className={styles.weekBar} data-phase={week.phase} aria-hidden="true">
          <span style={{ width: `${100 * week.first_full_paid_accounts / scale}%` }} />
        </span>
        <strong>{week.first_full_paid_accounts}</strong>
      </li>
    )}</ul>
    <p>{t("Исключено из графика из-за неоднозначной истории платежей:", "Excluded from the chart because of ambiguous payment history:")} {data.unclassified_payment_accounts}.</p>
  </section>;
}
