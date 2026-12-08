import { MemoryRouter } from 'react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Overview, BillingAccountRow, PaymentsResponse } from '@wg-paid/api/billing';
import { BillingPanel } from './BillingPanel';
import { AdminApiError, loadBillingOverview, loadBillingAccounts, loadBillingPayments, loadBillingAccount } from '../../lib/adminApi';
vi.mock('../../lib/adminApi', async original => ({ ...await original<typeof import('../../lib/adminApi')>(), loadBillingOverview: vi.fn(), loadBillingAccounts: vi.fn(), loadBillingPayments: vi.fn(), loadBillingAccount: vi.fn() }));
const at = '2026-11-01T00:00:00Z';
const account: BillingAccountRow = { billing_account_id:'00000000-0000-4000-8000-000000000001', user_id:'00000000-0000-4000-8000-000000000002', email:'synthetic@example.test', display_name:null, registered_at_utc:null, category:'commercial', status:'trial',billing_mode:'manual',access_grant_status:null,slot_quantity:0,pending_slot_quantity:0,current_period_start_utc:at,current_period_end_utc:'2026-12-01T00:00:00Z',quantity_period_end_utc:'2026-11-15T00:00:00Z',last_succeeded_payment_at_utc:null,last_succeeded_payment_amount_kopeks:0,last_reminder_sent_at_utc:null,current_period_reminder_sent_at_utc:null,reminder_evidence_truncated:true,due_within_3_days:true };
const overview: Overview = { as_of_utc:at,period_start_utc:at,period_end_utc:at,scope:'commercial',accounts_by_status:{active_paid:0,trial:3},active_paid_due_within_3_days:0,ever_paid_accounts:8,succeeded_count:0,succeeded_gross_kopeks:0,created_count:0,pending_count:0,canceled_count:0,unattributed_succeeded_count:null,unattributed_succeeded_kopeks:null,reminder_sent_count:0 };
const payments: PaymentsResponse = {as_of_utc:at,scope:'commercial',days:30,status:'all',total:1,limit:50,offset:0,has_more:false,rows:[{payment_id:'00000000-0000-4000-8000-000000000003',billing_account_id:null,user_id:null,email:null,category:'unattributed',kind:'future_kind',status:'succeeded',provider_status:'succeeded',amount_kopeks:199,currency:'RUB',quantity_before:0,quantity_after:1,created_at_utc:at,succeeded_at_utc:at,target_period_start_utc:null,target_period_end_utc:null}]};
function mount(expire = vi.fn()) { const client = new QueryClient({ defaultOptions:{queries:{retry:false}} });const view=render(<QueryClientProvider client={client}><BillingPanel onSessionExpired={expire}/></QueryClientProvider>);return {...view,client,expire}; }
beforeEach(() => {
 vi.mocked(loadBillingOverview).mockResolvedValue(overview);
 vi.mocked(loadBillingAccounts).mockImplementation(async f => ({as_of_utc:at,scope:f.scope ?? 'commercial',total:101,limit:50,offset:f.offset ?? 0,has_more:true,rows:[account]}));
 vi.mocked(loadBillingPayments).mockResolvedValue(payments);
 vi.mocked(loadBillingAccount).mockResolvedValue({as_of_utc:at,account,timeline:[{type:'reminder_smtp_accepted',at_utc:null,evidence_source:'audit_events'},{type:'reminder_link_used',at_utc:at,evidence_source:'audit_events'}],timeline_truncated:true,reminder_delivery_read_tracking:false});
});
afterEach(() => {vi.clearAllMocks();vi.restoreAllMocks();vi.useRealTimers();});
test('defaults, unknown account states, detached ledger, distinct dates and bounded reminder evidence', async () => {
 mount(); await screen.findByText('Без привязки к аккаунту');
 expect(loadBillingOverview).toHaveBeenCalledWith(30,'commercial',expect.any(AbortSignal));
 expect(screen.getByText(/Review исключён/)).toBeVisible(); expect(screen.getAllByText(/пробный/).length).toBeGreaterThan(0); expect(screen.queryByText(/Оплачено до/)).toBeNull();
 screen.getByRole('button',{name:'synthetic@example.test'}).focus(); fireEvent.click(screen.getByRole('button',{name:'synthetic@example.test'}));
 const detail=await screen.findByRole('region',{name:'Выбранный аккаунт'});
 expect(loadBillingAccount).toHaveBeenCalledWith(account.billing_account_id,50,expect.any(AbortSignal));
 expect(within(detail).getByText(/не полный реестр/)).toBeVisible();expect(within(detail).getByText(/Данные о напоминаниях ограничены/)).toBeVisible();
 expect(within(detail).getByText(/Напоминание принято SMTP/)).toBeVisible();expect(within(detail).getAllByText(/не доказывает причину/)[0]!).toBeVisible();
 fireEvent.click(within(detail).getByRole('button',{name:'Показать до 100 событий'}));await waitFor(()=>expect(loadBillingAccount).toHaveBeenLastCalledWith(account.billing_account_id,100,expect.any(AbortSignal)));
 fireEvent.click(await screen.findByRole('button',{name:'Закрыть сведения'}));expect(screen.getByRole('button',{name:'synthetic@example.test'})).toHaveFocus();
});
test('paging, all periods and scopes reset only relevant filters and clear detail', async () => {
 mount();await screen.findByText('Без привязки к аккаунту');
 fireEvent.click(within(screen.getByRole('navigation',{name:'Страницы аккаунтов'})).getByText('Следующие'));
 await waitFor(()=>expect(loadBillingAccounts).toHaveBeenLastCalledWith(expect.objectContaining({offset:50}),expect.any(AbortSignal)));
 for(const days of [90,365]) {fireEvent.change(screen.getByLabelText('Период платежей'),{target:{value:String(days)}});await waitFor(()=>expect(loadBillingPayments).toHaveBeenLastCalledWith(expect.objectContaining({days,offset:0}),expect.any(AbortSignal)));}
 expect(loadBillingAccounts).toHaveBeenLastCalledWith(expect.objectContaining({offset:50}),expect.any(AbortSignal));
 fireEvent.change(screen.getByLabelText('Статус аккаунта'),{target:{value:'trial'}});await waitFor(()=>expect(loadBillingAccounts).toHaveBeenLastCalledWith(expect.objectContaining({status:'trial',offset:0}),expect.any(AbortSignal)));
 for(const scope of ['review','all','commercial']) {fireEvent.change(screen.getByLabelText('Область'),{target:{value:scope}});await waitFor(()=>expect(loadBillingOverview).toHaveBeenCalledWith(365,scope,expect.any(AbortSignal)));}
 fireEvent.change(screen.getByLabelText('Статус платежа'),{target:{value:'pending'}});await waitFor(()=>expect(loadBillingPayments).toHaveBeenLastCalledWith(expect.objectContaining({status:'pending'}),expect.any(AbortSignal)));
});
test('search trims after 250ms, bounds length and cancels superseded request', async () => {
 const v=mount();await screen.findByText('Без привязки к аккаунту'); vi.useFakeTimers();
 const input=screen.getByLabelText('Поиск по email');expect(input).toHaveAttribute('maxlength','120');
 fireEvent.change(input,{target:{value:'  next@example.test  '}});await act(async()=>{vi.advanceTimersByTime(249);});expect(loadBillingAccounts).toHaveBeenLastCalledWith(expect.objectContaining({query:''}),expect.any(AbortSignal));
 await act(async()=>{vi.advanceTimersByTime(1);});expect(loadBillingAccounts).toHaveBeenLastCalledWith(expect.objectContaining({query:'next@example.test',offset:0}),expect.any(AbortSignal));
 v.unmount();
});
test('network failure retains explicitly stale snapshot; 403 purges affected cached payload', async () => {
 const v=mount();await screen.findByText('Без привязки к аккаунту');vi.mocked(loadBillingPayments).mockRejectedValue(new AdminApiError(503));
 fireEvent.click(screen.getByRole('button',{name:'Обновить Billing'}));await screen.findByText(/Показаны сохранённые устаревшие/);expect(screen.getByText('Без привязки к аккаунту')).toBeVisible();
 vi.mocked(loadBillingPayments).mockRejectedValue(new AdminApiError(403));await waitFor(()=>expect(screen.getByRole('button',{name:'Обновить Billing'})).not.toBeDisabled());fireEvent.click(screen.getByRole('button',{name:'Обновить Billing'}));await screen.findByText('Доступ запрещён (403).');
 expect(screen.queryByText('Без привязки к аккаунту')).toBeNull();await waitFor(()=>expect(v.client.getQueryCache().findAll({queryKey:['admin','billing','payments']})[0]!.state.data).toBeUndefined());
});
test('401 hides private data and calls existing session callback', async () => {
 vi.mocked(loadBillingPayments).mockRejectedValue(new AdminApiError(401));const v=mount();await waitFor(()=>expect(v.expire).toHaveBeenCalled());expect(screen.queryByRole('heading',{name:'Billing'})).toBeNull();
});
test('unmount aborts requests, no polling, late resolution does not repopulate purged cache', async () => {
 let resolve!: (value: Overview)=>void;let signal: AbortSignal | undefined;
 vi.mocked(loadBillingOverview).mockImplementation((_d,_s,s)=>{signal=s;return new Promise(r=>{resolve=r;});});
 const v=mount();await waitFor(()=>expect(signal).toBeDefined());
 for(const q of v.client.getQueryCache().findAll({queryKey:['admin','billing']})) {expect(q.options.retry).toBe(false);expect(q.options).not.toHaveProperty('refetchInterval');}
 v.unmount();await v.client.cancelQueries({queryKey:['admin']});v.client.removeQueries({queryKey:['admin']});expect(signal!.aborted).toBe(true);
 await act(async()=>{resolve(overview);});expect(v.client.getQueryCache().findAll({queryKey:['admin','billing']})).toHaveLength(0);
});


