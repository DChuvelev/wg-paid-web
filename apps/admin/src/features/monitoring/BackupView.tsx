import type { AdminBackupGroup, AdminBackupGroups, AdminBackupStorage, AdminCapacityResponse } from '@wg-paid/api';
import { numberText, utcText } from './monitoringDomain';
import styles from './Monitoring.module.css';

const groupNames = {
  dr2a: 'PostgreSQL (DR2A)',
  dr2b: 'Секреты и настройки (DR2B)',
  dr2c_daily: 'Полные копии VM — ежедневные (DR2C)',
  dr2c_weekly: 'Полные копии VM — еженедельные (DR2C)',
  dr2d: 'Конфигурация Proxmox (DR2D)'
} satisfies Record<keyof AdminBackupGroups, string>;

const groupKeys = Object.keys(groupNames) as (keyof AdminBackupGroups)[];
const noData = 'Нет данных';

function backupTime(value: string | null | undefined) {
  const utc = utcText(value);
  // Date.parse can roll an invalid calendar day into the next month.
  return utc !== '—' && new Date(utc).toISOString().slice(0, 10) === utc.slice(0, 10) ? utc : noData;
}

function duration(seconds: number | null | undefined) {
  if (typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 0) return noData;
  if (seconds === 0) return '0 с';
  const units = [[86400, 'д'], [3600, 'ч'], [60, 'мин'], [1, 'с']] as const;
  const parts: string[] = [];
  for (const [size, label] of units) {
    const count = Math.floor(seconds / size);
    if (count > 0) parts.push(`${count} ${label}`);
    seconds %= size;
  }
  return parts.slice(0, 2).join(' ');
}

function observedAge(time: string, observation: string) {
  const elapsed = Date.parse(observation) - Date.parse(time);
  return elapsed >= 0 ? Math.floor(elapsed / 1000) : null;
}

function groupStatus(status: AdminBackupGroup['status'] | undefined, historical: boolean) {
  switch (status) {
    case 'ok': return historical ? { text: 'В порядке на момент снимка' } : { text: 'В порядке', tone: styles.backupGood };
    case 'failed': return { text: 'Ошибка', tone: styles.backupBad, alert: true };
    case 'stale': return { text: 'Просрочено', tone: styles.backupWarning, alert: true };
    case 'missing': return { text: 'Нет успешной копии', tone: styles.backupWarning, alert: true };
    case 'inactive': return { text: 'Расписание неактивно', tone: styles.backupWarning, alert: true };
    case 'not_active': return { text: 'Ещё не включено' };
    default: return { text: 'Неизвестно' };
  }
}

function attemptResult(result: AdminBackupGroup['last_result'] | undefined) {
  switch (result) {
    case 'success': return 'Успешно';
    case 'failure': return 'Ошибка';
    case 'deferred': return 'Отложено';
    default: return 'Неизвестно';
  }
}

function storageStatus(status: AdminBackupStorage['status'] | undefined, historical: boolean) {
  switch (status) {
    case 'ok': return historical ? { text: 'В порядке на момент снимка' } : { text: 'В порядке', tone: styles.backupGood };
    case 'warning': return { text: 'Предупреждение', tone: styles.backupWarning, alert: true };
    case 'failed': return { text: 'Ошибка', tone: styles.backupBad, alert: true };
    default: return { text: 'Неизвестно' };
  }
}

function percentage(value: number | null | undefined) {
  return typeof value === 'number' && value >= 0 && value <= 100 ? numberText(value, ' %') : noData;
}

function BackupStorage({ storage, historical }: { storage: AdminBackupStorage | undefined; historical: boolean }) {
  const status = storageStatus(storage?.status, historical);
  const identity = storage?.usb_identity === 'ok' ? 'Проверен' : storage?.usb_identity === 'wrong_identity' ? 'Неверный диск' : 'Недоступен';
  const smart = storage?.smart;
  const attribute196 = smart?.attribute_196;
  const attribute196Status = {
    ok: 'В норме', failing_now: 'Достигнут порог', failed_in_past: 'Порог достигался ранее', unknown: 'Неизвестно'
  } as const;
  const luksFree = percentage(storage?.luks_free_pct);
  const luksTime = backupTime(storage?.luks_sample_utc);
  const counters = [
    ['Переназначенные секторы', smart?.reallocated],
    ['Зарегистрированные неисправимые ошибки', smart?.reported_uncorrectable],
    ['SMART 196 (raw)', smart?.reallocation_events],
    ['Нестабильные секторы', smart?.pending],
    ['Неисправимые секторы (офлайн)', smart?.offline_uncorrectable],
    ['Ошибки CRC', smart?.crc_errors]
  ] as const;

  return <section className={styles.card} aria-label="Хранилище резервных копий">
    <h5>Хранилище <span className={`${styles.backupBadge} ${status.tone ?? ''}`}>{status.text}</span></h5>
    <dl className={styles.backupMetrics}>
      <div><dt>Идентификация USB</dt><dd className={storage?.usb_identity === 'wrong_identity' ? styles.backupBadText : undefined}>{identity}</dd></div>
      <div><dt>Свободно на USB</dt><dd>{percentage(storage?.usb_free_pct)}</dd></div>
      <div><dt>Свободно в LUKS</dt><dd>{luksFree === noData ? 'Нет замера / контейнер закрыт или недоступен' : luksFree}</dd></div>
      {luksTime !== noData ? <div><dt>Замер LUKS</dt><dd>{luksTime}</dd></div> : null}
      <div><dt>SMART</dt><dd className={smart?.passed === false ? styles.backupBadText : undefined}>
        {smart?.passed === true ? 'Проверка пройдена' : smart?.passed === false ? 'Проверка не пройдена' : 'Нет данных'}
      </dd></div>
    </dl>
    {smart ? <details className={styles.details}>
      <summary>Счётчики SMART</summary>
      <dl className={styles.backupMetrics}>{counters.map(([label, value]) => <div key={label}>
        <dt>{label}</dt><dd>{numberText(value) === '—' ? noData : numberText(value)}</dd>
      </div>)}</dl>
      {attribute196 ? <dl className={styles.backupMetrics} aria-label="Нормализованные данные SMART 196">
        <div><dt>SMART 196 — значение</dt><dd>{attribute196.value ?? noData}</dd></div>
        <div><dt>SMART 196 — худшее значение</dt><dd>{attribute196.worst ?? noData}</dd></div>
        <div><dt>SMART 196 — порог</dt><dd>{attribute196.threshold ?? noData}</dd></div>
        <div><dt>SMART 196 — статус</dt><dd>{attribute196Status[attribute196.status] ?? attribute196Status.unknown}</dd></div>
      </dl> : null}
    </details> : null}
  </section>;
}

