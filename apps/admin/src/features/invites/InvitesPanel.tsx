import { UserIdentityLink } from '../userWorkspace/UserIdentityLink';
import { InvitationCohortDialog } from '../invitationSources/InvitationCohortDialog';
import type { CohortSource } from '../invitationSources/useInvitationCohort';
import { isUserUuid } from '../userWorkspace/userUuid';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminInviteRequest, AdminInviteSummary, AdminPlanSummary } from '@wg-paid/api';
import { ModalDialog } from '../../components/ModalDialog';
import { StatusBadge } from '../../components/StatusBadge';
import {
  AdminApiError,
  type InviteOrigin,
  createInvite,
  isUnauthorized,
  loadInvites,
  loadPlans,
  reissueInviteShareLink,
  resendAdminInvite,
  revokeInvite,
  updateInviteRecipient,
  updateInviteWireGuardLimit
} from '../../lib/adminApi';
import { BulkInviteCampaigns } from './BulkInviteCampaigns';
import { InviteOriginFilters } from './InviteOriginFilters';
import { filterInvitesByOrigin } from './inviteDomain';
import inviteStyles from './Invites.module.css';
import styles from '../../app/Admin.module.css';

interface InvitesPanelProps {
  active: boolean;
  onSessionExpired: () => void;
}

interface EphemeralInviteToken {
  source: 'create' | 'reissue';
  token: string;
}

type CopyFeedback = 'copied' | 'error';

interface InviteRowProps {
  invite: AdminInviteSummary;
  mutationPending: boolean;
  planName: (id: string | null) => string;
  shareToken?: string;
  copyFeedback?: CopyFeedback;
  onCohort: (source: CohortSource) => void;
  onChangeLimit?: (invite: AdminInviteSummary) => void;
  onChangeRecipient?: (invite: AdminInviteSummary) => void;
  onCopy?: (inviteId: string, token: string) => void;
  onReissue?: (inviteId: string) => void;
  onResend?: (inviteId: string) => void;
  onRevoke?: (inviteId: string) => void;
}

const plansKey = ['admin', 'plans'] as const;
const invitesKey = ['admin', 'invites'] as const;
const defaultOrigins: Array<InviteOrigin> = ['user', 'admin'];

type QuantityBounds =
  | { kind: 'commercial'; min: number; max: number }
  | { kind: 'noncommercial'; min: 0; max?: undefined }
  | { kind: 'invalid'; message: string };

function quantityBounds(plan: AdminPlanSummary | undefined): QuantityBounds {
  if (!plan) return { kind: 'invalid', message: 'Plan quantity rules are unavailable.' };
  const min = plan.commercial_min_quantity;
  const max = plan.commercial_max_quantity;
  if (min === null && max === null) return { kind: 'noncommercial', min: 0 };
  if (!Number.isInteger(min) || !Number.isInteger(max) || min! < 1 || max! < min!) {
    return { kind: 'invalid', message: 'This plan has invalid Commercial quantity bounds.' };
  }
  return { kind: 'commercial', min: min!, max: max! };
}

function defaultQuantity(plan: AdminPlanSummary) {
  const bounds = quantityBounds(plan);
  return bounds.kind === 'commercial'
    ? Math.min(bounds.max, Math.max(bounds.min, plan.default_wireguard_limit))
    : plan.default_wireguard_limit;
}

function quantityIsValid(value: number, bounds: QuantityBounds) {
  return bounds.kind !== 'invalid' && Number.isInteger(value) && value >= bounds.min
    && (bounds.kind !== 'commercial' || value <= bounds.max);
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'No expiration';
}

function inviteShortCode(inviteId: string) {
  return inviteId.replaceAll('-', '').slice(0, 8).toUpperCase();
}

function shareUrl(inviteId: string, token: string) {
  return `https://access.secret-studio.ru/invite#token=${encodeURIComponent(token)}&invite=${encodeURIComponent(inviteId)}`;
}

