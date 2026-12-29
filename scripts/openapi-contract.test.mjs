// @vitest-environment node
import { describe, expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  assertPinnedOpenApi,
  canonicalizeJson,
  fingerprintOpenApi,
  inspectOpenApi,
  parseJsonForCanonicalization
} from './openapi-contract.mjs';

describe('OpenAPI canonical fingerprint guard', () => {
  test('B4 monitoring uses pinned read-only endpoints, constraints, provenance and false health assertion', async () => {
    const document = JSON.parse(await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
    const endpoints = ['/v2/admin/monitoring/summary', '/v2/admin/monitoring/events', '/v2/admin/monitoring/capacity'];
    for (const path of endpoints) {
      expect(Object.keys(document.paths[path])).toEqual(['get']);
      expect(document.paths[path].get.parameters).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: 'wg_admin_session', in: 'cookie' })
      ]));
    }
    const summary = document.paths[endpoints[0]].get;
    expect(summary.parameters.find((p) => p.name === 'window_hours').schema).toMatchObject({ minimum: 1, maximum: 168, default: 24 });
    const events = document.paths[endpoints[1]].get;
    expect(events.parameters.find((p) => p.name === 'limit').schema).toMatchObject({ minimum: 1, maximum: 100, default: 50 });
    expect(events.parameters.find((p) => p.name === 'offset').schema).toMatchObject({ minimum: 0, maximum: 5000, default: 0 });
    for (const name of ['AdminMonitoringSummaryResponse', 'AdminCapacityResponse']) {
      expect(document.components.schemas[name].properties.current_tunnel_health_verified.const).toBe(false);
    }
    expect(document.components.schemas.AdminMonitoringEventRow.properties.provenance.enum).toEqual(['forward_live', 'historical_retained_only']);
    expect(document.components.schemas.AdminCapacityResponse.properties.status.enum).toEqual(['available', 'partial', 'stale', 'unavailable']);
  });
  test('canonicalizes object keys while preserving array order', () => {
    const first = { b: 2, a: { z: null, y: [3, { b: true, a: 'x' }] } };
    const second = { a: { y: [3, { a: 'x', b: true }], z: null }, b: 2 };

    expect(canonicalizeJson(first)).toBe('{"a":{"y":[3,{"a":"x","b":true}],"z":null},"b":2}');
    expect(fingerprintOpenApi(first)).toBe(fingerprintOpenApi(second));
  });

  test('preserves JSON float type while normalizing its representation', () => {
    const first = parseJsonForCanonicalization('{"b":1,"a":0.0}');
    const second = parseJsonForCanonicalization('{ "a": 0.00, "b": 1 }');

    expect(canonicalizeJson(first)).toBe('{"a":0.0,"b":1}');
    expect(fingerprintOpenApi(first)).toBe(fingerprintOpenApi(second));
  });

  test('counts only OpenAPI operations and component schemas', () => {
    const document = {
      openapi: '3.1.0',
      paths: {
        '/health': { get: {}, parameters: [] },
        '/users': { post: {}, delete: {} }
      },
      components: { schemas: { User: {}, Error: {} } }
    };

    expect(inspectOpenApi(document)).toMatchObject({ operations: 3, schemas: 2, version: '3.1.0' });
  });

  test('fails closed when the pinned document is not an exact match', () => {
    expect(() => assertPinnedOpenApi({ openapi: '3.1.0', paths: {}, components: { schemas: {} } }))
      .toThrow(/Pinned OpenAPI verification failed/);
  });

  test('pins the accepted account, invite, admin, and runtime telemetry boundaries', async () => {
    const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
    const document = JSON.parse(source);
    expect(createHash('sha256').update(source, 'utf8').digest('hex'))
      .toBe('1635a372bb4c31017a0bb6cd358a868f60fd3004265203f1d37280bcd3d3e406');
    expect(Object.keys(document.paths)).toHaveLength(94);
    expect(assertPinnedOpenApi(parseJsonForCanonicalization(source))).toMatchObject({ paths: 94, operations: 105, schemas: 151 });
    expect(document.paths['/v2/admin/review-access/reset'].post.operationId)
      .toBe('admin_review_access_reset_v2_admin_review_access_reset_post');
    expect(document.components.schemas.AdminReviewResetResponse.properties.state.enum)
      .toEqual(['resetting', 'payment_required']);

    const schemas = document.components.schemas;
    expect(Object.keys(schemas.AccountMeResponse.properties).sort()).toEqual([
      'user_id', 'email', 'display_name', 'account_surface', 'grants', 'billing', 'referrals', 'prefer_claude'
    ].sort());
    expect(schemas.AccountMeResponse.properties).not.toHaveProperty('admin_note');
    expect(schemas.AccountMeResponse.properties.account_surface.enum).toEqual(['pilot', 'commercial', 'review']);
    expect(schemas.AccountMeResponse.properties.billing.anyOf[0])
      .toEqual({ $ref: '#/components/schemas/BillingAccountSummary' });
    expect(schemas.AccountMeResponse.properties.referrals)
      .toEqual({ $ref: '#/components/schemas/ReferralCapabilitySummary' });
    expect(schemas.AccountMetadataUpdateRequest.properties.display_name.anyOf[0]).toMatchObject({ type: 'string', maxLength: 160 });
    expect(schemas.AccountMetadataUpdateRequest.properties.display_name.anyOf[1]).toEqual({ type: 'null' });
    expect(schemas.ProfileLabelUpdateRequest.properties.label.anyOf[0].maxLength).toBe(160);
    expect(schemas.GrantSummary.required).toEqual([
      'id', 'status', 'plan_id', 'valid_until', 'configuration_limit_management', 'configuration_limit',
      'configuration_count', 'can_create_configuration', 'protocol_limits'
    ]);
    expect(schemas.GrantSummary.properties.configuration_limit_management.enum).toEqual(['admin', 'billing']);
    expect(schemas.ConfigurationSummary.required).toEqual([
      'configuration_id', 'ordinal', 'access_grant_id', 'label',
      'created_at', 'updated_at', 'routing_mode', 'forced_selector', 'forced_until', 'variants'
    ]);
    expect(schemas.ConfigurationSummary.properties.routing_mode.enum).toEqual(['automatic', 'forced']);
    expect(schemas.ConfigurationRoutingUpdateRequest.required).toEqual(['mode']);
    expect(schemas.ConfigurationRoutingUpdateRequest.properties.selector.anyOf[0])
      .toMatchObject({ type: 'integer', minimum: 1, maximum: 5 });
    expect(schemas.RoutingExitCatalogResponse.required).toEqual(['generated_at', 'observed_at', 'exits']);
    expect(schemas.RoutingExitCatalogResponse.properties.exits).toMatchObject({ minItems: 5, maxItems: 5 });
    expect(schemas.RoutingExitSummary.required).toEqual(['selector', 'display_name']);
    expect(schemas.ConfigurationVariantSummary.properties.protocol.enum).toEqual(['wireguard', 'amneziawg']);
    expect(schemas.ConfigurationVariantSummary.required).toContain('ready');
    expect(schemas.AdminUserSummary.required).toContain('configurations');
    expect(schemas.AdminUserSummary.required).toContain('referrals_enabled');
    expect(schemas.AdminUserSummary.required).toContain('referral_limit');
    expect(schemas.AdminUserSummary.required).toContain('invited_by_origin');
    expect(schemas.AdminUserSummary.required).toContain('invited_by_campaign_id');
    expect(schemas.AdminUserSummary.properties.invited_by_origin.anyOf[0].enum)
      .toEqual(['admin', 'user', 'campaign']);
    expect(schemas.AdminUserMetadataUpdateRequest.properties.admin_note.anyOf[0].maxLength).toBe(4000);
    expect(schemas.InviteInspectResponse.properties.state.enum).toEqual([
      'active', 'awaiting_confirmation', 'used', 'revoked', 'expired'
    ]);
    expect(schemas.AdminInviteSummary.required).toContain('wireguard_profile_limit');
    expect(schemas.AdminInviteSummary.required).toContain('can_resend');
    expect(schemas.AdminInviteSummary.required).toContain('can_change_email');
    expect(schemas.AdminInviteSummary.required).toContain('can_reissue_share_link');
    expect(schemas.AdminInviteSummary.required).toContain('can_revoke');
    expect(schemas.AdminInviteSummary.required).toContain('origin');
    expect(schemas.AdminInviteSummary.properties.origin.enum).toEqual(['user', 'admin', 'campaign']);
    expect(schemas.AdminInviteSummary.required).toContain('bulk_campaign_id');
    expect(schemas.AdminInviteSummary.required).toContain('bulk_campaign_label');
    expect(schemas.AdminInviteRequest.properties.wireguard_profile_limit.anyOf[0].minimum).toBe(0);
    expect(schemas.AdminInviteRequest.properties.recipient_referrals_enabled.default).toBe(true);
    expect(schemas.AdminInviteRequest.properties.recipient_referral_limit).toMatchObject({ default: 3, minimum: 0 });
    expect(schemas.AdminPlanSummary.required).toContain('trial_days');
    expect(schemas.AdminPlanSummary.required).toContain('commercial_min_quantity');
    expect(schemas.AdminPlanSummary.required).toContain('commercial_max_quantity');
    expect(schemas.AdminPlanSummary.properties.trial_days.anyOf).toEqual([
      { type: 'integer' }, { type: 'null' }
    ]);
    expect(schemas.AdminInviteRequest.properties.trial_days.anyOf).toEqual([
      { type: 'integer', maximum: 30, minimum: 1 }, { type: 'null' }
    ]);
    expect(schemas.AdminInviteResponse.required).toContain('trial_days');
    expect(schemas.AdminInviteSummary.required).toContain('trial_days');
    expect(schemas.AdminInviteSummary.required).toContain('recipient_referrals_enabled');
    expect(schemas.AdminInviteSummary.required).toContain('recipient_referral_limit');
    expect(schemas.AdminInviteLimitUpdateRequest.properties.profile_limit.minimum).toBe(0);
    expect(document.paths).toHaveProperty('/v2/auth/invites/inspect');
    expect(document.paths).toHaveProperty('/v2/auth/invites/resend');
    expect(document.paths).toHaveProperty('/v2/auth/invites/change-email');
    expect(document.paths).toHaveProperty('/v2/auth/bulk-invites/inspect');
    expect(document.paths).toHaveProperty('/v2/auth/bulk-invites/redeem');
    expect(schemas.BulkInviteInspectResponse.properties.state.enum).toEqual(['active', 'full', 'expired', 'revoked']);
    expect(schemas.BulkInviteInspectRequest.required).toEqual(['campaign_token']);
    expect(schemas.BulkInviteRedeemRequest.required).toEqual(['campaign_token', 'email']);
    expect(document.paths['/v2/auth/magic-link/recovery'].post.operationId)
      .toBe('inspect_magic_link_recovery_route_v2_auth_magic_link_recovery_post');
    expect(document.paths['/v2/auth/magic-link/resend'].post.operationId)
      .toBe('resend_expired_magic_link_route_v2_auth_magic_link_resend_post');
    expect(schemas.MagicLinkRecoveryRequest.required).toEqual(['token']);
    expect(schemas.MagicLinkRecoveryResponse.required).toEqual([
      'state', 'pending_email_masked', 'resend_available_at', 'can_resend', 'magic_link_ttl_seconds'
    ]);
    expect(schemas.MagicLinkRecoveryResponse.properties.state.const).toBe('expired_registration');
    expect(document.paths).toHaveProperty('/v2/admin/invites/{invite_id}/recipient');
    expect(document.paths['/v2/admin/review-access'].post.operationId)
      .toBe('admin_review_access_v2_admin_review_access_post');
    expect(document.paths['/v2/admin/review-access'].post.responses['200'].content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/AdminReviewAccessResponse' });
    expect(schemas.AdminReviewAccessResponse.required).toContain('review_url');
    expect(schemas.AdminReviewAccessResponse.required).toContain('expires_at');
    for (const property of ['configuration_id', 'wireguard_profile_id', 'amneziawg_profile_id']) {
      expect(schemas.AdminReviewAccessResponse.required).toContain(property);
      expect(schemas.AdminReviewAccessResponse.properties[property].anyOf)
        .toEqual([{ type: 'string', format: 'uuid' }, { type: 'null' }]);
    }
    expect(document.paths).toHaveProperty('/v2/admin/invites/{invite_id}/wireguard-limit');
    expect(document.paths).toHaveProperty('/v2/admin/invites/{invite_id}/share-token/reissue');
    expect(document.paths).toHaveProperty('/v2/admin/bulk-invites');
    expect(document.paths).toHaveProperty('/v2/admin/bulk-invites/{campaign_id}/revoke');
    expect(schemas.AdminBulkInviteCreateRequest.required).toEqual([
      'label', 'plan_id', 'max_registrations', 'trial_days', 'expires_at'
    ]);
    expect(schemas.AdminBulkInviteCreateRequest.properties.recipient_referrals_enabled.default).toBe(true);
    expect(schemas.AdminBulkInviteCreateRequest.properties.recipient_referral_limit)
      .toMatchObject({ default: 3, minimum: 0 });
    expect(schemas.AdminBulkInviteCreateResponse.required).toEqual(['campaign', 'campaign_token']);
    expect(schemas.AdminBulkInviteSummary.properties.state.enum).toEqual(['active', 'full', 'expired', 'revoked']);
    expect(schemas.AdminBulkInviteSummary.required).toContain('recipient_referrals_enabled');
    expect(schemas.AdminBulkInviteSummary.required).toContain('recipient_referral_limit');
    expect(document.paths['/v2/admin/invites/{invite_id}/share-token/reissue'].post.responses['200'].content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/AdminInviteShareTokenResponse' });
    expect(schemas.AdminInviteShareTokenResponse.required).toEqual(['invite_id', 'invite_token']);
    expect(document.paths).toHaveProperty('/v2/admin/profiles/{profile_id}/config');
    expect(document.paths).toHaveProperty('/v2/account/profiles/configurations');
    expect(document.paths).toHaveProperty('/v2/account/profiles/configurations/{configuration_id}');
    expect(document.paths).toHaveProperty('/v2/account/profiles/configurations/{configuration_id}/routing');
    expect(document.paths).toHaveProperty('/v2/account/profiles/routing-exits');
    expect(document.paths['/v2/account/profiles/configurations/{configuration_id}/routing'].put.operationId)
      .toBe('account_configuration_update_routing_v2_account_profiles_configurations__configuration_id__routing_put');
    expect(document.paths['/v2/account/profiles/configurations/{configuration_id}/routing'].put.requestBody.content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/ConfigurationRoutingUpdateRequest' });
    expect(document.paths['/v2/account/profiles/routing-exits'].get.operationId)
      .toBe('account_routing_exits_v2_account_profiles_routing_exits_get');
    expect(document.paths).toHaveProperty('/v2/account/billing/payments');
    expect(document.paths).toHaveProperty('/v2/account/billing/pending-retirements');
    expect(document.paths).toHaveProperty('/v2/account/billing/payments/{payment_id}');
    expect(document.paths['/v2/account/billing/payments'].post.operationId)
      .toBe('account_billing_payment_create_v2_account_billing_payments_post');
    expect(document.paths['/v2/account/billing/payments'].post.parameters)
      .toContainEqual(expect.objectContaining({ in: 'header', name: 'Idempotency-Key', required: true }));
    expect(document.paths['/v2/account/billing/pending-retirements'].put.operationId)
      .toBe('account_billing_pending_retirements_update_v2_account_billing_pending_retirements_put');
    expect(schemas.BillingAccountSummary.required).toEqual([
      'access_grant_id', 'status', 'current_period_start', 'current_period_end',
      'quantity_period_start', 'quantity_period_end', 'slot_quantity', 'monthly_amount_kopeks',
      'min_slot_quantity', 'max_slot_quantity', 'extra_slot_monthly_kopeks',
      'pending_slot_quantity', 'pending_period_start', 'pending_period_end',
      'pending_monthly_amount_kopeks', 'retirement_configuration_ids',
      'can_renew', 'can_add_devices_now', 'currency'
    ]);
    expect(schemas.BillingPaymentCreateRequest.properties.action.enum)
      .toEqual(['renew', 'add_now', 'top_up_next']);
    expect(schemas.BillingPaymentSummary.required).toContain('quantity_before');
    expect(schemas.BillingPaymentSummary.required).toContain('quantity_after');
    expect(schemas.BillingPaymentSummary.required).toContain('calculation');
    expect(document.paths['/v2/account/billing/payments/{payment_id}'].get.operationId)
      .toBe('account_billing_payment_v2_account_billing_payments__payment_id__get');
    expect(document.paths).toHaveProperty('/v2/account/referrals');
    expect(document.paths).toHaveProperty('/v2/account/referrals/{invite_id}/share-token/reissue');
    expect(document.paths).toHaveProperty('/v2/account/referrals/{invite_id}/revoke');
    expect(document.paths).toHaveProperty('/v2/admin/users/{user_id}/referral-policy');
    expect(document.paths['/v2/admin/users/{user_id}/referral-policy'].patch.operationId)
      .toBe('admin_update_user_referral_policy_v2_admin_users__user_id__referral_policy_patch');
    expect(document.paths).toHaveProperty('/v2/billing/yookassa/webhook');
    expect(document.paths['/v2/billing/yookassa/webhook'].post.operationId)
      .toBe('yookassa_webhook_v2_billing_yookassa_webhook_post');
    expect(document.paths['/v2/account/profiles/configurations'].post.requestBody.content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/ConfigurationCreateRequest' });
    expect(document.paths['/v2/account/profiles/configurations/{configuration_id}'].patch.requestBody.content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/ProfileLabelUpdateRequest' });
    expect(document.paths['/v2/admin/profiles/{profile_id}/config'].get.operationId)
      .toBe('admin_profile_config_download_v2_admin_profiles__profile_id__config_get');
    expect(document.paths['/v2/admin/profiles/{profile_id}/config'].get.responses['200'].content)
      .toHaveProperty('application/json');
    expect(document.paths['/v2/admin/profiles/{profile_id}/config'].get.responses['200'].content['application/json'].schema)
      .toEqual({});
    expect(document.paths).toHaveProperty('/v2/admin/runtime/connections');
    expect(document.paths['/v2/admin/runtime/connections'].get.operationId)
      .toBe('admin_runtime_connections_v2_admin_runtime_connections_get');
    expect(document.paths['/v2/admin/runtime/connections'].get.responses['200'].content['application/json'].schema)
      .toEqual({ $ref: '#/components/schemas/AdminRuntimeConnectionsResponse' });

    expect(Object.keys(schemas.AdminRuntimeConnectionsResponse.properties).sort()).toEqual([
      'generated_at', 'received_at', 'snapshot_age_seconds', 'stale', 'sample_interval_seconds',
      'unmatched_runtime_rows_count', 'rows', 'selectors', 'selector_catalog_generated_at',
      'selector_source_generation', 'selector_catalog_stale'
    ].sort());
    expect(schemas.AdminRuntimeConnectionsResponse.required).toEqual([
      'generated_at', 'received_at', 'snapshot_age_seconds', 'stale', 'sample_interval_seconds',
      'unmatched_runtime_rows_count', 'rows'
    ]);
    expect(schemas.AdminRuntimeConnectionsResponse.properties.rows.items)
      .toEqual({ $ref: '#/components/schemas/AdminRuntimeConnectionRow' });
    expect(Object.keys(schemas.AdminRuntimeConnectionRow.properties).sort()).toEqual([
      'user_id', 'email', 'display_name', 'invited_by_origin', 'invited_by_user_id',
      'invited_by_label', 'invited_by_campaign_id', 'configuration_id', 'configuration_ordinal',
      'configuration_label', 'profile_id', 'protocol', 'profile_label', 'tunnel_ip', 'selector',
      'active_now', 'active_state', 'last_active_at', 'last_reassign_at', 'last_handshake_at',
      'rx_bytes', 'tx_bytes', 'rx_bytes_per_second', 'tx_bytes_per_second'
    ].sort());
    expect(schemas.AdminRuntimeConnectionRow.properties.protocol.enum).toEqual(['wireguard', 'amneziawg']);
    expect([...schemas.AdminRuntimeConnectionRow.required].sort())
      .toEqual(Object.keys(schemas.AdminRuntimeConnectionRow.properties).sort());

    const lookup = document.paths['/v2/admin/invitation-sources'].get;
    expect(lookup.operationId).toBe('admin_invitation_sources_v2_admin_invitation_sources_get');
    expect(lookup.parameters.find((parameter) => parameter.name === 'origin'))
      .toMatchObject({ required: true, schema: { enum: ['user', 'campaign'] } });
    expect(lookup.parameters.find((parameter) => parameter.name === 'query')).toMatchObject({ required: false });
    expect(lookup.parameters.find((parameter) => parameter.name === 'limit').schema.default).toBe(20);
    expect(lookup.responses['200'].content['application/json'].schema.items)
      .toEqual({ $ref: '#/components/schemas/AdminInvitationSourceOption' });
    expect(schemas.AdminInvitationSourceOption.required).toEqual([
      'origin', 'source_id', 'label', 'secondary_label', 'created_at'
    ]);
    expect(schemas.AdminInvitationSourceOption.properties.source_id.format).toBe('uuid');
    expect(schemas.AdminInvitationSourceOption.properties.origin.enum).toEqual(['user', 'campaign']);
    const query = document.paths['/v2/admin/users'].get.parameters;
    expect(query.find((parameter) => parameter.name === 'invited_by_origin').schema.anyOf[0].enum)
      .toEqual(['admin', 'user', 'campaign']);
    for (const name of ['invited_by_user_id', 'invited_by_campaign_id']) {
      expect(query.find((parameter) => parameter.name === name).schema.anyOf[0].format).toBe('uuid');
    }
    expect(query.find((parameter) => parameter.name === 'email')).toMatchObject({
      in: 'query',
      required: false,
      schema: { anyOf: [{ type: 'string' }, { type: 'null' }] }
    });
    expect(query.find((parameter) => parameter.name === 'query')).toMatchObject({
      in: 'query',
      required: false,
      schema: { anyOf: [{ type: 'string' }, { type: 'null' }] }
    });
    expect(query.find((parameter) => parameter.name === 'limit').schema).toMatchObject({ default: 100, type: 'integer' });
    expect(query.find((parameter) => parameter.name === 'offset').schema).toMatchObject({ default: 0, type: 'integer' });
    expect(query.find((parameter) => parameter.name === 'sort_by').schema.enum).toEqual([
      'email', 'display_name', 'created_at', 'invite_issued_at', 'invite_redeemed_at', 'invited_by_label'
    ]);
    expect(query.find((parameter) => parameter.name === 'sort_dir').schema.enum).toEqual(['asc', 'desc']);
  });
});

test('pins new earned operations and the public/private L5 response boundary', async () => {
  const d = JSON.parse(await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
  const post = d.paths['/v2/account/billing/earned-quantity'].post;
  const put = d.paths['/v2/account/billing/earned-retirements'].put;
  expect(post.parameters).toContainEqual(expect.objectContaining({ name: 'Idempotency-Key', in: 'header', required: true }));
  expect(put.parameters.some(p => p.name.toLowerCase() === 'idempotency-key')).toBe(false);
  expect(post.responses['202'].content['application/json'].schema.$ref).toBe('#/components/schemas/EarnedQuantityResponse');
  expect(put.responses['200'].content['application/json'].schema.$ref).toBe('#/components/schemas/EarnedRetirementResponse');
  const schemas = d.components.schemas;
  expect(Object.keys(schemas.BonusHistoryRow.properties).sort()).toEqual(['consumed_at', 'earned_at', 'invitee_display_name']);
  expect(schemas.AdminRuntimeConnectionsResponse.properties.selectors.items.$ref).toBe('#/components/schemas/AdminExitSelectorRow');
  expect(Object.keys(schemas.RoutingExitSummary.properties).sort()).toEqual(['display_name', 'selector']);
});

test('pins the two workspace reads and independent nonnegative history offsets', async () => {
  const d = JSON.parse(await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8'));
  const detail = d.paths['/v2/admin/users/{user_id}'];
  const cohort = d.paths['/v2/admin/invitation-cohort'];
  expect(Object.keys(detail)).toEqual(['delete', 'get', 'patch']);
  expect(Object.keys(cohort)).toEqual(['get']);
  const query = Object.fromEntries(detail.get.parameters.filter(p => p.in === 'query').map(p => [p.name, p.schema]));
  expect(Object.keys(query)).toEqual(['limit', 'payments_offset', 'mail_offset', 'events_offset']);
  expect(query.limit).toMatchObject({ minimum: 1, maximum: 100, default: 50 });
  for (const offset of ['payments_offset', 'mail_offset', 'events_offset']) {
    expect(query[offset]).toMatchObject({ minimum: 0, default: 0, type: 'integer' });
  }
  expect(cohort.get.parameters.filter(p => p.in === 'query')).toMatchObject([
    { name: 'origin', required: true, schema: { enum: ['user', 'campaign'] } },
    { name: 'source_id', required: true, schema: { format: 'uuid' } }
  ]);
});

test('L9A adds exactly the two campaign quantity properties and the response requirement', async () => {
  const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
  const document = parseJsonForCanonicalization(source);
  restoreL9AContract(document);
  const { AdminBulkInviteCreateRequest: request, AdminBulkInviteSummary: summary } = document.components.schemas;
  const property = 'wireguard_profile_limit';
  expect(canonicalizeJson(request.properties[property]))
    .toBe('{"default":1,"minimum":1.0,"title":"Wireguard Profile Limit","type":"integer"}');
  expect(summary.properties[property]).toEqual({ title: 'Wireguard Profile Limit', type: 'integer' });
  expect(request.required).not.toContain(property);
  expect(summary.required.filter((field) => field === property)).toHaveLength(1);
  delete request.properties[property];
  delete summary.properties[property];
  summary.required.splice(summary.required.indexOf(property), 1);
  expect(fingerprintOpenApi(document)).toBe('cff7d42e2a9558e14253fc8036cd744f1329ae7d052e538af8019ee9970d382f');
});

function restoreSmart196Contract(current) {
  const schemas = current.components.schemas;
  delete current.paths['/agent/claude-preference'];
  delete schemas.AccountMeResponse.properties.prefer_claude;
  delete schemas.AccountMetadataUpdateRequest.properties.prefer_claude;
  delete schemas.AccountMetadataUpdateRequest.properties.display_name.default;
  schemas.AccountMetadataUpdateRequest.required = ['display_name'];
  for (const name of ['RuntimeExitCatalogEntryRequest', 'AdminExitSelectorRow']) {
    delete schemas[name].properties.claude_state;
    delete schemas[name].properties.claude_observed_at;
  }
  return current;
}

test('Claude Preference is optional on the existing Access and Admin contracts', async () => {
  const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
  const current = parseJsonForCanonicalization(source);
  const { AccountMeResponse, AccountMetadataUpdateRequest, RuntimeExitCatalogEntryRequest, AdminExitSelectorRow } = current.components.schemas;
  expect(AccountMeResponse.properties.prefer_claude.default).toBe(false);
  expect(AccountMeResponse.required).not.toContain('prefer_claude');
  expect(AccountMetadataUpdateRequest.properties.prefer_claude.type).toBe('boolean');
  expect(RuntimeExitCatalogEntryRequest.properties.claude_state.enum).not.toContain('stale');
  expect(AdminExitSelectorRow.properties.claude_state.enum).toContain('stale');
  expect(fingerprintOpenApi(restoreSmart196Contract(current)))
    .toBe('ca1231144db355d20aab321f587135f38e12cf01d0d9bcff47bc7c8b1386cf89');
});

function restoreCm1eContract(current) {
  const schemas = restoreSmart196Contract(current).components.schemas;
  delete schemas.AdminBackupSmart.properties.attribute_196;
  delete schemas.AdminBackupSmart196;
  return current;
}

test('SMART 196 adds only optional detail to the existing backup SMART contract', async () => {
  const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
  const current = parseJsonForCanonicalization(source);
  const { AdminBackupSmart, AdminBackupSmart196 } = current.components.schemas;
  expect(AdminBackupSmart.required).not.toContain('attribute_196');
  expect(AdminBackupSmart.properties.attribute_196.anyOf).toEqual([
    { $ref: '#/components/schemas/AdminBackupSmart196' }, { type: 'null' }
  ]);
  expect(Object.keys(AdminBackupSmart196.properties).sort()).toEqual(['status', 'threshold', 'value', 'worst']);
  expect(fingerprintOpenApi(restoreCm1eContract(current)))
    .toBe('f98d535afc4f8c9e1e808c2bd6db3f9b363e18f85b6787171ff9d437752459e1');
});

function restoreDr2e3LiveContract(current) {
  const schemas = restoreCm1eContract(current).components.schemas;
  delete schemas.AdminCapacitySnapshot.properties.physical_links;
  for (const suffix of ['Day', 'Latest', 'Link', 'Point', 'Snapshot', 'Week']) {
    delete schemas[`AdminPhysicalCapacity${suffix}`];
  }
  return current;
}

test('CM1E adds only optional nullable physical links and their six schemas to DR2E3 R02', async () => {
  const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
  const current = parseJsonForCanonicalization(source);
  const snapshot = current.components.schemas.AdminCapacitySnapshot;
  expect(snapshot.required).not.toContain('physical_links');
  expect(snapshot.properties.physical_links).toEqual({
    anyOf: [{ $ref: '#/components/schemas/AdminPhysicalCapacitySnapshot' }, { type: 'null' }]
  });
  const schemas = JSON.parse(source).components.schemas;
  for (const [name, seconds, count] of [['Day', 900, 96], ['Week', 10800, 56]]) {
    const { bin_seconds: bin, points } = schemas[`AdminPhysicalCapacity${name}`].properties;
    expect(bin.const).toBe(seconds);
    expect(points).toMatchObject({ minItems: count, maxItems: count, items: { $ref: '#/components/schemas/AdminPhysicalCapacityPoint' } });
  }
  expect(fingerprintOpenApi(restoreDr2e3LiveContract(current)))
    .toBe('3e450577575d2ebe27af44d27a6cf81e4fa47ac705adb35f4dad79568230af48');
});

function restoreDr2e3FrontendPin(current) {
  const { AdminCapacitySnapshot, AdminBackupStorage } = restoreDr2e3LiveContract(current).components.schemas;
  AdminCapacitySnapshot.properties.backups.default = null;
  for (const field of ['luks_free_pct', 'usb_free_pct']) {
    Object.assign(AdminBackupStorage.properties[field].anyOf[0], { minimum: 0, maximum: 100 });
  }
  expect(fingerprintOpenApi(current))
    .toBe('19c34cb6ec1940653af87824cbe4ad49dde2d1b3a91e14e49807ae7b90c69158');
  return current;
}

function restoreL9BContract(current) {
  const schemas = restoreDr2e3FrontendPin(current).components.schemas;
  const snapshot = schemas.AdminCapacitySnapshot;
  delete snapshot.properties.backups;
  for (const name of ['AdminBackupGroup', 'AdminBackupGroups', 'AdminBackupSmart', 'AdminBackupSnapshot', 'AdminBackupStorage']) {
    delete schemas[name];
  }
  return current;
}

test('DR2E3 adds only an optional nullable backup snapshot and its five schemas', async () => {
  const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
  const current = parseJsonForCanonicalization(source);
  const snapshot = restoreDr2e3FrontendPin(current).components.schemas.AdminCapacitySnapshot;
  expect(snapshot.required).not.toContain('backups');
  expect(snapshot.properties.backups).toEqual({
    anyOf: [{ $ref: '#/components/schemas/AdminBackupSnapshot' }, { type: 'null' }],
    default: null
  });
  expect(fingerprintOpenApi(restoreL9BContract(current)))
    .toBe('9293e5a7176aaf1fb334b121f744c4e73df32170f99bbad25a712cd8d1aec309');
});

function restoreL9AContract(current) {
  const schemas = restoreL9BContract(current).components.schemas;
  const get = current.paths['/v2/account/referrals'].get;
  const response = get.responses['200'].content['application/json'];
  const { anyOf: [legacyArray], title } = response.schema;

  expect(Object.keys(schemas.ReferralInviteOutcome.properties).sort()).toEqual([
    'bonus', 'first_full_payment', 'invitee_display_name', 'registered_at', 'registration'
  ]);
  expect(Object.keys(schemas.ReferralInviteHistoryItem.properties).sort()).toEqual([
    ...Object.keys(schemas.ReferralInviteSummary.properties), 'outcome'
  ].sort());
  expect(Object.keys(schemas.ReferralInviteHistoryPage.properties).sort()).toEqual(['items', 'next_offset']);
  delete schemas.ReferralInviteOutcome;
  delete schemas.ReferralInviteHistoryItem;
  delete schemas.ReferralInviteHistoryPage;
  get.parameters = get.parameters.slice(3);
  response.schema = { ...legacyArray, title };
  return current;
}

test('L9B reverses to the exact L9A contract after removing only the history extension', async () => {
  const source = await readFile(new URL('../openapi/openapi.json', import.meta.url), 'utf8');
  expect(fingerprintOpenApi(restoreL9AContract(parseJsonForCanonicalization(source))))
    .toBe('9f82a0bd5bc44165924f78d4aee6ed87ee99e6c433aa064bf3a1d4fb3a8b5cce');
});
