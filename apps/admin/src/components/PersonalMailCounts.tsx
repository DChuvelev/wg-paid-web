import type { PersonalMailStateCount } from '@wg-paid/api';

function mailKind(kind: string, ru: boolean) {
  switch (kind) {
    case 'pilot_monthly': return ru ? 'Ежемесячное Pilot' : 'Pilot monthly';
    case 'referral_reward': return ru ? 'Реферальный бонус' : 'Referral reward';
    case 'renewal': return ru ? 'Продление' : 'Renewal';
    default: return ru ? 'Неизвестный вид' : 'Unknown kind';
  }
}

function mailState(state: string, ru: boolean) {
  switch (state) {
    case 'accepted': return ru ? 'Принято SMTP' : 'Accepted by SMTP';
    case 'claimed': return ru ? 'Отправляется' : 'Dispatching';
    case 'uncertain': return ru ? 'Результат неизвестен' : 'Outcome unknown';
    case 'queued': return ru ? 'В очереди' : 'Queued';
    case 'failed': return ru ? 'Ошибка' : 'Failed';
    case 'suppressed': return ru ? 'Подавлено' : 'Suppressed';
    default: return ru ? 'Неизвестное состояние' : 'Unknown state';
  }
}

export function PersonalMailStatus({ kind, state, ru = false }: { kind: string; state: string; ru?: boolean }) {
  return <>{mailKind(kind, ru)} · {mailState(state, ru)}</>;
}

export function PersonalMailCounts({ counts, ru = false }: { counts?: PersonalMailStateCount[]; ru?: boolean }) {
  if (!counts?.length) return <p>{counts ? (ru ? 'Записей нет' : 'No records') : (ru ? 'Нет данных' : 'Unavailable')}</p>;
  return <ul>{counts.map(({ kind, state, count }, index) =>
    <li key={index}><PersonalMailStatus kind={kind} state={state} ru={ru} />: {count}</li>
  )}</ul>;
}
