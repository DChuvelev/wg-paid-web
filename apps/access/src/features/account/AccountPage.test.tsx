import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import type { AccountMeResponse, BillingPaymentSummary, CommercialView, ConfigurationSummary, ReferralInviteHistoryItem, ReferralInviteHistoryPage, ReferralInviteSummary } from '@wg-paid/api';
import {
  AccessApiError,
  addEarnedQuantity,
  updateEarnedRetirements,
  createBillingPayment,
  createConfiguration,
  createReferral,
  createProfileConfigDownload,
  loadAccount,
  loadBillingPayment,
  loadBillingPayments,
  loadConfigurations,
  loadRoutingExits,
  loadReferrals,
  loadReferralHistory,
  logout,
  reissueReferral,
  revokeReferral,
  updateBillingPendingRetirements,
  updateDisplayName,
  updateClaudePreference,
  updateConfigurationLabel,
  updateConfigurationRouting
} from '../../lib/accessApi';
import { renderApp } from '../../test/renderApp';
import { paymentAttemptStorageKey } from '../billing/paymentAttempt';
import { helpStorageKey } from '../help/helpStorage';
import { resources } from '../../i18n/resources';
import { accountKey, configurationsKey, referralHistoryKey, referralsKey, billingPaymentsKey } from './queryKeys';

vi.mock('../../lib/accessApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/accessApi')>();
  return {
    ...actual,
    consumeMagicLink: vi.fn(),
    createBillingPayment: vi.fn(),
    addEarnedQuantity: vi.fn(),
    updateEarnedRetirements: vi.fn(),
    createConfiguration: vi.fn(),
    createProfileConfigDownload: vi.fn(),
    loadAccount: vi.fn(),
    loadBillingPayment: vi.fn(),
    loadBillingPayments: vi.fn(),
    loadConfigurations: vi.fn(),
    loadRoutingExits: vi.fn(),
    loadReferrals: vi.fn(),
    loadReferralHistory: vi.fn(),
    createReferral: vi.fn(),
    reissueReferral: vi.fn(),
    revokeReferral: vi.fn(),
    logout: vi.fn(),
    redeemInvite: vi.fn(),
    requestLogin: vi.fn(),
    updateDisplayName: vi.fn(),
    updateClaudePreference: vi.fn(),
    updateBillingPendingRetirements: vi.fn(),
    updateConfigurationLabel: vi.fn(),
    updateConfigurationRouting: vi.fn()
  };
});

const account: AccountMeResponse = {
  account_surface: 'pilot',
  billing: null,
  display_name: 'Mitya',
  email: 'person@example.test',
  grants: [{
    id: 'grant-1',
    plan_id: null,
    configuration_limit_management: 'admin',
    can_create_configuration: true,
    configuration_count: 2,
    configuration_limit: 3,
    protocol_limits: [{ can_create: true, profile_count: 2, profile_limit: 3, protocol: 'wireguard' }],
    status: 'active',
    valid_until: null
  }],
  referrals: { active_count: 0, can_create: false, enabled: false, limit: 3, remaining_count: 3 },
  user_id: 'user-1'
};

const configurations: Array<ConfigurationSummary> = [
  {
    access_grant_id: 'grant-1', configuration_id: 'configuration-1', ordinal: 7, label: null,
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    routing_mode: 'automatic', forced_selector: null, forced_until: null,
    variants: [
      { protocol: 'wireguard', profile_id: 'wg-1', status: 'active', ready: true, tunnel_ip: '10.0.0.2', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
      { protocol: 'amneziawg', profile_id: 'awg-1', status: 'active', ready: true, tunnel_ip: '10.0.0.3', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
    ]
  },
  {
    access_grant_id: 'grant-1', configuration_id: 'configuration-2', ordinal: 9, label: 'Laptop',
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
    routing_mode: 'automatic', forced_selector: null, forced_until: null,
    variants: [
      { protocol: 'wireguard', profile_id: 'wg-2', status: 'provisioning_failed', ready: false, tunnel_ip: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
      { protocol: 'amneziawg', profile_id: 'awg-2', status: 'active', ready: false, tunnel_ip: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' }
    ]
  }
];
const configurationThree: ConfigurationSummary = {
  ...configurations[0]!,
  configuration_id: 'configuration-3',
  ordinal: 11,
  variants: []
};

const reviewBilling = (
  status: NonNullable<AccountMeResponse['billing']>['status'] = 'active_paid',
  overrides: Partial<NonNullable<AccountMeResponse['billing']>> = {}
): NonNullable<AccountMeResponse['billing']> => ({
  access_grant_id: 'review-grant', status,
  current_period_start: '2026-09-30T00:00:00Z', current_period_end: '2026-10-30T00:00:00Z',
  quantity_period_start: '2026-09-30T00:00:00Z', quantity_period_end: '2026-10-30T00:00:00Z',
  slot_quantity: 1, monthly_amount_kopeks: 29900, min_slot_quantity: 1, max_slot_quantity: 1,
  extra_slot_monthly_kopeks: 0, pending_slot_quantity: null, pending_period_start: null,
  pending_period_end: null, pending_monthly_amount_kopeks: null, retirement_configuration_ids: [],
  can_renew: true, can_add_devices_now: false, currency: 'RUB', ...overrides
});

const reviewAccount: AccountMeResponse = {
  ...account, account_surface: 'review', billing: reviewBilling()
};
const unpaidReviewAccount: AccountMeResponse = {
  ...reviewAccount, billing: reviewBilling('expired')
};

function reviewConfiguration(
  status = 'active',
  ready = true,
  protocol: ConfigurationSummary['variants'][number]['protocol'] = 'wireguard',
  configurationId = 'review-configuration'
): ConfigurationSummary {
  return {
    access_grant_id: 'review-grant',
    configuration_id: configurationId,
    ordinal: 1,
    label: null,
    created_at: '2026-09-29T10:00:00Z',
    updated_at: '2026-09-29T10:00:00Z',
    routing_mode: 'automatic',
    forced_selector: null,
    forced_until: null,
    variants: [{
      protocol,
      profile_id: 'review-wg-profile',
      status,
      ready,
      tunnel_ip: '10.253.0.2',
      created_at: '2026-09-29T10:00:00Z',
      updated_at: '2026-09-29T10:00:00Z'
    }]
  };
}

const qrSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M0 0h100v100H0z"/></svg>';
const fetchMock = vi.fn<typeof fetch>();
const createObjectUrlMock = vi.fn<(blob: Blob) => string>();
const revokeObjectUrlMock = vi.fn<(url: string) => void>();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createBillingPayment).mockReset();
  vi.mocked(updateBillingPendingRetirements).mockReset();
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => qrSvg
  } as Response);
  createObjectUrlMock.mockReturnValue('blob:profile-qr');
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectUrlMock });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectUrlMock });
  vi.mocked(loadAccount).mockResolvedValue(account);
  vi.mocked(loadConfigurations).mockResolvedValue(configurations);
  vi.mocked(loadRoutingExits).mockResolvedValue({
    generated_at: '2026-09-29T10:00:00Z',
    observed_at: '2026-09-29T10:00:00Z',
    exits: [
      { selector: 1, display_name: 'Location Alpha' },
      { selector: 2, display_name: 'Location Beta' },
      { selector: 3, display_name: 'Location Gamma' },
      { selector: 4, display_name: 'Location Delta' },
      { selector: 5, display_name: 'Location Epsilon' }
    ]
  });
  vi.mocked(loadBillingPayments).mockResolvedValue([]);
  vi.mocked(loadBillingPayment).mockImplementation(async (paymentId) => billingPayment(paymentId, 'pending', { created_at: new Date().toISOString(), updated_at: new Date().toISOString() }));
  vi.mocked(loadReferrals).mockResolvedValue([]);
  vi.mocked(loadReferralHistory).mockReset().mockResolvedValue({ items: [], next_offset: null });
  vi.mocked(createConfiguration).mockResolvedValue();
  vi.mocked(createProfileConfigDownload).mockResolvedValue('#config-download');
  vi.mocked(updateBillingPendingRetirements).mockResolvedValue({ configuration_ids: ['configuration-2'], effective_at: '2026-02-01T00:00:00Z' });
  vi.mocked(updateDisplayName).mockImplementation(async (displayName) => ({ ...account, display_name: displayName }));
  vi.mocked(updateConfigurationLabel).mockImplementation(async (configurationId, label) => ({
    ...configurations.find((configuration) => configuration.configuration_id === configurationId)!,
    label,
    updated_at: '2026-01-02T00:00:00Z'
  }));
  vi.mocked(updateConfigurationRouting).mockImplementation(async (configurationId, body) => ({
    ...configurations.find((configuration) => configuration.configuration_id === configurationId)!,
    routing_mode: body.mode,
    forced_selector: body.mode === 'forced' ? body.selector ?? null : null,
    forced_until: body.mode === 'forced' ? new Date(Date.now() + 30 * 60 * 1000).toISOString() : null,
    updated_at: '2026-01-02T00:00:00Z'
  }));
  window.history.replaceState(null, '', '/');
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const referral = (inviteId: string, state: ReferralInviteSummary['state'] = 'active'): ReferralInviteSummary => ({
  invite_id: inviteId,
  state,
  created_at: '2026-01-01T00:00:00Z',
  expires_at: '2026-02-01T00:00:00Z',
  used_count: state === 'used' ? 1 : 0,
  max_uses: 1,
  can_reissue_share_link: state === 'active'
});

const commercialView = (source: CommercialView['current_period_source'] = 'trial', overrides: Partial<CommercialView> = {}): CommercialView => ({
  current_period_source: source, coverage_state: source === 'trial' ? 'trial' : 'covered',
  service_through: new Date(Date.now() + 86400000).toISOString(),
  paid_through: source === 'paid' ? new Date(Date.now() + 86400000).toISOString() : null,
  next_payment_due_at: null, available_months: 0, earned_months_total: 0, consumed_months_total: 0,
  direct_registrations: 0, program_registrations: 0, program_active: false, paid_reactivation_required: false,
  settlement_blocked: false, can_add_earned_devices_now: false, can_edit_earned_retirements: false,
  earned_retirement_target_quantity: null, earned_retirement_effective_at: null, earned_retirement_configuration_ids: [],
  ...overrides
});

const commercialAccount = (
  status: NonNullable<AccountMeResponse['billing']>['status'] = 'trial',
  overrides: Partial<NonNullable<AccountMeResponse['billing']>> = {}
): AccountMeResponse => ({
  ...account,
  account_surface: 'commercial',
  grants: account.grants.map((grant) => ({ ...grant, configuration_limit_management: 'billing' })),
  billing: {
    access_grant_id: 'grant-1',
    status,
    current_period_start: new Date(Date.now() - 86400000).toISOString(),
    current_period_end: new Date(Date.now() + 86400000).toISOString(),
    quantity_period_start: new Date(Date.now() - 86400000).toISOString(),
    quantity_period_end: new Date(Date.now() + 86400000).toISOString(),
    slot_quantity: 2,
    monthly_amount_kopeks: 39900,
    min_slot_quantity: 1,
    max_slot_quantity: 3,
    extra_slot_monthly_kopeks: 10000,
    pending_slot_quantity: null,
    pending_period_start: null,
    pending_period_end: null,
    pending_monthly_amount_kopeks: null,
    retirement_configuration_ids: [],
    commercial: status === 'trial' ? commercialView()
      : status === 'active_paid' ? commercialView('paid')
        : commercialView(null, { coverage_state: status === 'expired' ? 'inactive' : 'settlement_blocked', service_through: null }),
    can_renew: status !== 'past_due',
    can_add_devices_now: status === 'active_paid',
    currency: 'RUB',
    ...overrides
  }
});

const billingPayment = (paymentId: string, status: BillingPaymentSummary['status'], overrides: Partial<BillingPaymentSummary> = {}): BillingPaymentSummary => ({
  payment_id: paymentId,
  status,
  provider_status: null,
  kind: 'initial',
  amount_kopeks: 99000,
  currency: 'RUB',
  quantity_before: 2,
  quantity_after: 2,
  calculation: null,
  target_period_start: null,
  target_period_end: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  succeeded_at: status === 'succeeded' ? '2026-01-01T00:00:00Z' : null,
  ...overrides
});

const currentPaidPayment = () => billingPayment('current-paid', 'succeeded', {
  amount_kopeks: 49900,
  quantity_before: 3,
  quantity_after: 3,
  target_period_start: new Date(Date.now() - 86400000).toISOString(),
  target_period_end: new Date(Date.now() + 86400000).toISOString()
});

test('pilot keeps history available without billing or actionable referrals when creation is disabled', async () => {
  renderApp('/account');
  await screen.findByText('Devices: 2 / 3');
  expect(screen.queryByText('Access and billing')).toBeNull();
  expect(screen.queryByText('Referrals')).toBeNull();
  expect(loadBillingPayments).not.toHaveBeenCalled();
  expect(loadReferrals).not.toHaveBeenCalled();
  const history = screen.getByRole('button', { name: 'My invitations' });
  expect(history).toHaveAttribute('aria-expanded', 'false');
  expect(loadReferralHistory).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Create invitation' })).toBeNull();
  fireEvent.click(history);
  expect(await screen.findByText('No invitations yet.')).toBeVisible();
  expect(loadReferrals).not.toHaveBeenCalled();
});

test('pilot gains only the referral section when backend enables it', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { active_count: 0, can_create: true, enabled: true, limit: 0, remaining_count: null } });
  renderApp('/account');
  expect(await screen.findByText('Referrals')).toBeTruthy();
  expect(screen.getByText(/unlimited/)).toBeTruthy();
  expect(loadReferrals).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Access and billing')).toBeNull();
});

test('renders only actionable referral cards and keeps distinct URLs tied to invite ids', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { active_count: 2, can_create: true, enabled: true, limit: 3, remaining_count: 1 } });
  const initialReferrals = [
    referral('first'), referral('awaiting', 'awaiting_confirmation'), referral('used', 'used'),
    referral('revoked', 'revoked'), referral('expired', 'expired')
  ];
  vi.mocked(loadReferrals).mockResolvedValueOnce(initialReferrals).mockResolvedValue([
    referral('created'), ...initialReferrals
  ]);
  vi.mocked(createReferral).mockResolvedValue({ invite: referral('created'), invite_token: 'created token/+' });
  vi.mocked(reissueReferral).mockResolvedValue({ invite: referral('first'), invite_token: 'first-token' });
  renderApp('/account');
  await screen.findByText(/Remaining: 1/);
  await screen.findByText('Active');
  expect(screen.getByText('Awaiting confirmation')).toBeTruthy();
  for (const label of ['Used', 'Revoked', 'Expired']) expect(screen.queryByText(label)).toBeNull();

  fireEvent.click(screen.getAllByRole('button', { name: /previous link stops working/ })[0]!);
  const firstShare = await screen.findByLabelText('One-time invitation URL first');
  expect((firstShare as HTMLInputElement).value).toContain('token=first-token');
  fireEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
  const createdShare = await screen.findByLabelText('One-time invitation URL created');
  expect((createdShare as HTMLInputElement).value).toBe(`${window.location.origin}/invite#token=created%20token%2F%2B`);
  expect((firstShare as HTMLInputElement).value).toContain('token=first-token');
  expect(sessionStorage.length).toBe(0);
  expect(localStorage.getItem('first-token')).toBeNull();
});

