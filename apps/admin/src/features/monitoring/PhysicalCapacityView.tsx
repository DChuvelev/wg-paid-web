import { useState } from 'react';
import type { AdminCapacityResponse, AdminPhysicalCapacityLink } from '@wg-paid/api';
import { PhysicalCapacityChart } from './PhysicalCapacityChart';
import { channelNames, decimal, observedMinute, portSummary, rateLabel, utcLabel, validEpoch, validNumber, type PhysicalWindow } from './physicalCapacityDomain';
import type { MonitoringWindow } from './monitoringDomain';
import styles from './Monitoring.module.css';
import adminStyles from '../../app/Admin.module.css';

function coverageLabel(covered: number, duration: number) {
  const percent = covered / duration * 100;
  return percent > 99.99 && percent < 100 ? '>99,99' : decimal(percent);
}

function WindowMetrics({ data }: { data: PhysicalWindow }) {
  const duration = data.bin_seconds * data.points.length;
  const covered = validNumber(data.covered_seconds, duration) ? data.covered_seconds : null;
  const minutes = validNumber(data.p95_minutes, duration / 60) && Number.isInteger(data.p95_minutes)
    ? data.p95_minutes : 'Нет данных';

  return <>
    <p className={styles.physicalMetadata}>
      Покрытие {covered === null ? 'неизвестно' : `${coverageLabel(covered, duration)} %`} · Минуты для P95: {minutes}
    </p>
    {covered === null ? null : covered === 0 ? <p>Нет наблюдений за период.</p> : <table className={`${styles.table} ${styles.physicalTable}`}>
      <caption>Агрегаты за период, Мбит/с</caption>
      <thead><tr><th scope="col">Поток</th><th scope="col">Среднее</th><th scope="col">P95</th><th scope="col">Пик</th></tr></thead>
      <tbody>
        <tr><th scope="row">RX</th><td>{rateLabel(data.rx_avg_mbps)}</td><td>{rateLabel(data.rx_p95_mbps)}</td><td>{rateLabel(data.rx_peak_mbps)}</td></tr>
        <tr><th scope="row">TX</th><td>{rateLabel(data.tx_avg_mbps)}</td><td>{rateLabel(data.tx_p95_mbps)}</td><td>{rateLabel(data.tx_peak_mbps)}</td></tr>
      </tbody>
    </table>}
  </>;
}

function LinkCard({ role, link, asOf, hours }: {
  role: keyof typeof channelNames;
  link: AdminPhysicalCapacityLink | undefined;
  asOf: number;
  hours: MonitoringWindow;
}) {
  const latest = observedMinute(link, asOf);
  const period = hours === 24 ? link?.day : link?.week;
  const validWindow = period?.bin_seconds === (hours === 24 ? 900 : 10800) &&
    Array.isArray(period.points) && period.points.length === (hours === 24 ? 96 : 56);

  return <article className={styles.card} aria-labelledby={`physical-${role}`}>
    <h5 id={`physical-${role}`}>{channelNames[role]}</h5>
    <p className={styles.physicalMetadata}>Последняя измеренная минута</p>
    {latest ? <>
      <p>Конец <time dateTime={new Date(latest.end_epoch * 1000).toISOString()}>{utcLabel(latest.end_epoch)}</time> UTC
        {latest.end_epoch < asOf ? ' · раньше снимка' : ''}</p>
      <p className={styles.physicalMetadata}>Покрытие {decimal(latest.covered_seconds)} / 60 с</p>
      <p><strong>RX</strong> {rateLabel(latest.rx_avg_mbps)} · <strong>TX</strong> {rateLabel(latest.tx_avg_mbps)} · Мбит/с</p>
      <p className={styles.physicalMetadata}>Согласованная скорость в эту минуту: {
        validNumber(latest.link_mbps, 1_000_000) && Number.isInteger(latest.link_mbps) && latest.link_mbps > 0
          ? `${decimal(latest.link_mbps)} Мбит/с` : 'Нет данных'
      }</p>
    </> : <p>Нет данных о последней минуте.</p>}
    <div className={styles.physicalWindow}>
      {validWindow ? <>
        <WindowMetrics data={period} />
        {period.covered_seconds !== 0 ? <PhysicalCapacityChart key={hours} data={period} asOf={asOf} /> : null}
      </> : <p>Нет данных за выбранный период.</p>}
    </div>
  </article>;
}

export function PhysicalCapacityView({ data, hours, isLoading, isError }: {
  data: AdminCapacityResponse | undefined;
  hours: MonitoringWindow;
  isLoading: boolean;
  isError: boolean;
}) {
  const [copyState, setCopyState] = useState<{ status: 'pending' | 'copied' } | { status: 'failed'; text: string } | null>(null);
  const links = data?.snapshot?.physical_links;
  const asOf = links?.as_of_epoch;
  const source = data?.snapshot?.source_status;

  async function copyPorts() {
    const text = portSummary(data, isError);
    setCopyState({ status: 'pending' });
    try {
      await navigator.clipboard.writeText(text);
      setCopyState({ status: 'copied' });
    } catch {
      setCopyState({ status: 'failed', text });
    }
  }

  return <section className={`${styles.panel} ${styles.physicalPanel}`} aria-labelledby="physical-capacity-title">
    <h4 id="physical-capacity-title">Загрузка физических каналов</h4>
    <div className={styles.toolbar}>
      <button type="button" className={adminStyles.secondaryButton} disabled={isLoading || copyState?.status === 'pending'}
        onClick={() => { void copyPorts(); }}>Скопировать сводку портов</button>
    </div>
    <div role="status">{copyState?.status === 'copied' ? 'Сводка портов скопирована.' : null}</div>
    {copyState?.status === 'failed' ? <label className={styles.portSummaryFallback}>
      <span role="alert">Не удалось скопировать сводку портов. Выделите текст и скопируйте вручную.</span>
      <textarea aria-label="Сводка портов" readOnly rows={4} value={copyState.text}
        onFocus={(event) => event.currentTarget.select()} />
    </label> : null}
    {isError && data ? <p className={styles.note}>Обновление не удалось. Показаны данные предыдущего запроса.</p> : null}
    {links && validEpoch(asOf) ? <>
      <p className={styles.physicalMetadata}>Снимок (UTC) · <time dateTime={new Date(asOf * 1000).toISOString()}>{utcLabel(asOf)}</time> · История измерений</p>
      {data?.status === 'stale' || data?.status === 'unavailable' || source === 'unavailable'
        ? <p className={styles.note}>Свежие данные недоступны. Показана сохранённая история.</p> : null}
      {data?.status === 'partial' || source === 'partial'
        ? <p className={styles.physicalMetadata}>Источник сообщил о неполных данных. Доступные интервалы сохранены.</p> : null}
      <div className={styles.physicalCards}>
        <LinkCard role="mgts" link={links.mgts} asOf={asOf} hours={hours} />
        <LinkCard role="beeline" link={links.beeline} asOf={asOf} hours={hours} />
      </div>
      {links.mgts || links.beeline ? <p className={styles.physicalMetadata}>
        Шкала своя у каждого графика. Средние относятся к измеренной части интервала. Пик — максимум коротких выборок (около 5 с).
      </p> : null}
    </> : isLoading ? <p role="status">Загрузка истории физических каналов…</p>
      : isError && !data ? <p role="alert">Не удалось загрузить историю физических каналов.</p>
      : <p>История физических каналов недоступна.</p>}
  </section>;
}
