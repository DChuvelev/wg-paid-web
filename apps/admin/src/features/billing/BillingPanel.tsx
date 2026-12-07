import { CloseButton } from '@wg-paid/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { LookbackDays } from '@wg-paid/api/billing';
import { AdminApiError, type BillingAccountsQuery, type BillingPaymentsQuery } from '../../lib/adminApi';
import { useBilling } from './useBilling';
import { BillingOverview } from './BillingOverview';
import { BillingAccounts, BillingPayments } from './BillingRows';
import { BillingAccountDetail } from './BillingAccountDetail';
import { billingPresentation, nextOffset } from './billingDomain';
import styles from './Billing.module.css';
function ResponseState({ query, children }: { query: { isPending: boolean; isFetching: boolean; error: unknown; data?: { as_of_utc: string } }; children: ReactNode }) {
  const { t, time } = billingPresentation();
  const forbidden = query.error instanceof AdminApiError && query.error.status === 403;
  return <>{query.isPending ? <p role="status">{t("Загрузка…", "Loading…")}</p> : null}{query.isFetching && query.data ? <p role="status">{t("Обновление…", "Refreshing…")}</p> : null}
    {query.error ? <p role="alert">{forbidden ? t("Доступ запрещён (403).", "Access denied (403).") : t("Не удалось загрузить данные.", "Unable to load data.")}</p> : null}
    {!forbidden && query.data ? <>{query.error ? <p role="status">{t("Показаны сохранённые устаревшие данные предыдущего успешного запроса.", "Showing cached data from the last successful request.")}</p> : null}<p>{t("Данные на:", "Data as of:")} {time(query.data.as_of_utc)}</p>{children}</> : null}</>;
}
function Paging({ page, offset, change, busy, label }: { page?: { offset: number; limit: number; total: number; has_more: boolean }; offset: number; change: (v: number) => void; busy: boolean; label: string }) {
  const { t } = billingPresentation();
  const next = nextOffset(page);
  return <nav aria-label={label}><button type="button" disabled={busy || offset === 0} onClick={() => change(Math.max(0, offset - 50))}>{t("Предыдущие", "Previous")}</button> <span>{t("Смещение", "Offset")} {offset} · {t("Всего", "Total")} {page?.total ?? t("Нет данных", "Unavailable")}</span> <button type="button" disabled={busy || next === null} onClick={() => { if (next !== null) change(next); }}>{t("Следующие", "Next")}</button>{page?.has_more && next === null ? <p>{t("Достигнут предел просмотра (offset 5000).", "Reached the browsing limit (offset 5000).")}</p> : null}</nav>;
}
export function BillingPanel({ onSessionExpired }: { onSessionExpired: () => void }) {
  const { t, locale, label } = billingPresentation();
  const [scope, setScope] = useState<NonNullable<BillingAccountsQuery['scope']>>('commercial');
  const [days, setDays] = useState<LookbackDays>(30);
  const [accountStatus, setAccountStatus] = useState<BillingAccountsQuery['status']>('all');
  const [paymentStatus, setPaymentStatus] = useState<BillingPaymentsQuery['status']>('all');
  const [draft, setDraft] = useState(''); const [search, setSearch] = useState('');
  const [accountsOffset, setAccountsOffset] = useState(0); const [paymentsOffset, setPaymentsOffset] = useState(0);
  const [accountId, setAccountId] = useState<string | null>(null); const [detailLimit, setDetailLimit] = useState(50);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => { const timer = window.setTimeout(() => { setSearch(draft.trim()); setAccountsOffset(0); }, 250); return () => window.clearTimeout(timer); }, [draft]);
  const q = useBilling({ scope, status: accountStatus, query: search, limit: 50, offset: accountsOffset }, { scope, days, status: paymentStatus, limit: 50, offset: paymentsOffset }, accountId, detailLimit, onSessionExpired);
  const select = (id: string) => { opener.current = document.activeElement as HTMLElement; setDetailLimit(50); setAccountId(id); };
  const close = () => { setAccountId(null); opener.current?.focus(); };
  const queries = [q.overview, q.accounts, q.payments, ...(accountId ? [q.detail] : [])];
  if (q.unauthorized) return null;
  return <section lang={locale} className={styles.panel} aria-labelledby="billing-title"><h2 id="billing-title">Billing</h2>
    <div className={styles.toolbar}><label>{t("Область", "Scope")}<select value={scope} onChange={e => { setScope(e.target.value as typeof scope); setAccountsOffset(0); setPaymentsOffset(0); setAccountId(null); }}><option value="commercial">{t("Коммерческие (без Review)", "Commercial (Review excluded)")}</option><option value="review">{t("Review", "Review")}</option><option value="all">{t("Все (включая Review)", "All (including Review)")}</option></select></label>
      <label>{t("Период платежей", "Payment lookback")}<select value={days} onChange={e => { setDays(Number(e.target.value) as LookbackDays); setPaymentsOffset(0); }}>{([30,90,365] as const).map(d => <option key={d} value={d}>{d} {t("дней", "days")}</option>)}</select></label>
      <button type="button" disabled={queries.some(v => v.isFetching)} onClick={() => { queries.forEach(v => { void v.refetch(); }); }}>{t("Обновить Billing", "Refresh Billing")}</button></div>
    <p>{scope === 'commercial' ? t("Review исключён. Доверенные пилотные аккаунты не включаются автоматически в коммерческую область.", "Review is excluded. Trusted Pilot is only counted when it qualifies as Commercial.") : t("Специальный Review включён в выбранную область.", "The selected scope includes Review.")} {t("Каждый ответ имеет собственное время.", "Each response has its own timestamp.")}</p>
    <ResponseState query={q.overview}>{q.overview.data ? <BillingOverview data={q.overview.data} /> : null}</ResponseState>
    <h3>{t("Аккаунты", "Accounts")}</h3><div className={styles.toolbar}><label>{t("Поиск по email", "Search by email")}<input type="search" maxLength={120} value={draft} onChange={e => setDraft(e.target.value)} /></label><label>{t("Статус аккаунта", "Account status")}<select value={accountStatus} onChange={e => { setAccountStatus(e.target.value as typeof accountStatus); setAccountsOffset(0); }}>{['all','trial','active_paid','past_due','expired'].map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label></div>
    <ResponseState query={q.accounts}>{q.accounts.data?.rows.length ? <BillingAccounts rows={q.accounts.data.rows} select={select} /> : <p>{t("Нет аккаунтов на этой странице.", "No accounts on this page.")}</p>}</ResponseState>
    <Paging label={t("Страницы аккаунтов", "Account pages")} page={q.accounts.isError ? undefined : q.accounts.data} offset={accountsOffset} change={setAccountsOffset} busy={q.accounts.isFetching} />
    {accountId ? <>{!q.detail.data || q.detail.error instanceof AdminApiError && q.detail.error.status === 403
      ? <div className={styles.detailHeader}><CloseButton label={t("Закрыть выбранный аккаунт", "Close selected account")} onClick={close} /></div> : null}<ResponseState query={q.detail}>{q.detail.data ? <BillingAccountDetail data={q.detail.data} close={close} expand={() => setDetailLimit(100)} limit={detailLimit} /> : null}</ResponseState></> : null}
    <h3>{t("Глобальный реестр платежей", "Global payment ledger")}</h3><label>{t("Статус платежа", "Payment status")}<select value={paymentStatus} onChange={e => { setPaymentStatus(e.target.value as typeof paymentStatus); setPaymentsOffset(0); }}>{['all','created','pending','succeeded','canceled'].map(s => <option key={s} value={s}>{label(s)}</option>)}</select></label>
    <ResponseState query={q.payments}>{q.payments.data?.rows.length ? <BillingPayments rows={q.payments.data.rows} select={select} /> : <p>{t("Нет платежей на этой странице.", "No payments on this page.")}</p>}</ResponseState>
    <Paging label={t("Страницы платежей", "Payment pages")} page={q.payments.isError ? undefined : q.payments.data} offset={paymentsOffset} change={setPaymentsOffset} busy={q.payments.isFetching} />
  </section>;
}