test('a new committed search aborts the pending old request and ignores its late account result', async () => {
 let oldSignal: AbortSignal | undefined;
 let finish!: (value: Awaited<ReturnType<typeof loadBillingAccounts>>) => void;
 vi.mocked(loadBillingAccounts).mockImplementation((f,signal) => {
   if (!f.query) { oldSignal=signal; return new Promise(resolve => {finish=resolve;}); }
   return Promise.resolve({as_of_utc:at,scope:'commercial',total:0,limit:50,offset:0,has_more:false,rows:[]});
 });
 mount(); await waitFor(()=>expect(oldSignal).toBeDefined());
 fireEvent.change(screen.getByLabelText('Поиск по email'),{target:{value:'new@example.test'}});
 await waitFor(()=>expect(oldSignal!.aborted).toBe(true));
 await act(async()=>{finish({as_of_utc:at,scope:'commercial',total:1,limit:50,offset:0,has_more:false,rows:[account]});});
 expect(screen.queryByRole('button',{name:'synthetic@example.test'})).toBeNull();
 expect(screen.getByText('Нет аккаунтов на этой странице.')).toBeVisible();
});

test('uses server cohort, gross, referral and mail evidence separately from the lookback', async () => {
  vi.mocked(loadBillingOverview).mockResolvedValue({
    ...overview, succeeded_gross_kopeks: 12345, commercial_active_period_sources: { paid: 3, earned: 2 },
    settlement_by_severity: { info: 1, warning: 2, critical: 3 },
    referral_analytics: {
      activated_at: at, awards_enabled: true, registered: 4, qualified_first_payments: 1,
      qualified_conversion: 0.25, earned_months: 1, consumed_months: 0, available_months: 1,
      unclassified_payment_accounts: 7,
      first_payment_weeks: [{ start_utc: at, end_utc: '2026-11-08T00:00:00Z', complete: false, phase: 'mixed', first_full_paid_accounts: 2 }]
    }
  });
  vi.mocked(loadBillingAccount).mockResolvedValue({
    as_of_utc: at, account, timeline: [], timeline_truncated: false, reminder_delivery_read_tracking: false,
    referral_audit: [{ invite_id: 'invite-evidence', invitee_display_name: null, invitee_user_id: null, invitee_account_id: null,
      issued_at: at, registered_at: at, earned_at: at, consumed_at: at, period_start: at, period_end: at, qualifying_payment_id: 'paid-evidence', grant_id: 'grant-evidence' }],
    referral_audit_truncated: true, personal_mail_truncated: true,
    personal_mail: ['accepted', 'claimed', 'uncertain', 'queued', 'failed', 'suppressed', 'future'].map(state =>
      ({ kind: 'referral_reward', state, attempt_count: 1, error_code: null, created_at: at, claimed_at: at, completed_at: null }))
  });
  mount();
  const analytics = await screen.findByRole('region', { name: 'Реферальная программа' });
  expect(within(analytics).getByText(/25\s*%/)).toBeVisible();
  expect(within(analytics).getByText(/Неделя запуска.*неполная неделя/)).toBeVisible();
  expect(within(analytics).getByText(/неоднозначной истории платежей: 7/)).toBeVisible();
  expect(screen.getByText('123,45 RUB')).toBeVisible();
  fireEvent.click(await screen.findByRole('button', { name: 'synthetic@example.test' }));
  const detail = await screen.findByRole('region', { name: 'Выбранный аккаунт' });
  fireEvent.click(within(detail).getByText('Реферальная история'));
  fireEvent.click(within(detail).getByText('Персональная почта'));
  expect(within(detail).getByText('Пользователь без имени')).toBeVisible();
  expect(within(detail).getByText('paid-evidence')).toBeVisible();
  expect(within(detail).getByText(/Реферальная история ограничена/)).toBeVisible();
  expect(within(detail).getByText(/Список персональной почты ограничен/)).toBeVisible();
  for (const label of ['Принято SMTP', 'Отправляется', 'Результат неизвестен', 'В очереди', 'Ошибка', 'Подавлено', 'Неизвестное состояние']) {
    expect(within(detail).getByText(`Реферальный бонус · ${label}`)).toBeVisible();
  }
});

