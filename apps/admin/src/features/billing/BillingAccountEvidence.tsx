import type { AccountDetailResponse } from '@wg-paid/api/billing';
import { PersonalMailStatus } from '../../components/PersonalMailCounts';
import { time } from './billingDomain';
import styles from './Billing.module.css';

export function BillingAccountEvidence({ data }: { data: AccountDetailResponse }) {
  return <>
    {data.referral_audit || data.referral_audit_truncated ? <details>
      <summary>Реферальная история</summary>
      {data.referral_audit_truncated ? <p role="status">Реферальная история ограничена.</p> : null}
      {!data.referral_audit?.length ? <p>Нет записей в ответе.</p> : <ul>{data.referral_audit.map(row =>
        <li key={row.invite_id}>
          <strong>{row.invitee_display_name?.trim() || 'Пользователь без имени'}</strong>
          <dl className={styles.fields}>
            <div><dt>Выдано / регистрация</dt><dd>{time(row.issued_at)} / {time(row.registered_at)}</dd></div>
            <div><dt>Начислено / использовано</dt><dd>{time(row.earned_at)} / {time(row.consumed_at)}</dd></div>
            <div><dt>Период</dt><dd>{time(row.period_start)} — {time(row.period_end)}</dd></div>
            <div><dt>Invite ID</dt><dd>{row.invite_id}</dd></div>
            {row.qualifying_payment_id ? <div><dt>Подтверждающий платёж</dt><dd>{row.qualifying_payment_id}</dd></div> : null}
            {row.grant_id ? <div><dt>Grant ID</dt><dd>{row.grant_id}</dd></div> : null}
          </dl>
        </li>)}</ul>}
    </details> : null}
    {data.personal_mail || data.personal_mail_truncated ? <details>
      <summary>Персональная почта</summary>
      <p>Принятие SMTP не подтверждает доставку или прочтение.</p>
      {data.personal_mail_truncated ? <p role="status">Список персональной почты ограничен.</p> : null}
      {!data.personal_mail?.length ? <p>Нет записей в ответе.</p> : <ul>{data.personal_mail.map((row, index) =>
        <li key={index}>
          <strong><PersonalMailStatus kind={row.kind} state={row.state} ru /></strong>
          <dl className={styles.fields}>
            <div><dt>Попытки</dt><dd>{row.attempt_count}</dd></div>
            <div><dt>Создано / взято / завершено</dt><dd>{time(row.created_at)} / {time(row.claimed_at)} / {time(row.completed_at)}</dd></div>
            {row.error_code ? <div><dt>Код ошибки</dt><dd>{row.error_code}</dd></div> : null}
            {row.boundary_at ? <div><dt>Граница</dt><dd>{time(row.boundary_at)}</dd></div> : null}
            {row.grant_id ? <div><dt>Grant ID</dt><dd>{row.grant_id}</dd></div> : null}
          </dl>
        </li>)}</ul>}
    </details> : null}
  </>;
}
