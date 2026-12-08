import { CloseButton } from '@wg-paid/ui';
import { useEffect, useRef } from 'react';
import type { AccountDetailResponse } from '@wg-paid/api/billing';
import { BillingAccountEvidence } from './BillingAccountEvidence';
import styles from './Billing.module.css';
import { AccountFields } from './BillingRows';
import { billingPresentation, eventLabel, orderedTimeline } from './billingDomain';
export function BillingAccountDetail({ data: d, close, expand, limit }: { data: AccountDetailResponse; close: () => void; expand: () => void; limit: number }) {
  const { t, time } = billingPresentation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [d.account.billing_account_id]);
  return <section aria-label={t("Выбранный аккаунт", "Selected account")}><header className={styles.detailHeader}><h3 ref={heading} tabIndex={-1}>{d.account.email ?? t("Аккаунт без email", "Account without email")}</h3><CloseButton label={t("Закрыть сведения", "Close details")} onClick={close} /></header>
    <AccountFields account={d.account} /><p>{t("Зарегистрирован:", "Registered:")} {time(d.account.registered_at_utc)}</p>
    <details><summary>{t("Технические идентификаторы", "Technical identifiers")}</summary><p>{t("Аккаунт Billing:", "Billing account:")} {d.account.billing_account_id}</p><p>{t("Пользователь:", "User:")} {d.account.user_id}</p></details>
    <p>{d.reminder_delivery_read_tracking ? t("API сообщает о возможности отслеживания; доставка и прочтение не подтверждены.", "The API reports a tracking capability, without delivery or reading confirmation.") : t("Доставка/прочтение не отслеживаются.", "Delivery and reading are not tracked.")} {t('Принятие SMTP не подтверждает доставку или прочтение. Использование ссылки не доказывает причину последующего платежа.', 'SMTP acceptance confirms neither delivery nor reading. Link use does not establish why a payment was made.')}</p>
    {d.account.reminder_evidence_truncated ? <p role="status">{t("Данные о напоминаниях ограничены; без записи факт отправки неизвестен.", "Reminder records are limited; missing records leave send status unknown.")}</p> : null}
    <BillingAccountEvidence data={d} />
    <BillingTimeline data={d} expand={expand} limit={limit} />
  </section>;
}

export function BillingTimeline({ data: d, expand, limit = 100 }: {
  data: AccountDetailResponse; expand?: () => void; limit?: number;
}) {
  const { t, money, time, locale, label } = billingPresentation();
  return <>
    <h4>{t("Ограниченная история событий — не полный реестр платежей аккаунта", "Limited event history — partial account payment records")}</h4>
    {d.timeline_truncated ? <p role="status">{t("История событий ограничена.", "Event history is limited.")} {expand && limit < 100 ? <button type="button" onClick={expand}>{t("Показать до 100 событий", "Show up to 100 events")}</button> : t("Дальнейшая пагинация API отсутствует.", "No further API pages are available.")}</p> : null}
    {!d.timeline.length ? <p>{t("Нет событий в ответе.", "No events in this response.")}</p> : <ol>{orderedTimeline(d.timeline).map((e, i) => <li key={i}><strong>{eventLabel(e.type, locale)}</strong><p>{time(e.at_utc)} · {t("Источник:", "Source:")} {label(e.evidence_source)}</p>
      {e.payment_id != null ? <p>{t("Идентификатор платежа:", "Payment ID:")} {e.payment_id}</p> : null}{e.amount_kopeks != null ? <p>{t("Сумма:", "Amount:")} {money(e.amount_kopeks)}</p> : null}{e.kind != null ? <p>{t("Вид:", "Kind:")} {label(e.kind)}</p> : null}
      {e.period_end_utc != null ? <p>{t("Период до:", "Period through:")} {time(e.period_end_utc)}</p> : null}{e.target_period_end_utc != null ? <p>{t("Целевой период до:", "Target period through:")} {time(e.target_period_end_utc)}</p> : null}</li>)}</ol>}
  </>;
}