test('referral polling clears a terminal URL, synchronizes account, then stops', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const active = referral('changing');
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { active_count: 1, can_create: false, enabled: true, limit: 1, remaining_count: 0 } });
  vi.mocked(loadReferrals)
    .mockResolvedValueOnce([active])
    .mockResolvedValueOnce([active])
    .mockResolvedValueOnce([{ ...active, state: 'awaiting_confirmation', can_reissue_share_link: false }])
    .mockResolvedValueOnce([{ ...active, state: 'used', used_count: 1, can_reissue_share_link: false }]);
  vi.mocked(reissueReferral).mockResolvedValue({ invite: active, invite_token: 'temporary-token' });
  renderApp('/account');
  await screen.findByText('Active');
  fireEvent.click(screen.getByRole('button', { name: /previous link stops working/ }));
  await screen.findByLabelText('One-time invitation URL changing');
  const accountLoadsBeforePoll = vi.mocked(loadAccount).mock.calls.length;

  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  await screen.findByText('Awaiting confirmation');
  expect(screen.queryByLabelText('One-time invitation URL changing')).toBeNull();
  await waitFor(() => expect(vi.mocked(loadAccount).mock.calls.length).toBeGreaterThan(accountLoadsBeforePoll));
  expect(loadReferrals).toHaveBeenCalledTimes(3);
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  await waitFor(() => expect(screen.queryByText('Awaiting confirmation')).toBeNull());
  expect(loadReferrals).toHaveBeenCalledTimes(4);
  await act(async () => { await vi.advanceTimersByTimeAsync(10000); });
  expect(loadReferrals).toHaveBeenCalledTimes(4);
});

test('revoke clears its URL immediately and a late reissue cannot restore it', async () => {
  let resolveReissue!: (value: { invite: ReferralInviteSummary; invite_token: string }) => void;
  const active = referral('race');
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { active_count: 1, can_create: true, enabled: true, limit: 2, remaining_count: 1 } });
  vi.mocked(loadReferrals).mockResolvedValue([active]);
  vi.mocked(createReferral).mockResolvedValue({ invite: active, invite_token: 'current-token' });
  vi.mocked(reissueReferral).mockImplementation(() => new Promise((resolve) => { resolveReissue = resolve; }));
  vi.mocked(revokeReferral).mockResolvedValue({ ...active, state: 'revoked', can_reissue_share_link: false });
  renderApp('/account');
  await screen.findByText('Active');
  fireEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
  await screen.findByLabelText('One-time invitation URL race');
  fireEvent.click(screen.getByRole('button', { name: /previous link stops working/ }));
  await waitFor(() => expect(reissueReferral).toHaveBeenCalledWith('race'));
  fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
  expect(screen.queryByLabelText('One-time invitation URL race')).toBeNull();
  await waitFor(() => expect(revokeReferral).toHaveBeenCalledWith('race'));
  await act(async () => resolveReissue({ invite: active, invite_token: 'stale-token' }));
  expect(screen.queryByLabelText('One-time invitation URL race')).toBeNull();
});

test('copy feedback is per invite and reports success and clipboard failure', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { active_count: 1, can_create: true, enabled: true, limit: 2, remaining_count: 1 } });
  vi.mocked(loadReferrals).mockResolvedValue([referral('copy-one')]);
  vi.mocked(reissueReferral).mockResolvedValue({ invite: referral('copy-one'), invite_token: 'copy-token' });
  renderApp('/account');
  await screen.findByText('Active');
  fireEvent.click(screen.getByRole('button', { name: /previous link stops working/ }));
  await screen.findByLabelText('One-time invitation URL copy-one');
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  fireEvent.click(screen.getByRole('button', { name: 'Copied' }));
  expect(await screen.findByRole('button', { name: 'Copy failed' })).toBeTruthy();
  expect(await screen.findByText('Copy failed. Select and copy the URL manually.')).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.getByRole('button', { name: 'Copy failed' })).toBeTruthy();
  await act(async () => { await vi.advanceTimersByTimeAsync(800); });
  expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
});

test('remounting an active referral cannot recover its ephemeral URL', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { active_count: 1, can_create: false, enabled: true, limit: 1, remaining_count: 0 } });
  vi.mocked(loadReferrals).mockResolvedValue([referral('memory-only')]);
  vi.mocked(reissueReferral).mockResolvedValue({ invite: referral('memory-only'), invite_token: 'memory-token' });
  const first = renderApp('/account');
  await screen.findByText('Active');
  fireEvent.click(screen.getByRole('button', { name: /previous link stops working/ }));
  await screen.findByLabelText('One-time invitation URL memory-only');
  first.unmount();

  renderApp('/account');
  await screen.findByText('Active');
  expect(screen.queryByLabelText('One-time invitation URL memory-only')).toBeNull();
  expect(sessionStorage.length).toBe(0);
});

test('dispatches strictly by commercial surface and handles null billing safely', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, account_surface: 'commercial', billing: null });
  renderApp('/account');
  expect(await screen.findByText('Access and billing')).toBeTruthy();
  expect(screen.getByText('Billing information is temporarily unavailable.')).toBeTruthy();
  expect(await screen.findAllByRole('combobox', { name: 'Forced location' })).toHaveLength(2);
  expect(loadBillingPayments).not.toHaveBeenCalled();
});

test('fails safely for an unknown runtime surface instead of inferring from billing', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, account_surface: 'unexpected' } as unknown as AccountMeResponse);
  renderApp('/account');
  expect((await screen.findByRole('alert')).textContent).toBe('This account type is not supported.');
  expect(screen.queryByText('Access and billing')).toBeNull();
});

test.each(['provisioning', 'ready'])('paid Review summary stays visible during %s and uses backend periods in RU/EN', async (state) => {
  vi.mocked(loadAccount).mockResolvedValue({
    ...reviewAccount,
    billing: reviewBilling('active_paid', {
      current_period_start: '2026-04-03T12:00:00Z',
      current_period_end: '2026-04-18T12:00:00Z'
    })
  });
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration(state === 'ready' ? 'active' : 'provisioning', state === 'ready')]);
  renderApp('/account');

  const summary = await screen.findByRole('region', { name: 'Payment confirmed' });
  expect(within(summary).getByText('Paid: RUB 299')).toBeTruthy();
  expect(within(summary).getByText('April 3, 2026')).toBeTruthy();
  expect(within(summary).getByText('April 18, 2026')).toBeTruthy();
  expect(within(summary).getByText('There is no automatic renewal.')).toBeTruthy();
  expect(summary.querySelectorAll('time')[0]?.getAttribute('datetime')).toBe('2026-04-03T12:00:00Z');
  expect(summary.querySelectorAll('time')[1]?.getAttribute('datetime')).toBe('2026-04-18T12:00:00Z');
  expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  expect(summary.compareDocumentPosition(screen.getByText(/import it into WireGuard/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Pay with YooKassa' })).toBeNull();
  expect(loadBillingPayments).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'RU' }));
  const russianSummary = screen.getByRole('region', { name: 'Оплата подтверждена' });
  expect(within(russianSummary).getByText('Оплачено: 299 ₽')).toBeTruthy();
  expect(within(russianSummary).getByText('3 апреля 2026 г.')).toBeTruthy();
  expect(within(russianSummary).getByText('18 апреля 2026 г.')).toBeTruthy();
  expect(within(russianSummary).getByText('Автоматического продления нет.')).toBeTruthy();
});

test('paid Review summary formats the authoritative billing amount instead of a fixed price', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...reviewAccount, billing: reviewBilling('active_paid', { monthly_amount_kopeks: 45123 }) });
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration()]);
  renderApp('/account');
  const summary = await screen.findByRole('region', { name: 'Payment confirmed' });
  expect(within(summary).getByText('Paid: RUB 451.23')).toBeTruthy();
  expect(loadBillingPayments).not.toHaveBeenCalled();
});

test('review surface renders the ready WireGuard download and library without logout', async () => {
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration()]);
  renderApp('/account');

  expect(await screen.findByRole('heading', { name: 'Access to Secret Studio resources' })).toBeTruthy();
  expect(screen.getByText(/including the library of samples and sound effects/)).toBeTruthy();
  expect(screen.getByText(/import it into WireGuard/)).toBeTruthy();
  expect(screen.getByText('Your WireGuard configuration is ready.')).toBeTruthy();
  const library = screen.getByRole('link', { name: 'Open the sample library' });
  expect(library.getAttribute('href')).toBe('/library/');
  expect(library.getAttribute('target')).toBe('_blank');
  expect(library.getAttribute('rel')).toBe('noopener noreferrer');
  expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  expect(logout).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Download WireGuard configuration' }));
  await waitFor(() => expect(createProfileConfigDownload).toHaveBeenCalledWith('review-wg-profile'));

  expect(loadRoutingExits).not.toHaveBeenCalled();
  expect(loadBillingPayments).not.toHaveBeenCalled();
  expect(loadReferrals).not.toHaveBeenCalled();
  expect(loadReferralHistory).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'My invitations' })).toBeNull();
  expect(screen.queryByText(/Amnezia|AWG|QR code|Routing|Forced location|Access and billing|Referrals|Configurations:/i)).toBeNull();
  expect(screen.queryByRole('button', { name: /Add configuration|Show .* QR|Add name|Edit name/i })).toBeNull();
  expect(document.body.textContent).not.toMatch(/review-configuration|review-wg-profile|10\.253\.0\.2|review-grant/);
});

test.each(['requested', 'provisioning'])('review WG %s state stays preparing without delivery actions', async (status) => {
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration(status, false)]);
  renderApp('/account');

  expect(await screen.findByText('Your WireGuard configuration is being prepared. This page will update automatically.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Download WireGuard configuration' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Open the sample library' })).toBeNull();
});

test('paid empty review configurations use bounded preparation polling', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  renderApp('/account');

  await screen.findByText('Your WireGuard configuration is being prepared. This page will update automatically.');
  expect(loadConfigurations).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(loadConfigurations).toHaveBeenCalledTimes(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  const callsAtTimeout = vi.mocked(loadConfigurations).mock.calls.length;
  await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
  expect(loadConfigurations).toHaveBeenCalledTimes(callsAtTimeout);
});

test('unpaid empty review configurations show payment and never poll configurations', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  renderApp('/account');

  expect(await screen.findByText('Access to Secret Studio server resources')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  expect(screen.queryByRole('region', { name: 'Payment confirmed' })).toBeNull();
  expect(screen.getByText('Includes access to the original Secret Studio sample and sound-effects library.')).toBeTruthy();
  expect(screen.getByText('299 ₽ / month')).toBeTruthy();
  const legalFooter = screen.getByRole('contentinfo', { name: 'Legal information' });
  expect(within(legalFooter).getByText('ИНН 771003639432 · ОГРНИП 308774627600140')).toBeTruthy();
  expect(within(legalFooter).getByRole('link', { name: '+7 (993) 905-06-75' }).getAttribute('href')).toBe('tel:+79939050675');
  expect(screen.getByText(/test store.*No real money/i)).toBeTruthy();
  expect(screen.getByText('After payment is confirmed, access will be activated automatically. Your account will show the technical details needed to connect to the studio server. Once connected, you will have access to the Secret Studio sample and sound-effects library.')).toBeTruthy();
  const purchase = screen.getByRole('region', { name: 'Access to Secret Studio server resources' });
  expect(purchase.textContent).toContain('By making a payment, you accept the terms of the Public Offer.');
  expect(within(purchase).getByRole('link', { name: 'Public Offer' }).getAttribute('href')).toBe('/#offer');
  expect(within(purchase).getByRole('link', { name: 'Public Offer' }).getAttribute('target')).toBe('_blank');
  await screen.findByRole('button', { name: 'Pay with YooKassa' });
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  expect(loadConfigurations).toHaveBeenCalledTimes(1);
});

test('empty Pilot configurations do not enable review preparation polling', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  renderApp('/account');

  await screen.findByText('No devices yet.');
  expect(loadConfigurations).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  expect(loadConfigurations).toHaveBeenCalledTimes(1);
});

test.each([
  ['multiple configurations', [reviewConfiguration(), reviewConfiguration('active', true, 'wireguard', 'review-configuration-2')]],
  ['multiple variants', [{ ...reviewConfiguration(), variants: [...reviewConfiguration().variants, { ...reviewConfiguration().variants[0]!, profile_id: 'second-wg-profile' }] }]],
  ['non-WG protocol', [reviewConfiguration('active', true, 'amneziawg')]],
  ['terminal status', [reviewConfiguration('provisioning_failed', false)]],
  ['active but not ready', [reviewConfiguration('active', false)]]
] satisfies Array<[string, Array<ConfigurationSummary>]>)('review projection fails closed for %s', async (_label, rows) => {
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue(rows);
  renderApp('/account');

  expect(await screen.findByText('The WireGuard configuration is currently unavailable.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Download WireGuard configuration file' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Open the sample library' })).toBeNull();
  expect(document.body.textContent).not.toMatch(/amnezia|profile|10\.253\.0\.2|review-grant/i);
});

test('review download 401 follows the existing session-expired path', async () => {
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration()]);
  vi.mocked(createProfileConfigDownload).mockRejectedValue(new AccessApiError(401));
  const { queryClient } = renderApp('/account');
  const removeQueries = vi.spyOn(queryClient, 'removeQueries');

  fireEvent.click(await screen.findByRole('button', { name: 'Download WireGuard configuration' }));
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  expect(removeQueries).toHaveBeenCalledWith({ queryKey: ['access'] });
});

test('ordinary review download failure stays local', async () => {
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration()]);
  vi.mocked(createProfileConfigDownload).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: 'Download WireGuard configuration' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Unable to download the configuration.');
  expect(screen.getByTestId('location').textContent).toBe('/account');
});

test('review waits for authoritative history, stores the attempt before one exact renew POST, and localizes the purchase', async () => {
  let resolveHistory!: (value: Array<BillingPaymentSummary>) => void;
  let resolveCreate!: (value: BillingPaymentSummary) => void;
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockReturnValue(new Promise((resolve) => { resolveHistory = resolve; }));
  vi.mocked(createBillingPayment).mockReturnValue(new Promise((resolve) => { resolveCreate = resolve; }));
  renderApp('/account');

  await screen.findByText('Checking for an unfinished payment…');
  expect(screen.queryByRole('button', { name: 'Pay with YooKassa' })).toBeNull();
  resolveHistory([]);
  const pay = await screen.findByRole('button', { name: 'Pay with YooKassa' });
  fireEvent.click(pay);
  fireEvent.click(pay);

  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledOnce());
  const [key, body] = vi.mocked(createBillingPayment).mock.calls[0]!;
  expect(key).toEqual(expect.any(String));
  expect(body).toEqual({
    action: 'renew', target_quantity: 1, apply_now: false, future_choice: null,
    retire_configuration_ids: [], retire_new_configuration_ordinals: []
  });
  expect(JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!)).toMatchObject({ idempotency_key: key, request: body, state: 'active' });
  expect(sessionStorage.getItem(paymentAttemptStorageKey)).not.toContain('yookassa');

  fireEvent.click(screen.getByRole('button', { name: 'RU' }));
  expect(await screen.findByText('Доступ к ресурсам студийного сервера Secret Studio')).toBeTruthy();
  expect(screen.getByText('299 ₽ / месяц')).toBeTruthy();
  expect(screen.getByText(/тестовый магазин ЮKassa.*Реального списания/i)).toBeTruthy();
  expect(screen.getByText('Включает доступ к библиотеке оригинальных сэмплов и звуковых эффектов Secret Studio.')).toBeTruthy();
  expect(screen.getByText('После подтверждения оплаты доступ будет активирован автоматически. В личном кабинете появятся технические данные для подключения к студийному серверу. После подключения станет доступна библиотека сэмплов и звуковых эффектов Secret Studio.')).toBeTruthy();
  const purchase = screen.getByRole('region', { name: 'Доступ к ресурсам студийного сервера Secret Studio' });
  expect(purchase.textContent).toContain('Совершая оплату, вы принимаете условия Публичной оферты.');
  expect(within(purchase).getByRole('link', { name: 'Публичной оферты' }).getAttribute('href')).toBe('/#offer');
  resolveCreate(billingPayment('review-created', 'pending', {
    amount_kopeks: 29900,
    quantity_before: 1,
    quantity_after: 1,
    confirmation_url: '#checkout.example/new-review-payment'
  }));
  await waitFor(() => expect(JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!).payment_id).toBe('review-created'));
  expect(sessionStorage.getItem(paymentAttemptStorageKey)).not.toContain('checkout.example');
});

test.each([
  ['transport failure', new Error('network unavailable')],
  ['503', new AccessApiError(503)]
])('review retries %s uncertainty with the same key and request', async (_label, error) => {
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(createBillingPayment)
    .mockRejectedValueOnce(error)
    .mockResolvedValueOnce(billingPayment('review-payment', 'pending', { amount_kopeks: 29900 }));
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: 'Pay with YooKassa' }));
  const retry = await screen.findByRole('button', { name: 'Retry same payment' });
  const first = vi.mocked(createBillingPayment).mock.calls[0]!;
  fireEvent.click(retry);
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledTimes(2));
  expect(vi.mocked(createBillingPayment).mock.calls[1]).toEqual(first);
});

