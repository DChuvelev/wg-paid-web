import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import type { AdminBackupGroup, AdminBackupSnapshot, AdminCapacityResponse, AdminCapacitySnapshot, AdminCapacityWindow, AdminMonitoringEventsResponse, AdminMonitoringSummaryResponse, AdminPhysicalCapacityDay, AdminPhysicalCapacityPoint, AdminPhysicalCapacitySnapshot, AdminPhysicalCapacityWeek } from '@wg-paid/api';
import { beforeEach, expect, test, vi } from 'vitest';
import { AdminApiError, loadMonitoringCapacity, loadMonitoringEvents, loadMonitoringSummary } from '../../lib/adminApi';
import { MonitoringPanel } from './MonitoringPanel';
import { diagnosticSummary, nextEventsOffset, numberText, rateText } from './monitoringDomain';

vi.mock('../../lib/adminApi', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../lib/adminApi')>(),
  loadMonitoringSummary: vi.fn(), loadMonitoringEvents: vi.fn(), loadMonitoringCapacity: vi.fn()
}));

const timestamp = '2026-10-10T12:00:00Z';
const summary: AdminMonitoringSummaryResponse = {
  generated_at_utc: timestamp, window_start_utc: timestamp, window_end_utc: timestamp,
  window_hours: 24, freshness_threshold_seconds: 180, current_tunnel_health_verified: false,
  activity: {
    expected_minutes: 1440, observed_minutes: 1000, complete_minutes: 900, partial_minutes: 100,
    unknown_minutes: 40, missing_minutes: 400, coverage_ratio_over_window: 1000 / 1440,
    last_observed_minute_utc: timestamp, last_received_at_utc: timestamp, last_received_age_seconds: 200,
    stale: true, peak_active_configurations_observed: 7, peak_active_users_observed: 5,
    last_active_configurations_observed: null, last_active_users_observed: null,
    last_selector_peaks_observed: { egress1: 2, egress2: null, egress3: 0, egress5: 1 },
    unmatched_rows_total: 1, conflicted_slots_total: 0
  },
  stream_coverage: [{ source_stream: 'health', last_attempt_at_utc: timestamp, last_success_at_utc: null,
    success_age_seconds: null, stale: true, continuity: 'gap_detected', gap_count: 2,
    unknown_lines_total: 1, heartbeat_total: 3, ingested_events_total: 4, last_gap_first_at_utc: null, last_gap_last_at_utc: null }],
  event_observations: [
    { source_stream: 'health', egress_slot: 1, event_type: 'health_recovered', provenance: 'historical_retained_only', count: 2 },
    { source_stream: 'health', egress_slot: 1, event_type: 'probe', provenance: 'historical_retained_only', count: 3 },
    { source_stream: 'health', egress_slot: 1, event_type: 'probe', provenance: 'forward_live', count: 4 },
    { source_stream: 'recovery', egress_slot: 1, event_type: 'recovery_attempt', provenance: 'forward_live', count: 1 },
    { source_stream: 'recovery', egress_slot: null, event_type: 'recovery_attempt', provenance: 'historical_retained_only', count: 6 }
  ]
};
const events: AdminMonitoringEventsResponse = {
  generated_at_utc: timestamp, window_start_utc: timestamp, window_end_utc: timestamp,
  offset: 0, limit: 50, has_more: true,
  rows: [{ event_at_utc: timestamp, observed_at_utc: timestamp, source_stream: 'health', egress_slot: null,
    event_type: 'probe', result: 'pass', provenance: 'historical_retained_only' },
  { event_at_utc: '2026-10-10T11:00:00Z', observed_at_utc: timestamp, source_stream: 'recovery', egress_slot: 1,
    event_type: 'recovery_attempt', result: 'failed', provenance: 'forward_live' }]
};
const capacity: AdminCapacityResponse = {
  generated_at_utc: timestamp, status: 'unavailable', snapshot_at_utc: null, age_seconds: null,
  freshness_threshold_seconds: 2700, snapshot: null, current_tunnel_health_verified: false
};
const capacityWindow: AdminCapacityWindow = { status: 'partial', cpu_avg_pct: null, cpu_p95_pct: 12,
  mem_p95_pct: 30, netin_p95_bytes_per_sec: 1000, netout_p95_bytes_per_sec: null,
  diskread_p95_bytes_per_sec: 2000000, diskwrite_p95_bytes_per_sec: null, latest_age_sec: 100, points: 5 };
const snapshot: AdminCapacitySnapshot = {
  schema: 'wg-capacity-delivery-v1', source: 'vm130_resource_monitor', generated_at_utc: timestamp, source_status: 'partial',
  vms: { vm100: { status: 'partial', vcpus: 1, day: capacityWindow, week: capacityWindow } },
  guests: { vm121: { status: 'available', mem_total_mib: 2048, mem_available_mib: null, mem_available_pct: null,
    swap_used_mib: 0, psi_cpu_avg300: 1, psi_memory_avg300: null, psi_io_avg300: 0 } },
  node: { status: 'partial', cpu_count: 8, mem_used_pct: null, day_cpu_avg_pct: 5, week_cpu_avg_pct: null },
  nic: { status: 'unknown', link_up: null, link_mbps: null }
};

const writeText = vi.fn<(text: string) => Promise<void>>();
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadMonitoringSummary).mockResolvedValue(structuredClone(summary));
  vi.mocked(loadMonitoringEvents).mockImplementation(async (_window, offset) => ({ ...events, offset, has_more: offset === 0 }));
  vi.mocked(loadMonitoringCapacity).mockResolvedValue(structuredClone(capacity));
  writeText.mockResolvedValue();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const expired = vi.fn();
  const view = render(<QueryClientProvider client={client}><MonitoringPanel onSessionExpired={expired} /></QueryClientProvider>);
  return { ...view, client, expired };
}

const selectorTable = () => screen.getByRole('table', { name: 'Пять логических селекторов' });
const selectorRow = (slot: number) => within(selectorTable()).getByRole('rowheader', { name: `egress${slot}` }).closest('tr')!;
const selectorValues = (slot: number) => within(selectorRow(slot)).getAllByRole('cell').slice(0, 3).map((cell) => cell.textContent);