test('dormant program shows historical weeks and Review suppresses analytics', async () => {
  const referral = {
    activated_at: null, awards_enabled: false, registered: 0, qualified_first_payments: 0,
    qualified_conversion: null, earned_months: 0, consumed_months: 0, available_months: 0,
    unclassified_payment_accounts: 0,
    first_payment_weeks: [{ start_utc: at, end_utc: '2026-11-08T00:00:00Z', complete: true, phase: 'before' as const, first_full_paid_accounts: 7 }]
  };
  vi.mocked(loadBillingOverview).mockImplementation(async (_days, scope) => ({
    ...overview, scope: scope ?? 'commercial', referral_analytics: scope === 'review' ? null : referral
  }));
  mount();
  const analytics = await screen.findByRole('region', { name: 'Реферальная программа' });
  expect(within(analytics).getByText(/Программа ещё не запущена/)).toBeVisible();
  expect(within(analytics).getByText('Нет данных')).toBeVisible();
  expect(within(analytics).getByText('7')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Область'), { target: { value: 'review' } });
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Реферальная программа' })).toBeNull());
});

test.each([['info', false, -1], ['info', true, 899], ['warning', true, 900], ['critical', true, 86400]] as const)(
  'displays the server settlement severity %s and boundary age %s / %i', async (severity, boundary_due, boundary_age_seconds) => {
    vi.mocked(loadBillingAccount).mockResolvedValue({
      as_of_utc: at, account: { ...account, settlement: { severity, boundary_at: at, boundary_due, boundary_age_seconds, unresolved_count: 7, unbound_count: 2 } },
      timeline: [], timeline_truncated: false, reminder_delivery_read_tracking: false
    });
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'synthetic@example.test' }));
    const detail = await screen.findByRole('region', { name: 'Выбранный аккаунт' });
    expect(within(detail).getByText({ info: 'Информация', warning: 'Предупреждение', critical: 'Критично' }[severity])).toBeVisible();
    expect(within(detail).getByText(/Неразрешённые: 7 · без привязки: 2/)).toBeVisible();
    expect(within(detail).getByText(new RegExp(`${boundary_age_seconds} с`))).toBeVisible();
  }
);