test.each([409, 422, 502])('review treats %s create as definite failure without automatic replacement', async (status) => {
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(createBillingPayment).mockRejectedValue(new AccessApiError(status));
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: 'Pay with YooKassa' }));
  await screen.findByText(/payment request was not accepted/i);
  expect(createBillingPayment).toHaveBeenCalledOnce();
  expect(JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!).state).toBe('definite_failure');
  expect(screen.queryByRole('button', { name: 'Pay with YooKassa' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Reset failed attempt' })).toBeTruthy();
});

test('review recovers one history payment through exact item GET and trusts only its Continue URL', async () => {
  const pending = billingPayment('review-pending', 'pending', { amount_kopeks: 29900, confirmation_url: 'https://stale.example/ignored' });
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue({ ...pending, confirmation_url: 'https://checkout.example/review' });
  renderApp('/account');

  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledWith('review-pending'));
  expect(await screen.findByRole('button', { name: 'Continue payment' })).toBeTruthy();
  expect(createBillingPayment).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(paymentAttemptStorageKey) ?? '').not.toContain('checkout.example');
  expect(document.body.textContent).not.toContain('stale.example');
});

test('review pending without an exact-item URL cannot continue, and multiple pending payments fail closed', async () => {
  const pending = billingPayment('review-pending', 'pending', { amount_kopeks: 29900, confirmation_url: null });
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue(pending);
  const first = renderApp('/account');
  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledWith('review-pending'));
  expect(screen.queryByRole('button', { name: 'Continue payment' })).toBeNull();
  first.unmount();

  vi.clearAllMocks();
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValue([
    billingPayment('review-one', 'created'), billingPayment('review-two', 'pending')
  ]);
  renderApp('/account');
  expect(await screen.findByText('The WireGuard configuration is currently unavailable.')).toBeTruthy();
  expect(loadBillingPayment).not.toHaveBeenCalled();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('review exact-item 401 follows session expiry and terminal success clears storage and invalidates account state', async () => {
  const request = { action: 'renew' as const, target_quantity: 1, apply_now: false, future_choice: null, retire_configuration_ids: [], retire_new_configuration_ordinals: [] };
  sessionStorage.setItem(paymentAttemptStorageKey, JSON.stringify({
    version: 3, state: 'active', user_id: unpaidReviewAccount.user_id, idempotency_key: 'review-key',
    started_at: Date.now(), payment_id: 'review-stored', request
  }));
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayment).mockRejectedValue(new AccessApiError(401));
  const first = renderApp('/account');
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  first.unmount();

  sessionStorage.setItem(paymentAttemptStorageKey, JSON.stringify({
    version: 3, state: 'active', user_id: unpaidReviewAccount.user_id, idempotency_key: 'review-key',
    started_at: Date.now(), payment_id: 'review-stored', request
  }));
  vi.clearAllMocks();
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValue([]);
  vi.mocked(loadBillingPayment).mockResolvedValue(billingPayment('review-stored', 'succeeded', { amount_kopeks: 29900 }));
  renderApp('/account');
  await waitFor(() => expect(sessionStorage.getItem(paymentAttemptStorageKey)).toBeNull());
  expect(loadAccount).toHaveBeenCalledTimes(2);
  expect(loadConfigurations).toHaveBeenCalledTimes(2);
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('review history and create 401 both follow the existing session-expired path', async () => {
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockRejectedValue(new AccessApiError(401));
  const historyView = renderApp('/account');
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  historyView.unmount();

  vi.clearAllMocks();
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValue([]);
  vi.mocked(createBillingPayment).mockRejectedValue(new AccessApiError(401));
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Pay with YooKassa' }));
  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
});

test('review cancellation never auto-posts and restores a deliberate payment only after history has no pending item', async () => {
  const pending = billingPayment('review-canceled', 'pending', { amount_kopeks: 29900 });
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValueOnce([pending]).mockResolvedValue([]);
  vi.mocked(loadBillingPayment).mockResolvedValue({ ...pending, status: 'canceled' });
  renderApp('/account');

  expect(await screen.findByText(/payment was not completed/i)).toBeTruthy();
  expect(createBillingPayment).not.toHaveBeenCalled();
  expect(await screen.findByRole('button', { name: 'Pay with YooKassa' })).toBeTruthy();
  expect(sessionStorage.getItem(paymentAttemptStorageKey)).toBeNull();
});

test('review payment polling stops at 120 seconds and manual status check remains available', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const pending = billingPayment('review-long-pending', 'pending', {
    amount_kopeks: 29900,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  });
  vi.mocked(loadAccount).mockResolvedValue(unpaidReviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue(pending);
  renderApp('/account');

  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalled());
  await act(async () => { await vi.advanceTimersByTimeAsync(120000); });
  expect(await screen.findByText(/Automatic checking has stopped/i)).toBeTruthy();
  const callsAtTimeout = vi.mocked(loadBillingPayment).mock.calls.length;
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  expect(loadBillingPayment).toHaveBeenCalledTimes(callsAtTimeout);
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }));
  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledTimes(callsAtTimeout + 1));
});

test('plain q3 trial presents only current trial semantics and no one-option action radio', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', { slot_quantity: 3, monthly_amount_kopeks: 49900 }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  renderApp('/account');

  const billing = (await screen.findByRole('heading', { name: 'Access and billing' })).closest('section')!;
  expect(within(billing).getByRole('heading', { name: 'Current trial period' })).toBeTruthy();
  expect(within(billing).getByText('3 devices')).toBeTruthy();
  expect(within(billing).getByText(/Access guaranteed through/)).toBeTruthy();
  expect(within(billing).queryByText(/Access is paid through/)).toBeNull();
  expect(within(billing).queryByText(/499/)).toBeNull();
  expect(within(billing).queryByRole('radio', { name: /Renew next month/ })).toBeNull();
});

test('new billing presentation copy switches completely between English and Russian', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', { slot_quantity: 3, monthly_amount_kopeks: 49900 }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  renderApp('/account');
  await screen.findByRole('heading', { name: 'Current trial period' });

  fireEvent.click(screen.getByRole('button', { name: 'RU' }));
  const billing = (await screen.findByRole('heading', { name: 'Доступ и оплата' })).closest('section')!;
  expect(within(billing).getByRole('heading', { name: 'Текущий пробный период' })).toBeTruthy();
  expect(within(billing).getByText('3 устройства')).toBeTruthy();
  expect(within(billing).getByText(/Доступ гарантирован до/)).toBeTruthy();
  expect(within(billing).queryByText('Current trial period')).toBeNull();
  expect(within(billing).queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
});

test('trial q3 to paid q1 validity-gates the CTA until exactly one device is kept', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', { slot_quantity: 3, monthly_amount_kopeks: 49900 }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(createBillingPayment).mockResolvedValue(billingPayment('trial-q1', 'pending'));
  renderApp('/account');

  await screen.findByRole('radio', { name: /^1 device ·/ });
  fireEvent.click(screen.getByRole('radio', { name: /^1 devices? ·/ }));
  const submit = screen.getByRole('button', { name: /Continue to payment|Pay for the next period/  }) as HTMLButtonElement;
  expect(screen.getByRole('group', { name: 'Which devices should stay?' })).toBeTruthy();
  expect(screen.getByText('Select exactly 1. Selected: 0.')).toBeTruthy();
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Device #11' }));
  expect(screen.getByText('Select exactly 1. Selected: 1.')).toBeTruthy();
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    action: 'renew', target_quantity: 1,
    retire_configuration_ids: ['configuration-1', 'configuration-2']
  })));
});

test('active-paid q3 remains a trial tail when succeeded coverage starts only in the future', async () => {
  const boundary = new Date(Date.now() + 86400000).toISOString();
  const nextEnd = new Date(Date.now() + 32 * 86400000).toISOString();
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', { commercial: commercialView(),
    slot_quantity: 3, monthly_amount_kopeks: 49900, can_add_devices_now: false, can_renew: false,
    pending_slot_quantity: 1, pending_period_start: boundary, pending_period_end: nextEnd,
    pending_monthly_amount_kopeks: 29900, retirement_configuration_ids: ['configuration-2', 'configuration-3']
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValue([billingPayment('future-q1', 'succeeded', {
    amount_kopeks: 29900, quantity_before: 3, quantity_after: 1,
    target_period_start: boundary, target_period_end: nextEnd
  })]);
  renderApp('/account');

  const billing = (await screen.findByRole('heading', { name: 'Access and billing' })).closest('section')!;
  expect(await within(billing).findByRole('heading', { name: 'Current trial period' })).toBeTruthy();
  expect(within(billing).queryByText(/Access is paid through/)).toBeNull();
  expect(within(billing).getByText(/1 device.*299/)).toBeTruthy();
  expect(within(billing).getByText('Laptop · Device #9')).toBeTruthy();
  expect(within(billing).getByText('Device #11')).toBeTruthy();
});

test('genuinely paid current q3 at max remains paid when add-now capability is false', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3, monthly_amount_kopeks: 49900, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValue([currentPaidPayment()]);
  renderApp('/account');

  const billing = (await screen.findByRole('heading', { name: 'Access and billing' })).closest('section')!;
  expect(await within(billing).findByText('Access paid')).toBeTruthy();
  expect(within(billing).getAllByText(/3 devices.*499/).length).toBeGreaterThan(0);
  expect(within(billing).getByText(/Access is paid through/)).toBeTruthy();
  expect(within(billing).queryByRole('heading', { name: 'Current trial period' })).toBeNull();
});

test('missing Commercial projection stays neutral while payment history is unavailable', async () => {
  let rejectHistory!: (error: unknown) => void;
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', { commercial: null,
    slot_quantity: 3, monthly_amount_kopeks: 49900, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockImplementation(() => new Promise((_, reject) => { rejectHistory = reject; }));
  renderApp('/account');

  const billing = (await screen.findByRole('heading', { name: 'Access and billing' })).closest('section')!;
  expect(within(billing).getByRole('heading', { name: 'Current access' })).toBeTruthy();
  expect(within(billing).getByText('3 devices')).toBeTruthy();
  expect(within(billing).queryByText('Access paid')).toBeNull();
  expect(within(billing).queryByRole('heading', { name: 'Current trial period' })).toBeNull();
  await act(async () => rejectHistory(new AccessApiError(503)));
  expect(await within(billing).findByText(/Payment history is unavailable/)).toBeTruthy();
  expect(within(billing).queryByText('Access paid')).toBeNull();
});

test.each([
  ['active_paid', 'Access paid'],
  ['expired', 'Access expired']
] as const)('renders backend commercial %s terms and permitted action', async (status, label) => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount(status));
  if (status === 'active_paid') vi.mocked(loadBillingPayments).mockResolvedValue([currentPaidPayment()]);
  if (status === 'expired') vi.mocked(loadConfigurations).mockResolvedValue([]);
  renderApp('/account');
  expect(await screen.findByText(label)).toBeTruthy();
  expect(screen.getAllByText(/2 devices/).length).toBeGreaterThan(0);
  expect(screen.getAllByText(/399/).length).toBeGreaterThan(0);
  expect(await screen.findByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeTruthy();
});

test('renders the paid next-period projection and updates exact billing-owned retirements', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    pending_slot_quantity: 1,
    pending_period_start: '2026-02-01T00:00:00Z',
    pending_period_end: '2026-03-01T00:00:00Z',
    pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-2'],
    can_renew: false
  }));
  vi.mocked(updateBillingPendingRetirements).mockResolvedValue({
    configuration_ids: ['configuration-1'], effective_at: '2026-02-01T00:00:00Z'
  });
  renderApp('/account');
  const billing = (await screen.findByRole('heading', { name: 'Access and billing' })).closest('section')!;
  expect(within(billing).getByText('Next paid period')).toBeTruthy();
  expect(within(billing).queryByText(/next month is already paid/i)).toBeNull();
  expect(within(billing).getByText('Laptop · Device #9')).toBeTruthy();
  expect(within(billing).getByText(/these devices will be disabled/i).textContent).toContain('2/1/2026');

  const changeSelection = within(billing).getByRole('button', { name: 'Change selection' }) as HTMLButtonElement;
  await waitFor(() => expect(changeSelection.disabled).toBe(false));
  changeSelection.focus();
  fireEvent.click(changeSelection);
  let dialog = within(await screen.findByRole('dialog', { name: 'Change selection' }));
  expect(dialog.getByRole('button', { name: 'Close' })).toHaveFocus();
  expect(dialog.getByRole('checkbox', { name: /Laptop/ })).not.toBeChecked();
  expect(dialog.getByRole('checkbox', { name: 'Device #7' })).toBeChecked();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Laptop/ }));
  expect(dialog.getByRole('button', { name: 'Save scheduled devices' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(changeSelection).toHaveFocus();
  expect(updateBillingPendingRetirements).not.toHaveBeenCalled();
  fireEvent.click(changeSelection);
  dialog = within(await screen.findByRole('dialog', { name: 'Change selection' }));
  expect(dialog.getByRole('checkbox', { name: /Laptop/ })).not.toBeChecked();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Laptop/ }));
  fireEvent.click(dialog.getByRole('checkbox', { name: 'Device #7' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Save scheduled devices' }));
  await waitFor(() => expect(updateBillingPendingRetirements).toHaveBeenCalledWith(['configuration-1']));
  await waitFor(() => expect(loadAccount).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(loadConfigurations).toHaveBeenCalledTimes(2));
});

test('builds a keep-paid add-now request with separate existing and prospective retirement identities', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    pending_slot_quantity: 1,
    pending_period_start: '2026-02-01T00:00:00Z',
    pending_period_end: '2026-03-01T00:00:00Z',
    pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1'],
    can_renew: false
  }));
  vi.mocked(createBillingPayment).mockResolvedValue(billingPayment('add-now-payment', 'pending', { confirmation_url: null }));
  renderApp('/account');
  expect(await screen.findByRole('radio', { name: 'Add devices now' })).toBeTruthy();
  expect(screen.getByRole('group', { name: 'Choose an action' })).toBeTruthy();
  expect(screen.queryByRole('group', { name: 'Choose device quantity' })).toBeNull();
  expect(screen.getByRole('radio', { name: /Increase next month/ })).toBeTruthy();
  fireEvent.click(await screen.findByRole('radio', { name: /Keep the already-paid lower quantity/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Laptop/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Future new device 1/ }));
  fireEvent.click(screen.getByRole('button', { name: /Continue to payment|Pay for the next period/  }));
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledWith(expect.any(String), {
    action: 'add_now',
    target_quantity: 3,
    apply_now: false,
    future_choice: 'keep_paid',
    retire_configuration_ids: ['configuration-2'],
    retire_new_configuration_ordinals: [1]
  }));
});

test('fails closed when billing ownership cannot be mapped to current configurations', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', { access_grant_id: 'different-grant' }));
  renderApp('/account');
  expect(await screen.findByText(/Billing quantity and device data do not agree/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
});

test('past-due commercial account has no payment action and cannot POST', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('past_due'));
  renderApp('/account');
  expect(await screen.findByText('Your payment is being reconciled.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Pay for|Renew/ })).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('trial first-payment increase explains immediate availability and submits no retirements', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', {
    slot_quantity: 1,
    monthly_amount_kopeks: 29900
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([configurations[0]!]);
  vi.mocked(createBillingPayment).mockResolvedValue(billingPayment('trial-increase', 'pending', { confirmation_url: null }));
  renderApp('/account');

  await screen.findByRole('radio', { name: /^1 device ·/ });
  fireEvent.click(screen.getByRole('radio', { name: /^3 devices? ·/ }));
  expect(screen.getByText(/Extra devices become available immediately after successful payment/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Continue to payment|Pay for the next period/  }));
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledWith(expect.any(String), {
    action: 'renew',
    target_quantity: 3,
    apply_now: false,
    future_choice: null,
    retire_configuration_ids: [],
    retire_new_configuration_ordinals: []
  }));
});