function createdBy(invite: AdminInviteSummary) {
  if (invite.created_by_kind === 'admin_secret' || invite.created_by_kind === 'admin_user' || invite.created_by_kind === 'admin') {
    return 'Admin';
  }
  const label = invite.created_by_label?.trim();
  if (label) return label;
  return invite.created_by_user_id ? 'Account user' : 'Unknown';
}

function withoutToken(current: Map<string, EphemeralInviteToken>, inviteId: string) {
  if (!current.has(inviteId)) return current;
  const next = new Map(current);
  next.delete(inviteId);
  return next;
}

function InviteGridHeader() {
  return <div className={inviteStyles.inviteGridHeader} aria-label="Invite columns">
    {['Invite', 'Source', 'Recipient', 'Plan', 'Timing', 'Limits', 'Status', 'Actions'].map((column) => <span key={column}>{column}</span>)}
  </div>;
}

function InviteRow({
  invite,
  mutationPending,
  planName,
  shareToken,
  copyFeedback,
  onCohort,
  onChangeLimit,
  onChangeRecipient,
  onCopy,
  onReissue,
  onResend,
  onRevoke
}: InviteRowProps) {
  const visibleEmail = invite.pending_email || invite.intended_email || 'Transferable invite';
  const transferable = !invite.intended_email && !invite.pending_email;
  const campaignChild = invite.origin === 'campaign';
  const url = shareToken && invite.state === 'active' && transferable ? shareUrl(invite.invite_id, shareToken) : null;
  return (
    <article className={inviteStyles.inviteGridRow}>
      <div className={inviteStyles.inviteCell} data-invite-cell="Invite">
        <strong>Invite {inviteShortCode(invite.invite_id)}</strong>
      </div>
      <div className={inviteStyles.inviteCell} data-invite-cell="Source">
        <span className={`${inviteStyles.originBadge} ${campaignChild ? inviteStyles.campaignOrigin : ''}`}>{campaignChild ? 'Campaign' : invite.origin}</span>
        <span className={inviteStyles.secondaryValue}>{campaignChild ? invite.bulk_campaign_label || 'Unknown campaign' : <><span>Created by</span> <UserIdentityLink id={invite.created_by_user_id}>{createdBy(invite)}</UserIdentityLink></>}</span>
        {invite.origin === 'user' && isUserUuid(invite.created_by_user_id) ? <button className={styles.secondaryButton} type="button" onClick={() =>
          onCohort({ origin: 'user', source_id: invite.created_by_user_id!, label: createdBy(invite), secondary_label: null })
        }>Статистика приглашений</button> : null}
        {campaignChild && isUserUuid(invite.bulk_campaign_id) ? <button className={styles.secondaryButton} type="button" onClick={() =>
          onCohort({ origin: 'campaign', source_id: invite.bulk_campaign_id!, label: invite.bulk_campaign_label || 'Кампания', secondary_label: null })
        }>Статистика кампании</button> : null}
      </div>
      <div className={inviteStyles.inviteCell} data-invite-cell="Recipient">
        <strong title={visibleEmail}>{visibleEmail}</strong>
        <span className={inviteStyles.secondaryValue}>Bound email: <span>{invite.intended_email && invite.pending_email && invite.pending_email !== invite.intended_email ? invite.intended_email : '—'}</span></span>
      </div>
      <div className={inviteStyles.inviteCell} data-invite-cell="Plan">
        <strong>{planName(invite.plan_id)}</strong>
      </div>
      <div className={inviteStyles.inviteCell} data-invite-cell="Timing">
        <span>Created <span>{formatDate(invite.created_at)}</span></span>
        <span className={inviteStyles.secondaryValue}>Invite expires <span>{formatDate(invite.expires_at)}</span></span>
        <span className={inviteStyles.secondaryValue}><span>Registration email issued</span>: <span>{invite.magic_link_sent_at ? formatDate(invite.magic_link_sent_at) : '—'}</span></span>
        <span className={inviteStyles.secondaryValue}><span>Current link expires</span>: <span>{invite.magic_link_expires_at ? formatDate(invite.magic_link_expires_at) : '—'}</span></span>
        <span className={inviteStyles.secondaryValue}>Resend available: <span>{invite.resend_available_at ? invite.can_resend ? 'Now' : formatDate(invite.resend_available_at) : '—'}</span></span>
      </div>
      <div className={inviteStyles.inviteCell} data-invite-cell="Limits">
        <span><span>{invite.wireguard_profile_limit}</span> configurations</span>
        <span className={inviteStyles.secondaryValue}>{invite.trial_days !== null ? `Trial: ${invite.trial_days} days` : '—'}</span>
      </div>
      <div className={inviteStyles.inviteCell} data-invite-cell="Status"><StatusBadge status={invite.state} /></div>
      <div className={`${inviteStyles.inviteCell} ${styles.inviteActions}`} data-invite-cell="Actions">
      {onResend || onChangeRecipient || onChangeLimit || onReissue || onRevoke ? (
        <>
          {invite.can_resend && onResend ? <button className={styles.secondaryButton} disabled={mutationPending} type="button" onClick={() => onResend(invite.invite_id)}>Resend email</button> : null}
          {invite.can_change_email && onChangeRecipient ? <button className={styles.secondaryButton} disabled={mutationPending} type="button" onClick={() => onChangeRecipient(invite)}>Change recipient</button> : null}
          {transferable && invite.can_reissue_share_link && onReissue ? <button className={styles.secondaryButton} disabled={mutationPending} type="button" onClick={() => onReissue(invite.invite_id)}>Reissue share link</button> : null}
          {onChangeLimit ? <button className={styles.secondaryButton} disabled={mutationPending} type="button" onClick={() => onChangeLimit(invite)}>Change configuration limit</button> : null}
          {invite.can_revoke && onRevoke ? (
            <button
              aria-label={`Revoke invite ${inviteShortCode(invite.invite_id)}`}
              className={styles.dangerTextButton}
              disabled={mutationPending}
              type="button"
              onClick={() => onRevoke(invite.invite_id)}
            >Revoke</button>
          ) : null}
        </>
      ) : <span>—</span>}
      </div>
      {url && onCopy ? (
        <div className={styles.inviteShareLink}>
          <code title={url}>{url}</code>
          <button aria-label={`Copy invite ${inviteShortCode(invite.invite_id)}`} className={styles.secondaryButton} disabled={mutationPending} type="button" onClick={() => onCopy(invite.invite_id, shareToken!)}>
            {copyFeedback === 'copied' ? 'Copied' : copyFeedback === 'error' ? 'Copy failed' : 'Copy'}
          </button>
        </div>
      ) : null}
    </article>
  );
}