test.each(['ru-RU', 'en-US'])('keeps Billing in Russian with browser language %s and preserves API filter values', async locale => {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(locale);
  vi.mocked(loadBillingOverview).mockResolvedValue({
    ...overview, as_of_utc: '2026-12-05T17:22:30+05:00', commercial_active_period_sources: { paid: 2, earned: 1, trial: 3 }
  });
  const row: BillingAccountRow = { ...account, commercial: {
    coverage_state: 'covered', current_period_source: 'earned', service_through: at, paid_through: null, next_payment_due_at: null,
    available_months: 1, consumed_months_total: 1, earned_months_total: 2, direct_registrations: 2, program_registrations: 2,
    program_active: false, paid_reactivation_required: false, can_add_earned_devices_now: false, can_edit_earned_retirements: false,
    earned_retirement_configuration_ids: [], earned_retirement_effective_at: null, earned_retirement_target_quantity: null,
    settlement_blocked: false
  }};
  vi.mocked(loadBillingAccounts).mockResolvedValue({ as_of_utc: at, scope: 'commercial', total: 1, limit: 50, offset: 0, has_more: false, rows: [row] });
  mount();
  expect(await screen.findByText('Данные на: 05.12.2026 12:22 UTC')).toBeVisible();
  for (const label of ['оплаченный', 'бонусный', 'пробный']) expect(screen.getByText(`Текущий период · ${label}`)).toBeVisible();
  fireEvent.click(screen.getByText('Состояние подписки и напоминания'));
  expect(screen.getByText('бонусный / действует')).toBeVisible();
  const select = screen.getByLabelText('Статус аккаунта');
  expect(within(select).getByRole('option', { name: 'пробный' })).toHaveValue('trial');
  fireEvent.change(select, { target: { value: 'trial' } });
  await waitFor(() => expect(loadBillingAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'trial' }), expect.any(AbortSignal)));
});