test('paid preserved-trial-tail top-up explains immediate availability when add-now is unavailable', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', { commercial: commercialView(),
    slot_quantity: 1,
    monthly_amount_kopeks: 29900,
    pending_slot_quantity: 1,
    pending_period_start: '2026-10-01T00:00:00Z',
    pending_period_end: '2026-11-01T00:00:00Z',
    pending_monthly_amount_kopeks: 29900,
    can_renew: false,
    can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([configurations[0]!]);
  vi.mocked(loadBillingPayments).mockResolvedValue([billingPayment('future-paid', 'succeeded', {
    amount_kopeks: 29900, quantity_before: 1, quantity_after: 1,
    target_period_start: '2026-10-01T00:00:00Z', target_period_end: '2026-11-01T00:00:00Z'
  })]);
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: /Add 2 devices.*3 in total.*200/ }));
  expect(screen.getByText(/remaining trial time is free/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Pay additional.*200/ }));
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    action: 'top_up_next', target_quantity: 3
  })));
});

test('top-up-next uses the shared picker only for exact existing boundary retirements', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3,
    monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1,
    pending_period_start: '2026-02-01T00:00:00Z',
    pending_period_end: '2026-03-01T00:00:00Z',
    pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'],
    can_renew: false,
    can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(createBillingPayment).mockResolvedValue(billingPayment('top-up-q3', 'pending'));
  renderApp('/account');

  expect(await screen.findByRole('button', { name: /Add 1 device.*2 in total.*100/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Add 2 devices.*3 in total.*200/ })).toBeTruthy();
  expect(createBillingPayment).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Add 1 device.*2 in total.*100/ }));
  expect(screen.queryByText(/remaining trial time is free/i)).toBeNull();
  expect(screen.getByText('Select exactly 1. Selected: 0.')).toBeTruthy();
  expect((screen.getByRole('button', { name: /Pay additional.*100/ }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /Laptop/ }));
  expect((screen.getByRole('button', { name: /Pay additional.*100/ }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: /Add 2 devices.*3 in total.*200/ }));
  expect(screen.queryByText(/Select exactly/)).toBeNull();
  const submitQ3 = screen.getByRole('button', { name: /Pay additional.*200/ }) as HTMLButtonElement;
  expect(submitQ3.disabled).toBe(false);
  fireEvent.click(submitQ3);
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledWith(expect.any(String), {
    action: 'top_up_next', target_quantity: 3, apply_now: false, future_choice: null,
    retire_configuration_ids: [], retire_new_configuration_ordinals: []
  }));
});

test('pending max quantity offers no top-up-next action', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    pending_slot_quantity: 3,
    pending_period_start: '2026-02-01T00:00:00Z',
    pending_period_end: '2026-03-01T00:00:00Z',
    pending_monthly_amount_kopeks: 49900,
    can_renew: false,
    can_add_devices_now: false
  }));
  renderApp('/account');
  await screen.findByText('Next paid period');
  expect(screen.queryByRole('radio', { name: /Increase next month/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
});

test('reload retries the exact top-up-next target and retirement selection with the same key', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3,
    monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1,
    pending_period_start: '2026-02-01T00:00:00Z',
    pending_period_end: '2026-03-01T00:00:00Z',
    pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'],
    can_renew: false,
    can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(createBillingPayment)
    .mockRejectedValueOnce(new AccessApiError(503))
    .mockResolvedValueOnce(billingPayment('top-up-resumed', 'pending', { confirmation_url: null }));
  const firstRender = renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: /Add 1 device.*2 in total.*100/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Laptop/ }));
  fireEvent.click(screen.getByRole('button', { name: /Pay additional.*100/ }));
  await screen.findByRole('button', { name: 'Retry same payment' });
  const stored = JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!);
  expect(stored.request).toEqual({
    action: 'top_up_next',
    target_quantity: 2,
    apply_now: false,
    future_choice: null,
    retire_configuration_ids: ['configuration-2'],
    retire_new_configuration_ordinals: []
  });
  firstRender.unmount();

  renderApp('/account');
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledTimes(2));
  expect(vi.mocked(createBillingPayment).mock.calls[1]).toEqual([stored.idempotency_key, stored.request]);
});

test('stores the idempotency attempt before POST and retries an uncertain create with the same key', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial'));
  vi.mocked(createBillingPayment).mockRejectedValueOnce(new AccessApiError(503)).mockResolvedValueOnce(billingPayment('payment-1', 'pending', { confirmation_url: null }));
  renderApp('/account');
  const button = await screen.findByRole('button', { name: /Continue to payment|Pay for the next period/  });
  fireEvent.click(button);
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledTimes(1));
  const first = JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!);
  expect(first.user_id).toBe(account.user_id);
  expect(first.payment_id).toBeUndefined();
  expect(window.location.href).not.toContain(first.idempotency_key);
  expect(first.request).toEqual({
    action: 'renew',
    target_quantity: 2,
    apply_now: false,
    future_choice: null,
    retire_configuration_ids: [],
    retire_new_configuration_ordinals: []
  });
  const retry = await screen.findByRole('button', { name: 'Retry same payment' });
  const lockedQuantity = retry.closest('section')!.querySelector<HTMLInputElement>('input[name="next-device-quantity"]')!;
  expect(lockedQuantity.closest('fieldset')?.disabled).toBe(true);
  fireEvent.click(retry);
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledTimes(2));
  expect(vi.mocked(createBillingPayment).mock.calls[0]?.[0]).toBe(vi.mocked(createBillingPayment).mock.calls[1]?.[0]);
  expect(vi.mocked(createBillingPayment).mock.calls[0]?.[1]).toEqual(first.request);
  expect(vi.mocked(createBillingPayment).mock.calls[1]?.[1]).toEqual(first.request);
  await waitFor(() => expect(JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!).payment_id).toBe('payment-1'));
  expect(screen.getByRole('heading', { name: 'Unfinished payment' })).toBeTruthy();
  expect(screen.queryByText('Payment confirmed.')).toBeNull();
});

test.each([502, 409, 422])('HTTP %s create failure requires explicit abandonment before a new logical key', async (status) => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial'));
  vi.mocked(createBillingPayment).mockRejectedValueOnce(new AccessApiError(status)).mockResolvedValueOnce(billingPayment('payment-new', 'pending', { confirmation_url: null }));
  const firstRender = renderApp('/account');
  const paymentButton = await screen.findByRole('button', { name: /Continue to payment|Pay for the next period/  });
  fireEvent.click(paymentButton);
  await screen.findByText(/request failed and was not accepted/i);
  expect(screen.queryByText(/result is uncertain/i)).toBeNull();
  const failedAttempt = JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!);
  expect(failedAttempt.state).toBe('definite_failure');
  expect((paymentButton as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(paymentButton);
  expect(createBillingPayment).toHaveBeenCalledTimes(1);
  expect(JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!)).toEqual(failedAttempt);

  firstRender.unmount();
  renderApp('/account');
  await screen.findByText(/request failed and was not accepted/i);
  expect(createBillingPayment).toHaveBeenCalledTimes(1);
  expect(JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!)).toEqual(failedAttempt);

  fireEvent.click(screen.getByRole('button', { name: 'Abandon failed attempt' }));
  await screen.findByText(/failed attempt was reset/i);
  expect(sessionStorage.getItem(paymentAttemptStorageKey)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Continue to payment|Pay for the next period/  }));
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledTimes(2));
  const newKey = vi.mocked(createBillingPayment).mock.calls[1]?.[0];
  expect(newKey).not.toBe(failedAttempt.idempotency_key);
});

test('reload resumes a stored uncertain attempt with the exact same key', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial'));
  vi.mocked(createBillingPayment).mockRejectedValueOnce(new AccessApiError(503)).mockResolvedValueOnce(billingPayment('resumed-payment', 'pending', { confirmation_url: null }));
  const firstRender = renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: /Continue to payment|Pay for the next period/  }));
  await screen.findByRole('button', { name: 'Retry same payment' });
  const stored = JSON.parse(sessionStorage.getItem(paymentAttemptStorageKey)!);
  expect(stored.state).toBe('active');
  expect(stored.request).toEqual(vi.mocked(createBillingPayment).mock.calls[0]?.[1]);
  firstRender.unmount();

  renderApp('/account');
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledTimes(2));
  expect(vi.mocked(createBillingPayment).mock.calls[0]?.[0]).toBe(stored.idempotency_key);
  expect(vi.mocked(createBillingPayment).mock.calls[1]?.[0]).toBe(stored.idempotency_key);
  expect(vi.mocked(createBillingPayment).mock.calls[1]?.[1]).toEqual(stored.request);
});

test('recovers one pending history item through authoritative item GET and never assumes return success', async () => {
  const pending = billingPayment('recover-1', 'pending', { created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial'));
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue(pending);
  renderApp('/account');
  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledWith('recover-1'));
  expect(screen.queryByText('Payment confirmed.')).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('history loading and failure both prevent a new payment POST', async () => {
  let resolveHistory!: (payments: Array<BillingPaymentSummary>) => void;
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount());
  vi.mocked(loadBillingPayments).mockImplementation(() => new Promise((resolve) => { resolveHistory = resolve; }));
  const first = renderApp('/account');
  expect(await screen.findByText('Checking for unfinished payments…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
  await act(async () => resolveHistory([]));
  expect(await screen.findByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeTruthy();
  first.unmount();

  vi.mocked(loadBillingPayments).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');
  expect(await screen.findByText('Payment history is unavailable. A new payment cannot be created until it is checked.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('one pending payment resumes only from its authoritative item URL', async () => {
  const pending = billingPayment('resume-existing', 'pending', {
    amount_kopeks: 20000,
    calculation: { version: 1, action: 'top_up_next', target_quantity: 3 },
    confirmation_url: 'https://list.example/must-not-be-used'
  });
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount());
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue({ ...pending, confirmation_url: 'https://checkout.example/resume-existing' });
  renderApp('/account');
  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledWith('resume-existing'));
  expect(await screen.findByRole('heading', { name: 'Unfinished payment' })).toBeTruthy();
  expect(screen.getByText(/200.*keep 3 devices next period/i)).toBeTruthy();
  const resume = await screen.findByRole('link', { name: 'Continue payment' });
  expect((resume as HTMLAnchorElement).href).toBe('https://checkout.example/resume-existing');
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(paymentAttemptStorageKey) ?? '').not.toContain('checkout.example');
  const historyCalls = vi.mocked(loadBillingPayments).mock.calls.length;
  const itemCalls = vi.mocked(loadBillingPayment).mock.calls.length;
  fireEvent.click(screen.getByRole('button', { name: 'Check status' }));
  await waitFor(() => expect(loadBillingPayments).toHaveBeenCalledTimes(historyCalls + 1));
  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledTimes(itemCalls + 1));
});

test('pending without a checkout URL stays in processing and never creates a replacement', async () => {
  const now = new Date().toISOString();
  const pending = billingPayment('processing-existing', 'created', { created_at: now, updated_at: now });
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount());
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue(pending);
  renderApp('/account');
  expect(await screen.findByRole('heading', { name: 'Unfinished payment' })).toBeTruthy();
  expect(screen.getByText('The payment has not been completed yet.')).toBeTruthy();
  expect(screen.getByText(/provider will eventually close or cancel it/i)).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Continue payment' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('multiple pending payments block both resume and new payment creation', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3, monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1, pending_period_start: '2026-10-01T00:00:00Z',
    pending_period_end: '2026-11-01T00:00:00Z', pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'], can_renew: false, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValue([billingPayment('one', 'created'), billingPayment('two', 'pending')]);
  renderApp('/account');
  expect(await screen.findByRole('heading', { name: 'Unfinished payment' })).toBeTruthy();
  expect(screen.getByText('More than one unfinished payment exists. Refresh or check payment history; no success is assumed.')).toBeTruthy();
  expect(loadBillingPayment).not.toHaveBeenCalled();
  expect(createBillingPayment).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: /Continue to payment|Pay for the next period/  })).toBeNull();
  expect((screen.getByRole('button', { name: 'Change selection' }) as HTMLButtonElement).disabled).toBe(true);
});

test('safe unfinished q3 top-up keeps retirement reselection available', async () => {
  const pending = billingPayment('safe-q3', 'pending', {
    amount_kopeks: 20000, quantity_before: 1, quantity_after: 3,
    calculation: { version: 1, action: 'top_up_next', target_quantity: 3 },
    confirmation_url: 'https://list.example/not-authoritative'
  });
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3, monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1, pending_period_start: '2026-10-01T00:00:00Z',
    pending_period_end: '2026-11-01T00:00:00Z', pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'], can_renew: false, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue({ ...pending, confirmation_url: 'https://checkout.example/safe-q3' });
  renderApp('/account');

  const resume = await screen.findByRole('link', { name: 'Continue payment' });
  expect((resume as HTMLAnchorElement).href).toBe('https://checkout.example/safe-q3');
  expect(screen.getByText(/200.*keep 3 devices next period/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Pay additional|Continue to payment/ })).toBeNull();
  expect(screen.getByText(/You can still change which devices/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Change selection' }) as HTMLButtonElement).disabled).toBe(false);
});

test('conflicting unfinished q2 top-up disables retirement reselection', async () => {
  const pending = billingPayment('unsafe-q2', 'pending', {
    amount_kopeks: 10000, quantity_before: 1, quantity_after: 2,
    calculation: { version: 1, action: 'top_up_next', target_quantity: 2 }
  });
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3, monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1, pending_period_start: '2026-10-01T00:00:00Z',
    pending_period_end: '2026-11-01T00:00:00Z', pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'], can_renew: false, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValue([pending]);
  vi.mocked(loadBillingPayment).mockResolvedValue(pending);
  renderApp('/account');

  expect(await screen.findByRole('heading', { name: 'Unfinished payment' })).toBeTruthy();
  expect(screen.getByText(/selection cannot be changed while this payment is unfinished/i)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Change selection' }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole('button', { name: /Pay additional|Continue to payment/ })).toBeNull();
});

test('an open retirement editor becomes non-submittable when the pending payment becomes conflicting', async () => {
  const safe = billingPayment('changing-authority', 'pending', {
    amount_kopeks: 20000, quantity_before: 1, quantity_after: 3,
    calculation: { version: 1, action: 'top_up_next', target_quantity: 3 }
  });
  const conflicting = {
    ...safe,
    amount_kopeks: 10000,
    quantity_after: 2,
    calculation: { version: 1, action: 'top_up_next', target_quantity: 2 }
  };
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3, monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1, pending_period_start: '2026-10-01T00:00:00Z',
    pending_period_end: '2026-11-01T00:00:00Z', pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'], can_renew: false, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValueOnce([safe]).mockResolvedValue([conflicting]);
  vi.mocked(loadBillingPayment).mockResolvedValueOnce(safe).mockResolvedValue(conflicting);
  renderApp('/account');

  const changeSelection = await screen.findByRole('button', { name: 'Change selection' }) as HTMLButtonElement;
  await waitFor(() => expect(loadBillingPayment).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(changeSelection.disabled).toBe(false));
  fireEvent.click(changeSelection);
  const save = screen.getByRole('button', { name: 'Save scheduled devices' }) as HTMLButtonElement;
  expect(save.disabled).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Check status' }));
  await waitFor(() => expect(save.disabled).toBe(true));
  fireEvent.click(save);
  expect(updateBillingPendingRetirements).not.toHaveBeenCalled();
  expect(screen.getByText(/selection cannot be changed while this payment is unfinished/i)).toBeTruthy();
});

test('terminal canceled refresh removes unfinished state and restores ordinary actions', async () => {
  const pending = billingPayment('later-canceled', 'pending', {
    amount_kopeks: 20000, calculation: { version: 1, action: 'top_up_next', target_quantity: 3 }
  });
  const canceled = { ...pending, status: 'canceled' as const, updated_at: '2026-09-20T00:00:00Z' };
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    slot_quantity: 3, monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1, pending_period_start: '2026-10-01T00:00:00Z',
    pending_period_end: '2026-11-01T00:00:00Z', pending_monthly_amount_kopeks: 29900,
    retirement_configuration_ids: ['configuration-1', 'configuration-2'], can_renew: false, can_add_devices_now: false
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  vi.mocked(loadBillingPayments).mockResolvedValueOnce([pending]).mockResolvedValue([canceled]);
  vi.mocked(loadBillingPayment).mockResolvedValueOnce(pending).mockResolvedValue(canceled);
  renderApp('/account');

  await screen.findByRole('heading', { name: 'Unfinished payment' });
  const checkStatus = screen.getByRole('button', { name: 'Check status' }) as HTMLButtonElement;
  await waitFor(() => expect(checkStatus.disabled).toBe(false));
  fireEvent.click(checkStatus);
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Unfinished payment' })).toBeNull());
  expect(await screen.findByRole('button', { name: /Add 1 device.*2 in total.*100/ })).toBeTruthy();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('Refresh reports checking, unchanged, changed, and error states', async () => {
  const original = billingPayment('history-one', 'canceled');
  let resolveRefresh!: (payments: Array<BillingPaymentSummary>) => void;
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount());
  vi.mocked(loadBillingPayments).mockResolvedValueOnce([original]).mockImplementationOnce(() => new Promise((resolve) => { resolveRefresh = resolve; }));
  renderApp('/account');
  await screen.findByRole('button', { name: /Continue to payment|Pay for the next period/  });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByText('Checking…')).toBeTruthy();
  await act(async () => resolveRefresh([original]));
  expect(await screen.findByText('Checked just now.')).toBeTruthy();

  vi.mocked(loadBillingPayments).mockResolvedValueOnce([{ ...original, status: 'succeeded', updated_at: '2026-01-01T00:00:01Z' }]);
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByText('Payment status changed.')).toBeTruthy();

  vi.mocked(loadBillingPayments).mockRejectedValueOnce(new AccessApiError(503));
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByText('Unable to check payment status. Try again.')).toBeTruthy();
});

