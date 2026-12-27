import type { AdminPhysicalCapacityDay, AdminPhysicalCapacityWeek } from '@wg-paid/api';

export type PhysicalWindow = AdminPhysicalCapacityDay | AdminPhysicalCapacityWeek;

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
