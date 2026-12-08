import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { workspace } from '../userWorkspace/workspaceFixtures';
import { InvitationCohortSummary } from './InvitationCohortSummary';

test('keeps cohort, payment eligibility, zero and unknown evidence distinct', () => {
  const cohort = workspace().direct_invitation_cohort;
  const source = { source_id: cohort.source_id, label: 'Synthetic', secondary_label: null };
  const { rerender } = render(<MemoryRouter><InvitationCohortSummary data={{
    ...cohort, registered: 0, commercial_accounts: 0, active_now: null, active_now_unknown: 0,
    first_full_paid: 0, first_full_payment_unknown: 0, runtime_stale: true
  }} source={source} /></MemoryRouter>);
  expect(screen.getByText('Зарегистрировано').nextElementSibling).toHaveTextContent('0');
  expect(screen.getByText('Активны на момент снимка').nextElementSibling).toHaveTextContent('Неизвестно');
  expect(screen.queryByText(/NaN|Infinity|%/)).toBeNull();
  rerender(<MemoryRouter><InvitationCohortSummary data={cohort} source={source} /></MemoryRouter>);
  expect(screen.getByText('Зарегистрировано').nextElementSibling).toHaveTextContent('4');
  expect(screen.getByText('Коммерческие аккаунты в области платежей').nextElementSibling).toHaveTextContent('2');
  expect(screen.getByText('Первый полный платёж неизвестен').nextElementSibling).toHaveTextContent('1');
});