test('payment history localizes every supported status instead of rendering raw API values', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount());
  vi.mocked(loadBillingPayments).mockResolvedValue([
    billingPayment('created', 'created'), billingPayment('pending', 'pending'),
    billingPayment('succeeded', 'succeeded'), billingPayment('canceled', 'canceled')
  ]);
  renderApp('/account');
  await waitFor(() => expect(screen.getByText('Payment history').closest('details')?.textContent).toContain('Processing'));
  const history = screen.getByText('Payment history').closest('details')!;
  const text = history.textContent ?? '';
  for (const label of ['Created', 'Processing', 'Paid', 'Canceled']) expect(text).toContain(label);
  for (const raw of [' · created · ', ' · pending · ', ' · succeeded · ', ' · canceled · ']) expect(text).not.toContain(raw);
});

test('reconciles a stored payment id and clears the current-user attempt only after terminal backend truth', async () => {
  sessionStorage.setItem(paymentAttemptStorageKey, JSON.stringify({ version: 3, state: 'active', user_id: account.user_id, idempotency_key: 'stored-key', started_at: Date.now(), payment_id: 'stored-payment' }));
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial'));
  vi.mocked(loadBillingPayment).mockResolvedValue(billingPayment('stored-payment', 'succeeded', { provider_status: 'succeeded', updated_at: '2026-01-01T00:00:01Z', succeeded_at: '2026-01-01T00:00:01Z' }));
  renderApp('/account');
  expect(await screen.findByText('Payment confirmed.')).toBeTruthy();
  expect(sessionStorage.getItem(paymentAttemptStorageKey)).toBeNull();
});

test('401 from account data replace-navigates to login', async () => {
  vi.mocked(loadAccount).mockRejectedValue(new AccessApiError(401));
  vi.mocked(loadConfigurations).mockRejectedValue(new AccessApiError(401));
  renderApp('/account');

  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
});

test('routing catalog loading does not block Configuration cards and exposes no fabricated locations', async () => {
  vi.mocked(loadRoutingExits).mockImplementation(() => new Promise(() => {}));
  renderApp('/account');

  expect(await screen.findByText('Device #7')).toBeTruthy();
  expect(screen.getAllByText('Locations are temporarily unavailable.')).toHaveLength(2);
  expect(screen.queryByRole('combobox', { name: 'Forced location' })).toBeNull();
  expect(document.body.textContent).not.toMatch(/Exit 1|selector 1|cs1|egress1|vpn1/i);
});

test('routing catalog failure keeps cards visible and exposes no fabricated locations', async () => {
  vi.mocked(loadRoutingExits).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');

  expect(await screen.findByText('Device #7')).toBeTruthy();
  expect(await screen.findAllByText('Locations are temporarily unavailable.')).toHaveLength(2);
  expect(screen.queryByRole('combobox', { name: 'Forced location' })).toBeNull();
  expect(document.body.textContent).not.toMatch(/Exit 1|selector 1|cs1|egress1|vpn1/i);
});

test('malformed routing catalog exposes no fabricated locations', async () => {
  vi.mocked(loadRoutingExits).mockResolvedValue({
    generated_at: '2026-09-29T10:00:00Z',
    observed_at: '2026-09-29T10:00:00Z',
    exits: [
      { selector: 1, display_name: 'Location Alpha' },
      { selector: 1, display_name: 'Duplicated selector' },
      { selector: 3, display_name: 'Location Gamma' },
      { selector: 4, display_name: 'Location Delta' },
      { selector: 5, display_name: 'Location Epsilon' }
    ]
  });
  renderApp('/account');

  expect(await screen.findByText('Device #7')).toBeTruthy();
  expect(screen.getAllByText('Locations are temporarily unavailable.')).toHaveLength(2);
  expect(screen.queryByRole('combobox', { name: 'Forced location' })).toBeNull();
  expect(document.body.textContent).not.toMatch(/Exit 1|selector 1|cs1|egress1|vpn1/i);
});

test('valid catalog renders only backend location names and applies the selected selector', async () => {
  renderApp('/account');
  const routing = (await screen.findAllByRole('region', { name: 'Routing' }))[0]!;
  const select = await within(routing).findByRole('combobox', { name: 'Forced location' });
  const placeholder = select.querySelector('option[value=""]') as HTMLOptionElement;
  expect(placeholder.disabled).toBe(true);
  expect(placeholder.hidden).toBe(true);
  expect(Array.from((select as HTMLSelectElement).options).filter((option) => !option.disabled).map((option) => option.value)).toEqual(['1', '2', '3', '4', '5']);
  expect(within(routing).getByText('Automatic location selection')).toBeTruthy();
  expect(within(select).getByRole('option', { name: 'Location Alpha' })).toBeTruthy();
  expect(within(select).getByRole('option', { name: 'Location Epsilon' })).toBeTruthy();

  fireEvent.change(select, { target: { value: '3' } });
  fireEvent.click(within(routing).getByRole('button', { name: 'Choose location for 30 minutes' }));

  await waitFor(() => expect(updateConfigurationRouting).toHaveBeenCalledWith(
    'configuration-1',
    { mode: 'forced', selector: 3 }
  ));
});

test('invitations Help highlights the whole interactive section and excludes permanent Help', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { ...account.referrals, enabled: true, can_create: true, active_count: 1, remaining_count: 2 } });
  vi.mocked(loadReferrals).mockResolvedValue([referral('synthetic-section-invite')]);
  renderApp('/account');
  const section = await screen.findByRole('region', { name: 'Referrals' });
  expect(section.getAttribute('data-help-anchor')).toBe('invitations');
  expect(within(section).getByRole('heading', { name: 'Referrals' })).toBeTruthy();
  expect(within(section).getByText(/Active invitations: 1/)).toBeTruthy();
  expect(within(section).getByRole('button', { name: resources.en.createReferral })).toBeTruthy();
  await waitFor(() => expect(within(section).getAllByRole('listitem')).toHaveLength(1));
  expect(section.contains(screen.getByRole('button', { name: 'Help' }))).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Help' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Invitations' }));
  await screen.findByRole('dialog', { name: 'Invitations' });
  expect(section.className).toContain('highlight');
  fireEvent.click(within(section).getByRole('button', { name: resources.en.createReferral }));
  await waitFor(() => expect(createReferral).toHaveBeenCalledTimes(1));
});

test('an active forced Configuration can directly request a different catalog location', async () => {
  vi.mocked(loadConfigurations).mockResolvedValue([{
    ...configurations[0]!,
    forced_selector: 2,
    forced_until: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
    routing_mode: 'forced'
  }]);
  renderApp('/account');
  const routing = await screen.findByRole('region', { name: 'Routing' });
  expect(await within(routing).findByText(/Location Beta · .* min remaining/)).toBeTruthy();
  const select = within(routing).getByRole('combobox', { name: 'Forced location' });
  fireEvent.change(select, { target: { value: '5' } });
  fireEvent.click(within(routing).getByRole('button', { name: 'Choose location for 30 minutes' }));

  await waitFor(() => expect(updateConfigurationRouting).toHaveBeenCalledWith(
    'configuration-1',
    { mode: 'forced', selector: 5 }
  ));
});

test('unresolved forced selector against a valid catalog has no numeric or technical fallback', async () => {
  vi.mocked(loadConfigurations).mockResolvedValue([{
    ...configurations[0]!,
    forced_selector: 17,
    forced_until: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
    routing_mode: 'forced'
  }]);
  renderApp('/account');

  const routing = await screen.findByRole('region', { name: 'Routing' });
  expect(within(routing).getByText('Selected location unavailable.')).toBeTruthy();
  expect(routing.textContent).not.toContain('17');
  expect(await within(routing).findByRole('combobox', { name: 'Forced location' })).toBeTruthy();
  expect(routing.textContent).not.toMatch(/selector|cs17|egress17|vpn17/i);
});

test('Return to Automatic remains available while the routing catalog is unavailable', async () => {
  vi.mocked(loadConfigurations).mockResolvedValue([{
    ...configurations[0]!,
    forced_selector: 2,
    forced_until: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
    routing_mode: 'forced'
  }]);
  vi.mocked(loadRoutingExits).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');

  const routing = await screen.findByRole('region', { name: 'Routing' });
  expect(within(routing).getByText('Selected location unavailable.')).toBeTruthy();
  expect(within(routing).queryByRole('combobox')).toBeNull();

  fireEvent.click(within(routing).getByRole('button', { name: 'Return to automatic mode' }));
  await waitFor(() => expect(updateConfigurationRouting).toHaveBeenCalledWith(
    'configuration-1',
    { mode: 'automatic' }
  ));
});

test('a pending routing mutation is single-flight and preserves the last known state', async () => {
  let resolveMutation!: (value: ConfigurationSummary) => void;
  vi.mocked(updateConfigurationRouting).mockImplementation(() => new Promise((resolve) => { resolveMutation = resolve; }));
  renderApp('/account');
  const routing = (await screen.findAllByRole('region', { name: 'Routing' }))[0]!;
  const select = await within(routing).findByRole('combobox', { name: 'Forced location' });
  fireEvent.change(select, { target: { value: '4' } });
  const apply = within(routing).getByRole('button', { name: 'Choose location for 30 minutes' });
  await waitFor(() => expect((apply as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(apply);
  await waitFor(() => expect(updateConfigurationRouting).toHaveBeenCalledTimes(1));
  await waitFor(() => expect((apply as HTMLButtonElement).disabled).toBe(true));
  fireEvent.click(apply);

  expect(updateConfigurationRouting).toHaveBeenCalledTimes(1);
  expect(within(routing).getByText('Automatic location selection')).toBeTruthy();

  resolveMutation({
    ...configurations[0]!,
    routing_mode: 'forced',
    forced_selector: 4,
    forced_until: new Date(Date.now() + 30 * 60 * 1000).toISOString()
  });
  await waitFor(() => expect(updateConfigurationRouting).toHaveBeenCalledTimes(1));
});

test('routing mutation failure stays local and preserves both Configuration states', async () => {
  vi.mocked(updateConfigurationRouting).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');
  const routingCards = await screen.findAllByRole('region', { name: 'Routing' });
  const first = routingCards[0]!;
  const second = routingCards[1]!;
  fireEvent.change(await within(first).findByRole('combobox'), { target: { value: '2' } });
  fireEvent.click(within(first).getByRole('button', { name: 'Choose location for 30 minutes' }));

  expect((await within(first).findByRole('alert')).textContent).toBe('Unable to update routing.');
  expect(within(first).getByText('Automatic location selection')).toBeTruthy();
  expect(within(second).getByText('Automatic location selection')).toBeTruthy();
  expect(within(second).queryByRole('alert')).toBeNull();
});

test('forced countdown uses forced_until, updates by minute boundary, and refetches once at expiry', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const start = new Date('2026-09-29T10:00:00Z');
  vi.setSystemTime(start);
  const forced = {
    ...configurations[0]!,
    routing_mode: 'forced' as const,
    forced_selector: 2,
    forced_until: new Date(start.getTime() + 61000).toISOString()
  };
  vi.mocked(loadConfigurations).mockResolvedValue([forced]);
  renderApp('/account');
  const routing = await screen.findByRole('region', { name: 'Routing' });
  expect(await within(routing).findByText('Location Beta · 2 min remaining')).toBeTruthy();

  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(within(routing).getByText('Location Beta · 1 min remaining')).toBeTruthy();
  const callsBeforeExpiry = vi.mocked(loadConfigurations).mock.calls.length;

  await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
  expect(within(routing).getByText('Automatic location selection')).toBeTruthy();
  await waitFor(() => expect(loadConfigurations).toHaveBeenCalledTimes(callsBeforeExpiry + 1));
});

test('routing catalog 401 follows the existing session-expired path', async () => {
  vi.mocked(loadRoutingExits).mockRejectedValue(new AccessApiError(401));
  const { queryClient } = renderApp('/account');
  const removeQueries = vi.spyOn(queryClient, 'removeQueries');

  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  expect(removeQueries).toHaveBeenCalledWith({ queryKey: ['access'] });
});

test('renders each logical configuration once with both variants, backend ordinal, and one common quota', async () => {
  renderApp('/account');

  await screen.findByText('Devices: 2 / 3');
  expect(screen.getByText('Secret Studio')).toBeTruthy();
  expect(screen.getByText('Device #7')).toBeTruthy();
  expect(screen.getByText('Laptop')).toBeTruthy();
  expect(within(screen.getByRole('list', { name: 'Your devices' })).getAllByRole('listitem')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Download WireGuard configuration file' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Download AmneziaWG configuration file' })).toBeTruthy();
  expect(screen.getAllByText('Devices: 2 / 3')).toHaveLength(1);
  expect(screen.queryByRole('link', { name: /Download .* config/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /disable|revoke/i })).toBeNull();
  expect(screen.queryByRole('button', { name: /reissue/i })).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Add device' }));
  await waitFor(() => expect(vi.mocked(createConfiguration)).toHaveBeenCalledWith('grant-1'));
});

test('billing-managed commercial grant never exposes generic Add configuration', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial'));
  renderApp('/account');
  await screen.findByRole('heading', { name: 'Current trial period' });
  expect(screen.queryByRole('button', { name: 'Add device' })).toBeNull();
});

test('admin-managed pilot grant still exposes generic Add configuration when authorized', async () => {
  renderApp('/account');
  expect(await screen.findByRole('button', { name: 'Add device' })).toBeTruthy();
});

test('requests a temporary config download URL and navigates to it', async () => {
  vi.mocked(createProfileConfigDownload).mockResolvedValue('#config-download');
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: 'Download WireGuard configuration file' }));

  await waitFor(() => expect(createProfileConfigDownload).toHaveBeenCalledWith('wg-1'));
  await waitFor(() => expect(window.location.hash).toBe('#config-download'));
});

test('AmneziaWG uses the same temporary URL and browser navigation flow', async () => {
  vi.mocked(createProfileConfigDownload).mockResolvedValue('#awg-config-download');
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Download AmneziaWG configuration file' }));
  await waitFor(() => expect(createProfileConfigDownload).toHaveBeenCalledWith('awg-1'));
  await waitFor(() => expect(window.location.hash).toBe('#awg-config-download'));
});