test('renders observed coverage, five selectors, unknowns, stale and provenance without asserting live tunnel health', async () => {
  mount();
  await screen.findByText('Покрытие окна');
  expect(screen.getByText('Это история наблюдений, а не проверка доступности VPN в реальном времени.')).toBeVisible();
  expect(screen.getByText('Покрытие окна').nextElementSibling).toHaveTextContent('1000 / 1440 мин · 69.44 %');
  expect(screen.getByText(/Последняя наблюдавшаяся закрытая минута/)).toHaveTextContent(timestamp);
  expect(screen.getByText(/Активность · последняя наблюдавшаяся минута/).nextElementSibling).toHaveTextContent('Конфигурации: Нет данных · Пользователи: Нет данных');
  fireEvent.click(screen.getByText('За выбранный период'));
  expect(screen.getByText('Неизвестных минут').nextElementSibling).toHaveTextContent('40');
  expect(screen.getByText('Пропущенных минут').nextElementSibling).toHaveTextContent('400');
  expect(screen.getByText('Частичных минут').nextElementSibling).toHaveTextContent('100');
  expect(screen.getByText('Несопоставленные строки').nextElementSibling).toHaveTextContent('1');
  expect(screen.getByText('Конфликтующие слоты').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Пик конфигураций').nextElementSibling).toHaveTextContent('7');
  expect(screen.getByText('Пик пользователей').nextElementSibling).toHaveTextContent('5');
  expect(screen.getByText('Поток health').nextElementSibling).toHaveTextContent('Свежесть неизвестна · Обнаружены пропуски');
  expect(screen.getByText('Поток recovery').nextElementSibling).toHaveTextContent('Нет данных о потоке');
  expect(within(selectorTable()).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['egress1', 'egress2', 'egress3', 'egress4', 'egress5']);
  expect(selectorValues(1)).toEqual(['2', '9', '1']);
  expect(selectorValues(2)).toEqual(['Нет данных', '0', '0']);
  expect(selectorValues(3)).toEqual(['0', '0', '0']);
  expect(selectorValues(4)).toEqual(['Нет данных', '0', '0']);
  expect(selectorRow(2)).toHaveTextContent('Нет оценки последней минуты');
  expect(selectorRow(5)).toHaveTextContent('Нет событий за период');
  const first = within(selectorRow(1));
  fireEvent.click(first.getByText('Происхождение событий'));
  expect(first.getByText('Прямые наблюдения (forward_live): 4')).toBeVisible();
  expect(first.getByText('Сохранённая история (historical_retained_only): 5')).toBeVisible();
  const system = screen.getByText('Системные события без привязки к egress').parentElement!;
  expect(system).toHaveTextContent('health: 0 · recovery: 6');
  const systemDetails = within(system.parentElement!);
  fireEvent.click(systemDetails.getByText('Происхождение событий'));
  expect(systemDetails.getByText('Сохранённая история (historical_retained_only): 6')).toBeVisible();
  const timeline = screen.getByRole('list');
  expect(within(timeline).getAllByRole('listitem')[0]).toHaveTextContent('Системное событие без привязки к egress');
  expect(timeline).toHaveTextContent('historical_retained_only');
  expect(timeline).toHaveTextContent('forward_live');
  expect(document.body.textContent).not.toMatch(/туннель работает|текущий статус UP|healthy/);
});

test('flags missing selector estimates when the observed aggregate is positive', async () => {
  vi.mocked(loadMonitoringSummary).mockResolvedValue({ ...summary, activity: { ...summary.activity,
    last_active_configurations_observed: 3,
    last_selector_peaks_observed: { egress1: null, egress2: null, egress3: null, egress4: null, egress5: null }
  } });
  mount();
  expect(await screen.findByText(/Требуется сверка агрегации/)).toBeVisible();
  for (let slot = 1; slot <= 5; slot++) expect(selectorValues(slot)[0]).toBe('Нет данных');
});

test('24h/7d windows reset paging; only has_more permits the next bounded page', async () => {
  const weekStart = '2026-10-03T12:00:00Z';
  vi.mocked(loadMonitoringSummary).mockImplementation(async (window) => window === 24 ? summary : {
    ...summary, window_hours: 168, window_start_utc: weekStart, event_observations: []
  });
  vi.mocked(loadMonitoringEvents).mockImplementation(async (window, offset) => ({
    ...events, offset, has_more: offset === 0, window_start_utc: window === 168 ? weekStart : timestamp,
    rows: offset === 0 ? events.rows : []
  }));
  mount();
  const next = screen.getByRole('button', { name: 'Следующие' });
  await waitFor(() => expect(next).toBeEnabled());
  expect(loadMonitoringSummary).toHaveBeenLastCalledWith(24, expect.any(AbortSignal));
  fireEvent.click(next);
  await screen.findByText('Страница 2');
  await waitFor(() => expect(loadMonitoringEvents).toHaveBeenLastCalledWith(24, 50, expect.any(AbortSignal)));
  await waitFor(() => expect(next).toBeDisabled());
  expect(selectorValues(1)).toEqual(['2', '9', '1']);
  fireEvent.click(screen.getByRole('button', { name: 'Предыдущие' }));
  await waitFor(() => expect(next).toBeEnabled());
  expect(screen.getByText('Страница 1')).toBeVisible();
  fireEvent.click(next);
  await screen.findByText('Страница 2');
  fireEvent.change(screen.getByLabelText('Период наблюдений'), { target: { value: '168' } });
  await waitFor(() => expect(loadMonitoringSummary).toHaveBeenLastCalledWith(168, expect.any(AbortSignal)));
  expect(loadMonitoringEvents).toHaveBeenLastCalledWith(168, 0, expect.any(AbortSignal));
  expect(screen.getByText('Страница 1')).toBeVisible();
  await waitFor(() => expect(selectorValues(1)).toEqual(['2', '0', '0']));
  expect(screen.getByText(/Сформировано сервером/)).toHaveTextContent(weekStart);
  expect(screen.getByText(/^Сформировано:/)).toHaveTextContent(weekStart);
  expect(loadMonitoringCapacity).toHaveBeenCalledOnce();
  expect(nextEventsOffset({ ...events, offset: 4950 })).toBe(5000);
  expect(nextEventsOffset({ ...events, offset: 5000 })).toBeNull();
  expect(nextEventsOffset({ ...events, has_more: false })).toBeNull();
  expect(nextEventsOffset({ ...events, limit: 100 })).toBeNull();
});

test('absent receipt and success age remain unknown even if stale is false', async () => {
  vi.mocked(loadMonitoringSummary).mockResolvedValue({ ...summary,
    activity: { ...summary.activity, last_received_age_seconds: null, stale: false },
    stream_coverage: [{ ...summary.stream_coverage[0]!, last_success_at_utc: timestamp, success_age_seconds: null, stale: false, continuity: null }] });
  mount(); await screen.findByText('Покрытие окна');
  expect(screen.getByText(/Приём активности:/)).toHaveTextContent('Возраст: Нет данных · Свежесть неизвестна');
  expect(screen.getByText('Поток health').nextElementSibling).toHaveTextContent('Свежесть неизвестна · Неизвестно');
});

test.each([
  [null, null, 'Свежесть неизвестна'],
  [timestamp, 200, 'Устарело (stale)']
] as const)('uses timestamps and age before stale for activity and streams (%s, %s)', async (time, age, expected) => {
  vi.mocked(loadMonitoringSummary).mockResolvedValue({ ...summary,
    activity: { ...summary.activity, last_received_at_utc: time, last_received_age_seconds: age, stale: true },
    stream_coverage: [{ ...summary.stream_coverage[0]!, last_success_at_utc: time, success_age_seconds: age, stale: true }]
  });
  mount();
  await screen.findByText('Покрытие окна');
  expect(screen.getByText(/Приём активности:/)).toHaveTextContent(expected);
  expect(screen.getByText('Поток health').nextElementSibling).toHaveTextContent(expected);
});

test('omits counters for an untouched stream and retains observed zero counters', async () => {
  const untouched = { ...summary.stream_coverage[0]!, last_attempt_at_utc: null, last_success_at_utc: null,
    gap_count: 0, unknown_lines_total: 0, heartbeat_total: 0, ingested_events_total: 0 };
  vi.mocked(loadMonitoringSummary).mockResolvedValue({ ...summary, stream_coverage: [
    untouched,
    { ...untouched, source_stream: 'recovery', last_success_at_utc: timestamp, success_age_seconds: 0,
      stale: false, continuity: 'continuous' }
  ] });
  mount();
  await screen.findByText('Покрытие окна');
  expect(screen.getByText('Поток health').parentElement).toHaveTextContent(/^Поток healthНет данных о потоке$/);
  expect(screen.getByText('Поток recovery').parentElement).toHaveTextContent('В пределах порога · Без обнаруженных пропусков');
  expect(screen.getByText('Поток recovery').parentElement).toHaveTextContent('Пропуски: 0 · Неизвестные строки: 0');
  fireEvent.click(screen.getByText('За выбранный период'));
  expect(screen.queryByText(/^health · Последняя попытка:/)).toBeNull();
  expect(screen.getByText(/^recovery · Последняя попытка:/)).toHaveTextContent('Heartbeat: 0 · Полученные события: 0');
});

test.each(['partial', 'stale'] as const)('capacity shows %s, units, partial/missing metrics and observed 1-vCPU configuration', async (status) => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...capacity, status, snapshot, snapshot_at_utc: timestamp, age_seconds: 3000 });
  mount();
  await screen.findByText(/Источник: vm130_resource_monitor/);
  const section = screen.getByRole('heading', { name: 'Ресурсы и ёмкость' }).parentElement!;
  expect(section).toHaveTextContent(status);
  expect(section).toHaveTextContent('2048 MiB');
  expect(section).toHaveTextContent('1 kB/s');
  expect(section).toHaveTextContent('2 MB/s');
  expect(section).toHaveTextContent('PSI CPU / memory / IO (%)');
  expect(section).toHaveTextContent('Сеть in / out · исторический p95');
  expect(section).toHaveTextContent('VM100: 1 vCPU — наблюдаемая конфигурация');
  expect(section).toHaveTextContent('Наблюдаемый link: —');
  expect(within(section).getAllByRole('row')[1]).toHaveTextContent('— / 12 %');
});