export function InvitesPanel({ active, onSessionExpired }: InvitesPanelProps) {
  const queryClient = useQueryClient();
  const [planId, setPlanId] = useState('');
  const [profileLimit, setProfileLimit] = useState(0);
  const [trialDays, setTrialDays] = useState('');
  const [email, setEmail] = useState('');
  const [recipientReferralsEnabled, setRecipientReferralsEnabled] = useState(true);
  const [recipientReferralLimit, setRecipientReferralLimit] = useState('3');
  const [cohort, setCohort] = useState<CohortSource | null>(null);
  useEffect(() => { if (!active) setCohort(null); }, [active]);
  const [origins, setOrigins] = useState<Array<InviteOrigin>>(defaultOrigins);
  const [ephemeralTokens, setEphemeralTokens] = useState<Map<string, EphemeralInviteToken>>(() => new Map());
  const [copyFeedback, setCopyFeedback] = useState<Map<string, CopyFeedback>>(() => new Map());
  const copyTimers = useRef(new Map<string, number>());
  const copyEpochs = useRef(new Map<string, number>());
  const [status, setStatus] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [recipientTarget, setRecipientTarget] = useState<AdminInviteSummary | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [limitTarget, setLimitTarget] = useState<AdminInviteSummary | null>(null);
  const [limitDraft, setLimitDraft] = useState(0);
  const plansQuery = useQuery({ queryKey: plansKey, queryFn: loadPlans, retry: false });
  const invitesQuery = useQuery({
    queryKey: [...invitesKey, origins],
    queryFn: ({ signal }) => loadInvites(origins, signal),
    enabled: active && origins.length > 0,
    refetchInterval: active ? 5000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false
  });

  useEffect(() => {
    if (!active) void queryClient.cancelQueries({ queryKey: invitesKey });
  }, [active, queryClient]);

  useEffect(() => () => {
    for (const timer of copyTimers.current.values()) window.clearTimeout(timer);
    copyTimers.current.clear();
    copyEpochs.current.clear();
  }, []);

  const selectPlan = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    const selected = plansQuery.data?.find((plan) => plan.id === nextPlanId);
    if (selected) {
      setProfileLimit(defaultQuantity(selected));
      setTrialDays(selected.trial_days === null ? '' : String(selected.trial_days));
    } else {
      setTrialDays('');
    }
  };

  useEffect(() => {
    if (planId || !plansQuery.data?.[0]) return;
    setPlanId(plansQuery.data[0].id);
    setProfileLimit(defaultQuantity(plansQuery.data[0]));
    setTrialDays(plansQuery.data[0].trial_days === null ? '' : String(plansQuery.data[0].trial_days));
  }, [planId, plansQuery.data]);

  useEffect(() => {
    if (isUnauthorized(plansQuery.error) || isUnauthorized(invitesQuery.error)) onSessionExpired();
  }, [invitesQuery.error, onSessionExpired, plansQuery.error]);

  useEffect(() => {
    if (!invitesQuery.data) return;
    setEphemeralTokens((current) => {
      let next = current;
      for (const inviteId of current.keys()) {
        const invite = invitesQuery.data.find((item) => item.invite_id === inviteId);
        if (!invite || invite.state !== 'active' || invite.intended_email || invite.pending_email) {
          if (next === current) next = new Map(current);
          next.delete(inviteId);
        }
      }
      return next;
    });
  }, [invitesQuery.data]);

  const refreshInvites = () => queryClient.invalidateQueries({ queryKey: invitesKey });
  const mutationError = async (error: unknown, fallback: string) => {
    if (isUnauthorized(error)) onSessionExpired();
    else if (error instanceof AdminApiError && error.status === 429) setStatus('Resend is still in cooldown. Current invite state was refreshed.');
    else if (error instanceof AdminApiError && error.status === 409) setStatus('The invite is no longer mutable. Current invite state was refreshed.');
    else setStatus(error instanceof Error ? error.message : fallback);
    await refreshInvites();
  };

  const createMutation = useMutation({
    mutationFn: async (request: AdminInviteRequest) => {
      const result = await createInvite(request);
      if (!request.intended_email) {
        setEphemeralTokens((current) => new Map(current).set(result.invite_id, {
          source: 'create',
          token: result.invite_token
        }));
      }
      return {
        emailSent: result.email_sent,
        intendedEmail: request.intended_email ?? null
      };
    },
    onSuccess: async (result) => {
      setEmail('');
      setStatus(result.intendedEmail
        ? result.emailSent
          ? `Invite created; registration email sent to ${result.intendedEmail}.`
          : `Invite created for ${result.intendedEmail}, but mail delivery was not confirmed.`
        : 'Transferable invite created. Copy its registration URL from Active Invites.');
      await refreshInvites();
    },
    onError: (error) => void mutationError(error, 'Unable to create invite.')
  });

  const revokeMutation = useMutation({
    mutationFn: revokeInvite,
    onSuccess: async (_result, inviteId) => {
      setEphemeralTokens((current) => withoutToken(current, inviteId));
      setRevokeTarget(null);
      setStatus('Invite revoked.');
      await refreshInvites();
    },
    onError: (error) => { setRevokeTarget(null); void mutationError(error, 'Unable to revoke invite.'); }
  });

  const resendMutation = useMutation({
    mutationFn: resendAdminInvite,
    onSuccess: async () => {
      setStatus('Registration email resend requested; current lifecycle was refreshed.');
      await refreshInvites();
    },
    onError: (error) => void mutationError(error, 'Unable to resend the registration email.')
  });

  const reissueMutation = useMutation({
    mutationFn: async (inviteId: string) => {
      const result = await reissueInviteShareLink(inviteId);
      setEphemeralTokens((current) => new Map(current).set(result.invite_id, {
        source: 'reissue',
        token: result.invite_token
      }));
      return result.invite_id;
    },
    onSuccess: async () => {
      setStatus('Share link reissued. Copy the new URL; the previous share link no longer works.');
      await refreshInvites();
    },
    onError: (error) => void mutationError(error, 'Unable to reissue the share link.')
  });

  const recipientMutation = useMutation({
    mutationFn: ({ inviteId, nextEmail }: { inviteId: string; nextEmail: string | null }) => updateInviteRecipient(inviteId, nextEmail),
    onSuccess: async (result, variables) => {
      setEphemeralTokens((current) => withoutToken(current, variables.inviteId));
      setRecipientTarget(null);
      setStatus(variables.nextEmail
        ? `Recipient changed to ${variables.nextEmail}; current lifecycle was refreshed.`
        : 'Recipient cleared. Reissue a share link before manual sharing.');
      await refreshInvites();
      return result;
    },
    onError: (error) => { setRecipientTarget(null); void mutationError(error, 'Unable to change the invite recipient.'); }
  });

  const limitMutation = useMutation({
    mutationFn: ({ inviteId, nextLimit }: { inviteId: string; nextLimit: number }) => updateInviteWireGuardLimit(inviteId, nextLimit),
    onSuccess: async (_result, variables) => {
      setLimitTarget(null);
      setStatus(`Configuration limit changed to ${variables.nextLimit}.`);
      await refreshInvites();
    },
    onError: (error) => { setLimitTarget(null); void mutationError(error, 'Unable to change the configuration limit.'); }
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const referralLimit = Number(recipientReferralLimit);
    const selectedPlan = plansQuery.data?.find((plan) => plan.id === planId);
    const bounds = quantityBounds(selectedPlan);
    const trialApplicable = selectedPlan?.trial_days !== null && selectedPlan?.trial_days !== undefined;
    const numericTrialDays = Number(trialDays);
    if (!planId || createMutation.isPending || !quantityIsValid(profileLimit, bounds)
      || !/^\d+$/.test(recipientReferralLimit) || !Number.isInteger(referralLimit)
      || (trialApplicable && (!/^\d+$/.test(trialDays) || !Number.isInteger(numericTrialDays)
        || numericTrialDays < 1 || numericTrialDays > 30))) return;
    setStatus('Creating invite…');
    createMutation.mutate({
      intended_email: email.trim() || null,
      plan_id: planId,
      recipient_referral_limit: referralLimit,
      recipient_referrals_enabled: recipientReferralsEnabled,
      trial_days: trialApplicable ? numericTrialDays : null,
      wireguard_profile_limit: profileLimit
    });
  };

  const copyUrl = async (inviteId: string, token: string) => {
    const existing = copyTimers.current.get(inviteId);
    if (existing) window.clearTimeout(existing);
    const epoch = (copyEpochs.current.get(inviteId) ?? 0) + 1;
    copyEpochs.current.set(inviteId, epoch);
    let feedback: CopyFeedback = 'copied';
    try {
      await navigator.clipboard.writeText(shareUrl(inviteId, token));
      setStatus('Registration URL copied.');
    } catch {
      feedback = 'error';
      setStatus('Copy failed; select the URL manually.');
    }
    if (copyEpochs.current.get(inviteId) !== epoch) return;
    setCopyFeedback((current) => new Map(current).set(inviteId, feedback));
    const timer = window.setTimeout(() => {
      setCopyFeedback((current) => {
        const next = new Map(current);
        next.delete(inviteId);
        return next;
      });
      copyTimers.current.delete(inviteId);
    }, 1800);
    copyTimers.current.set(inviteId, timer);
  };

  const planName = (id: string | null) => {
    const plan = plansQuery.data?.find((item) => item.id === id);
    return plan ? `${plan.display_name} (${plan.code})` : id ?? 'Unknown plan';
  };

  const visibleInvites = filterInvitesByOrigin(invitesQuery.data ?? [], origins);
  const selectedPlan = plansQuery.data?.find((plan) => plan.id === planId);
  const selectedBounds = quantityBounds(selectedPlan);
  const limitPlan = limitTarget?.plan_id ? plansQuery.data?.find((plan) => plan.id === limitTarget.plan_id) : undefined;
  const limitBounds: QuantityBounds = limitTarget?.plan_id === null
    ? { kind: 'noncommercial', min: 0 }
    : quantityBounds(limitPlan);
  const trialApplicable = selectedPlan?.trial_days !== null && selectedPlan?.trial_days !== undefined;
  const trialValid = !trialApplicable || (/^\d+$/.test(trialDays)
    && Number.isInteger(Number(trialDays)) && Number(trialDays) >= 1 && Number(trialDays) <= 30);
  const activeInvites = visibleInvites
    .filter((item) => item.state === 'active' || item.state === 'awaiting_confirmation')
    .sort((first, second) => (
      Date.parse(second.created_at) - Date.parse(first.created_at)
      || first.invite_id.localeCompare(second.invite_id)
    ));
  const archivedInvites = visibleInvites
    .filter((item) => item.state === 'used' || item.state === 'revoked' || item.state === 'expired');
  const mutationPending = createMutation.isPending || revokeMutation.isPending || resendMutation.isPending
    || reissueMutation.isPending || recipientMutation.isPending || limitMutation.isPending;

  return (
    <section className={`${styles.sectionCard} ${styles.dataPanel} ${inviteStyles.invitesPanel}`} id="invites" aria-labelledby="invites-title">
      <div className={styles.sectionHeading}>
        <div><p className={styles.eyebrow}>Access onboarding</p><h2 id="invites-title">Invites</h2></div>
        {invitesQuery.data ? <span className={styles.count}>{activeInvites.length}</span> : null}
      </div>


      <div className={inviteStyles.inviteControls}>
        <h3 className={inviteStyles.createInviteHeading}>Create Invite</h3>
        <form aria-label="Create Invite" className={`${styles.inviteForm} ${inviteStyles.ordinaryInviteForm} ${trialApplicable ? inviteStyles.ordinaryInviteFormWithTrial : inviteStyles.ordinaryInviteFormWithoutTrial}`} onSubmit={submit}>
          <label className={`${styles.field} ${inviteStyles.invitePlanField}`}>
            <span>Plan</span>
            <select required value={planId} disabled={plansQuery.isPending || createMutation.isPending} onChange={(event) => selectPlan(event.target.value)}>
              {plansQuery.data?.map((plan) => <option key={plan.id} value={plan.id}>{plan.display_name} ({plan.code})</option>)}
            </select>
          </label>
          <label className={`${styles.field} ${inviteStyles.inviteConfigurationsField}`}>
            <span>Number of configurations</span>
            <input
              min={selectedBounds.kind === 'invalid' ? undefined : selectedBounds.min}
              max={selectedBounds.kind === 'commercial' ? selectedBounds.max : undefined}
              required
              step="1"
              type="number"
              value={profileLimit}
              disabled={createMutation.isPending || selectedBounds.kind === 'invalid'}
              onChange={(event) => setProfileLimit(event.target.valueAsNumber)}
            />
            {selectedBounds.kind === 'invalid' ? <small className={styles.fieldError}>{selectedBounds.message}</small> : null}
          </label>
          {trialApplicable ? (
            <label className={`${styles.field} ${inviteStyles.inviteTrialField}`}>
              <span>Trial days</span>
              <input
                aria-label="Trial days"
                inputMode="numeric"
                max="30"
                min="1"
                required
                step="1"
                type="number"
                value={trialDays}
                disabled={createMutation.isPending}
                onChange={(event) => setTrialDays(event.target.value)}
              />
            </label>
          ) : null}
          <label className={`${styles.field} ${inviteStyles.inviteEmailField}`}>
            <span>Email (optional)</span>
            <input
              autoComplete="off"
              placeholder="Leave blank to create a transferable URL for manual sharing"
              type="email"
              value={email}
              disabled={createMutation.isPending}
              onChange={(event) => setEmail(event.target.value)}
            />
            {email.trim() ? <small>The backend sends a registration email directly.</small> : null}
          </label>
          <label className={inviteStyles.inviteReferralToggle}>
            <input
              checked={recipientReferralsEnabled}
              type="checkbox"
              onChange={(event) => setRecipientReferralsEnabled(event.target.checked)}
            /> Allow invitations
          </label>
          <label className={`${styles.field} ${inviteStyles.inviteReferralLimitField}`}>
            <span>Active invitation limit</span>
            <input
              aria-label="Active invitation limit"
              inputMode="numeric"
              min="0"
              required
              step="1"
              type="number"
              value={recipientReferralLimit}
              onChange={(event) => setRecipientReferralLimit(event.target.value)}
            />
            <small>0 = unlimited.</small>
          </label>
          <button
            className={`${styles.primaryButton} ${inviteStyles.inviteCreateAction}`}
            disabled={!planId || createMutation.isPending || !quantityIsValid(profileLimit, selectedBounds)
              || !/^\d+$/.test(recipientReferralLimit) || !Number.isInteger(Number(recipientReferralLimit)) || !trialValid}
            type="submit"
          >
            {createMutation.isPending ? 'Creating…' : 'Create invite'}
          </button>
        </form>

        <p className={styles.statusLine} role="status" aria-live="polite">
          {status || (!origins.length ? 'No invite origins selected.' : invitesQuery.isPending ? 'Loading invites…' : invitesQuery.isError ? 'Unable to load invites.' : visibleInvites.length ? `${activeInvites.length} active invite(s).` : 'No invites.')}
        </p>

        <BulkInviteCampaigns onCohort={setCohort} active={active} onSessionExpired={onSessionExpired} plans={plansQuery.data} />
      </div>

      <div className={`${styles.dataSection} ${inviteStyles.inviteRecords}`}>
        <div className={inviteStyles.inviteRecordsHeading}>
          <h3 id="active-invites-title">Active Invites</h3>
          <InviteOriginFilters value={origins} onChange={setOrigins} />
        </div>
        <div className={`${styles.dataViewport} ${inviteStyles.inviteViewport}`} aria-label="Invite records">
          <div className={inviteStyles.inviteTable}>
            <section className={styles.inviteList} aria-labelledby="active-invites-title">
              <InviteGridHeader />
              {activeInvites.length ? activeInvites.map((item) => {
                const campaignChild = item.origin === 'campaign';
                return (
                <InviteRow
                  invite={item}
                  onCohort={setCohort}
                  key={item.invite_id}
                  mutationPending={mutationPending}
                  planName={planName}
                  shareToken={ephemeralTokens.get(item.invite_id)?.token}
                  copyFeedback={copyFeedback.get(item.invite_id)}
                  onChangeLimit={item.origin === 'admin' ? (target) => { setLimitTarget(target); setLimitDraft(target.wireguard_profile_limit); } : undefined}
                  onChangeRecipient={campaignChild ? undefined : (target) => { setRecipientTarget(target); setRecipientEmail(target.pending_email ?? target.intended_email ?? ''); }}
                  onCopy={(inviteId, token) => void copyUrl(inviteId, token)}
                  onReissue={campaignChild ? undefined : (inviteId) => reissueMutation.mutate(inviteId)}
                  onResend={campaignChild ? undefined : (inviteId) => resendMutation.mutate(inviteId)}
                  onRevoke={campaignChild ? undefined : setRevokeTarget}
                />
                );
              }) : (invitesQuery.data || !origins.length) ? <p className={styles.emptyState}>No active invites.</p> : null}
            </section>

            <details className={styles.inviteArchive}>
              <summary>Archive ({archivedInvites.length})</summary>
              <div className={styles.inviteList} aria-label="Archived invites">
                <InviteGridHeader />
                {archivedInvites.map((item) => <InviteRow onCohort={setCohort} invite={item} key={item.invite_id} mutationPending={false} planName={planName} />)}
              </div>
            </details>
          </div>
        </div>
      </div>

      {active && cohort ? <InvitationCohortDialog source={cohort} close={() => setCohort(null)} onSessionExpired={onSessionExpired} /> : null}

      {recipientTarget ? (
        <ModalDialog closeDisabled={recipientMutation.isPending} title="Change invite recipient" onClose={() => !recipientMutation.isPending && setRecipientTarget(null)}>
          <label className={styles.field}><span>Email</span><input autoComplete="off" type="email" value={recipientEmail} onChange={(event) => setRecipientEmail(event.target.value)} /></label>
          <p>Setting an email issues a new registration link. Clearing it returns the invite to transferable/manual-link semantics, but a new share link must be reissued.</p>
          <div className={styles.dialogActions}>
            <button className={styles.secondaryButton} disabled={recipientMutation.isPending} type="button" onClick={() => recipientMutation.mutate({ inviteId: recipientTarget.invite_id, nextEmail: null })}>Clear recipient</button>
            <button className={styles.primaryButton} disabled={recipientMutation.isPending || !recipientEmail.trim()} type="button" onClick={() => recipientMutation.mutate({ inviteId: recipientTarget.invite_id, nextEmail: recipientEmail.trim() })}>Save recipient</button>
          </div>
        </ModalDialog>
      ) : null}

      {limitTarget ? (
        <ModalDialog closeDisabled={limitMutation.isPending} title="Change configuration limit" onClose={() => !limitMutation.isPending && setLimitTarget(null)}>
          <label className={styles.field}>
            <span>Number of configurations</span>
            <input
              min={limitBounds.kind === 'invalid' ? undefined : limitBounds.min}
              max={limitBounds.kind === 'commercial' ? limitBounds.max : undefined}
              required
              step="1"
              type="number"
              value={limitDraft}
              disabled={limitBounds.kind === 'invalid'}
              onChange={(event) => setLimitDraft(event.target.valueAsNumber)}
            />
          </label>
          {limitBounds.kind === 'invalid' ? <p className={styles.fieldError} role="alert">{limitBounds.message}</p> : null}
          <div className={styles.dialogActions}>
            <button className={styles.secondaryButton} disabled={limitMutation.isPending} type="button" onClick={() => setLimitTarget(null)}>Cancel</button>
            <button className={styles.primaryButton} disabled={limitMutation.isPending || !quantityIsValid(limitDraft, limitBounds)} type="button" onClick={() => limitMutation.mutate({ inviteId: limitTarget.invite_id, nextLimit: limitDraft })}>Save limit</button>
          </div>
        </ModalDialog>
      ) : null}

      {revokeTarget ? (
        <ModalDialog closeDisabled={revokeMutation.isPending} title="Revoke invite?" onClose={() => !revokeMutation.isPending && setRevokeTarget(null)}>
          <p>This registration URL will stop working. Existing accounts are not affected.</p>
          <div className={styles.dialogActions}>
            <button className={styles.secondaryButton} disabled={revokeMutation.isPending} type="button" onClick={() => setRevokeTarget(null)}>Cancel</button>
            <button className={styles.dangerButton} disabled={revokeMutation.isPending} type="button" onClick={() => revokeMutation.mutate(revokeTarget)}>{revokeMutation.isPending ? 'Revoking…' : 'Revoke invite'}</button>
          </div>
        </ModalDialog>
      ) : null}
    </section>
  );
}