test('suppresses download and QR actions for both unavailable or not-ready variants', async () => {
  renderApp('/account');
  await screen.findByText('Laptop');
  for (const protocol of ['WireGuard', 'AmneziaWG']) {
    const variant = screen.getByRole('region', { name: `${protocol} · Device #9` });
    expect(within(variant).queryByRole('button', { name: /Download .* config/ })).toBeNull();
    expect(within(variant).queryByRole('button', { name: /Show .* QR/ })).toBeNull();
  }
});

test('shows an error when the temporary config download cannot be created', async () => {
  vi.mocked(createProfileConfigDownload).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: 'Download WireGuard configuration file' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Unable to download the configuration.');
  expect(screen.getByTestId('location').textContent).toBe('/account');
});

test('config download 401 follows the existing session-expired path', async () => {
  vi.mocked(createProfileConfigDownload).mockRejectedValue(new AccessApiError(401));
  const { queryClient } = renderApp('/account');
  const removeQueries = vi.spyOn(queryClient, 'removeQueries');

  fireEvent.click(await screen.findByRole('button', { name: 'Download WireGuard configuration file' }));

  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  expect(removeQueries).toHaveBeenCalledWith({ queryKey: ['access'] });
});

test('opens the WireGuard QR in the page dialog and closes it without navigation', async () => {
  renderApp('/account');
  const showQr = await screen.findByRole('button', { name: 'Show WireGuard QR' });

  fireEvent.click(showQr);
  const dialog = screen.getByRole('dialog', { name: 'QR code for WireGuard · Device #7' });
  expect(screen.getByText('Loading QR code…')).toBeTruthy();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
    '/v2/account/profiles/wg-1/qr.svg',
    expect.objectContaining({ credentials: 'same-origin' })
  ));
  const image = await screen.findByRole('img', { name: 'QR code for WireGuard · Device #7' });
  expect(image.getAttribute('src')).toBe('blob:profile-qr');
  expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
  expect(createObjectUrlMock.mock.calls[0]![0].type).toBe('image/svg+xml');
  expect(screen.getByTestId('location').textContent).toBe('/account');
  fireEvent.click(dialog);
  expect(screen.getByRole('dialog')).toBeTruthy();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(showQr);
  expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:profile-qr');

  fireEvent.click(showQr);
  await screen.findByRole('img', { name: 'QR code for WireGuard · Device #7' });
  fireEvent.click(screen.getByRole('button', { name: 'Close QR code' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(showQr);

  fireEvent.click(showQr);
  await screen.findByRole('img', { name: 'QR code for WireGuard · Device #7' });
  fireEvent.click(screen.getByRole('dialog').parentElement!);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(showQr);
});

test('AmneziaWG QR uses its own profile ID and identifies its protocol', async () => {
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Show AmneziaWG QR' }));
  expect(await screen.findByRole('dialog', { name: 'QR code for AmneziaWG · Device #7' })).toBeTruthy();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
    '/v2/account/profiles/awg-1/qr.svg',
    expect.objectContaining({ credentials: 'same-origin' })
  ));
});

test('shows a localized QR error without rendering a broken image', async () => {
  fetchMock.mockResolvedValueOnce({ ok: false, status: 503, text: async () => '' } as Response);
  renderApp('/account');

  fireEvent.click(await screen.findByRole('button', { name: 'Show WireGuard QR' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Unable to load the QR code.');
  expect(screen.queryByRole('img', { name: 'QR code for WireGuard · Device #7' })).toBeNull();
  expect(createObjectUrlMock).not.toHaveBeenCalled();
  expect(screen.getByTestId('location').textContent).toBe('/account');
});

test('hides Add configuration when the common quota denies creation', async () => {
  vi.mocked(loadAccount).mockResolvedValue({
    ...account,
    grants: [{
      ...account.grants[0]!,
      can_create_configuration: false,
      configuration_count: 3,
      configuration_limit: 3,
      protocol_limits: [{ can_create: false, profile_count: 3, profile_limit: 3, protocol: 'wireguard' }]
    }]
  });
  renderApp('/account');

  await screen.findByText('Devices: 3 / 3');
  expect(screen.queryByRole('button', { name: 'Add device' })).toBeNull();
});

test('configuration creation 401 clears account state and replace-navigates to login', async () => {
  vi.mocked(createConfiguration).mockRejectedValue(new AccessApiError(401));
  const { queryClient } = renderApp('/account');
  const removeQueries = vi.spyOn(queryClient, 'removeQueries');

  await screen.findByText('Devices: 2 / 3');
  fireEvent.click(screen.getByRole('button', { name: 'Add device' }));

  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  expect(removeQueries).toHaveBeenCalledWith({ queryKey: ['access'] });
});

test('configuration creation 403 shows the session-validation message', async () => {
  vi.mocked(createConfiguration).mockRejectedValue(new AccessApiError(403));
  renderApp('/account');

  await screen.findByText('Devices: 2 / 3');
  fireEvent.click(screen.getByRole('button', { name: 'Add device' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Session validation failed. Sign in again.');
});

test.each(['pilot', 'commercial'] as const)('%s logout 401 clears account state and replace-navigates to login', async (surface) => {
  if (surface === 'commercial') vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid'));
  vi.mocked(logout).mockRejectedValue(new AccessApiError(401));
  const { queryClient } = renderApp('/account');
  const removeQueries = vi.spyOn(queryClient, 'removeQueries');

  await screen.findByRole('button', { name: 'Logout' });
  fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

  await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/'));
  expect(removeQueries).toHaveBeenCalledWith({ queryKey: ['access'] });
});

test('non-401 logout failure keeps the account page and shows its error', async () => {
  vi.mocked(logout).mockRejectedValue(new AccessApiError(500));
  renderApp('/account');

  await screen.findByText('Devices: 2 / 3');
  fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

  expect((await screen.findByRole('alert')).textContent).toBe('Unable to sign out.');
  expect(screen.getByTestId('location').textContent).toBe('/account');
});

test('loads, saves, changes, and clears the optional display name, including an empty value', async () => {
  renderApp('/account');
  const input = await screen.findByLabelText('Name');
  expect((input as HTMLInputElement).value).toBe('Mitya');

  fireEvent.change(input, { target: { value: '  Studio user  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(updateDisplayName).toHaveBeenCalledWith('Studio user'));
  expect((input as HTMLInputElement).value).toBe('Studio user');

  fireEvent.click(screen.getAllByRole('button', { name: 'Clear' })[0]!);
  await waitFor(() => expect(updateDisplayName).toHaveBeenLastCalledWith(null));
  expect((input as HTMLInputElement).value).toBe('');

  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(updateDisplayName).toHaveBeenLastCalledWith(null));
});

test('Claude preference toggles both ways and loads the persisted account value on a fresh visit', async () => {
  let enabled = false;
  vi.mocked(loadAccount).mockImplementation(async () => ({ ...account, prefer_claude: enabled }));
  vi.mocked(updateClaudePreference).mockImplementation(async (next) => {
    enabled = next;
    return { ...account, prefer_claude: enabled };
  });
  const first = renderApp('/account');
  const label = 'Prefer Claude-compatible tunnels';
  const toggle = await screen.findByRole('checkbox', { name: label });
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  await waitFor(() => expect(toggle).toBeChecked());
  first.unmount();
  renderApp('/account');
  const persisted = await screen.findByRole('checkbox', { name: label });
  expect(persisted).toBeChecked();
  fireEvent.click(persisted);
  await waitFor(() => expect(persisted).not.toBeChecked());
  expect(updateClaudePreference).toHaveBeenNthCalledWith(1, true);
  expect(updateClaudePreference).toHaveBeenNthCalledWith(2, false);
});

test('adds, edits, and clears only the selected configuration label by slot ID', async () => {
  renderApp('/account');
  await screen.findByText('Device #7');
  fireEvent.click(screen.getByRole('button', { name: 'Name device' }));
  const input = screen.getByLabelText('Device name: Device #7');
  fireEvent.change(input, { target: { value: 'My phone' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[1]!);
  await waitFor(() => expect(updateConfigurationLabel).toHaveBeenCalledWith('configuration-1', 'My phone'));
  expect(screen.getByText('My phone')).not.toBeNull();
  expect(screen.getByText('Laptop')).not.toBeNull();

  fireEvent.click(screen.getAllByRole('button', { name: 'Edit name' })[0]!);
  expect(screen.getByLabelText('Device name: My phone')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Clear' })[1]!);
  await waitFor(() => expect(updateConfigurationLabel).toHaveBeenLastCalledWith('configuration-1', null));
  expect(screen.getByText('Device #7')).not.toBeNull();
  expect(screen.getByText('Laptop')).not.toBeNull();
});

test('refetches account and configurations through TanStack Query when focus returns', async () => {
  renderApp('/account');
  await screen.findByText('Devices: 2 / 3');
  expect(loadAccount).toHaveBeenCalledTimes(1);
  expect(loadConfigurations).toHaveBeenCalledTimes(1);

  focusManager.setFocused(false);
  focusManager.setFocused(true);
  await waitFor(() => expect(loadAccount).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(loadConfigurations).toHaveBeenCalledTimes(2));
  focusManager.setFocused(undefined);
});


test.each([
  'enabled trial', 'disabled policy', 'exhausted capacity', 'unlimited capacity',
  'inactive grant', 'other selected grant', 'inconsistent quantity', 'invalid trial interval', 'paid current period', 'paid trial tail', 'unknown history'
] as const)('P33A billing keeps a concise truthful current-state topic: %s', async (kind) => {
  let current = commercialAccount(kind === 'paid current period' || kind === 'paid trial tail' ? 'active_paid' : 'trial');
  current = { ...current, referrals: { enabled: kind !== 'disabled policy', can_create: false, active_count: 0, limit: 3, remaining_count: 3 } };
  if (kind === 'exhausted capacity') current.referrals = { ...current.referrals, active_count: 3, remaining_count: 0 };
  if (kind === 'unlimited capacity') current.referrals = { ...current.referrals, limit: 0, remaining_count: null };
  if (kind === 'inactive grant') current.grants = current.grants.map((grant) => ({ ...grant, status: 'revoked' }));
  if (kind === 'other selected grant') current.grants = [...current.grants, { ...current.grants[0]!, id: 'synthetic-other', configuration_limit_management: 'admin' }];
  if (kind === 'inconsistent quantity') current.billing = { ...current.billing!, slot_quantity: 3 };
  if (kind === 'invalid trial interval') current.billing = { ...current.billing!, commercial: commercialView('trial', { service_through: null }) };
  if (kind === 'paid trial tail') current.billing = { ...current.billing!, commercial: commercialView() };
  vi.mocked(loadAccount).mockResolvedValue(current);
  if (kind === 'paid current period') vi.mocked(loadBillingPayments).mockResolvedValue([currentPaidPayment()]);
  if (kind === 'paid trial tail') vi.mocked(loadBillingPayments).mockResolvedValue([billingPayment('synthetic-future', 'succeeded', {
    target_period_start: new Date(Date.now() + 86400000).toISOString(), target_period_end: new Date(Date.now() + 32 * 86400000).toISOString()
  })]);
  if (kind === 'unknown history') vi.mocked(loadBillingPayments).mockRejectedValue(new AccessApiError(503));
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Help' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Access and payment' }));
  fireEvent.click(screen.getByRole('button', { name: 'RU' }));
  const dialog = await screen.findByRole('dialog', { name: 'Доступ и оплата' });
  const phrase = resources.ru.helpTrialInvitationBenefits;
  expect(within(dialog).queryByText(phrase)).toBeNull();
  expect(within(dialog).getAllByText(/пробный доступ|Доступ гарантирован|Актуальное состояние доступа/)).toHaveLength(1);
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('P33 resolved Help survives background account, configuration, referral and billing-history refetches', async () => {
  const current = { ...commercialAccount('trial'), referrals: { ...account.referrals, enabled: true, can_create: true } };
  vi.mocked(loadAccount).mockResolvedValue(current);
  const { queryClient } = renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Help' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Access and payment' }));
  const card = await screen.findByRole('dialog', { name: 'Access and payment' });
  expect(await within(card).findByText(resources.en.helpMoreDevices)).toBeTruthy();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  vi.mocked(loadAccount).mockImplementationOnce(async () => { await gate; return current; });
  vi.mocked(loadConfigurations).mockImplementationOnce(async () => { await gate; return configurations; });
  vi.mocked(loadReferrals).mockImplementationOnce(async () => { await gate; return []; });
  vi.mocked(loadBillingPayments).mockImplementationOnce(async () => { await gate; return []; });
  const keys = [accountKey, configurationsKey, referralsKey, billingPaymentsKey];
  try {
    act(() => { for (const queryKey of keys) void queryClient.refetchQueries({ queryKey, exact: true }); });
    await waitFor(() => { for (const key of keys) expect(queryClient.getQueryState(key)?.fetchStatus).toBe('fetching'); });
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByRole('dialog', { name: 'Access and payment' })).toBe(card);
    expect(within(card).getByText(resources.en.helpMoreDevices)).toBeTruthy();
    expect(screen.queryByText(resources.en.helpPaused)).toBeNull();
    expect(within(card).getByRole('button', { name: 'Next' }).hasAttribute('disabled')).toBe(false);
  } finally { await act(async () => { release(); await gate; }); }
});

test('P33 unresolved referral data and a pending referral mutation still suspend Help', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { ...account.referrals, enabled: true, can_create: true } });
  let releaseQuery!: (value: ReferralInviteSummary[]) => void;
  vi.mocked(loadReferrals).mockReturnValueOnce(new Promise((resolve) => { releaseQuery = resolve; }));
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Help' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Routing' }));
  expect(await screen.findByText(resources.en.helpPaused)).toBeTruthy();
  expect(screen.queryByRole('dialog', { name: 'Routing' })).toBeNull();
  await act(async () => { releaseQuery([]); });
  await screen.findByRole('dialog', { name: 'Routing' });
  let releaseMutation!: (value: Awaited<ReturnType<typeof createReferral>>) => void;
  vi.mocked(createReferral).mockReturnValueOnce(new Promise((resolve) => { releaseMutation = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: resources.en.createReferral }));
  expect(await screen.findByText(resources.en.helpPaused)).toBeTruthy();
  expect(screen.queryByRole('dialog', { name: 'Routing' })).toBeNull();
  await act(async () => { releaseMutation({ invite: referral('synthetic-help-invite'), invite_token: 'synthetic-help-token' }); });
  await screen.findByRole('dialog', { name: 'Routing' });
});

