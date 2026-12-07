import { defaultAdminLocale, localizedText, type AdminLocale } from '../../lib/adminLocale';
import type { TimelineEvent } from '@wg-paid/api/billing';
const englishMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function utcParts(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const pad = (part: number) => String(part).padStart(2, '0');
  return {
    day: pad(date.getUTCDate()), month: date.getUTCMonth(), year: date.getUTCFullYear(),
    clock: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
  };
}

function formatDay(parts: NonNullable<ReturnType<typeof utcParts>>, locale: AdminLocale) {
  const { day, month, year } = parts;
  return locale === 'ru' ? `${day}.${String(month + 1).padStart(2, '0')}.${year}`
    : `${day} ${englishMonths[month]} ${year}`;
}

export function utcDay(value: string, locale: AdminLocale) {
  const parts = utcParts(value);
  return parts ? formatDay(parts, locale) : billingLabel(null, locale);
}

export function money(value: number | null | undefined, currency = 'RUB', locale: AdminLocale = 'ru') {
  if (value == null || !Number.isSafeInteger(value)) return locale === 'ru' ? 'Нет данных' : 'Unavailable';
  return `${(value / 100).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

export function time(value: string | null | undefined, locale: AdminLocale = 'ru') {
  const parts = value ? utcParts(value) : null;
  if (!parts) return billingLabel(null, locale);
  return `${formatDay(parts, locale)} ${parts.clock} UTC`;
}

const billingLabels = new Map<string, readonly [string, string]>([
  ['paid', ['оплаченный', 'paid']], ['earned', ['бонусный', 'earned']], ['trial', ['пробный', 'trial']],
  ['all', ['Все', 'All']], ['active_paid', ['Активная подписка', 'Active subscription']],
  ['past_due', ['Просрочен', 'Past due']], ['expired', ['Истёк', 'Expired']],
  ['covered', ['действует', 'covered']], ['inactive', ['неактивно', 'inactive']],
  ['review_required', ['требуется проверка', 'review required']],
  ['transition_pending', ['ожидается переход', 'transition pending']],
  ['settlement_blocked', ['сверка платежа', 'payment reconciliation']],
  ['cancel_at_period_end', ['отмена в конце периода', 'ends at period boundary']],
  ['commercial', ['Коммерческий', 'Commercial']], ['review', ['Проверочный (Review)', 'Review']],
  ['manual', ['Ручной', 'Manual']], ['automatic', ['Автоматический', 'Automatic']],
  ['initial', ['Первый платёж', 'Initial payment']], ['renew', ['Продление', 'Renewal']],
  ['add_now', ['Добавление устройств', 'Device addition']], ['upgrade', ['Увеличение лимита устройств', 'Device limit upgrade']],
  ['top_up_next', ['Доплата за следующий период', 'Next-period top-up']],
  ['active', ['Действует', 'Active']], ['revoked', ['Отозван', 'Revoked']],
  ['info', ['Информация', 'INFO']], ['warning', ['Предупреждение', 'WARNING']],
  ['critical', ['Критично', 'CRITICAL']],
  ['audit_events', ['Журнал аудита', 'Audit events']],
  ['unattributed', ['Без привязки', 'Unattributed']], ['created', ['Создан', 'Created']],
  ['pending', ['Ожидается', 'Pending']], ['succeeded', ['Подтверждён', 'Succeeded']],
  ['canceled', ['Отменён', 'Canceled']]
]);

export function billingLabel(value: string | null | undefined, locale: AdminLocale) {
  if (!value) return locale === 'ru' ? 'Нет данных' : 'Unavailable';
  return billingLabels.get(value)?.[locale === 'ru' ? 0 : 1] ?? value;
}

export function billingPresentation(locale: AdminLocale = defaultAdminLocale) {
  return {
    locale, t: localizedText(locale),
    time: (value: string | null | undefined) => time(value, locale),
    money: (value: number | null | undefined, currency?: string) => money(value, currency, locale),
    label: (value: string | null | undefined) => billingLabel(value, locale)
  };
}

export function nextOffset(page: { has_more: boolean; offset: number; limit: number } | undefined) {
  return page?.has_more && page.offset + page.limit <= 5000 ? page.offset + page.limit : null;
}
export function orderedTimeline(events: TimelineEvent[]) {
  return events.map((event, index) => ({ event, index })).sort((a, b) => {
    const stamp = (v: string | null) => v && Number.isFinite(Date.parse(v)) ? Date.parse(v) : -Infinity;
    const left = stamp(a.event.at_utc), right = stamp(b.event.at_utc);
    return left === right ? a.index - b.index : left > right ? -1 : 1;
  }).map(({ event }) => event);
}
const eventLabels = new Map<string, readonly [string, string]>([
    ['reminder_smtp_accepted', ['Напоминание принято SMTP — доставка/прочтение не подтверждены', 'Reminder accepted by SMTP — delivery and reading are unconfirmed']],
    ['reminder_link_used', ['Вход по ссылке подтверждён — не доказывает причину платежа', 'Sign-in through the reminder link confirmed — payment causation is unknown']],
    ['payment_created', ['Платёж создан', 'Payment created']],
    ['payment_succeeded', ['Платёж подтверждён YooKassa', 'Payment confirmed by YooKassa']],
    ['payment_canceled', ['Платёж отменён', 'Payment canceled']]
  ]);

export function eventLabel(type: string, locale: AdminLocale = 'ru') {
  return eventLabels.get(type)?.[locale === 'ru' ? 0 : 1] ?? type;
}
