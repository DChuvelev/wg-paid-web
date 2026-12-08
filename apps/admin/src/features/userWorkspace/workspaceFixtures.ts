import type { AdminBulkInviteSummary, AdminInviteSummary, AdminRuntimeConnectionRow, UserWorkspace } from '@wg-paid/api';

export const userA = '10000000-0000-4000-8000-000000000001';
export const userB = '10000000-0000-4000-8000-000000000002';
export const campaignId = '10000000-0000-4000-8000-000000000003';
const configId = '10000000-0000-4000-8000-000000000004';
const wgId = '10000000-0000-4000-8000-000000000005';
const awgId = '10000000-0000-4000-8000-000000000006';
const retiredId = '10000000-0000-4000-8000-000000000007';
const disabledId = '10000000-0000-4000-8000-000000000008';
export const at = '2026-12-08T10:00:00Z';

export const campaign: AdminBulkInviteSummary = {
  campaign_id: campaignId, label: 'Декабрьский пилот', plan_id: 'sample-plan',
  max_registrations: 9, used_count: 7, trial_days: 7, recipient_referrals_enabled: true,
  recipient_referral_limit: 3, expires_at: '2027-01-08T10:00:00Z', revoked_at: null,
  created_at: at, state: 'active', wireguard_profile_limit: 2
};

export const userInvite: AdminInviteSummary = {
  invite_id: '10000000-0000-4000-8000-000000000009', origin: 'user', bulk_campaign_id: null,
  bulk_campaign_label: null, intended_email: 'recipient@example.test', pending_email: null,
  plan_id: 'sample-plan', wireguard_profile_limit: 2, recipient_referrals_enabled: true,
  recipient_referral_limit: 3, trial_days: null, max_uses: 1, used_count: 0, expires_at: null,
  revoked_at: null, created_at: at, created_by_kind: 'user', created_by_user_id: userA,
  created_by_label: 'Мария Тестовая', state: 'active', magic_link_sent_at: null,
  magic_link_expires_at: null, resend_available_at: null, can_resend: false, can_change_email: false,
  can_reissue_share_link: false, can_revoke: false
};