test('absent capacity snapshot is unavailable, never zero or healthy', async () => {
  mount();
  await screen.findByText('Снимок ресурсов отсутствует.');
  expect(screen.getByRole('heading', { name: 'Ресурсы и ёмкость' }).parentElement).toHaveTextContent('unavailable');
  expect(within(screen.getByRole('region', { name: 'Ресурсы и ёмкость' })).queryByRole('table')).toBeNull();
  expect(numberText(null, ' %')).toBe('—');
  expect(numberText(0, ' %')).toBe('0 %');
  expect(rateText(null)).toBe('—');
});

test.each([401, 403, 503] as const)('HTTP %s is handled without echoing error text', async (status) => {
  vi.mocked(loadMonitoringSummary).mockRejectedValue(new AdminApiError(status, 'token=synthetic-secret pii@example.test'));
  const view = mount();
  if (status === 401) await waitFor(() => expect(view.expired).toHaveBeenCalled());
  else {
    await screen.findByRole('alert');
    expect(view.expired).not.toHaveBeenCalled();
    if (status === 403) expect(screen.getByRole('alert')).toHaveTextContent('Доступ запрещён (403)');
  }
  expect(document.body.textContent).not.toContain('synthetic-secret');
});

test('manual copy is bounded, sanitizes secret/PII-shaped values and causes no extra requests', async () => {
  const secret = 'pii@example.test token=synthetic-secret PrivateKey=synthetic-key 10.253.1.10 https://provider.example.test';
  const poisoned = { ...summary, generated_at_utc: secret, arbitrary_extra: secret,
    event_observations: [{ ...summary.event_observations[0]!, event_type: secret }],
    activity: { ...summary.activity, last_received_at_utc: secret, last_selector_peaks_observed: { ...summary.activity.last_selector_peaks_observed, extra: secret } },
    stream_coverage: [{ ...summary.stream_coverage[0]!, continuity: secret }] };
  const poisonedCapacity = { ...capacity, status: secret, snapshot: { ...snapshot, source: secret, source_status: secret } };
  const exported = diagnosticSummary({ window: 24,
    summary: poisoned as unknown as AdminMonitoringSummaryResponse,
    capacity: poisonedCapacity as unknown as AdminCapacityResponse,
    events: { ...events, rows: [{ ...events.rows[0]!, event_type: secret }] } });
  for (const item of secret.split(' ')) expect(exported).not.toContain(item);
  expect(exported).toContain('B4/v1');
  expect(exported).toContain('historical_retained_only');
  expect(exported.length).toBeLessThanOrEqual(8000);
  mount();
  const button = screen.getByRole('button', { name: 'Скопировать диагностическую сводку' });
  await waitFor(() => expect(button).toBeEnabled());
  expect(writeText).not.toHaveBeenCalled();
  fireEvent.click(button);
  await screen.findByText('Диагностическая сводка скопирована.');
  expect(loadMonitoringSummary).toHaveBeenCalledOnce();
  expect(loadMonitoringEvents).toHaveBeenCalledOnce();
  expect(loadMonitoringCapacity).toHaveBeenCalledOnce();
  writeText.mockRejectedValueOnce(new Error('permission denied'));
  fireEvent.click(button);
  await screen.findByText('Не удалось скопировать сводку.');
});

