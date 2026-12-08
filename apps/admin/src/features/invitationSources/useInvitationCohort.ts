import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadInvitationCohort } from '../../lib/adminApi';
import { readSnapshotOptions, useReadAccess } from '../../components/useReadAccess';
import type { SourceOrigin, SourceSelection } from './invitationSourceDomain';

export type CohortSource = SourceSelection & { origin: SourceOrigin };

export function useInvitationCohort(source: CohortSource, onSessionExpired: () => void) {
  const queryKey = useMemo(() => ['admin', 'invitation-cohort', source.origin, source.source_id] as const,
    [source.origin, source.source_id]);
  const query = useQuery({ ...readSnapshotOptions, queryKey,
    queryFn: ({ signal }) => loadInvitationCohort({ origin: source.origin, source_id: source.source_id }, signal)
  });
  const status = useReadAccess(query.error, queryKey, onSessionExpired);
  return { ...query, data: status === 401 || status === 403 || status === 404 ? undefined : query.data };
}
