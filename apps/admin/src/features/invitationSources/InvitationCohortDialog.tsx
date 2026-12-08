import adminStyles from '../../app/Admin.module.css';
import { ModalDialog } from '../../components/ModalDialog';
import { ReadOnlyQueryState } from '../../components/ReadOnlyQueryState';
import { InvitationCohortSummary } from './InvitationCohortSummary';
import { useInvitationCohort, type CohortSource } from './useInvitationCohort';

export function InvitationCohortDialog({ source, close, onSessionExpired }: {
  source: CohortSource; close: () => void; onSessionExpired: () => void;
}) {
  const query = useInvitationCohort(source, onSessionExpired);
  return <ModalDialog title={`Статистика приглашений · ${source.label}`} onClose={close} closeLabel="Закрыть">
    <ReadOnlyQueryState pending={query.isPending} error={query.error} retry={() => void query.refetch()} />
    {query.data ? <>
      <InvitationCohortSummary data={query.data} source={source} />
      <button className={adminStyles.secondaryButton} type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Обновить статистику</button>
    </> : null}
  </ModalDialog>;
}