test('diagnostics mark failed endpoints unavailable even after cached data; refresh is GET-only', async () => {
  mount();
  await screen.findByText('Покрытие окна');
  vi.mocked(loadMonitoringSummary).mockRejectedValue(new Error('transport'));
  fireEvent.click(screen.getByRole('button', { name: 'Обновить мониторинг' }));
  await screen.findByRole('alert');
  expect(screen.getByText(/^Сводка\. Показаны данные/)).toBeVisible();
  expect(selectorValues(1)).toEqual(['2', '9', '1']);
  const copy = screen.getByRole('button', { name: 'Скопировать диагностическую сводку' });
  await waitFor(() => expect(copy).toBeEnabled());
  fireEvent.click(copy);
  await waitFor(() => expect(writeText).toHaveBeenCalled());
  expect(writeText.mock.calls[0]![0]).toContain('summary: unavailable');
  expect(loadMonitoringSummary).toHaveBeenCalledTimes(2);
});

test('summary and events failures are independent of the other panels', async () => {
  vi.mocked(loadMonitoringSummary).mockRejectedValue(new Error('summary transport'));
  mount();
  expect(await screen.findByText(/^Сводка: Не удалось/)).toBeVisible();
  expect(selectorValues(1)).toEqual(['Нет данных', 'Нет данных', 'Нет данных']);
  expect(screen.queryByText('Нет событий за период')).toBeNull();
  expect(await screen.findByRole('list')).toBeVisible();
  expect(await screen.findByText('Снимок ресурсов отсутствует.')).toBeVisible();
  vi.mocked(loadMonitoringSummary).mockResolvedValue(summary);
  vi.mocked(loadMonitoringEvents).mockRejectedValue(new Error('events transport'));
  fireEvent.click(screen.getByRole('button', { name: 'Обновить мониторинг' }));
  expect(await screen.findByText(/^События: Не удалось/)).toBeVisible();
  expect(screen.getByText(/^События\. Показаны данные/)).toBeVisible();
  expect(screen.queryByText(/^Сводка: Не удалось/)).toBeNull();
  expect(selectorValues(1)).toEqual(['2', '9', '1']);
});

test('unmount cancels outstanding GETs and query configuration has no recurring polling', async () => {
  let requestSignal: AbortSignal | undefined;
  vi.mocked(loadMonitoringSummary).mockImplementation((_window, signal) => {
    requestSignal = signal;
    return new Promise(() => {});
  });
  const view = mount();
  await waitFor(() => expect(requestSignal).toBeDefined());
  expect(screen.getByText('Загрузка сводки…')).toBeVisible();
  expect(selectorValues(1)).toEqual(['Нет данных', 'Нет данных', 'Нет данных']);
  const monitoringQueries = view.client.getQueryCache().findAll({ queryKey: ['admin', 'monitoring'] });
  expect(monitoringQueries).toHaveLength(3);
  for (const query of monitoringQueries) expect(query.options).not.toHaveProperty('refetchInterval');
  expect(screen.getByRole('region', { name: 'Диагностика системы' })).toBeVisible();
  expect(view.client.getQueryCache().find({ queryKey: ['admin', 'diagnostic', null] })?.isActive()).toBe(false);
  view.unmount();
  await act(async () => {});
  expect(requestSignal!.aborted).toBe(true);
});

test('mobile tables remain bounded and keyboard-scrollable at existing breakpoint', async () => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...capacity, snapshot });
  mount(); await screen.findByText(/Источник: vm130_resource_monitor/);
  for (const name of ['Пять логических селекторов', 'Ресурсы виртуальных машин', 'Память и PSI гостевых систем']) {
    expect(screen.getByRole('region', { name })).toHaveAttribute('tabindex', '0');
  }
  const css = readFileSync('apps/admin/src/features/monitoring/Monitoring.module.css', 'utf8');
  expect(css).toContain('@media (max-width: 760px)');
  expect(css).toContain('overflow-x: auto');
  expect(css).toContain('minmax(0, 1fr)');
});

const lastSuccess = '2026-10-10T10:30:00Z';
const healthyGroup: AdminBackupGroup = {
  status: 'ok', last_success_utc: lastSuccess, last_attempt_utc: lastSuccess, last_failure_utc: null,
  last_result: 'success', max_age_seconds: 7200
};
const plannedGroup: AdminBackupGroup = {
  status: 'not_active', last_success_utc: null, last_attempt_utc: null, last_failure_utc: null,
  last_result: 'unknown', max_age_seconds: 129600
};
const backupSnapshot: AdminBackupSnapshot = {
  groups: {
    dr2a: healthyGroup,
    dr2b: { ...healthyGroup, last_failure_utc: '2026-10-10T02:00:00Z', max_age_seconds: 64800 },
    dr2c_daily: plannedGroup,
    dr2c_weekly: { ...plannedGroup, max_age_seconds: 777600 },
    dr2d: { ...healthyGroup, max_age_seconds: 129600 }
  },
  storage: { status: 'ok', usb_identity: 'ok', usb_free_pct: 43.27, luks_free_pct: null, luks_sample_utc: null, smart: null },
  last_restore_utc: null
};
const backupCapacity: AdminCapacityResponse = {
  ...capacity, status: 'available', generated_at_utc: '2026-10-10T12:15:00Z',
  snapshot_at_utc: timestamp, age_seconds: 900, snapshot: { ...snapshot, backups: backupSnapshot }
};
const backupPanel = () => within(screen.getByRole('region', { name: 'Резервные копии' }));
const backupRegion = (name: string | RegExp) => within(backupPanel().getByRole('region', { name }));
const field = (region: ReturnType<typeof within>, name: string) => region.getByText(name).nextElementSibling;

