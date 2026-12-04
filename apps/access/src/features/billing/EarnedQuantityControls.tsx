import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { BillingAccountSummary, ConfigurationSummary, EarnedRetirementRequest } from '@wg-paid/api';
import { useLocale } from '../../i18n/localeContext';
import { AccessApiError, addEarnedQuantity, updateEarnedRetirements } from '../../lib/accessApi';
import { useHelpBlocker } from '../help/helpContext';
import { buildEarnedQuantityRequest, buildEarnedRetirementRequest } from './billingIntent';
import { clearEarnedQuantityAttempt, readEarnedQuantityAttempt, writeEarnedQuantityAttempt, type EarnedQuantityAttempt } from './earnedQuantityAttempt';
import { RetirementPicker } from './RetirementPicker';
import styles from './Billing.module.css';

interface Props {
  billing: BillingAccountSummary;
  configurations: ConfigurationSummary[];
  userId: string;
  disabled: boolean;
  onChanged: () => Promise<void>;
  onAccepted: (ids: string[]) => Promise<void>;
  onUnauthorized: (error: unknown) => void;
  onBusy: (busy: boolean) => void;
}

export function EarnedQuantityControls({ billing, configurations, userId, disabled, onChanged, onAccepted, onUnauthorized, onBusy }: Props) {
  const { locale, t } = useLocale();
  const c = billing.commercial;
  const current = billing.slot_quantity;
  const planned = c?.earned_retirement_target_quantity ?? null;
  const [mode, setMode] = useState<'add' | 'reduce' | null>(null);
  const [target, setTarget] = useState(current);
  const [ids, setIds] = useState<string[]>([]);
  const [ordinals, setOrdinals] = useState<number[]>([]);
  const [keepPaid, setKeepPaid] = useState(false);
  const [attempt, setAttempt] = useState(() => readEarnedQuantityAttempt(userId, billing.access_grant_id));
  const [feedback, setFeedback] = useState('');
  const [refreshRequired, setRefreshRequired] = useState(false);
  const inFlight = useRef(false);

  const refresh = async (operation: () => Promise<void>) => {
    try {
      await operation();
      setRefreshRequired(false);
    } catch {
      setRefreshRequired(true);
      setFeedback(t('earnedRefreshRequired'));
    }
  };
  const failed = async (error: unknown, isPost: boolean) => {
    const status = error instanceof AccessApiError ? error.status : undefined;
    if (status === 401) { onUnauthorized(error); return; }
    if (isPost && (status === 400 || status === 403 || status === 409 || status === 422)) {
      clearEarnedQuantityAttempt(userId);
      setAttempt(null);
    }
    setMode(null);
    setFeedback(t(status === 409 ? 'earnedConflict' : isPost && (status === undefined || status >= 500) ? 'earnedRetryMessage' : 'earnedFailed'));
    await refresh(onChanged);
  };
  const add = useMutation({
    retry: false,
    mutationFn: (saved: EarnedQuantityAttempt) => addEarnedQuantity(saved.key, saved.body),
    onSuccess: async (result) => {
      clearEarnedQuantityAttempt(userId);
      setAttempt(null);
      setMode(null);
      setFeedback(t('earnedAccepted'));
      await refresh(() => onAccepted(result.configuration_ids));
    },
    onError: (error) => failed(error, true)
  });
  const date = (value: string) => new Date(value).toLocaleString(locale === 'ru' ? 'ru-RU' : 'en-US');
  const retire = useMutation({
    retry: false,
    mutationFn: updateEarnedRetirements,
    onSuccess: async (result) => {
      setMode(null);
      setFeedback(result.effective_at ? t('earnedReductionSaved', { date: date(result.effective_at) }) : t('earnedReductionCanceled'));
      await refresh(onChanged);
    },
    onError: (error) => failed(error, false)
  });
  const busy = add.isPending || retire.isPending;
  useHelpBlocker(busy || mode !== null);
  const addBody = buildEarnedQuantityRequest(billing, configurations, target, ids, ordinals, keepPaid);
  const reduceBody = buildEarnedRetirementRequest(billing, configurations, target, ids);
  const cancelBody = buildEarnedRetirementRequest(billing, configurations, current, []);
  const locked = disabled || busy || refreshRequired;
  const keepCount = billing.pending_slot_quantity !== null && billing.pending_slot_quantity < target ? target - billing.pending_slot_quantity : 0;

  const run = async (operation: () => Promise<unknown>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    onBusy(true);
    try { await operation(); } catch { /* The mutation reports errors. */ }
    finally { inFlight.current = false; onBusy(false); }
  };
  const post = (saved: EarnedQuantityAttempt) => void run(() => add.mutateAsync(saved));
  const put = (body: EarnedRetirementRequest) => void run(() => retire.mutateAsync(body));
  const start = (next: 'add' | 'reduce') => {
    setMode(next);
    setTarget(next === 'add' ? current + 1 : planned ?? current - 1);
    setIds(next === 'reduce' ? c?.earned_retirement_configuration_ids ?? [] : []);
    setOrdinals([]);
    setKeepPaid(false);
    setFeedback('');
  };

  if (!c && !attempt && !feedback) return null;
  if (!c?.can_add_earned_devices_now && !c?.can_edit_earned_retirements && planned === null && !attempt && !feedback) return null;
  return <div className={styles.retirementEditor}>
    {planned !== null ? <div className={styles.scheduledRetirements}>
      <strong>{t('earnedPlanned', { count: planned })}</strong>
      {c?.earned_retirement_effective_at ? <p>{date(c.earned_retirement_effective_at)}</p> : null}
      <ul>{configurations.filter(item => c?.earned_retirement_configuration_ids.includes(item.configuration_id)).map(item =>
        <li key={item.configuration_id}>{item.label?.trim() || t('billingConfiguration', { number: item.ordinal })}</li>)}</ul>
    </div> : null}
    {feedback ? <p role="status">{feedback}</p> : null}
    {refreshRequired ? <button type="button" onClick={() => void run(() => refresh(onChanged))}>{t('refresh')}</button> : null}
    {attempt ? <button type="button" disabled={locked || !c} onClick={() => post(attempt)}>{t('earnedRetry')}</button> : null}
    {!mode && !attempt ? <div className={styles.editorActions}>
      {c?.can_add_earned_devices_now && current < Math.min(3, billing.max_slot_quantity)
        ? <button type="button" disabled={locked || planned !== null} onClick={() => start('add')}>{t('earnedAdd')}</button> : null}
      {planned !== null && c?.can_add_earned_devices_now ? <p>{t('earnedClearFirst')}</p> : null}
      {c?.can_edit_earned_retirements && current > billing.min_slot_quantity
        ? <button type="button" disabled={locked} onClick={() => start('reduce')}>{t(planned === null ? 'earnedReduce' : 'billingEditRetirements')}</button> : null}
      {planned !== null && c?.can_edit_earned_retirements && cancelBody
        ? <button type="button" disabled={locked} onClick={() => put(cancelBody)}>{t('earnedCancelReduction')}</button> : null}
    </div> : null}
    {mode && !attempt ? <>
      <label>{t('earnedTarget')} <input type="number" step={1} value={Number.isNaN(target) ? '' : target}
        min={mode === 'add' ? current + 1 : billing.min_slot_quantity}
        max={mode === 'add' ? Math.min(3, billing.max_slot_quantity) : current - 1}
        disabled={locked} onChange={(event) => {
          setTarget(event.target.valueAsNumber); setIds([]); setOrdinals([]); setKeepPaid(false);
        }} /></label>
      {mode === 'add' && billing.pending_slot_quantity === null ? <p>{t('earnedNextTariff')}</p> : null}
      {mode === 'add' && keepCount > 0 ? <label>
        <input type="checkbox" checked={keepPaid} disabled={locked} onChange={event => {
          setKeepPaid(event.target.checked); setIds([]); setOrdinals([]);
        }} /> {t('earnedKeepPaid', { count: billing.pending_slot_quantity ?? 0 })}
      </label> : null}
      {mode === 'add' && keepCount > 0 && keepPaid || mode === 'reduce' && target >= billing.min_slot_quantity && target < current ? (
        <RetirementPicker configurations={configurations} disabled={locked}
          newConfigurationCount={mode === 'add' ? Math.max(0, Math.min(3, target) - current) : 0}
          required={mode === 'add' ? keepCount : current - target}
          selectedConfigurationIds={ids} selectedNewOrdinals={ordinals}
          onChange={(nextIds, nextOrdinals) => { setIds(nextIds); setOrdinals(nextOrdinals); }} />
      ) : null}
      <div className={styles.editorActions}>
        <button type="button" disabled={locked || (mode === 'add' ? !addBody : !reduceBody || target >= current)} onClick={() => {
          if (inFlight.current) return;
          if (mode === 'reduce' && reduceBody && target < current) put(reduceBody);
          if (mode === 'add' && addBody) {
            const saved = { userId, grantId: billing.access_grant_id, key: crypto.randomUUID(), body: addBody };
            try { writeEarnedQuantityAttempt(saved); } catch { setFeedback(t('earnedFailed')); return; }
            setAttempt(saved);
            post(saved);
          }
        }}>{t(mode === 'add' ? 'earnedConfirmAdd' : 'billingSaveRetirements')}</button>
        <button type="button" disabled={busy} onClick={() => setMode(null)}>{t('cancel')}</button>
      </div>
    </> : null}
  </div>;
}
