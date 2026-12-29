import type { AdminCapacityResponse, AdminPhysicalCapacityDay, AdminPhysicalCapacityLink, AdminPhysicalCapacityWeek } from '@wg-paid/api';

export type PhysicalWindow = AdminPhysicalCapacityDay | AdminPhysicalCapacityWeek;
export const channelNames = { mgts: 'МГТС', beeline: 'Билайн' } as const;

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
const utc = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});
export function validNumber(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max;
}

export function validEpoch(value: unknown): value is number {
  return validNumber(value, 8_640_000_000_000) && Number.isSafeInteger(value);
}

export function decimal(value: number) {
  return value > 0 && value < 0.01 ? '<0,01' : number.format(value);
}

export function observedRate(value: unknown) {
  return validNumber(value, 1_100_000) ? value : null;
}

export function rateLabel(value: unknown) {
  const validated = observedRate(value);
  return validated === null ? 'Нет данных' : decimal(validated);
}

export function utcLabel(epoch: number) {
  return utc.format(epoch * 1000);
}

export function observedMinute(link: AdminPhysicalCapacityLink | undefined, asOf: unknown) {
  const latest = link?.latest;
  return latest && validEpoch(asOf) && validEpoch(latest.end_epoch) && latest.end_epoch <= asOf &&
    validNumber(latest.covered_seconds, 60) && latest.covered_seconds > 0 ? latest : null;
}

function summaryRate(value: unknown) {
  return observedRate(value) === null ? 'нет данных' : `${rateLabel(value)} Мбит/с`;
}

export function portSummary(data: AdminCapacityResponse | undefined, refreshFailed: boolean) {
  const links = data?.snapshot?.physical_links;
  const asOf = links?.as_of_epoch;
  const source = data?.snapshot?.source_status;
  const stale = refreshFailed || data?.status === 'stale' || data?.status === 'unavailable' || source === 'unavailable';
  const partial = data?.status === 'partial' || source === 'partial';

  return (['mgts', 'beeline'] as const).map((role) => {
    const minute = observedMinute(links?.[role], asOf);
    if (!minute) return `${channelNames[role]} · RX нет данных · TX нет данных · время неизвестно · актуальность неизвестна`;

    let status = 'актуально на момент снимка';
    if (stale || minute.end_epoch !== asOf) {
      status = 'устаревшие данные';
    } else if (source === 'unknown') {
      status = 'актуальность неизвестна';
    } else if (partial || minute.covered_seconds < 60 ||
      observedRate(minute.rx_avg_mbps) === null || observedRate(minute.tx_avg_mbps) === null) {
      status = 'неполные данные';
    }

    return `${channelNames[role]} · RX ${summaryRate(minute.rx_avg_mbps)} · TX ${summaryRate(minute.tx_avg_mbps)} · ${utcLabel(minute.end_epoch)} UTC · ${status}`;
  }).join('\n');
}