test('shows observed backup dates, ages and backend thresholds; a previous failure and intentionally disabled groups do not alert', async () => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...backupCapacity, status: 'partial' });
  mount();
  await backupPanel().findByText(/Снимок \(UTC\)/);
  expect(backupPanel().getByText(/содержит частичные данные/)).toBeVisible();
  expect(backupPanel().getAllByText('В порядке')).toHaveLength(4);
  expect(backupPanel().getAllByText('Ещё не включено')).toHaveLength(2);
  expect(backupPanel().queryByRole('alert')).toBeNull();
  const postgres = backupRegion(/PostgreSQL/);
  expect(field(postgres, 'Последняя успешная копия')).toHaveTextContent(lastSuccess);
  expect(field(postgres, 'Возраст на момент снимка')).toHaveTextContent(/^1 ч 30 мин$/);
  expect(field(postgres, 'Допустимый возраст')).toHaveTextContent(/^2 ч$/);
  const settings = backupRegion(/Секреты и настройки/);
  expect(field(settings, 'Последняя ошибка')).toHaveTextContent('2026-10-10T02:00:00Z');
  expect(field(settings, 'Допустимый возраст')).toHaveTextContent(/^18 ч$/);
  expect(field(backupRegion(/еженедельные/), 'Допустимый возраст')).toHaveTextContent(/^9 д$/);
  expect(field(backupRegion(/ежедневные/), 'Последняя успешная копия')).toHaveTextContent('Нет данных');
  expect(field(backupRegion(/Хранилище/), 'Свободно на USB')).toHaveTextContent('43.27 %');
  expect(field(backupRegion(/Хранилище/), 'SMART')).toHaveTextContent('Нет данных');
  expect(backupPanel().getByText('Нет замера / контейнер закрыт или недоступен')).toBeVisible();
  expect(backupPanel().queryByText('Замер LUKS')).toBeNull();
  expect(backupPanel().getByText('Проверочное восстановление ещё не подтверждено')).toBeVisible();
});

test('summarizes active failures and storage warnings while keeping a deferred attempt neutral', async () => {
  const groups = {
    ...backupSnapshot.groups,
    dr2a: { ...healthyGroup, status: 'failed', last_result: 'failure', last_attempt_utc: timestamp, last_failure_utc: timestamp },
    dr2b: { ...healthyGroup, status: 'stale', last_result: 'deferred', last_attempt_utc: timestamp },
    dr2c_daily: { ...plannedGroup, status: 'missing' },
    dr2d: { ...healthyGroup, status: 'inactive' }
  } as const;
  const smart = { passed: false, reallocated: 0, reported_uncorrectable: null, reallocation_events: 2,
    pending: 0, offline_uncorrectable: null, crc_errors: 11 };
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...backupCapacity, snapshot: { ...snapshot,
    backups: { groups, last_restore_utc: '2026-10-08T06:00:00Z',
      storage: { status: 'warning', usb_identity: 'wrong_identity', usb_free_pct: 0, luks_free_pct: 32.6,
        luks_sample_utc: lastSuccess, smart } }
  } });
  mount();
  const alert = await backupPanel().findByRole('alert');
  for (const text of ['PostgreSQL (DR2A) — Ошибка', 'Просрочено', 'Нет успешной копии', 'Расписание неактивно',
    'Хранилище — Предупреждение', 'USB — неверный диск', 'SMART — проверка не пройдена']) {
    expect(alert).toHaveTextContent(text);
  }
  expect(alert).not.toHaveTextContent(/еженедельные|Отложено/);
  const settings = backupRegion(/Секреты и настройки/);
  expect(field(settings, 'Последний результат')).toHaveTextContent('Отложено');
  expect(field(settings, 'Наблюдение результата')).toHaveTextContent(timestamp);
  expect(field(settings, 'Возраст на момент снимка')).toHaveTextContent(/^1 ч 30 мин$/);
  const storage = backupRegion(/Хранилище/);
  expect(field(storage, 'Идентификация USB')).toHaveClass(/backupBadText/);
  expect(field(storage, 'SMART')).toHaveClass(/backupBadText/);
  expect(field(storage, 'Свободно на USB')).toHaveTextContent(/^0 %$/);
  expect(field(storage, 'Свободно в LUKS')).toHaveTextContent('32.6 %');
  expect(field(storage, 'Замер LUKS')).toHaveTextContent(lastSuccess);
  fireEvent.click(storage.getByText('Счётчики SMART'));
  expect(field(storage, 'Переназначенные секторы')).toHaveTextContent(/^0$/);
  expect(field(storage, 'Зарегистрированные неисправимые ошибки')).toHaveTextContent('Нет данных');
  expect(field(storage, 'Ошибки CRC')).toHaveTextContent('11');
  expect(backupPanel().getByText(/Проверочное восстановление:.*2026-10-08/)).toHaveTextContent(/2 д 6 ч$/);
});

test.each([false, true])('renders SMART 196 as raw telemetry with optional normalized data (%s)', async (withDetails) => {
  const smart = { passed: true, reallocated: 0, reported_uncorrectable: 0, reallocation_events: 236854561472522,
    pending: 0, offline_uncorrectable: 0, crc_errors: 0, ...(withDetails ? {
      attribute_196: { value: 100, worst: 100, threshold: 30, status: 'ok' as const }
    } : {}) };
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...backupCapacity, snapshot: { ...snapshot, backups: {
    ...backupSnapshot, storage: { ...backupSnapshot.storage, status: 'ok', smart }
  } } });
  mount();
  const storage = within(await backupPanel().findByRole('region', { name: /Хранилище/ }));
  fireEvent.click(storage.getByText('Счётчики SMART'));
  expect(field(storage, 'SMART 196 (raw)')).toHaveTextContent(/^236854561472522$/);
  expect(storage.queryByText('События переназначения')).toBeNull();
  expect(backupPanel().queryByRole('alert')).toBeNull();
  if (withDetails) {
    expect(field(storage, 'SMART 196 — значение')).toHaveTextContent(/^100$/);
    expect(field(storage, 'SMART 196 — худшее значение')).toHaveTextContent(/^100$/);
    expect(field(storage, 'SMART 196 — порог')).toHaveTextContent(/^30$/);
    expect(field(storage, 'SMART 196 — статус')).toHaveTextContent('В норме');
  } else {
    expect(storage.queryByText('SMART 196 — значение')).toBeNull();
  }
});