test('Commercial Help preserves the first five Russian topics, places support sixth and return last with existing highlight and completion', async () => {
  const end = new Date(Date.now() + 86400000).toISOString();
  const current = commercialAccount('active_paid', { commercial: commercialView(),  slot_quantity: 1, monthly_amount_kopeks: 29900,
    pending_slot_quantity: 1, pending_period_start: end, pending_period_end: new Date(Date.now() + 31 * 86400000).toISOString(), pending_monthly_amount_kopeks: 29900 });
  current.referrals = { ...account.referrals, enabled: true, can_create: true };
  vi.mocked(loadAccount).mockResolvedValue(current);
  vi.mocked(loadConfigurations).mockResolvedValue([configurations[0]!]);
  vi.mocked(loadBillingPayments).mockResolvedValue([billingPayment('synthetic-next-paid', 'succeeded', { target_period_start: end, target_period_end: current.billing!.pending_period_end })]);
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'RU' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Показать кабинет' }, { timeout: 3000 }));
  const titles = ['Как к вам обращаться?', 'Доступ и оплата', 'Ваше устройство', 'Маршрутизация', 'Приглашения', 'Написать в поддержку', 'Как вернуться в личный кабинет'];
  for (const [index, title] of titles.entries()) {
    const dialog = await screen.findByRole('dialog', { name: title });
    expect(within(dialog).getByText(`Шаг ${index + 1} из 7`)).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'К темам' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Пропустить' })).toBeNull();
    const body = dialog.querySelector('#account-help-card-body')!.textContent;
    if (index === 0) expect(body).toBe(resources.ru.helpBody_userName);
    if (index === 1) {
      expect(body).toBe(`Сейчас у вас пробный доступ до ${new Date(current.billing!.commercial!.service_through!).toLocaleDateString('ru-RU')} для 1 устройства.Следующий оплаченный период — 1 устройство.Если хотите использовать больше устройств, их можно добавить ниже.`);
      const target = document.querySelector('[data-help-anchor="billing"]')! as HTMLElement;
      expect(within(target).getByText('Текущий пробный период')).toBeTruthy();
      expect(within(target).getByText('Следующий оплаченный период')).toBeTruthy();
      expect(within(target).getByRole('group', { name: 'Выберите действие' })).toBeTruthy();
      expect(within(target).getByRole('spinbutton', { name: /^Выберите количество устройств/ })).toBeTruthy();
      expect(within(target).queryByText('История платежей')).toBeNull();
    }
    if (index === 2) expect(body).toBe(resources.ru.helpBody_configurationName);
    if (index === 3) expect(body).toBe(resources.ru.helpBody_routing);
    if (index === 4) expect(body).toBe(resources.ru.helpBody_invitations);
    if (index === 6) {
      expect(body).toBe(resources.ru.helpBody_returnToAccount);
      expect(document.querySelector('[data-help-anchor="account"]')?.className).not.toContain('highlight');
      expect(within(dialog).getByRole('button', { name: 'Скопировать адрес' })).toBeTruthy();
    }
    if (index === 5) {
      expect(body).toBe('Здесь вы можете отправить разработчику свои пожелания по работе системы или сообщить о неполадке.');
      const target = screen.getByRole('region', { name: 'Написать в поддержку' });
      expect(target.getAttribute('data-help-anchor')).toBe('support');
      expect(target.className).toContain('highlight'); expect(document.querySelector('[data-help-backdrop]')).toBeTruthy();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Назад' }));
      const previous = await screen.findByRole('dialog', { name: titles[4] });
      expect(target.className).not.toContain('highlight');
      fireEvent.click(within(previous).getByRole('button', { name: 'Далее' }));
      await screen.findByRole('dialog', { name: title });
    }
    fireEvent.click(screen.getByRole('button', { name: index === 6 ? 'Готово' : 'Далее' }));
  }
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Помощь' }));
  const overview = await screen.findByRole('dialog', { name: 'Помощь' });
  expect(within(overview).getAllByRole('listitem').map((item) => item.textContent)).toEqual(titles);
  expect(screen.getByText('История платежей').hasAttribute('data-help-anchor')).toBe(false);
  fireEvent.click(within(overview).getByRole('button', { name: 'Написать в поддержку' }));
  await screen.findByRole('dialog', { name: 'Написать в поддержку' });
  fireEvent.click(screen.getByRole('button', { name: 'EN' }));
  const supportHelp = await screen.findByRole('dialog', { name: 'Ask for support' });
  expect(supportHelp.querySelector('#account-help-card-body')!.textContent).toBe('Here you can send the developer your suggestions about how the system works or report a problem.');
  expect(screen.getByRole('region', { name: 'Ask for support' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
  expect(within(supportHelp).getByRole('button', { name: 'Next' })).toBeTruthy();
}, 15000);

test.each(['pilot', 'commercial'] as const)('%s ordinary account puts history below invitation controls and support immediately after', async (surface) => {
  const current = surface === 'commercial' ? commercialAccount() : { ...account };
  current.referrals = { ...account.referrals, enabled: true, can_create: true };
  vi.mocked(loadAccount).mockResolvedValue(current);
  renderApp('/account');
  const support = await screen.findByRole('region', { name: 'Ask for support' });
  const invitations = document.querySelector('[data-help-anchor="invitations"]')!;
  const history = screen.getByRole('region', { name: 'My invitations' });
  expect(invitations.nextElementSibling).toBe(history);
  expect(history.nextElementSibling).toBe(support);
  expect(screen.getByText('500 characters left')).toBeTruthy();
});

test('P33A three devices expose one application disclosure after the complete customer device list', async () => {
  const third = { ...configurationThree, label: 'Family phone', variants: configurations[0]!.variants.map((variant) => ({ ...variant, profile_id: 'synthetic-third-' + variant.protocol })) };
  vi.mocked(loadConfigurations).mockResolvedValue([{ ...configurations[0]!, variants: [...configurations[0]!.variants].reverse() }, configurations[1]!, third]);
  renderApp('/account');
  const list = await screen.findByRole('list', { name: 'Your devices' });
  const devices = within(list).getAllByRole('listitem');
  expect(devices).toHaveLength(3);
  expect(within(devices[0]!).getByRole('heading', { name: 'Device #7' })).toBeTruthy();
  expect(within(devices[0]!).getByRole('button', { name: 'Name device' })).toBeTruthy();
  expect(within(devices[1]!).getByRole('heading', { name: 'Laptop' })).toBeTruthy();
  expect(within(devices[1]!).getByRole('button', { name: 'Edit name' })).toBeTruthy();
  for (const device of devices) {
    const core = device.querySelector('[data-help-anchor="configuration-name"]')! as HTMLElement;
    const routing = device.querySelector('[data-help-anchor="configuration-routing"]')!;
    expect(core).toBeTruthy();
    expect(routing).toBeTruthy();
    expect(core.contains(routing)).toBe(false);
    expect(within(core).getByRole('heading', { name: 'WireGuard' })).toBeTruthy();
    expect(within(core).getByRole('heading', { name: 'AmneziaWG' })).toBeTruthy();
    const headings = within(device).getAllByRole('heading').map((item) => item.textContent);
    expect(headings.slice(1)).toEqual(['WireGuard', 'AmneziaWG', 'Routing']);
    expect(device.textContent).not.toMatch(/Tunnel IP|Profile ID|Status: Active/);
    if (device !== devices[1]) expect(device.textContent).toContain('Download configuration file');
    else expect(device.textContent).toContain('Status: provisioning');
  }
  const disclosure = screen.getByText('Download an application to connect');
  expect(screen.getAllByText('Download an application to connect')).toHaveLength(1);
  expect(list.compareDocumentPosition(disclosure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test.each([1, 2, 3])('P33A next-period device choice %i preserves the authoritative price and renewal payload', async (quantity) => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', { slot_quantity: 1, monthly_amount_kopeks: 29900 }));
  vi.mocked(loadConfigurations).mockResolvedValue([configurations[0]!]);
  vi.mocked(createBillingPayment).mockResolvedValue(billingPayment('synthetic-device-choice', 'pending', { confirmation_url: null }));
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'RU' }));
  const choices = await screen.findByRole('group', { name: 'Выберите количество устройств на следующий период:' });
  const labels = within(choices).getAllByRole('radio').map((input) => input.parentElement!.textContent);
  expect(labels[0]).toMatch(/1 устройство.*299/);
  expect(labels[1]).toMatch(/2 устройства.*399/);
  expect(labels[2]).toMatch(/3 устройства.*499/);
  fireEvent.click(within(choices).getByRole('radio', { name: new RegExp(`^${quantity} устройств`) }));
  fireEvent.click(screen.getByRole('button', { name: /^Оплатить следующий период/ }));
  await waitFor(() => expect(createBillingPayment).toHaveBeenCalledWith(expect.any(String), {
    action: 'renew', target_quantity: quantity, apply_now: false, future_choice: null,
    retire_configuration_ids: [], retire_new_configuration_ordinals: []
  }));
});

test('P33A paid next-period top-up shows device delta, resulting total and unchanged amounts in Russian', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', { slot_quantity: 3, monthly_amount_kopeks: 49900,
    pending_slot_quantity: 1, pending_period_start: new Date(Date.now() + 86400000).toISOString(), pending_period_end: new Date(Date.now() + 31 * 86400000).toISOString(),
    pending_monthly_amount_kopeks: 29900, retirement_configuration_ids: ['configuration-2', 'configuration-3'], can_renew: false }));
  vi.mocked(loadConfigurations).mockResolvedValue([...configurations, configurationThree]);
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'RU' }));
  expect(await screen.findByText('Хотите использовать больше устройств в следующем периоде?')).toBeTruthy();
  expect(screen.getByRole('button', { name: /Добавить 1 устройство — всего 2 · доплатить 100/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Добавить 2 устройства — всего 3 · доплатить 200/ })).toBeTruthy();
  expect(screen.queryByText(/сохранить.*конфигурац/i)).toBeNull();
});

test.each(['unavailable action', 'pending payment'] as const)('P33A Billing Help does not promise unavailable device controls: %s', async (kind) => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', { can_renew: kind !== 'unavailable action' }));
  if (kind === 'pending payment') vi.mocked(loadBillingPayments).mockResolvedValue([billingPayment('synthetic-unfinished', 'pending', {
    created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  })]);
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Help' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Access and payment' }));
  const card = await screen.findByRole('dialog', { name: 'Access and payment' });
  expect(card.textContent).not.toContain(resources.en.helpMoreDevices);
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('P33 Review has no Help UI or Help persistence activity', async () => {
  vi.mocked(loadAccount).mockResolvedValue(reviewAccount);
  vi.mocked(loadConfigurations).mockResolvedValue([reviewConfiguration()]);
  renderApp('/account');
  await screen.findByRole('button', { name: 'Download WireGuard configuration' });
  expect(screen.queryByRole('button', { name: 'Help' })).toBeNull();
  expect(localStorage.getItem(helpStorageKey(reviewAccount.user_id))).toBeNull();
});

test('renders earned coverage and the permitted bonus history fields as text', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    commercial: commercialView('earned', { available_months: 2, earned_months_total: 3, consumed_months_total: 1, program_active: true }),
    bonus_history: [
      { invitee_display_name: '<img src=x>', earned_at: '2026-11-02T00:00:00Z', consumed_at: null },
      { invitee_display_name: '   ', earned_at: '2026-11-03T00:00:00Z', consumed_at: '2026-12-01T00:00:00Z' }
    ]
  }));
  renderApp('/account');
  expect(await screen.findByText('Bonus access')).toBeTruthy();
  expect(screen.getByText('Available bonus months: 2')).toBeTruthy();
  fireEvent.click(screen.getByText('Bonus details'));
  expect(screen.getByText('<img src=x>').querySelector('img')).toBeNull();
  expect(screen.getByText('Unnamed user').parentElement?.textContent).toContain('Used');
});

test('expired banked credits remain visible and settlement suppresses new checkout', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('expired', {
    commercial: commercialView(null, { coverage_state: 'inactive', available_months: 2, paid_reactivation_required: true })
  }));
  vi.mocked(loadConfigurations).mockResolvedValue([]);
  const app = renderApp('/account');
  expect(await screen.findByText('Access expired')).toBeTruthy();
  expect(screen.getByText('Available bonus months: 2')).toBeTruthy();
  expect(screen.getByText(/Pay for one full month/)).toBeTruthy();
  app.unmount();
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    commercial: commercialView(null, { coverage_state: 'settlement_blocked', settlement_blocked: true, service_through: null })
  }));
  vi.mocked(loadConfigurations).mockResolvedValue(configurations);
  renderApp('/account');
  expect(await screen.findByText('Your payment is being reconciled.')).toBeTruthy();
  expect(screen.queryByText('Access expired')).toBeNull();
  expect(screen.queryByRole('button', { name: /pay for the next period/i })).toBeNull();
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test.each([false, true])('invitation Help shows the award sentence only for program_active=%s', async program_active => {
  const current = commercialAccount('trial', { commercial: commercialView('trial', { program_active }) });
  current.referrals = { ...account.referrals, enabled: true, can_create: true };
  vi.mocked(loadAccount).mockResolvedValue(current);
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Help' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Invitations' }));
  const dialog = await screen.findByRole('dialog', { name: 'Invitations' });
  expect(dialog.textContent?.includes(resources.en.helpReferralBonus)).toBe(program_active);
  fireEvent.click(screen.getByRole('button', { name: 'RU' }));
  expect((await screen.findByRole('dialog', { name: 'Приглашения' })).textContent?.includes(resources.ru.helpReferralBonus)).toBe(program_active);
});

test('free earned add retries after reload with the exact key and payload', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    can_renew: false, can_add_devices_now: false,
    commercial: commercialView('earned', { can_add_earned_devices_now: true })
  }));
  vi.mocked(addEarnedQuantity).mockReset().mockRejectedValueOnce(new TypeError('network failure')).mockResolvedValueOnce({
    status: 'provisioning', slot_quantity: 3, effective_at: '2026-12-01T00:00:00Z', configuration_ids: ['configuration-3']
  });
  const app = renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Add devices for the bonus period' }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm free addition' }));
  await screen.findByText(/addition result is uncertain/i);
  app.unmount();
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Retry the same device addition' }));
  expect(await screen.findByText(/Device addition accepted/)).toBeTruthy();
  expect(addEarnedQuantity).toHaveBeenCalledTimes(2);
  expect(vi.mocked(addEarnedQuantity).mock.calls[1]).toEqual(vi.mocked(addEarnedQuantity).mock.calls[0]);
  expect(vi.mocked(addEarnedQuantity).mock.calls[0]?.[1]).toEqual({ target_quantity: 3 });
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('an uncertain earned retirement refreshes without automatically replaying the PUT', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    can_renew: false, can_add_devices_now: false,
    commercial: commercialView('earned', { can_edit_earned_retirements: true })
  }));
  vi.mocked(updateEarnedRetirements).mockReset().mockRejectedValueOnce(new AccessApiError(409));
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Schedule a reduction' }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Laptop/ }));
  fireEvent.click(screen.getByRole('button', { name: resources.en.billingSaveRetirements }));
  expect(await screen.findByText(/device selection changed/i)).toBeTruthy();
  await waitFor(() => expect(loadAccount).toHaveBeenCalledTimes(2));
  expect(updateEarnedRetirements).toHaveBeenCalledTimes(1);
  expect(updateEarnedRetirements).toHaveBeenCalledWith({ target_quantity: 1, configuration_ids: [expect.any(String)] });
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('earned add preserves the purchased successor with one old and one newly added position', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('active_paid', {
    can_renew: false, can_add_devices_now: false,
    commercial: commercialView('earned', { can_add_earned_devices_now: true }),
    pending_slot_quantity: 1, pending_period_start: '2027-01-01T00:00:00Z', pending_period_end: '2027-02-01T00:00:00Z',
    pending_monthly_amount_kopeks: 29900, retirement_configuration_ids: ['configuration-1']
  }));
  vi.mocked(addEarnedQuantity).mockReset().mockResolvedValue({
    status: 'accepted', slot_quantity: 3, effective_at: '2026-12-01T00:00:00Z', configuration_ids: ['configuration-3']
  });
  renderApp('/account');
  fireEvent.click(await screen.findByRole('button', { name: 'Add devices for the bonus period' }));
  const submit = screen.getByRole('button', { name: 'Confirm free addition' });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Keep the purchased next period/ }));
  const picker = screen.getByRole('group', { name: resources.en.billingRetirementLegend });
  fireEvent.click(within(picker).getByRole('checkbox', { name: /Laptop/ }));
  expect(submit).toBeDisabled();
  const newPosition = within(picker).getAllByRole('checkbox')[2]!;
  fireEvent.click(newPosition);
  expect(submit).toBeEnabled();
  fireEvent.click(submit);
  await screen.findByText(/Device addition accepted/);
  expect(addEarnedQuantity).toHaveBeenCalledWith(expect.any(String), {
    target_quantity: 3, future_choice: 'keep_paid', retire_configuration_ids: ['configuration-2'], retire_new_configuration_ordinals: [1]
  });
  expect(createBillingPayment).not.toHaveBeenCalled();
});

