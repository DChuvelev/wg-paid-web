import { Link, useLocation } from 'react-router';
import type { CohortResponse } from '@wg-paid/api';
import type { SourceSelection } from './invitationSourceDomain';
import styles from '../userWorkspace/UserWorkspace.module.css';

export function InvitationCohortSummary({ data, source }: { data: CohortResponse; source: SourceSelection }) {
  const location = useLocation();
  const sourceNavigation = {
    entry: `${location.key}/${data.origin}/${data.source_id}`,
    filter: { origin: data.origin, selection: source }
  };
  const time = new Intl.DateTimeFormat('ru', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'UTC' });
  return <section aria-label="Прямые регистрации" lang="ru">
    <h3>Прямые регистрации</h3>
    <p>Данные на {time.format(new Date(data.as_of_utc))} UTC.</p>
    <dl className={styles.fields}>
      <div><dt>Зарегистрировано</dt><dd>{data.registered}</dd></div>
      <div><dt>Сохранены конфигурации</dt><dd>{data.retained_configuration_evidence}</dd></div>
      <div><dt>Наблюдались подключения</dt><dd>{data.observed_connection}</dd></div>
      <div><dt>Свидетельства подключения отсутствуют</dt><dd>{data.no_connection_evidence}</dd></div>
      <div><dt>Активны на момент снимка</dt><dd>{data.runtime_stale ? 'Неизвестно' : data.active_now ?? 'Неизвестно'}</dd></div>
      <div><dt>Активность на момент снимка неизвестна</dt><dd>{data.active_now_unknown}</dd></div>
      <div><dt>Коммерческие аккаунты в области платежей</dt><dd>{data.commercial_accounts}</dd></div>
      <div><dt>Подтверждён первый полный платёж</dt><dd>{data.first_full_paid}</dd></div>
      <div><dt>Первый полный платёж неизвестен</dt><dd>{data.first_full_payment_unknown}</dd></div>
    </dl>
    {data.runtime_stale ? <p>Снимок подключений устарел или отсутствует.</p> : null}
    <nav className={styles.actions} aria-label="Списки по источнику">
      <Link to="/users" state={{ sourceNavigation }}>Открыть Users</Link>
      <Link to="/connections" state={{ sourceNavigation }}>Открыть Connections</Link>
    </nav>
  </section>;
}
