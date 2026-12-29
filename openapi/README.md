# Pinned FastAPI contract

The owner-provided L5 R02 export is the historical base of the pinned input. It accompanies VM121 source
`c53b7934575a518e0cc776719e237679b0e3ed23`, tree
`d04d4b0f95b01735543a6a55379d08141c22d8fc`, schema `0027_personal_mail_kinds`.

- OpenAPI 3.1.0, 92 paths, 102 operations, 133 schemas
- Raw SHA-256 `f57f6528cd579fdbfc5cb20cff565a4bfa308054317071b4c1c49ce62af1a457`
- Canonical SHA-256 `619d37c352e7a060cbe5196f55f795c682f86570e360d62d969d849b885f82d6`

`B4.provenance.txt` records the prior pin.

After a deliberate verified import, run `npm run generate:api`. This command fails closed on a pin mismatch and uses the installed `@hey-api/openapi-ts` with `openapi-ts.config.ts` to generate types, Fetch client infrastructure, and SDK bindings in `packages/api/src/generated`. Never edit generated files manually.

## L8B/L8C Admin workspace

The owner-provided handoff subset (raw SHA-256
`9a97c2132c50dbbfaaad1dcfc1ed94e86587744e81cc3420a90a167bb7eef686`) adds two GETs and
the `ActorEvent`, `CohortResponse`, and `UserWorkspace` schemas to the L5 input.
All overlapping schemas and the existing user PATCH and DELETE match the base.
VM121 source `468ac71fc8c69e9f13e4b117f501a53a299c3028`, tree
`68079e9d5ec30fe6be41041e45c028ab8a83bfe3`, schema 0027.

- OpenAPI 3.1.0, 93 paths, 104 operations, 136 schemas
- Merged raw SHA-256 `afad0b3c69eb8515e37a184ffe60f97ad5f2ce63304684c7e17f3ab62833efd4`
- Canonical SHA-256 `cff7d42e2a9558e14253fc8036cd744f1329ae7d052e538af8019ee9970d382f`
- Billing projection is byte-identical to the L5 pin.

## B7C Admin broadcasts supplement

`broadcasts.json` is the unchanged owner-provided offline export
`WG_PAID_MGTS_ADMIN_BROADCAST_V2_OPENAPI_OFFLINE_20261025.json`, associated with
VM121 commit `e5fccb9c809bf20c94e505ce08ae07d5eb8dc31b`.
It contains seven paths/eight operations and six schemas (OpenAPI 3.1.0).
Raw SHA-256: `41024f4eafc734285629f7c4fb8e192df043f431d917500d9861aeeaad74163f`.
The generator verifies this hash and generates an isolated supplement in
`packages/api/src/generated-broadcasts`; the supplement remains separately pinned.
Only broadcast SDK functions and domain types are re-exported from the API package.

The matching VM121 source was inspected read-only from the provided
`WG_PAID_MGTS_LATEST_20261026-083538.zip` handoff (source archive
`wg-paid-vm121-e5fccb9c809b.tar.gz`), without accessing production.
`services/admin_broadcast.py` enforces 200 Unicode characters after trim,
rejects subject control characters/body NUL, and defines the 15-minute draft TTL.
The OpenAPI input's structural 220-character subject limit remains unchanged.
`api/admin_broadcasts.py` permits pause from queued/sending and resume from paused;
`services/admin_broadcast_worker.py` also defines completed/completed_with_uncertain
and pending/in_flight/smtp_accepted/uncertain/skipped recipient counters.
Unknown states remain visible with their original names and have no action buttons.

## Admin Billing

The generator verifies the deterministic four-GET, 17-schema `billing.json` projection
of the L5 input. Applications use `@wg-paid/api/billing`.
`VM121.billing-r01a.source.json` and `Billing-R01A.provenance.txt` preserve the historical import.

## L9A Admin campaign quantity

The L9A input was the verbatim offline `openapi-target.json` supplied in
`L9A_CODEX_FRONTEND_HANDOFF.zip`. Its canonical hash was confirmed by the
production postcheck for `STEP_050M07P29L9A_R02_VM121_BULK_TRIAL_QUANTITY`
(PASS, RC=0). VM121 source `c1310c5eff88bf0483809ec0b523254dc00d6dda`,
tree `b612465d7ffec436230b57657ee29cf4b9216a10`, migration `0028_bulk_trial_quantity`.

