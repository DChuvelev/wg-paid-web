import adminStyles from '../app/Admin.module.css';
import { AdminApiError } from '../lib/adminApi';

export function ReadOnlyQueryState({ pending, error, retry }: {
  pending: boolean; error: unknown; retry: () => void;
}) {
  if (pending) return <p role="status">Загрузка…</p>;
  if (!error) return null;
  const status = error instanceof AdminApiError ? error.status : undefined;
  if (status === 401) return null;
  if (status === 403) return <p role="alert">Доступ запрещён.</p>;
  if (status === 404) return <p role="alert">Запись не найдена.</p>;
  if (status === 422) return <p role="alert">Неверный идентификатор или параметры запроса.</p>;
  return <p role="alert">Не удалось загрузить данные. <button className={adminStyles.secondaryButton} type="button" onClick={retry}>Повторить</button></p>;
}
