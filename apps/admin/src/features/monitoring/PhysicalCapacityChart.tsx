import { useState } from 'react';
import { decimal, observedRate, rateLabel, utcLabel, validNumber, type PhysicalWindow } from './physicalCapacityDomain';
import styles from './Monitoring.module.css';

const tickNumber = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });
const axisUtc = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'UTC', day: '2-digit', month: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

const width = 1000;
const height = 120;
const baseline = 113;
const top = 7;

export function PhysicalCapacityChart({ data, asOf }: { data: PhysicalWindow; asOf: number }) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const duration = data.bin_seconds * data.points.length;
  const start = asOf - duration;
  const bins = Array.from(data.points, (point, index) => {
    const covered = validNumber(point?.covered_seconds, data.bin_seconds) ? point.covered_seconds : 0;
    return {
      start: start + index * data.bin_seconds,
      end: start + (index + 1) * data.bin_seconds,
      covered,
      rx: covered > 0 ? observedRate(point.rx_avg_mbps) : null,
      tx: covered > 0 ? observedRate(point.tx_avg_mbps) : null
    };
  });

  if (!bins.some(({ rx, tx }) => rx !== null || tx !== null)) return <p>Нет наблюдений на графике.</p>;

  const selected = Math.min(selectedIndex ?? bins.findLastIndex(({ rx, tx }) => rx !== null || tx !== null), bins.length - 1);
  const bin = bins[selected]!;
  const peak = Math.max(0.01, ...bins.flatMap(({ rx, tx }) => [rx ?? 0, tx ?? 0]));
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const cap = ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= peak) ?? 10) * magnitude;
  const binWidth = width / bins.length;
  const x = (index: number) => (index + 0.5) * binWidth;
  const y = (value: number) => baseline - value / cap * (baseline - top);

  return <>
    <div className={styles.physicalLegend}>
      <span className={styles.physicalRx}>RX · приём</span>
      <span className={styles.physicalTx}>TX · передача</span>
      <span className={styles.physicalPartial}>Частичное покрытие</span>
    </div>
    <div className={styles.physicalChart}>
      <span className={styles.physicalAxisUnit}>Мбит/с</span>
      <div className={styles.physicalPlot}>
        <div className={styles.physicalYAxis}>
          {[cap, cap / 2, 0].map((tick) => <span key={tick}>{tickNumber.format(tick)}</span>)}
        </div>
        <svg role="img" aria-label="Средние RX и TX по интервалам. Пробелы обозначают отсутствие измерений."
          viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
          {bins.map(({ covered }, index) => covered > 0 && covered < data.bin_seconds
            ? <rect key={index} className={styles.physicalBand} x={index * binWidth} y={top} width={binWidth} height={baseline - top} />
            : null)}
          {[cap, cap / 2, 0].map((tick) => <line key={tick} className={styles.physicalGridLine}
            x1={0} x2={width} y1={y(tick)} y2={y(tick)} />)}
          {selectedIndex !== null ? <line className={styles.physicalCursor} x1={x(selected)} x2={x(selected)} y1={top} y2={baseline} /> : null}
          {(['rx', 'tx'] as const).map((direction) => {
            const values = bins.map((point) => point[direction]);
            const path = values.map((value, index) => {
              if (value === null) return '';
              const command = index === 0 || values[index - 1] === null ? 'M' : 'L';
              return `${command}${x(index)},${y(value)}`;
            }).filter(Boolean).join(' ');
            return <g key={direction} className={direction === 'rx' ? styles.physicalRx : styles.physicalTx}>
              <path d={path} className={styles.physicalTrace} />
              {values.map((value, index) => value !== null && (value === 0 ||
                (values[index - 1] == null && values[index + 1] == null))
                ? <line key={index} x1={x(index)} x2={x(index) + 0.01} y1={y(value)} y2={y(value)} className={styles.physicalPoint} />
                : null)}
            </g>;
          })}
        </svg>
      </div>
      <div className={styles.physicalXAxis}>
        <time dateTime={new Date(start * 1000).toISOString()}>{axisUtc.format(start * 1000)}</time>
        <span>UTC</span>
        <time dateTime={new Date(asOf * 1000).toISOString()}>{axisUtc.format(asOf * 1000)}</time>
      </div>
    </div>
    <details className={`${styles.details} ${styles.physicalDetails}`}>
      <summary>Значения по интервалам</summary>
      <label>Интервал (UTC)
        <select value={selected} onChange={(event) => setSelectedIndex(Number(event.target.value))}>
          {bins.map((point, index) => <option key={point.start} value={index}>{utcLabel(point.start)}</option>)}
        </select>
      </label>
      <p>От {utcLabel(bin.start)} до {utcLabel(bin.end)} UTC</p>
      <p>Покрытие {decimal(bin.covered)} / {data.bin_seconds} с</p>
      {bin.rx === null && bin.tx === null ? <p>Нет наблюдений</p>
        : <p>RX {rateLabel(bin.rx)} · TX {rateLabel(bin.tx)} · Мбит/с</p>}
    </details>
  </>;
}
