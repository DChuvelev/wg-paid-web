import { UserIdentityLink } from '../userWorkspace/UserIdentityLink';
import type { BillingAccountRow, BillingPaymentRow } from '@wg-paid/api/billing';
import { PersonalMailCounts } from '../../components/PersonalMailCounts';
import { billingPresentation } from './billingDomain';
import styles from './Billing.module.css';
export function AccountFields({ account: a, workspace = false }: { account: BillingAccountRow; workspace?: boolean }) {
  const { t, time, money, label, locale } = billingPresentation();
  const c = a.category === 'commercial' ? a.commercial : null;
  const settlement = a.category === 'commercial' ? a.settlement : null;
  return <dl className={styles.fields}>
    <div><dt>{t("Категория / статус", "Category / status")}</dt><dd>{label(a.category)} / {label(a.status)}</dd></div>
    <div><dt>{t("Режим оплаты / доступ", "Billing mode / access grant")}</dt><dd>{label(a.billing_mode)} / {label(a.access_grant_status)}</dd></div>
    <div><dt>{t("Конфигурации / ожидаемое количество", "Configurations / pending quantity")}</dt><dd>{a.slot_quantity} / {a.pending_slot_quantity ?? t("Нет данных", "Unavailable")}</dd></div>
    <div><dt>{t("Начало текущего периода", "Current period starts")}</dt><dd>{time(a.current_period_start_utc)}</dd></div>
    <div><dt>{t("Текущий период до", "Current period ends")}</dt><dd>{time(a.current_period_end_utc)}</dd></div>
    <div><dt>{t("Период количества до", "Quantity period ends")}</dt><dd>{time(a.quantity_period_end_utc)}</dd></div>
    {c ? <>
      <div><dt>{t("Оплачено до", "Paid through")}</dt><dd>{time(c.paid_through)}</dd></div>
      <div><dt>{t("Гарантированное покрытие до", "Guaranteed coverage through")}</dt><dd>{time(c.service_through)}</dd></div>
      <div><dt>{t("Следующий платёж", "Next payment")}</dt><dd>{time(c.next_payment_due_at)}</dd></div>
      <div><dt>{t("Источник периода / покрытие", "Period source / coverage")}</dt><dd>{label(c.current_period_source)} / {label(c.coverage_state)}</dd></div>
      <div><dt>{t("Месяцы начислены / использованы / доступны", "Months earned / used / available")}</dt><dd>{c.earned_months_total} / {c.consumed_months_total} / {c.available_months}</dd></div>
      <div><dt>{t("Все прямые регистрации / регистрации программы", "Direct registrations / program registrations")}</dt><dd>{c.direct_registrations} / {c.program_registrations}</dd></div>
      {workspace ? <div><dt>{t("Блокировка сверки / требуется реактивация оплатой", "Settlement blocked / paid reactivation required")}</dt>
        <dd>{c.settlement_blocked ? t("Да", "Yes") : t("Нет", "No")} / {c.paid_reactivation_required ? t("Да", "Yes") : t("Нет", "No")}</dd></div> : null}
      {c.earned_retirement_target_quantity !== null ? <div>
        <dt>{t("Запланированное уменьшение", "Scheduled reduction")}</dt><dd>{c.earned_retirement_target_quantity} · {time(c.earned_retirement_effective_at)}
          {c.earned_retirement_configuration_ids.length ? <details><summary>{t("Идентификаторы конфигураций", "Configuration IDs")}</summary>
            <ul>{c.earned_retirement_configuration_ids.map(id => <li key={id}>{id}</li>)}</ul>
          </details> : null}
        </dd>
      </div> : null}
    </> : null}
    {settlement ? <div><dt>{t("Сверка платежа", "Payment reconciliation")}</dt><dd>
      <strong>{label(settlement.severity)}</strong>{settlement.severity === 'critical' ? t(" · ручной разбор", " · manual review") : ''}
      <p>{t("Граница:", "Boundary:")} {time(settlement.boundary_at)} · {settlement.boundary_due ? t("наступила", "reached") : t("ожидается", "pending")} · {settlement.boundary_age_seconds} {t("с", "s")}</p>
      <p>{t("Неразрешённые:", "Unresolved:")} {settlement.unresolved_count} · {t("без привязки:", "unbound:")} {settlement.unbound_count}</p>
    </dd></div> : null}
    {!workspace && a.category === 'commercial' && a.personal_mail_counts ? <div><dt>{t("Персональная почта", "Personal mail")}</dt><dd><PersonalMailCounts counts={a.personal_mail_counts} ru={locale === 'ru'} /></dd></div> : null}
    <div><dt>{t("Последний подтверждённый платёж", "Last confirmed payment")}</dt><dd>{money(a.last_succeeded_payment_amount_kopeks)} · {time(a.last_succeeded_payment_at_utc)}</dd></div>
    <div><dt>{t("Последняя запись об отправке напоминания", "Last recorded reminder send")}</dt><dd>{a.last_reminder_sent_at_utc ? time(a.last_reminder_sent_at_utc) : t("Нет записи об отправке; это не доказательство неотправки", "No send record; the send status is unknown")}</dd></div>
    <div><dt>{t("Напоминание для текущего периода", "Reminder for current period")}</dt><dd>{a.current_period_reminder_sent_at_utc ? time(a.current_period_reminder_sent_at_utc) : t("Нет записи об отправке", "No send record")}</dd></div>
    <div><dt>{t("Срок в ближайшие 3 дня", "Due in the next 3 days")}</dt><dd>{a.due_within_3_days ? t("Да; не подтверждает отправку напоминания", "Yes; reminder send unconfirmed") : t("Нет", "No")}</dd></div>
  </dl>;
}
export function BillingAccounts({ rows, select }: { rows: BillingAccountRow[]; select: (id: string) => void }) {
  const { t, time, money, label } = billingPresentation();
  return <table className={styles.rows} aria-label={t("Состояние Billing аккаунтов", "Billing account status")}><colgroup><col className={styles.subjectColumn} /><col className={styles.detailColumn} /></colgroup><thead><tr><th>{t("Аккаунт", "Account")}</th><th>{t("Подписка и записи", "Subscription and records")}</th></tr></thead><tbody>{rows.map(a => <tr className={styles.row} key={a.billing_account_id}>
    <td><UserIdentityLink id={a.user_id}>{a.email ?? a.display_name ?? t("Аккаунт без email", "Account without email")}</UserIdentityLink>
      <button type="button" aria-label={a.email ?? a.display_name ?? t("Аккаунт без email", "Account without email")} onClick={() => select(a.billing_account_id)}>{t("Сведения Billing", "Billing details")}</button><p>{a.display_name ?? t("Имя не указано", "Unnamed")} · {label(a.status)} · {label(a.category)}</p></td>
    <td><p>{t("Текущий период до:", "Current period ends:")} {time(a.current_period_end_utc)}</p><p>{t("Последний платёж:", "Last payment:")} {money(a.last_succeeded_payment_amount_kopeks)} · {time(a.last_succeeded_payment_at_utc)}</p>{a.due_within_3_days ? <strong>{a.category === 'commercial' ? t("Граница покрытия в ближайшие 3 дня", "Coverage boundary in the next 3 days") : t("Срок в ближайшие 3 дня", "Due in the next 3 days")}</strong> : null}
    <details><summary>{t("Состояние подписки и напоминания", "Subscription and reminders")}</summary><AccountFields account={a} />{a.reminder_evidence_truncated ? <p>{t("Данные о напоминаниях ограничены.", "Reminder records are limited.")}</p> : null}</details></td>
  </tr>)}</tbody></table>;
}
export function BillingPayments({ rows, select }: { rows: BillingPaymentRow[]; select: (id: string) => void }) {
  const { t, time, money, label } = billingPresentation();
  return <table className={styles.rows} aria-label={t("Глобальные платежи", "Global payments")}><colgroup><col className={styles.subjectColumn} /><col className={styles.detailColumn} /></colgroup><thead><tr><th>{t("Платёж / аккаунт", "Payment / account")}</th><th>{t("Состояние и период", "Status and period")}</th></tr></thead><tbody>{rows.map(p => <tr className={styles.row} key={p.payment_id}>
    <td>{p.user_id ? <UserIdentityLink id={p.user_id}>{p.email ?? t("Аккаунт без email", "Account without email")}</UserIdentityLink> : p.email ? <span>{p.email}</span> : null}
      {p.billing_account_id ? <button type="button" aria-label={p.email ?? t("Аккаунт без email", "Account without email")} onClick={() => select(p.billing_account_id!)}>{t("Сведения Billing", "Billing details")}</button> : <strong>{t("Без привязки к аккаунту", "No linked account")}</strong>}<p>{label(p.category)} · {money(p.amount_kopeks, p.currency)}</p></td>
    <td><dl className={styles.fields}>
      <div><dt>{t("Статус / статус провайдера", "Status / provider status")}</dt><dd>{label(p.status)} / {label(p.provider_status)}</dd></div>
      <div><dt>{t("Вид / количество до → после", "Kind / quantity before → after")}</dt><dd>{label(p.kind)} / {p.quantity_before} → {p.quantity_after}</dd></div>
      <div><dt>{t("Создан", "Created")}</dt><dd>{time(p.created_at_utc)}</dd></div><div><dt>{t("Подтверждён", "Confirmed")}</dt><dd>{time(p.succeeded_at_utc)}</dd></div>
      <div><dt>{t("Целевой период", "Target period")}</dt><dd>{time(p.target_period_start_utc)} — {time(p.target_period_end_utc)}</dd></div>
      <div><dt>{t("Идентификатор платежа", "Payment ID")}</dt><dd>{p.payment_id}</dd></div>
    </dl></td>
  </tr>)}</tbody></table>;
}