test('allows SMART passed despite historical counters; null percentages remain absent and untrusted strings are hidden', async () => {
  const raw = 'token=synthetic-secret';
  const unavailableGroup = { ...healthyGroup, status: raw, last_attempt_utc: raw, last_result: raw } as unknown as AdminBackupGroup;
  const absentStatus = { last_success_utc: null, last_result: 'deferred' } as AdminBackupGroup;
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...backupCapacity, snapshot: { ...snapshot, backups: {
    ...backupSnapshot,
    groups: { ...backupSnapshot.groups, dr2a: unavailableGroup, dr2b: absentStatus,
      dr2c_daily: { ...plannedGroup, status: 'unknown' },
      dr2d: { ...healthyGroup, last_success_utc: '2026-09-31T12:00:00Z' } },
    storage: { ...backupSnapshot.storage, usb_identity: 'unavailable', usb_free_pct: null,
      smart: { passed: true, reallocated: null, reported_uncorrectable: null, reallocation_events: null,
        pending: null, offline_uncorrectable: null, crc_errors: 20 } }
  } } });
  mount();
  await backupPanel().findByText('Проверка пройдена');
  expect(backupPanel().queryByRole('alert')).toBeNull();
  expect(backupPanel().getAllByText('В порядке')).toHaveLength(1);
  expect(field(backupRegion(/Хранилище/), 'Свободно на USB')).toHaveTextContent('Нет данных');
  expect(field(backupRegion(/Хранилище/), 'Идентификация USB')).toHaveTextContent('Недоступен');
  expect(field(backupRegion(/PostgreSQL/), 'Наблюдение результата')).toHaveTextContent('Нет данных');
  expect(field(backupRegion(/Конфигурация Proxmox/), 'Возраст на момент снимка')).toHaveTextContent('Нет данных');
  expect(screen.queryByText(raw)).toBeNull();
});

test.each([snapshot, { ...snapshot, backups: null }, null])('shows no backup data for legacy, nullable or absent snapshots', async (value) => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...backupCapacity, snapshot: value, status: value ? 'available' : 'unavailable' });
  mount();
  expect(await backupPanel().findByText('Нет данных о резервных копиях.')).toBeVisible();
  expect(backupPanel().queryByText('В порядке')).toBeNull();
  expect(backupPanel().queryByRole('alert')).toBeNull();
});

test.each([
  ['stale', /Снимок устарел/],
  ['unavailable', /Текущий снимок недоступен/]
] as const)('shows historical results without a green badge for outer status %s', async (status, note) => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...backupCapacity, status });
  mount();
  expect(await backupPanel().findByText(note)).toBeVisible();
  expect(backupPanel().queryByText('В порядке')).toBeNull();
  expect(backupPanel().getAllByText('В порядке на момент снимка')).toHaveLength(4);
});

test('refresh uses the same Capacity query, retains a historical snapshot on error, preserves diagnostic copy and expires on 401', async () => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue(backupCapacity);
  const view = mount();
  await backupPanel().findByText(/Снимок/);
  const refresh = screen.getByRole('button', { name: 'Обновить мониторинг' });
  await waitFor(() => expect(refresh).toBeEnabled());
  const copy = screen.getByRole('button', { name: 'Скопировать диагностическую сводку' });
  fireEvent.click(copy);
  await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  expect(writeText.mock.calls[0]![0]).toBe(diagnosticSummary({ window: 24, summary, events, capacity: {
    ...backupCapacity, snapshot
  } }));
  vi.mocked(loadMonitoringCapacity).mockRejectedValueOnce(new AdminApiError(503, 'token=synthetic-secret'));
  fireEvent.click(refresh);
  expect(await backupPanel().findByText(/Показаны сохранённые наблюдения/)).toBeVisible();
  expect(backupPanel().queryByText('В порядке')).toBeNull();
  expect(backupPanel().getAllByText('В порядке на момент снимка')).toHaveLength(4);
  expect(loadMonitoringCapacity).toHaveBeenCalledTimes(2);
  expect(loadMonitoringCapacity).toHaveBeenLastCalledWith(expect.any(AbortSignal));
  vi.mocked(loadMonitoringCapacity).mockRejectedValueOnce(new AdminApiError(401, 'token=synthetic-secret'));
  fireEvent.click(refresh);
  await waitFor(() => expect(view.expired).toHaveBeenCalledOnce());
  expect(screen.queryByRole('region', { name: 'Резервные копии' })).toBeNull();
});

function physicalPoints(length: 96, pointAt: (index: number) => AdminPhysicalCapacityPoint): AdminPhysicalCapacityDay['points'];
function physicalPoints(length: 56, pointAt: (index: number) => AdminPhysicalCapacityPoint): AdminPhysicalCapacityWeek['points'];
function physicalPoints(length: 96 | 56, pointAt: (index: number) => AdminPhysicalCapacityPoint) {
  return Array.from({ length }, (_, index) => pointAt(index)) as AdminPhysicalCapacityDay['points'] | AdminPhysicalCapacityWeek['points'];
}

const noPhysicalPoint = { covered_seconds: 0, rx_avg_mbps: null, tx_avg_mbps: null };
const physicalMetrics = {
  covered_seconds: 960, p95_minutes: 16,
  rx_avg_mbps: 23, rx_p95_mbps: 42, rx_peak_mbps: 978,
  tx_avg_mbps: 0.005, tx_p95_mbps: null, tx_peak_mbps: 500
};
const physicalAsOf = Date.parse(timestamp) / 1000;
const physical: AdminPhysicalCapacitySnapshot = {
  as_of_epoch: physicalAsOf,
  mgts: {
    latest: { end_epoch: physicalAsOf - 120, covered_seconds: 60, rx_avg_mbps: 24, tx_avg_mbps: 0.005, link_mbps: 1000 },
    day: { ...physicalMetrics, bin_seconds: 900, points: physicalPoints(96, (index) => {
      if (index === 0 || index === 1) return { covered_seconds: 300, rx_avg_mbps: 10, tx_avg_mbps: 8 };
      if (index === 95) return { covered_seconds: 360, rx_avg_mbps: 0, tx_avg_mbps: 0.005 };
      return noPhysicalPoint;
    }) },
    week: { ...physicalMetrics, bin_seconds: 10800, points: physicalPoints(56, (index) => (
      index === 55 ? { covered_seconds: 960, rx_avg_mbps: 12, tx_avg_mbps: 9 } : noPhysicalPoint
    )) }
  },
  beeline: {
    latest: { end_epoch: physicalAsOf - 60, covered_seconds: 16, rx_avg_mbps: 0, tx_avg_mbps: 9, link_mbps: null },
    day: {
      covered_seconds: 0, p95_minutes: 0,
      rx_avg_mbps: null, rx_p95_mbps: null, rx_peak_mbps: null,
      tx_avg_mbps: null, tx_p95_mbps: null, tx_peak_mbps: null,
      bin_seconds: 900, points: physicalPoints(96, () => noPhysicalPoint)
    },
    week: { ...physicalMetrics, bin_seconds: 10800, points: physicalPoints(56, (index) => (
      index === 0 ? { covered_seconds: 960, rx_avg_mbps: 0, tx_avg_mbps: 0 } : noPhysicalPoint
    )) }
  }
};
const physicalCapacity: AdminCapacityResponse = {
  ...backupCapacity, snapshot: { ...backupCapacity.snapshot!, physical_links: physical }
};
const physicalSection = () => within(screen.getByRole('region', { name: 'Загрузка физических каналов' }));
const physicalCard = (role: 'МГТС' | 'Билайн') => within(physicalSection().getByRole('article', { name: role }));
const enableRefresh = () => waitFor(() => expect(screen.getByRole('button', { name: 'Обновить мониторинг' })).toBeEnabled());