test('earned retirement can be reselected and canceled without changing active devices', async () => {
  const state = commercialAccount('active_paid', {
    can_renew: false, can_add_devices_now: false,
    commercial: commercialView('earned', { can_edit_earned_retirements: true, earned_retirement_target_quantity: 1,
      earned_retirement_effective_at: '2027-01-01T00:00:00Z', earned_retirement_configuration_ids: ['configuration-1'] })
  });
  vi.mocked(loadAccount).mockResolvedValue(state);
  vi.mocked(updateEarnedRetirements).mockReset()
    .mockResolvedValueOnce({ target_quantity: 1, configuration_ids: ['configuration-2'], effective_at: '2027-01-01T00:00:00Z' })
    .mockResolvedValueOnce({ target_quantity: 2, configuration_ids: [], effective_at: null });
  renderApp('/account');
  expect(await screen.findByText('Scheduled quantity: 1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: resources.en.billingEditRetirements }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Device #7' }));
  fireEvent.click(screen.getByRole('checkbox', { name: /Laptop/ }));
  fireEvent.click(screen.getByRole('button', { name: resources.en.billingSaveRetirements }));
  expect(await screen.findByText(/Reduction scheduled for/)).toBeTruthy();
  expect(updateEarnedRetirements).toHaveBeenNthCalledWith(1, { target_quantity: 1, configuration_ids: ['configuration-2'] });
  const cancel = await screen.findByRole('button', { name: 'Cancel scheduled reduction' });
  await waitFor(() => expect(cancel).toBeEnabled());
  fireEvent.click(cancel);
  expect(await screen.findByText('Scheduled reduction canceled.')).toBeTruthy();
  expect(updateEarnedRetirements).toHaveBeenNthCalledWith(2, { target_quantity: 2, configuration_ids: [] });
  expect(within(screen.getByRole('list', { name: 'Your devices' })).getAllByRole('listitem')).toHaveLength(2);
});

const historyInvite = (
  id: string,
  state: ReferralInviteSummary['state'] = 'used',
  outcome: Partial<ReferralInviteHistoryItem['outcome']> = {}
): ReferralInviteHistoryItem => ({
  ...referral(id, state),
  outcome: { registration: 'registered', first_full_payment: 'paid', bonus: 'not_earned', ...outcome }
});

const namedHistory = (name: string, next_offset: number | null = null): ReferralInviteHistoryPage => ({
  items: [historyInvite('synthetic-invite-id', 'used', { invitee_display_name: name })],
  next_offset
});

async function expandHistory() {
  const toggle = await screen.findByRole('button', { name: 'My invitations' });
  fireEvent.click(toggle);
  return within(screen.getByRole('region', { name: 'My invitations' }));
}

test('commercial history shows independent results and only verified names; balance is not the award', async () => {
  vi.mocked(loadAccount).mockResolvedValue(commercialAccount('trial', { commercial: commercialView() }));
  vi.mocked(loadReferralHistory).mockResolvedValue({
    items: [
      historyInvite('hidden-expired-id', 'expired', { invitee_display_name: 'Synthetic Ada', registered_at: '2026-01-03T00:00:00Z' }),
      historyInvite('hidden-revoked-id', 'revoked', { bonus: 'earned', invitee_display_name: null, registered_at: null }),
      historyInvite('hidden-used-id', 'used', { first_full_payment: 'unknown', bonus: 'unknown', invitee_display_name: '   ' }),
      { ...historyInvite('hidden-active-id', 'active', { registration: 'not_registered', first_full_payment: 'not_observed', bonus: 'not_earned', invitee_display_name: 'Unverified name' }), expires_at: null },
      historyInvite('hidden-awaiting-id', 'awaiting_confirmation', { registration: 'unknown', first_full_payment: 'not_applicable', bonus: 'not_applicable', invitee_display_name: 'Unverified two' })
    ],
    next_offset: null
  });
  renderApp('/account', { strict: true });
  const toggle = await screen.findByRole('button', { name: 'My invitations' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(loadReferralHistory).not.toHaveBeenCalled();
  const section = await expandHistory();
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await section.findByText('Synthetic Ada');
  const [expired, revoked, used, active, awaiting] = section.getAllByRole('listitem').map((item) => within(item));
  expect(expired.getByText('Expired')).toBeVisible();
  expect(expired.getByText('Registered')).toBeVisible();
  expect(expired.getByText('First month paid')).toBeVisible();
  expect(expired.getByText('No bonus credited')).toBeVisible();
  expect(expired.getByText('Synthetic Ada').nextElementSibling).toHaveAttribute('datetime', '2026-01-03T00:00:00Z');
  expect(revoked.getByText('Revoked')).toBeVisible();
  expect(revoked.getByText('Registered')).toBeVisible();
  expect(revoked.getByText('1 bonus month credited')).toBeVisible();
  expect(used.getByText('Used')).toBeVisible();
  expect(used.getByText('Payment data unavailable')).toBeVisible();
  expect(used.getByText('Bonus data unavailable')).toBeVisible();
  expect(active.getByText('Active')).toBeVisible();
  expect(active.getByText('Awaiting registration')).toBeVisible();
  expect(active.getByText('Payment not yet confirmed')).toBeVisible();
  expect(awaiting.getByText('Awaiting confirmation')).toBeVisible();
  expect(awaiting.getByText('Registration status unknown')).toBeVisible();
  expect(awaiting.queryByText('Payment')).toBeNull();
  expect(awaiting.queryByText('Bonus')).toBeNull();
  expect(awaiting.getByText('1/1/2026')).toHaveAttribute('datetime', '2026-01-01T00:00:00Z');
  expect(toggle.closest('section')?.textContent).not.toMatch(/hidden-.*-id|Unverified/);
  expect(section.queryByRole('textbox')).toBeNull();
  expect(section.queryByRole('button', { name: 'Load more' })).toBeNull();
  expect(loadReferralHistory).toHaveBeenCalledExactlyOnceWith(50, 0, expect.any(AbortSignal));
  expect(loadReferrals).not.toHaveBeenCalled();
});

test('pilot shows confirmed payment with no commercial bonus, and history does not poll or refetch on focus', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(loadReferralHistory).mockResolvedValue({ items: [historyInvite('pilot-paid', 'used', { bonus: 'earned' })], next_offset: null });
  renderApp('/account');
  const section = await expandHistory();
  expect(await section.findByText('First month paid')).toBeVisible();
  expect(section.queryByText(/bonus/i)).toBeNull();
  await act(async () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.advanceTimersByTimeAsync(20000);
  });
  focusManager.setFocused(undefined);
  expect(loadReferralHistory).toHaveBeenCalledTimes(1);
});

test('history follows next_offset, retries pagination, deduplicates and refreshes from the first page', async () => {
  vi.mocked(loadReferralHistory)
    .mockRejectedValueOnce(new AccessApiError(503))
    .mockResolvedValueOnce(namedHistory('First result', 37))
    .mockRejectedValueOnce(new AccessApiError(500))
    .mockResolvedValueOnce({ items: [namedHistory('Duplicate').items[0]!, historyInvite('second-id', 'used', { invitee_display_name: 'Second result' })], next_offset: null })
    .mockResolvedValueOnce({ items: [], next_offset: null });
  renderApp('/account');
  const section = await expandHistory();
  expect(await section.findByRole('alert')).toHaveTextContent('Could not load invitation history.');
  fireEvent.click(section.getByRole('button', { name: 'Retry history' }));
  await section.findByText('First result');
  fireEvent.click(section.getByRole('button', { name: 'Load more' }));
  expect(await section.findByRole('alert')).toHaveTextContent('Could not load more invitations.');
  expect(section.getByText('First result')).toBeVisible();
  fireEvent.click(section.getByRole('button', { name: 'Retry loading more' }));
  await section.findByText('Second result');
  expect(section.getAllByRole('listitem')).toHaveLength(2);
  expect(section.queryByText('Duplicate')).toBeNull();
  expect(section.queryByRole('button', { name: 'Load more' })).toBeNull();
  fireEvent.click(section.getByRole('button', { name: 'Refresh history' }));
  expect(await section.findByText('No invitations yet.')).toBeVisible();
  expect(section.queryByRole('listitem')).toBeNull();
  expect(vi.mocked(loadReferralHistory).mock.calls.map(([, offset]) => offset)).toEqual([0, 0, 37, 37, 0]);
});

test('refresh and collapse abort pending pages; reopening reads a fresh first page', async () => {
  const latePage = Promise.withResolvers<ReferralInviteHistoryPage>();
  const lateRefresh = Promise.withResolvers<ReferralInviteHistoryPage>();
  vi.mocked(loadReferralHistory)
    .mockResolvedValueOnce(namedHistory('Before refresh', 37))
    .mockReturnValueOnce(latePage.promise)
    .mockReturnValueOnce(lateRefresh.promise)
    .mockResolvedValueOnce(namedHistory('After reopen'));
  const { queryClient } = renderApp('/account');
  const section = await expandHistory();
  await section.findByText('Before refresh');
  fireEvent.click(section.getByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(loadReferralHistory).toHaveBeenCalledTimes(2));
  fireEvent.click(section.getByRole('button', { name: 'Refresh history' }));
  await waitFor(() => expect(loadReferralHistory).toHaveBeenCalledTimes(3));
  expect(vi.mocked(loadReferralHistory).mock.calls[1]?.[2]?.aborted).toBe(true);
  await act(async () => latePage.resolve(namedHistory('Stale page')));
  expect(section.queryByRole('listitem')).toBeNull();

  fireEvent.click(section.getByRole('button', { name: 'My invitations' }));
  expect(vi.mocked(loadReferralHistory).mock.calls[2]?.[2]?.aborted).toBe(true);
  expect(queryClient.getQueryData(referralHistoryKey(account.user_id))).toBeUndefined();
  fireEvent.click(section.getByRole('button', { name: 'My invitations' }));
  await section.findByText('After reopen');
  await act(async () => lateRefresh.resolve(namedHistory('Stale refresh')));
  expect(section.queryByText('Stale refresh')).toBeNull();
  expect(vi.mocked(loadReferralHistory).mock.calls.map(([, offset]) => offset)).toEqual([0, 37, 0, 0]);
});

test('a different account owner gets a fresh disclosure and late prior-owner pages are discarded', async () => {
  const latePage = Promise.withResolvers<ReferralInviteHistoryPage>();
  vi.mocked(loadReferralHistory).mockResolvedValueOnce(namedHistory('Previous owner row', 21))
    .mockReturnValueOnce(latePage.promise).mockResolvedValueOnce(namedHistory('Current owner row'));
  const { queryClient } = renderApp('/account');
  const section = await expandHistory();
  await section.findByText('Previous owner row');
  fireEvent.click(section.getByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(loadReferralHistory).toHaveBeenCalledTimes(2));
  vi.mocked(loadAccount).mockResolvedValue({ ...account, user_id: 'user-2', email: 'next-owner@example.test' });
  await act(async () => { await queryClient.invalidateQueries({ queryKey: accountKey }); });
  await screen.findByText('next-owner@example.test');
  const toggle = screen.getByRole('button', { name: 'My invitations' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(vi.mocked(loadReferralHistory).mock.calls[1]?.[2]?.aborted).toBe(true);
  expect(queryClient.getQueryData(referralHistoryKey(account.user_id))).toBeUndefined();
  expect(loadReferralHistory).toHaveBeenCalledTimes(2);
  fireEvent.click(toggle);
  await screen.findByText('Current owner row');
  await act(async () => latePage.resolve(namedHistory('Late prior owner')));
  expect(screen.queryByText(/Previous owner row|Late prior owner/)).toBeNull();
});

test('logout aborts history, removes private cache and ignores a late page', async () => {
  const latePage = Promise.withResolvers<ReferralInviteHistoryPage>();
  vi.mocked(loadReferralHistory).mockResolvedValueOnce(namedHistory('Private before logout', 7)).mockReturnValueOnce(latePage.promise);
  vi.mocked(logout).mockResolvedValue();
  const { queryClient } = renderApp('/account');
  const section = await expandHistory();
  await section.findByText('Private before logout');
  fireEvent.click(section.getByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(loadReferralHistory).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
  await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
  expect(vi.mocked(loadReferralHistory).mock.calls[1]?.[2]?.aborted).toBe(true);
  await act(async () => latePage.resolve(namedHistory('Late session row')));
  expect(queryClient.getQueryData(referralHistoryKey(account.user_id))).toBeUndefined();
  expect(screen.queryByText(/Private before logout|Late session row/)).toBeNull();
});

test.each([401, 403])('history HTTP %i removes previously visible private rows and cached pages', async (status) => {
  vi.mocked(loadReferralHistory).mockResolvedValueOnce(namedHistory('Private first page', 53))
    .mockRejectedValueOnce(new AccessApiError(status)).mockResolvedValueOnce(namedHistory('After explicit retry'));
  const { queryClient } = renderApp('/account');
  const section = await expandHistory();
  await section.findByText('Private first page');
  fireEvent.click(section.getByRole('button', { name: 'Load more' }));
  if (status === 401) {
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
  } else {
    expect(await section.findByRole('alert')).toHaveTextContent('Invitation history is unavailable for this session.');
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/account$/);
  }
  expect(screen.queryByText('Private first page')).toBeNull();
  expect(queryClient.getQueryData(referralHistoryKey(account.user_id))).toBeUndefined();
  expect(loadReferralHistory).toHaveBeenCalledTimes(2);
  if (status === 403) {
    fireEvent.click(section.getByRole('button', { name: 'Retry history' }));
    expect(await section.findByText('After explicit retry')).toBeVisible();
    expect(loadReferralHistory).toHaveBeenLastCalledWith(50, 0, expect.any(AbortSignal));
  }
});

test('successful create, reissue and revoke restart open history, and closed history stays idle', async () => {
  const active = referral('write-invite');
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { ...account.referrals, enabled: true, can_create: true } });
  vi.mocked(loadReferrals).mockResolvedValue([active]);
  vi.mocked(createReferral).mockResolvedValue({ invite: active, invite_token: 'synthetic-created-token' });
  vi.mocked(reissueReferral).mockResolvedValue({ invite: active, invite_token: 'synthetic-reissued-token' });
  vi.mocked(revokeReferral).mockResolvedValue({ ...active, state: 'revoked', can_reissue_share_link: false });
  const latePage = Promise.withResolvers<ReferralInviteHistoryPage>();
  vi.mocked(loadReferralHistory).mockResolvedValueOnce(namedHistory('Initial snapshot', 13))
    .mockReturnValueOnce(latePage.promise)
    .mockResolvedValueOnce(namedHistory('After create')).mockResolvedValueOnce(namedHistory('After reissue'))
    .mockResolvedValueOnce(namedHistory('After revoke'));
  renderApp('/account');
  const section = await expandHistory();
  await section.findByText('Initial snapshot');
  fireEvent.click(section.getByRole('button', { name: 'Load more' }));
  await waitFor(() => expect(loadReferralHistory).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole('button', { name: 'Create invitation' }));
  await section.findByText('After create');
  expect(vi.mocked(loadReferralHistory).mock.calls[1]?.[2]?.aborted).toBe(true);
  await act(async () => latePage.resolve(namedHistory('Stale before create')));
  expect(section.queryByText('Stale before create')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /previous link stops working/ }));
  await section.findByText('After reissue');
  expect(section.queryByRole('textbox')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
  await section.findByText('After revoke');
  expect(screen.queryByLabelText('One-time invitation URL write-invite')).toBeNull();

  fireEvent.click(section.getByRole('button', { name: 'My invitations' }));
  const create = screen.getByRole('button', { name: 'Create invitation' });
  fireEvent.click(create);
  await waitFor(() => expect(createReferral).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(create).toBeEnabled());
  expect(vi.mocked(loadReferralHistory).mock.calls.map(([, offset]) => offset)).toEqual([0, 13, 0, 0, 0]);
});

test('disabling invitation creation keeps open history available without actionable controls', async () => {
  vi.mocked(loadAccount).mockResolvedValue({ ...account, referrals: { ...account.referrals, enabled: true, can_create: true } });
  vi.mocked(loadReferralHistory).mockResolvedValue(namedHistory('Registered before permission changed'));
  const { queryClient } = renderApp('/account');
  const section = await expandHistory();
  await section.findByText('Registered before permission changed');
  expect(screen.getByRole('button', { name: 'Create invitation' })).toBeVisible();

  vi.mocked(loadAccount).mockResolvedValue(account);
  await act(async () => { await queryClient.invalidateQueries({ queryKey: accountKey }); });
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Create invitation' })).toBeNull());
  expect(section.getByText('Registered before permission changed')).toBeVisible();
  expect(section.getByRole('button', { name: 'My invitations' })).toHaveAttribute('aria-expanded', 'true');
  expect(loadReferralHistory).toHaveBeenCalledTimes(1);
});