test('keeps all 12 UTC weeks, counts, phases and the incomplete week in the chart', async () => {
  const values = [0, 4, 3, 5, 6, 8, 2, 1, 7, 9, 10, 11];
  const weeks = values.map((value, index) => ({
    start_utc: new Date(Date.UTC(2026, 8, 14 + index * 7)).toISOString(),
    end_utc: new Date(Date.UTC(2026, 8, 21 + index * 7)).toISOString(),
    first_full_paid_accounts: value,
    phase: index < 5 ? 'before' as const : index === 5 ? 'mixed' as const : 'after' as const,
    complete: index < 11
  }));
  vi.mocked(loadBillingOverview).mockResolvedValue({
    ...overview,
    referral_analytics: {
      activated_at: at, awards_enabled: false, registered: 0, qualified_first_payments: 0,
      qualified_conversion: null, earned_months: 0, consumed_months: 0, available_months: 0,
      unclassified_payment_accounts: 0, first_payment_weeks: weeks
    }
  });
  mount();
  const chart = within(await screen.findByRole('region', { name: 'Реферальная программа' })).getByRole('list');
  const rows = within(chart).getAllByRole('listitem');
  expect(rows).toHaveLength(12);
  for (const [index, row] of rows.entries()) {
    const week = weeks[index]!;
    expect(within(row).getByText(String(values[index]))).toBeVisible();
    expect([...row.querySelectorAll('time')].map(date => date.dateTime)).toEqual([week.start_utc, week.end_utc]);
    expect(row.querySelector('[data-phase]')).toHaveAttribute('data-phase', week.phase);
  }
  expect(rows[0]).toHaveTextContent('14.09.2026 – 21.09.2026 · До запуска');
  expect(rows[5]).toHaveTextContent('Неделя запуска');
  expect(rows[11]).toHaveTextContent('После запуска · неполная неделя');
  expect(rows[0]?.querySelector<HTMLElement>('[data-phase] span')?.style.width).toBe('0%');
  expect(rows[11]?.querySelector<HTMLElement>('[data-phase] span')?.style.width).toBe('100%');
});

test('links Billing account, payment and referral identity only by user UUID', async () => {
  const invitee = '10000000-0000-4000-8000-000000000033';
  vi.mocked(loadBillingPayments).mockResolvedValue({
    ...payments, rows: [
      { ...payments.rows[0]!, email: 'detached@example.test' },
      { ...payments.rows[0]!, payment_id: 'attached-payment', email: 'paying@example.test', user_id: invitee,
        category: 'commercial', billing_account_id: account.billing_account_id }
    ]
  });
  vi.mocked(loadBillingAccount).mockResolvedValue({
    as_of_utc: at, account, timeline: [], timeline_truncated: false, reminder_delivery_read_tracking: false,
    referral_audit: [{ invite_id: 'referral', invitee_display_name: 'Synthetic invitee', invitee_user_id: invitee,
      invitee_account_id: null, issued_at: at, registered_at: at, grant_id: null, qualifying_payment_id: null,
      earned_at: null, consumed_at: null, period_start: null, period_end: null }]
  });
  render(<QueryClientProvider client={new QueryClient()}><MemoryRouter>
    <BillingPanel onSessionExpired={vi.fn()} />
  </MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole('link', { name: account.email! })).toHaveAttribute('href', expect.stringContaining(account.user_id));
  expect(await screen.findByRole('link', { name: 'paying@example.test' })).toHaveAttribute('href', expect.stringContaining(invitee));
  expect(screen.getByText('detached@example.test')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'detached@example.test' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: account.email! }));
  expect(loadBillingAccount).toHaveBeenCalledWith(account.billing_account_id, 50, expect.any(AbortSignal));
  fireEvent.click(await screen.findByText('Реферальная история'));
  expect(screen.getByRole('link', { name: 'Synthetic invitee' })).toHaveAttribute('href', expect.stringContaining(invitee));
});