const copyPortsButton = () => physicalSection().getByRole('button', { name: 'Скопировать сводку портов' });

test('copies both visible ports with measured UTC, units, zero and distinct freshness', async () => {
  const mgts = { ...physical.mgts, latest: { ...physical.mgts.latest!, end_epoch: physicalAsOf } };
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({
    ...physicalCapacity, status: 'available',
    snapshot: { ...physicalCapacity.snapshot!, source_status: 'available', physical_links: { ...physical, mgts } }
  });
  mount();
  await physicalSection().findByText(/Снимок \(UTC\)/);
  fireEvent.click(copyPortsButton());
  expect(await physicalSection().findByText('Сводка портов скопирована.')).toBeVisible();
  expect(writeText).toHaveBeenCalledExactlyOnceWith(
    'МГТС · RX 24 Мбит/с · TX <0,01 Мбит/с · 10.10.2026, 12:00 UTC · актуально на момент снимка\n' +
    'Билайн · RX 0 Мбит/с · TX 9 Мбит/с · 10.10.2026, 11:59 UTC · устаревшие данные'
  );
  expect(loadMonitoringCapacity).toHaveBeenCalledTimes(1);
});

test('offers the same plain text for manual copying when clipboard access fails', async () => {
  writeText.mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
  mount();
  await physicalSection().findByText('История физических каналов недоступна.');
  fireEvent.click(copyPortsButton());
  expect(await physicalSection().findByRole('alert')).toHaveTextContent('скопируйте вручную');
  const fallback = physicalSection().getByRole('textbox', { name: 'Сводка портов' });
  const missing = 'RX нет данных · TX нет данных · время неизвестно · актуальность неизвестна';
  expect(fallback).toHaveValue(`МГТС · ${missing}\nБилайн · ${missing}`);
  expect(fallback).toHaveAttribute('readonly');
  fireEvent.click(copyPortsButton());
  expect(await physicalSection().findByText('Сводка портов скопирована.')).toBeVisible();
  expect(fallback).not.toBeInTheDocument();
});

test('marks incomplete and cached port measurements without inventing a missing minute', async () => {
  const mgts = { ...physical.mgts, latest: { ...physical.mgts.latest!, end_epoch: physicalAsOf, covered_seconds: 30 } };
  const beeline = { ...physical.beeline, latest: null };
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({
    ...physicalCapacity, status: 'available',
    snapshot: { ...physicalCapacity.snapshot!, source_status: 'available', physical_links: { ...physical, mgts, beeline } }
  });
  mount();
  await physicalSection().findByText(/Снимок \(UTC\)/);
  fireEvent.click(copyPortsButton());
  await physicalSection().findByText('Сводка портов скопирована.');
  expect(writeText.mock.calls[0]?.[0]).toMatch(/МГТС.*неполные данные\nБилайн.*время неизвестно/);
  await enableRefresh();
  vi.mocked(loadMonitoringCapacity).mockRejectedValueOnce(new Error('Unavailable'));
  fireEvent.click(screen.getByRole('button', { name: 'Обновить мониторинг' }));
  await physicalSection().findByText(/Показаны данные предыдущего запроса/);
  fireEvent.click(copyPortsButton());
  await physicalSection().findByText('Сводка портов скопирована.');
  expect(writeText.mock.calls[1]?.[0]).toMatch(/МГТС.*устаревшие данные\nБилайн.*время неизвестно/);
});

test('physical charts use both roles, UTC boundaries, shared directional scale and server aggregates for both periods', async () => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue(physicalCapacity);
  mount();
  await physicalSection().findByText(/Снимок \(UTC\)/);
  const mgts = physicalCard('МГТС');
  const beeline = physicalCard('Билайн');
  expect(mgts.getByText('10.10.2026, 11:58')).toHaveAttribute('datetime', '2026-10-10T11:58:00.000Z');
  expect(mgts.getByText(/раньше снимка/)).toBeVisible();
  expect(mgts.getByText(/Согласованная скорость/)).toHaveTextContent(/1\s?000 Мбит\/с/);
  expect(beeline.getByText(/Согласованная скорость/)).toHaveTextContent('Нет данных');
  expect(beeline.getByText(/Покрытие 16/)).toHaveTextContent('16 / 60 с');
  expect(beeline.getByText(/Нет наблюдений за период/)).toBeVisible();
  expect(beeline.getByText(/Покрытие 0 %/)).toBeVisible();
  expect(beeline.queryByRole('img')).toBeNull();
  expect(within(mgts.getByRole('row', { name: /^RX/ })).getAllByRole('cell').map((cell) => cell.textContent))
    .toEqual(['23', '42', '978']);
  expect(mgts.getByRole('row', { name: /^TX/ })).toHaveTextContent('<0,01Нет данных500');
  const chart = mgts.getByRole('img');
  const [rx, tx] = [...chart.querySelectorAll('path')].map((path) => path.getAttribute('d') ?? '');
  expect(rx).toMatch(/^M5\.208[^,]+,[^ ]+ L15\.625,[^ ]+ M994\.79[^,]+,113$/);
  expect(tx).toMatch(/^M5\.208[^,]+,[^ ]+ L15\.625,[^ ]+ M994\.79/);
  expect(chart.querySelectorAll('rect')).toHaveLength(3);
  expect(chart.querySelectorAll('g > line')).toHaveLength(2);
  fireEvent.click(mgts.getByText('Значения по интервалам'));
  expect(mgts.getAllByRole('option')).toHaveLength(96);
  expect(mgts.getByText('От 10.10.2026, 11:45 до 10.10.2026, 12:00 UTC')).toBeVisible();
  expect(mgts.getByText('RX 0 · TX <0,01 · Мбит/с')).toBeVisible();
  fireEvent.change(mgts.getByLabelText('Интервал (UTC)'), { target: { value: '2' } });
  expect(mgts.getByText('От 09.10.2026, 12:30 до 09.10.2026, 12:45 UTC')).toBeVisible();
  expect(mgts.getByText('Покрытие 0 / 900 с')).toBeVisible();
  expect(mgts.getByText('Нет наблюдений')).toBeVisible();

  fireEvent.change(screen.getByLabelText('Период наблюдений'), { target: { value: '168' } });
  await waitFor(() => expect(loadMonitoringSummary).toHaveBeenLastCalledWith(168, expect.any(AbortSignal)));
  expect(loadMonitoringCapacity).toHaveBeenCalledOnce();
  const weekChart = beeline.getByRole('img');
  expect(weekChart.querySelector('path')).toHaveAttribute('d', expect.stringMatching(/^M8\.928[^,]+,113$/));
  expect(weekChart.querySelectorAll('g > line')).toHaveLength(2);
  fireEvent.click(beeline.getByText('Значения по интервалам'));
  expect(beeline.getAllByRole('option')).toHaveLength(56);
  expect(beeline.getByText('От 03.10.2026, 12:00 до 03.10.2026, 15:00 UTC')).toBeVisible();
  expect(beeline.getByText('RX 0 · TX 0 · Мбит/с')).toBeVisible();
  expect(mgts.getByRole('img').querySelector('path')).toHaveAttribute('d', expect.stringMatching(/M991\.071[^,]+,[^ ]+$/));
});

