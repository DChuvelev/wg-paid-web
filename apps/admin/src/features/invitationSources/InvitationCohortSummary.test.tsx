import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { workspace } from '../userWorkspace/workspaceFixtures';
import { InvitationCohortSummary } from './InvitationCohortSummary';

test('keeps cohort, payment eligibility, zero and unknown evidence distinct', () => {
  const cohort = workspace().direct_invitation_cohort;
  const source = { source_id: cohort.source_id, label: 'Synthetic', secondary_label: null };
  const { rerender } = render(<MemoryRouter><InvitationCohortSummary data={{
    ...cohort, registered: 0, commercial_accounts: 0, retained_configuration_evidence: 0, observed_connection: 0, active_now: null, active_now_unknown: 0,
    first_full_paid: 0, first_full_payment_unknown: 0, runtime_stale: true
  }} source={source} /></MemoryRouter>);
  expect(screen.getByText('Зарегистрировано').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Активны на момент снимка').nextElementSibling).toHaveTextContent('Неизвестно');
  expect(screen.queryByText(/NaN|Infinity|%/)).toBeNull();
  expect(screen.queryAllByRole('meter')).toHaveLength(0);
  expect(screen.getAllByText('Зарегистрированные: 0')).toHaveLength(2);
  expect(screen.getByText('Коммерческие аккаунты в области платежей: 0')).toBeInTheDocument();
  rerender(<MemoryRouter><InvitationCohortSummary data={cohort} source={source} /></MemoryRouter>);
  expect(screen.getByText('Зарегистрировано').nextElementSibling).toHaveTextContent('4');
  expect(screen.getByText('Коммерческие аккаунты в области платежей').nextElementSibling).toHaveTextContent('2');
  expect(screen.getByText('Первый полный платёж неизвестен').nextElementSibling).toHaveTextContent('1');
  const cases = [
    ['Сохранены конфигурации', 3, 4, '75', 'Зарегистрированные'],
    ['Наблюдались подключения', 2, 4, '50', 'Зарегистрированные'],
    ['Подтверждён первый полный платёж', 1, 2, '50', 'Коммерческие аккаунты в области платежей']
  ] as const;
  for (const [label, count, total, percentage, denominator] of cases) {
    const row = within(screen.getByText(label).parentElement!);
    expect(row.getByText(String(count), { exact: true })).toBeVisible();
    expect(row.getByText(new RegExp(`^${percentage}\\s*% · ${denominator}: ${total}$`))).toBeVisible();
    const meter = row.getByRole('meter', { name: label });
    expect(meter).toHaveAttribute('value', String(count));
    expect(meter).toHaveAttribute('max', String(total));
  }

});