- OpenAPI 3.1.0, 93 paths, 104 operations, 136 schemas
- Raw SHA-256 `874d7c016af4d13c6f3245e37b1c1bdc61dc2a2fec018a98aead21c2d37ec0cb`
- Canonical SHA-256 `9f82a0bd5bc44165924f78d4aee6ed87ee99e6c433aa064bf3a1d4fb3a8b5cce`
- The only schema changes add optional `wireguard_profile_limit` to
  `AdminBulkInviteCreateRequest` and required `wireguard_profile_limit` to
  `AdminBulkInviteSummary`. The Billing projection remains byte-identical.

## L9B Access own invitation history

The L9B input is the verbatim offline `openapi-target.json` supplied in
`L9B_CODEX_FRONTEND_HANDOFF.zip`. Its canonical hash was confirmed by
`STEP_050M07P29L9B_R01_VM121_OWN_INVITATION_HISTORY` (PASS, RC=0).
VM121 source `3d8cf6cf92da4a12b89fa38789047dda149d9399`, tree
`085ea8f9bd43b452d384aabc6429522db6840561`, migration `0028_bulk_trial_quantity`.

- OpenAPI 3.1.0, 93 paths, 104 operations, 139 schemas
- Raw SHA-256 `86a36a7e67eff8853a5940eae097f08cde79b046334ffcf2a52f2bb36e0b8cb1`
- Canonical SHA-256 `9293e5a7176aaf1fb334b121f744c4e73df32170f99bbad25a712cd8d1aec309`
- GET `/v2/account/referrals` keeps its default array response and adds an explicit
  paginated mode using `ReferralInviteHistoryPage`, `ReferralInviteHistoryItem`,
  and `ReferralInviteOutcome`. All other operations and existing schemas match L9A.
  The Billing and broadcasts inputs and generated bindings match L9A byte for byte.

## DR2E3 Admin backup monitoring

The current input is the source-derived candidate supplied in
`DR2E3_CODEX_TASK_INPUT.zip`. It extends L9B with optional nullable
`AdminCapacitySnapshot.backups` and five `AdminBackup*` schemas from VM121
`ad4a1b29edfcfc011647d375e7aa557bb536be87`. The remaining document is
canonically identical to the L9B input. The candidate awaits comparison with
the live contract at the deployment gate.

- OpenAPI 3.1.0, 93 paths, 104 operations, 144 schemas
- Raw SHA-256 `db9c537acd302a1af21447b4b450ca2613bdbbc790c20bb5376d5e33da20e2d5`
- Canonical SHA-256 `19c34cb6ec1940653af87824cbe4ad49dde2d1b3a91e14e49807ae7b90c69158`

## CM1E Admin physical capacity

`openapi.json` is the byte-for-byte source-derived candidate supplied in
`CM1E_CODEX_TASK_INPUT.zip`. It extends the accepted DR2E3 R02 live-equivalent
contract with optional nullable `AdminCapacitySnapshot.physical_links` and six
`AdminPhysicalCapacity*` schemas. The remaining schemas, paths and operations
match that R02 reference. The candidate was generated offline from accepted
VM121 models. A separate live comparison is required for release.

- OpenAPI 3.1.0, 93 paths, 104 operations, 150 schemas
- Raw SHA-256 `20e2f7d38078d9622f618736d97206d5c77c49ad6438714600ab65a7c89604ff`
- Canonical SHA-256 `ca1231144db355d20aab321f587135f38e12cf01d0d9bcff47bc7c8b1386cf89`
- DR2E3 R02 live-equivalent canonical SHA-256 `3e450577575d2ebe27af44d27a6cf81e4fa47ac705adb35f4dad79568230af48`

The SMART 196 extension adds optional `AdminBackupSmart.attribute_196` to carry normalized SMART value, worst, threshold and status. The legacy `reallocation_events` wire value remains raw SMART 196.

## Claude Preference R01

The app schema adds the default-OFF account setting, bounded agent projection
and optional compatibility fields for the existing private selector catalog.
The Billing and Broadcasts projections retain their existing source pins.

- OpenAPI 3.1.0, 94 paths, 105 operations, 151 schemas
- Raw SHA-256 `1635a372bb4c31017a0bb6cd358a868f60fd3004265203f1d37280bcd3d3e406`
- Canonical SHA-256 `c4364949f93f490609571394b93c316ff92ef5272d437d2943c2dfdc02f6a4ae`