test.each([undefined, null])('legacy and nullable physical links show unavailable history (%s)', async (physical_links) => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...physicalCapacity, snapshot: { ...snapshot, physical_links } });
  mount();
  expect(await physicalSection().findByText('История физических каналов недоступна.')).toBeVisible();
  expect(physicalSection().queryByRole('img')).toBeNull();
});

test('physical history shows loading and errors without cached data', async () => {
  let finish: (reason: unknown) => void = () => {};
  vi.mocked(loadMonitoringCapacity).mockImplementationOnce(() => new Promise((_resolve, reject) => { finish = reject; }));
  mount();
  expect(await physicalSection().findByText(/Загрузка истории/)).toBeVisible();
  finish(new AdminApiError(503, 'SYNTHETIC_SECRET'));
  expect(await physicalSection().findByRole('alert')).toHaveTextContent('Не удалось загрузить историю физических каналов.');
  expect(physicalSection().queryByText(/SYNTHETIC_SECRET/)).toBeNull();
  expect(physicalSection().queryByRole('img')).toBeNull();
});

test.each(['stale', 'unavailable'] as const)('physical history stays historical for outer status %s', async (status) => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue({ ...physicalCapacity, status });
  mount();
  expect(await physicalSection().findByText(/Показана сохранённая история/)).toBeVisible();
  expect(await backupPanel().findAllByText('В порядке на момент снимка')).toHaveLength(4);
});

test('physical history survives a failed refresh, stays out of diagnostic copy and disappears on 401', async () => {
  vi.mocked(loadMonitoringCapacity).mockResolvedValue(physicalCapacity);
  const view = mount();
  expect(await physicalSection().findByText(/Источник сообщил о неполных данных/)).toBeVisible();
  const refresh = screen.getByRole('button', { name: 'Обновить мониторинг' });
  await enableRefresh();
  fireEvent.click(screen.getByRole('button', { name: 'Скопировать диагностическую сводку' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  expect(writeText.mock.calls[0]![0]).toBe(diagnosticSummary({ window: 24, summary, events, capacity: backupCapacity }));
  vi.mocked(loadMonitoringCapacity).mockRejectedValueOnce(new AdminApiError(503, 'synthetic'));
  fireEvent.click(refresh);
  expect(await physicalSection().findByText(/Показаны данные предыдущего запроса/)).toBeVisible();
  expect(physicalCard('МГТС').getByRole('img')).toBeVisible();
  expect(loadMonitoringCapacity).toHaveBeenCalledTimes(2);
  expect(await backupPanel().findByText(/Показаны сохранённые наблюдения/)).toBeVisible();
  await enableRefresh();
  vi.mocked(loadMonitoringCapacity).mockRejectedValueOnce(new AdminApiError(401, 'synthetic'));
  fireEvent.click(refresh);
  await waitFor(() => expect(view.expired).toHaveBeenCalledOnce());
  expect(screen.queryByRole('region', { name: 'Загрузка физических каналов' })).toBeNull();
});

test('malformed dates, rates and unrecognized data never display as physical observations', async () => {
  const unknown = 'SYNTHETIC_RAW_FIELD';
  const mgts = structuredClone(physical.mgts);
  const beeline = structuredClone(physical.beeline);
  mgts.day.points[2] = { covered_seconds: 300, rx_avg_mbps: -4, tx_avg_mbps: Number.NaN };
  mgts.day.rx_peak_mbps = Number.POSITIVE_INFINITY;
  mgts.latest!.link_mbps = -1000;
  beeline.latest!.end_epoch = Number.MAX_SAFE_INTEGER;
  const malformed = {
    ...physicalCapacity,
    snapshot: { ...physicalCapacity.snapshot!, physical_links: { ...physical, mgts, beeline, unknown } }
  };
  vi.mocked(loadMonitoringCapacity).mockResolvedValueOnce(malformed);
  mount();
  expect(await physicalSection().findByText(/Снимок \(UTC\)/)).toBeVisible();
  expect(physicalCard('Билайн').getByText('Нет данных о последней минуте.')).toBeVisible();
  expect(physicalCard('МГТС').getByText(/Согласованная скорость/)).toHaveTextContent('Нет данных');
  expect(physicalCard('МГТС').getByRole('row', { name: /^RX/ })).toHaveTextContent('Нет данных');
  expect(physicalCard('МГТС').getByRole('img').innerHTML).not.toMatch(/NaN|Infinity|-4/);
  expect(physicalSection().queryByText(unknown)).toBeNull();
  await enableRefresh();
  vi.mocked(loadMonitoringCapacity).mockResolvedValueOnce({
    ...malformed, snapshot: { ...malformed.snapshot, physical_links: { ...physical, as_of_epoch: Number.MAX_SAFE_INTEGER } }
  });
  fireEvent.click(screen.getByRole('button', { name: 'Обновить мониторинг' }));
  expect(await physicalSection().findByText('История физических каналов недоступна.')).toBeVisible();
});
