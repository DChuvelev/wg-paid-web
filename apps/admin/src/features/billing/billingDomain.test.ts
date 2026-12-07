import { expect, test } from 'vitest';
import { billingPresentation, eventLabel, money, nextOffset, orderedTimeline, time } from './billingDomain';
test('preserves kopeks, zero and unknown money and dates', () => {
  for (const [v,expected] of [[0,0],[1,.01],[199,1.99]] as const) expect(money(v)).toBe(`${expected.toLocaleString('ru',{minimumFractionDigits:2,maximumFractionDigits:2})} RUB`);
  expect(money(null)).toBe('Нет данных'); expect(money(undefined)).toBe('Нет данных'); expect(time(null)).toBe('Нет данных'); expect(time('invalid')).toBe('Нет данных');
});
test('bounds pagination using server has_more', () => {
  expect(nextOffset({offset:4950,limit:50,has_more:true})).toBe(5000);
  expect(nextOffset({offset:5000,limit:50,has_more:true})).toBeNull();
  expect(nextOffset({offset:0,limit:50,has_more:false})).toBeNull();
});
test('timeline is stable newest-first, null last; unknown types preserved and reminder caveats explicit', () => {
  const events = [null,'2026-01-01T00:00:00Z','2026-02-01T00:00:00Z','2026-02-01T00:00:00Z'].map((at_utc,i) => ({at_utc,type:String(i),evidence_source:'audit_events' as const}));
  expect(orderedTimeline(events).map(e=>e.type)).toEqual(['2','3','1','0']);
  expect(eventLabel('future_event')).toBe('future_event');
  expect(eventLabel('reminder_smtp_accepted')).toContain('не подтверждены'); expect(eventLabel('reminder_link_used')).toContain('не доказывает');
});

test('formats timestamps in UTC with localized dates and 24-hour time', () => {
  const instant = '2026-12-05T17:22:54+05:00';
  expect(time(instant, 'ru')).toBe('05.12.2026 12:22 UTC');
  expect(time(instant, 'en')).toBe('05 Dec 2026 12:22 UTC');
  expect(time('2026-12-06T00:02:54+03:00', 'ru')).toBe('05.12.2026 21:02 UTC');
  expect(time('2026-12-05T00:00:00Z', 'en')).toBe('05 Dec 2026 00:00 UTC');
});

test('keeps the explicit English presentation available for a future Admin language switch', () => {
  const english = billingPresentation('en');
  expect(english.t('К оплате', 'Due')).toBe('Due');
  expect(english.label('earned')).toBe('earned');
  expect(english.money(12345)).toBe('123.45 RUB');
  expect(english.time('2026-12-05T12:22:00Z')).toBe('05 Dec 2026 12:22 UTC');
  expect(billingPresentation().locale).toBe('ru');
});

test('localizes visible commercial, payment, access and warning labels while retaining unknown codes', () => {
  const { label } = billingPresentation();
  const values = ['commercial', 'initial', 'manual', 'expired', 'info', 'warning', 'critical', 'FUTURE_CODE'];
  expect(values.map(label)).toEqual([
    'Коммерческий', 'Первый платёж', 'Ручной', 'Истёк', 'Информация', 'Предупреждение', 'Критично', 'FUTURE_CODE'
  ]);
});
