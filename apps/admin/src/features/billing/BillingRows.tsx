import type { BillingAccountRow, BillingPaymentRow } from '@wg-paid/api/billing';
import { PersonalMailCounts } from '../../components/PersonalMailCounts';
import { money, time } from './billingDomain';
import styles from './Billing.module.css';
export function AccountFields({ account: a }: { account: BillingAccountRow }) {
  const c = a.category === 'commercial' ? a.commercial : null;
  const settlement = a.category === 'commercial' ? a.settlement : null;
  return <dl className={styles.fields}>
    <div><dt>Категория / статус</dt><dd>{a.category} / {a.status}</dd></div>
    <div><dt>Billing mode / access grant</dt><dd>{a.billing_mode} / {a.access_grant_status ?? 'Нет данных'}</dd></div>
    <div><dt>Конфигурации / ожидаемое количество</dt><dd>{a.slot_quantity} / {a.pending_slot_quantity ?? 'Нет данных'}</dd></div>
    <div><dt>Начало текущего периода</dt><dd>{time(a.current_period_start_utc)}</dd></div>
    <div><dt>Текущий период до</dt><dd>{time(a.current_period_end_utc)}</dd></div>
    <div><dt>Период количества до</dt><dd>{time(a.quantity_period_end_utc)}</dd></div>
    {c ? <>
      <div><dt>Оплачено до</dt><dd>{time(c.paid_through)}</dd></div>
      <div><dt>Гарантированное покрытие до</dt><dd>{time(c.service_through)}</dd></div>
      <div><dt>Следующий платёж</dt><dd>{time(c.next_payment_due_at)}</dd></div>
      <div><dt>Источник периода / покрытие</dt><dd>{c.current_period_source ?? 'Нет данных'} / {c.coverage_state}</dd></div>
      <div><dt>Месяцы начислены / использованы / доступны</dt><dd>{c.earned_months_total} / {c.consumed_months_total} / {c.available_months}</dd></div>
      <div><dt>Все прямые регистрации / регистрации программы</dt><dd>{c.direct_registrations} / {c.program_registrations}</dd></div>
      {c.earned_retirement_target_quantity !== null ? <div>
        <dt>Запланированное уменьшение</dt><dd>{c.earned_retirement_target_quantity} · {time(c.earned_retirement_effective_at)}
          {c.earned_retirement_configuration_ids.length ? <details><summary>Configuration ID</summary>
            <ul>{c.earned_retirement_configuration_ids.map(id => <li key={id}>{id}</li>)}</ul>
          </details> : null}
        </dd>
      </div> : null}
    </> : null}
    {settlement ? <div><dt>Сверка платежа</dt><dd>
      <strong>{settlement.severity.toUpperCase()}</strong>{settlement.severity === 'critical' ? ' · ручной разбор' : ''}
      <p>Граница: {time(settlement.boundary_at)} · {settlement.boundary_due ? 'наступила' : 'ожидается'} · {settlement.boundary_age_seconds} с</p>
      <p>Неразрешённые: {settlement.unresolved_count} · без привязки: {settlement.unbound_count}</p>
    </dd></div> : null}
    {a.category === 'commercial' && a.personal_mail_counts ? <div><dt>Персональная почта</dt><dd><PersonalMailCounts counts={a.personal_mail_counts} ru /></dd></div> : null}
    <div><dt>Последний подтверждённый платёж</dt><dd>{money(a.last_succeeded_payment_amount_kopeks)} · {time(a.last_succeeded_payment_at_utc)}</dd></div>
    <div><dt>Последняя запись об отправке напоминания</dt><dd>{a.last_reminder_sent_at_utc ? time(a.last_reminder_sent_at_utc) : 'Нет записи об отправке; это не доказательство неотправки'}</dd></div>
    <div><dt>Напоминание для текущего периода</dt><dd>{a.current_period_reminder_sent_at_utc ? time(a.current_period_reminder_sent_at_utc) : 'Нет записи об отправке'}</dd></div>
    <div><dt>Срок в ближайшие 3 дня</dt><dd>{a.due_within_3_days ? 'Да; не подтверждает отправку напоминания' : 'Нет'}</dd></div>
  </dl>;
}
export function BillingAccounts({ rows, select }: { rows: BillingAccountRow[]; select: (id: string) => void }) {
  return <table className={styles.rows} aria-label="Состояние Billing аккаунтов"><thead><tr><th>Аккаунт</th><th>Подписка и evidence</th></tr></thead><tbody>{rows.map(a => <tr className={styles.row} key={a.billing_account_id}>
    <td><button type="button" onClick={() => select(a.billing_account_id)}>{a.email ?? a.display_name ?? 'Аккаунт без email'}</button><p>{a.display_name ?? 'Имя не указано'} · {a.status} · {a.category}</p></td>
    <td><p>Текущий период до: {time(a.current_period_end_utc)}</p><p>Последний платёж: {money(a.last_succeeded_payment_amount_kopeks)} · {time(a.last_succeeded_payment_at_utc)}</p>{a.due_within_3_days ? <strong>{a.category === 'commercial' ? 'Граница покрытия в ближайшие 3 дня' : 'Срок в ближайшие 3 дня'}</strong> : null}
    <details><summary>Состояние подписки и напоминания</summary><AccountFields account={a} />{a.reminder_evidence_truncated ? <p>Данные о напоминаниях ограничены.</p> : null}</details></td>
  </tr>)}</tbody></table>;
}
export function BillingPayments({ rows, select }: { rows: BillingPaymentRow[]; select: (id: string) => void }) {
  return <table className={styles.rows} aria-label="Глобальные платежи"><thead><tr><th>Платёж / аккаунт</th><th>Состояние и период</th></tr></thead><tbody>{rows.map(p => <tr className={styles.row} key={p.payment_id}>
    <td>{p.billing_account_id ? <button type="button" onClick={() => select(p.billing_account_id!)}>{p.email ?? 'Аккаунт без email'}</button> : <strong>Без привязки к аккаунту</strong>}<p>{p.category} · {money(p.amount_kopeks, p.currency)}</p></td>
    <td><dl className={styles.fields}>
      <div><dt>Статус / provider status</dt><dd>{p.status} / {p.provider_status ?? 'Нет данных'}</dd></div>
      <div><dt>Вид / количество до → после</dt><dd>{p.kind} / {p.quantity_before} → {p.quantity_after}</dd></div>
      <div><dt>Создан</dt><dd>{time(p.created_at_utc)}</dd></div><div><dt>Подтверждён</dt><dd>{time(p.succeeded_at_utc)}</dd></div>
      <div><dt>Целевой период</dt><dd>{time(p.target_period_start_utc)} — {time(p.target_period_end_utc)}</dd></div>
      <div><dt>Payment ID</dt><dd>{p.payment_id}</dd></div>
    </dl></td>
  </tr>)}</tbody></table>;
}
