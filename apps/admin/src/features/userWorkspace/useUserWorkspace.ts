import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { loadUserWorkspace } from '../../lib/adminApi';
import { readSnapshotOptions, useReadAccess } from '../../components/useReadAccess';

export const workspacePageSize = 50;
export type HistoryOffset = 'payments_offset' | 'mail_offset' | 'events_offset';

export function useUserWorkspace(userId: string, onSessionExpired: () => void, section?: HistoryOffset, offset = 0) {
  const rootKey = useMemo(() => ['admin', 'user-workspace', userId] as const, [userId]);
  const query = useQuery({
    ...readSnapshotOptions,
    queryKey: section ? [...rootKey, section, offset, workspacePageSize] : rootKey,
    queryFn: ({ signal }) => loadUserWorkspace(userId, {
      limit: workspacePageSize, ...(section ? { [section]: offset } : {})
    }, signal),
    enabled: !section || offset > 0
  });
  const status = useReadAccess(query.error, rootKey, onSessionExpired);
  return { ...query, data: status === 401 || status === 403 || status === 404 ? undefined : query.data };
}
