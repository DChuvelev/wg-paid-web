import { UserIdentityLink } from '../userWorkspace/UserIdentityLink';
import type { AccountDetailResponse } from '@wg-paid/api/billing';
import { PersonalMailStatus } from '../../components/PersonalMailCounts';
import { billingPresentation } from './billingDomain';
import styles from './Billing.module.css';

export function BillingAccountEvidence({ data }: { data: AccountDetailResponse }) {
  const { t, time, locale } = billingPresentation();
  return <>
    <BillingReferralEvidence data={data} />
    {data.personal_mail || data.personal_mail_truncated ? <details>
      <summary>{t("Персональная почта", "Personal mail")}</summary>
      <p>{t("Принятие SMTP не подтверждает доставку или прочтение.", "SMTP acceptance does not confirm delivery or reading.")}</p>
      {data.personal_mail_truncated ? <p role="status">{t("Список персональной почты ограничен.", "Personal mail records are limited.")}</p> : null}
      {!data.personal_mail?.length ? <p>{t("Нет записей в ответе.", "No records in this response.")}</p> : <ul>{data.personal_mail.map((row, index) =>
        <li key={index}>
          <strong><PersonalMailStatus kind={row.kind} state={row.state} ru={locale === 'ru'} /></strong>
          <dl className={styles.fields}>
            <div><dt>{t("Попытки", "Attempts")}</dt><dd>{row.attempt_count}</dd></div>
            <div><dt>{t("Создано / взято / завершено", "Created / claimed / completed")}</dt><dd>{time(row.created_at)} / {time(row.claimed_at)} / {time(row.completed_at)}</dd></div>
            {row.error_code ? <div><dt>{t("Код ошибки", "Error code")}</dt><dd>{row.error_code}</dd></div> : null}
            {row.boundary_at ? <div><dt>{t("Граница", "Boundary")}</dt><dd>{time(row.boundary_at)}</dd></div> : null}
            {row.grant_id ? <div><dt>{t("Идентификатор доступа", "Grant ID")}</dt><dd>{row.grant_id}</dd></div> : null}
          </dl>
        </li>)}</ul>}
    </details> : null}
  </>;
}

export function BillingReferralEvidence({ data }: { data: AccountDetailResponse }) {
  const { t, time } = billingPresentation();
  return data.referral_audit || data.referral_audit_truncated ? <details>
      <summary>{t("Реферальная история", "Referral history")}</summary>
      {data.referral_audit_truncated ? <p role="status">{t("Реферальная история ограничена.", "Referral history is limited.")}</p> : null}
      {!data.referral_audit?.length ? <p>{t("Нет записей в ответе.", "No records in this response.")}</p> : <ul>{data.referral_audit.map(row =>
        <li key={row.invite_id}>
          <strong><UserIdentityLink id={row.invitee_user_id}>{row.invitee_display_name?.trim() || t("Пользователь без имени", "Unnamed user")}</UserIdentityLink></strong>
          <dl className={styles.fields}>
            <div><dt>{t("Выдано / регистрация", "Issued / registered")}</dt><dd>{time(row.issued_at)} / {time(row.registered_at)}</dd></div>
            <div><dt>{t("Начислено / использовано", "Earned / used")}</dt><dd>{time(row.earned_at)} / {time(row.consumed_at)}</dd></div>
            <div><dt>{t("Период", "Period")}</dt><dd>{time(row.period_start)} — {time(row.period_end)}</dd></div>
            <div><dt>{t("Идентификатор приглашения", "Invite ID")}</dt><dd>{row.invite_id}</dd></div>
            {row.qualifying_payment_id ? <div><dt>{t("Подтверждающий платёж", "Qualifying payment")}</dt><dd>{row.qualifying_payment_id}</dd></div> : null}
            {row.grant_id ? <div><dt>{t("Идентификатор доступа", "Grant ID")}</dt><dd>{row.grant_id}</dd></div> : null}
          </dl>
        </li>)}</ul>}
    </details> : null;
}