export function BackupView({ data, isLoading, isError }: {
  data: AdminCapacityResponse | undefined;
  isLoading: boolean;
  isError: boolean;
}) {
  const snapshot = data?.snapshot;
  const backups = snapshot?.backups;
  const observation = backupTime(snapshot?.generated_at_utc);
  const historical = isError || (data?.status !== 'available' && data?.status !== 'partial') || observation === noData;
  const note = isError
    ? backups ? 'Запрос не удался. Показаны сохранённые наблюдения.' : 'Запрос не удался. Наблюдения недоступны.'
    : data?.status === 'stale' ? 'Снимок устарел. Статусы относятся к моменту наблюдения.'
    : data?.status === 'unavailable' ? backups ? 'Текущий снимок недоступен. Показаны сохранённые наблюдения.' : 'Текущий снимок недоступен.'
    : backups && historical ? 'Актуальность наблюдения неизвестна. Статусы относятся к сохранённому снимку.'
    : undefined;
  const groups = groupKeys.map((key) => {
    const group = backups?.groups?.[key];
    const success = backupTime(group?.last_success_utc);
    const age = observedAge(success, observation);
    const status = groupStatus(group?.status === 'ok' && age === null && !historical ? undefined : group?.status, historical);
    return { key, group, success, age, status };
  });
  const storage = backups?.storage;
  const storageState = storageStatus(storage?.status, historical);
  const findings = groups.filter(({ status }) => status.alert).map(({ key, status }) => `${groupNames[key]} — ${status.text}`);
  if (storageState.alert) findings.push(`Хранилище — ${storageState.text}`);
  if (storage?.usb_identity === 'wrong_identity') findings.push('USB — неверный диск');
  if (storage?.smart?.passed === false) findings.push('SMART — проверка не пройдена');
  const restore = backupTime(backups?.last_restore_utc);

  return <section className={`${styles.panel} ${styles.backupPanel}`} aria-labelledby="backups-title">
    <h4 id="backups-title">Резервные копии</h4>
    {isLoading ? <p role="status">Загрузка наблюдений…</p> : null}
    {snapshot ? <p className={styles.backupObservation}>Снимок (UTC): {observation}</p> : null}
    {note ? <p className={styles.note}>{note}</p> : null}
    {data?.status === 'partial' ? <p className={styles.note}>Снимок ресурсов содержит частичные данные.</p> : null}
    {!backups && !isLoading ? <p>Нет данных о резервных копиях.</p> : null}
    {backups ? <>
      {findings.length > 0 ? <p role={historical ? undefined : 'alert'} className={styles.backupAlert}>
        <strong>{historical ? 'Замечания в сохранённом снимке' : 'Требуют внимания'}</strong>
        <span>{findings.join(' · ')}</span>
      </p> : null}
      <div className={styles.backupGrid}>
        {groups.map(({ key, group, success, age, status }) => <section key={key} className={styles.card} aria-label={groupNames[key]}>
          <h5>{groupNames[key]} <span className={`${styles.backupBadge} ${status.tone ?? ''}`}>{status.text}</span></h5>
          <dl className={styles.backupMetrics}>
            <div><dt>Последняя успешная копия</dt><dd>{success}</dd></div>
            <div><dt>Возраст на момент снимка</dt><dd>{duration(age)}</dd></div>
            <div><dt>Допустимый возраст</dt><dd>{duration(group?.max_age_seconds)}</dd></div>
            <div><dt>Последний результат</dt><dd>{attemptResult(group?.last_result)}</dd></div>
            <div><dt>Наблюдение результата</dt><dd>{backupTime(group?.last_attempt_utc)}</dd></div>
            {group?.last_failure_utc != null ? <div><dt>Последняя ошибка</dt><dd>{backupTime(group.last_failure_utc)}</dd></div> : null}
          </dl>
        </section>)}
        <BackupStorage storage={storage} historical={historical} />
      </div>
      <p>{restore === noData ? 'Проверочное восстановление ещё не подтверждено' :
        `Проверочное восстановление: ${restore} · Возраст на момент снимка: ${duration(observedAge(restore, observation))}`}</p>
    </> : null}
  </section>;
}
