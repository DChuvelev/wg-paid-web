import { render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { WorkspaceConnections } from './WorkspaceConnections';
import { workspace } from './workspaceFixtures';

test('joins separate variants, converts rates, and keeps missing or disabled telemetry out of activity', () => {
  const snapshot = workspace();
  snapshot.runtime.rows.push({ ...snapshot.runtime.rows[0]!, configuration_id: snapshot.retired_configuration_ids[0]!,
    profile_id: snapshot.user.configurations[0]!.variants[1]!.profile_id, protocol: 'amneziawg' });
  render(<WorkspaceConnections data={snapshot} />);
  const laptop = within(screen.getByRole('heading', { name: '#1 · Ноутбук' }).closest('article')!);
  expect(laptop.getByText(/^WG · active/)).toBeInTheDocument();
  expect(laptop.getByText(/^AWG · active/)).toBeInTheDocument();
  expect(laptop.getByText('16 бит/с / 0 бит/с')).toBeInTheDocument();
  expect(laptop.getByText('Неизвестно')).toBeInTheDocument();
  const retired = within(screen.getByRole('heading', { name: '#2 · Старый телефон' }).closest('article')!);
  expect(retired.getByText('Отключён')).toBeInTheDocument();
  expect(retired.getByText(/Выведена из эксплуатации/)).toBeInTheDocument();
  expect(retired.queryByText(/бит\/с/)).toBeNull();
});

test('workspace stale cannot be overridden by receipt-only freshness or altered snapshot identity', () => {
  const snapshot = workspace();
  const recentReceipt = { ...snapshot.runtime, received_at: '2026-12-08T10:01:00Z' };
  const rendered = render(<WorkspaceConnections data={{ ...snapshot, runtime: { ...snapshot.runtime, stale: true } }} latest={recentReceipt} />);
  expect(screen.getByText(/Устаревший снимок/)).toBeInTheDocument();
  expect(screen.queryByText(/бит\/с/)).toBeNull();
  rendered.rerender(<WorkspaceConnections data={snapshot} latest={recentReceipt} />);
  expect(screen.getByText(/Свежесть наблюдений неизвестна/)).toBeInTheDocument();
  expect(screen.queryByText(/бит\/с/)).toBeNull();
});
