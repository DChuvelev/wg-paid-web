import { useEffect } from 'react';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { AdminApiError, isUnauthorized } from '../lib/adminApi';

export const readSnapshotOptions = {
  retry: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  gcTime: 0
} as const;

export function useReadAccess(error: unknown, key: QueryKey, onSessionExpired: () => void) {
  const client = useQueryClient();
  const status = error instanceof AdminApiError ? error.status : undefined;
  useEffect(() => {
    if (isUnauthorized(error)) onSessionExpired();
    if (!(error instanceof AdminApiError) || (status !== 403 && status !== 404)) return;
    void client.cancelQueries({ queryKey: key }, { revert: false });
    for (const query of client.getQueryCache().findAll({ queryKey: key })) {
      if (query.state.error !== error || query.state.data !== undefined) {
        query.setState({ data: undefined, error, status: 'error' });
      }
    }
  }, [client, error, key, onSessionExpired, status]);
  return status;
}
