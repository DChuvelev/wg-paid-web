// @vitest-environment node
import { test, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { projectBilling, verifyBilling } from './billing-contract.mjs';
test('pins authoritative source and exact deterministic GET-only Billing closure', async () => {
  expect(await verifyBilling()).toMatchObject({ paths: 4, operations: 4, schemas: 17 });
  const source = JSON.parse(await readFile('openapi/VM121.billing-r01a.source.json'));
  const current = JSON.parse(await readFile('openapi/openapi.json'));
  const d = JSON.parse(projectBilling(current));
  expect(Object.keys(d.paths)).toEqual(['/v2/admin/billing/accounts','/v2/admin/billing/accounts/{account_id}','/v2/admin/billing/overview','/v2/admin/billing/payments']);
  for (const value of Object.values(d.paths)) expect(Object.keys(value)).toEqual(['get']);
  const params = d.paths['/v2/admin/billing/accounts'].get.parameters;
  expect(params.find(p => p.name === 'query').schema.maxLength).toBe(120);
  expect(params.find(p => p.name === 'offset').schema).toMatchObject({ minimum: 0, maximum: 5000 });
  expect(d.components.schemas.LookbackDays.enum).toEqual([30,90,365]);
  expect(d.components.schemas.AccountDetailResponse.properties).not.toHaveProperty('payments');
  expect(d.components.schemas.TimelineEvent.properties).toHaveProperty('at_utc');
  expect(d.components.schemas.TimelineEvent.properties).not.toHaveProperty('occurred_at_utc');
  for (const [path, historical] of Object.entries(source.paths)) {
    if (path === '/v2/admin/users/{user_id}') {
      const { get, ...originalOperations } = current.paths[path];
      expect(originalOperations).toEqual(historical);
      expect(get.operationId).toBe('user_workspace_v2_admin_users__user_id__get');
    } else if (path === '/v2/account/referrals') {
      const legacyGet = historical.get;
      const response = legacyGet.responses['200'];
      const { title, ...legacyArray } = response.content['application/json'].schema;
      expect(current.paths[path]).toEqual({
        ...historical,
        get: {
          ...legacyGet,
          parameters: [
            { in: 'query', name: 'include_outcomes', required: false, schema: { default: false, title: 'Include Outcomes', type: 'boolean' } },
            { in: 'query', name: 'limit', required: false, schema: { default: 50, maximum: 100, minimum: 1, title: 'Limit', type: 'integer' } },
            { in: 'query', name: 'offset', required: false, schema: { default: 0, maximum: 2147483647, minimum: 0, title: 'Offset', type: 'integer' } },
            ...legacyGet.parameters
          ],
          responses: {
            ...legacyGet.responses,
            '200': {
              ...response,
              content: {
                ...response.content,
                'application/json': {
                  ...response.content['application/json'],
                  schema: { title, anyOf: [legacyArray, { $ref: '#/components/schemas/ReferralInviteHistoryPage' }] }
                }
              }
            }
          }
        }
      });
    } else {
      expect(current.paths[path]).toEqual(historical);
    }
  }
  for (const [name, historical] of Object.entries(source.components.schemas)) {
    const schema = current.components.schemas[name];
    const { properties, ...rest } = historical;
    if (name === 'AdminBulkInviteSummary') {
      expect(properties).not.toHaveProperty('wireguard_profile_limit');
      expect(schema).toEqual({
        ...rest,
        properties: {
          ...properties,
          wireguard_profile_limit: { title: 'Wireguard Profile Limit', type: 'integer' }
        },
        required: rest.required.flatMap((field) =>
          field === 'trial_days' ? [field, 'wireguard_profile_limit'] : [field])
      });
    } else if (name === 'AccountMetadataUpdateRequest') {
      const metadata = { ...rest };
      delete metadata.required;
      expect(schema).toEqual({
        ...metadata,
        properties: {
          display_name: properties.display_name,
          prefer_claude: { type: 'boolean', title: 'Prefer Claude', default: false }
        }
      });
    } else if (properties) {
      expect(schema).toEqual({ ...rest, properties: expect.objectContaining(properties) });
    } else {
      expect(schema).toEqual(historical);
    }
  }
  const bc = JSON.parse(await readFile('openapi/broadcasts.json'));
  for (const [p,v] of Object.entries(bc.paths)) expect(source.paths[p]).toEqual(v);
  const broken = structuredClone(source); delete broken.components.schemas.TimelineEvent;
  expect(() => projectBilling(broken)).toThrow('Unresolved');
});
