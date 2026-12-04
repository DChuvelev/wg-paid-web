import type { Overview } from '@wg-paid/api/billing';
import { time } from './billingDomain';
import styles from './Billing.module.css';

const phaseLabel = { before: 'До запуска', after: 'После запуска', mixed: 'Неделя запуска' };
const utcDay = (value: string) => new Date(value).toLocaleDateString('ru-RU', { timeZone: 'UTC' });

export function ReferralAnalytics({ data }: { data: NonNullable<Overview['referral_analytics']> }) {
  const scale = Math.max(1, ...data.first_payment_weeks.map(week => week.first_full_paid_accounts));
  const conversion = data.qualified_conversion === null ? 'Нет данных'
    : new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 2 }).format(data.qualified_conversion);

  return <section aria-label="Реферальная программа">
    <h3>Реферальная программа</h3>
    <p>{data.activated_at ? `Когорта с запуска: ${time(data.activated_at)}. Период просмотра Billing на эти итоги не влияет.`
      : 'Программа ещё не запущена.'} {data.awards_enabled ? 'Начисления включены.' : 'Начисления выключены.'}</p>
    <dl className={styles.metrics}>
      <div><dt>Регистрации / первые полные платежи</dt><dd>{data.registered} / {data.qualified_first_payments}</dd></div>
      <div><dt>Конверсия</dt><dd>{data.activated_at ? conversion : 'Нет данных'}</dd></div>
      <div><dt>Месяцы начислены / использованы / доступны</dt><dd>{data.earned_months} / {data.consumed_months} / {data.available_months}</dd></div>
    </dl>
    <h4>Первые полные платежи по неделям UTC</h4>
    <ul className={styles.weekChart}>{data.first_payment_weeks.map(week =>
      <li key={week.start_utc}>
        <span>{utcDay(week.start_utc)} – {utcDay(week.end_utc)} · {phaseLabel[week.phase]}{week.complete ? '' : ' · неполная неделя'}</span>
        <span className={styles.weekBar} data-phase={week.phase} aria-hidden="true">
          <span style={{ width: `${100 * week.first_full_paid_accounts / scale}%` }} />
        </span>
        <strong>{week.first_full_paid_accounts}</strong>
      </li>
    )}</ul>
    <p>Исключено из графика из-за неоднозначной истории платежей: {data.unclassified_payment_accounts}.</p>
  </section>;
}