export function workspace(id = userA): UserWorkspace {
  const name = id === userA ? 'Мария Тестовая' : 'Алексей Тестовый';
  const email = id === userA ? 'maria@example.test' : 'alex@example.test';
  const variant = { created_at: at, updated_at: at, ready: true, status: 'active' };
  const runtimeRow: AdminRuntimeConnectionRow = {
    user_id: id, email, display_name: name, invited_by_origin: 'user', invited_by_user_id: userB,
    invited_by_label: 'Алексей Тестовый', invited_by_campaign_id: null, configuration_id: configId,
    configuration_ordinal: 1, configuration_label: 'Ноутбук', profile_id: wgId, protocol: 'wireguard',
    profile_label: null, tunnel_ip: '192.0.2.11', selector: 'cs1', active_now: true, active_state: true,
    last_active_at: at, last_reassign_at: null, last_handshake_at: at,
    rx_bytes: 4096, tx_bytes: 2048, rx_bytes_per_second: 2, tx_bytes_per_second: 0
  };
  return {
    as_of_utc: at, account_surface: 'pilot', retired_configuration_ids: [retiredId],
    user: {
      user_id: id, email, display_name: name, admin_note: 'Синтетический аккаунт для проверки интерфейса.',
      referrals_enabled: true, referral_limit: 3, email_verified_at: at, created_at: at,
      deletion_requested_at: null, registration_invite_id: null, invite_issued_at: at,
      invite_redeemed_at: at, invited_by_kind: 'user', invited_by_origin: 'user',
      invited_by_user_id: id === userA ? userB : userA, invited_by_label: id === userA ? 'Алексей Тестовый' : 'Мария Тестовая',
      invited_by_campaign_id: null,
      profiles: [],
      grants: [{ id: 'sample-grant', status: 'active', plan_id: 'sample-plan', valid_until: '2027-01-08T10:00:00Z',
        configuration_limit_management: 'admin', configuration_limit: 2, configuration_count: 1,
        can_create_configuration: true, protocol_limits: [] }],
      configurations: [
        { configuration_id: configId, ordinal: 1, access_grant_id: 'sample-grant', label: 'Ноутбук',
          created_at: at, updated_at: at, routing_mode: 'automatic', forced_selector: null, forced_until: null,
          variants: [
            { ...variant, profile_id: wgId, protocol: 'wireguard', tunnel_ip: '192.0.2.11' },
            { ...variant, profile_id: awgId, protocol: 'amneziawg', tunnel_ip: '192.0.2.12' }
          ] },
        { configuration_id: retiredId, ordinal: 2, access_grant_id: 'sample-grant', label: 'Старый телефон',
          created_at: at, updated_at: at, routing_mode: 'forced', forced_selector: 2, forced_until: at,
          variants: [{ ...variant, profile_id: disabledId, protocol: 'amneziawg', tunnel_ip: null, status: 'disabled', ready: false }] }
      ]
    },
    runtime: {
      generated_at: at, received_at: at, snapshot_age_seconds: 0, stale: false, sample_interval_seconds: 5,
      unmatched_runtime_rows_count: 0, rows: [runtimeRow, { ...runtimeRow, configuration_id: retiredId, profile_id: disabledId, protocol: 'amneziawg' }]
    },
    billing: null, payments: [], payments_truncated: false, payments_offset: 0,
    personal_mail: [{ kind: 'pilot_monthly', state: 'accepted', attempt_count: 1, created_at: at, claimed_at: at, completed_at: at, error_code: null }],
    personal_mail_truncated: true, mail_offset: 0,
    actor_events: [{ occurred_at: at, event_type: 'synthetic.opened', actor_kind: 'user', object_type: null }],
    actor_events_truncated: true, events_offset: 0,
    direct_invitation_cohort: {
      as_of_utc: at, origin: 'user', source_id: id, registered: 4, retained_configuration_evidence: 3,
      observed_connection: 2, no_connection_evidence: 2, active_now: 1, active_now_unknown: 1,
      first_full_paid: 1, first_full_payment_unknown: 1, commercial_accounts: 2,
      runtime_generated_at: at, runtime_received_at: at, runtime_stale: false
    }
  };
}

export function commercialWorkspace(): UserWorkspace {
  const pilot = workspace();
  return { ...pilot, account_surface: 'commercial', billing: {
    as_of_utc: at, timeline: [], timeline_truncated: true, reminder_delivery_read_tracking: false,
    account: {
      billing_account_id: '10000000-0000-4000-8000-000000000022', user_id: userA, email: pilot.user.email,
      display_name: pilot.user.display_name, registered_at_utc: at, category: 'commercial',
      status: 'active_paid', billing_mode: 'manual', access_grant_status: 'active', slot_quantity: 2,
      pending_slot_quantity: null, current_period_start_utc: at, current_period_end_utc: at,
      quantity_period_end_utc: at, last_succeeded_payment_at_utc: null, last_succeeded_payment_amount_kopeks: null,
      last_reminder_sent_at_utc: null, current_period_reminder_sent_at_utc: null, reminder_evidence_truncated: false,
      due_within_3_days: false, commercial: {
        paid_through: '2027-01-08T10:00:00Z', service_through: '2027-02-08T10:00:00Z',
        next_payment_due_at: null, current_period_source: 'paid', coverage_state: 'covered',
        available_months: 0, settlement_blocked: true, program_active: true,
        direct_registrations: 4, program_registrations: 2, earned_months_total: 3, consumed_months_total: 3,
        paid_reactivation_required: false, can_add_earned_devices_now: false, can_edit_earned_retirements: false,
        earned_retirement_configuration_ids: [], earned_retirement_effective_at: null, earned_retirement_target_quantity: null
      }
    }
  } };
}
