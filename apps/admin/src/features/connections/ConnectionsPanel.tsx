import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { InvitedByFilter } from '../invitationSources/InvitedByFilter';
import type { InvitationSourceFilter, SourceNavigation } from '../invitationSources/invitationSourceDomain';
import { AdminApiError, isUnauthorized, loadRuntimeConnections } from '../../lib/adminApi';
import {
  type ConnectionSort,
  type ConnectionSortKey,
  type RuntimeProtocol,
  type RuntimeStatus,
  formatTimestamp,
  groupRuntimeConnections,
  filterRuntimeConnections,
  runtimeConnectionsKey,
  selectors
} from './connectionsDomain';
import { ConnectionsTable } from './ConnectionsTable';
import { SelectorCatalogTable } from './SelectorCatalogTable';
import { SelectorLoadView } from './SelectorLoadView';
import adminStyles from '../../app/Admin.module.css';
import styles from './Connections.module.css';

const pollIntervalMs = 5000;

interface ConnectionsPanelProps {
  active: boolean;
  sourceNavigation?: SourceNavigation;
  onSessionExpired: () => void;
}

function seconds(value: number | null) {
  return value === null ? '—' : `${Math.round(value)} s`;
}

function toggled<T>(current: ReadonlySet<T>, value: T, checked: boolean) {
  const next = new Set(current);
  if (checked) next.add(value);
  else next.delete(value);
  return next;
}

const statusOptions: Array<{ label: string; value: RuntimeStatus }> = [
  { label: 'Now', value: 'now' },
  { label: 'Active', value: 'active' },
  { label: 'Idle', value: 'idle' },
  { label: 'Never Seen', value: 'never_seen' }
];

const protocolOptions: Array<{ label: string; value: RuntimeProtocol }> = [
  { label: 'WG', value: 'wireguard' },
  { label: 'AWG', value: 'amneziawg' }
];

export function ConnectionsPanel({ active, onSessionExpired, sourceNavigation }: ConnectionsPanelProps) {
  const queryClient = useQueryClient();
  const [attribution, setAttribution] = useState<InvitationSourceFilter>({ origin: 'all' });
  const [view, setView] = useState<'table' | 'selectors'>('table');
  const [search, setSearch] = useState('');
  const [statuses, setStatuses] = useState<Set<RuntimeStatus>>(() => new Set());
  const [selectedSelectors, setSelectedSelectors] = useState<Set<string>>(() => new Set());
  const [protocols, setProtocols] = useState<Set<RuntimeProtocol>>(() => new Set());
  const appliedSource = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (sourceNavigation && appliedSource.current !== sourceNavigation.entry) setAttribution(sourceNavigation.filter);
    appliedSource.current = sourceNavigation?.entry;
  }, [sourceNavigation]);
  const [sort, setSort] = useState<ConnectionSort>({ direction: 'asc', key: 'user' });
  const query = useQuery({
    queryKey: runtimeConnectionsKey,
    queryFn: ({ signal }) => loadRuntimeConnections(signal),
    enabled: active,
    refetchInterval: active ? pollIntervalMs : false,
    refetchIntervalInBackground: false,
    retry: false,
    throwOnError: false
  });

  useEffect(() => {
    if (!active) void queryClient.cancelQueries({ queryKey: runtimeConnectionsKey });
  }, [active, queryClient]);

  useEffect(() => {
    if (isUnauthorized(query.error)) onSessionExpired();
  }, [onSessionExpired, query.error]);

  const snapshot = query.data;
  const hasSnapshot = snapshot !== undefined && snapshot.generated_at !== null;
  const hasRows = hasSnapshot && snapshot.rows.length > 0;
  const filters = useMemo(() => ({ attribution, protocols, search, selectors: selectedSelectors, statuses }),
    [attribution, protocols, search, selectedSelectors, statuses]);
  const filteredRows = useMemo(() => filterRuntimeConnections(snapshot?.rows ?? [], filters), [snapshot?.rows, filters]);
  const groups = useMemo(() => groupRuntimeConnections(snapshot?.rows ?? [], filters, sort, filteredRows),
    [snapshot?.rows, filters, sort, filteredRows]);

  const changeSort = (key: ConnectionSortKey) => {
    setSort((current) => current.key === key
      ? { ...current, direction: current.direction === 'asc' ? 'desc' : 'asc' }
      : {
          key,
          direction: key === 'last_handshake' || key === 'last_activity' ? 'desc' : 'asc'
        });
  };

  return (
    <section className={`${adminStyles.sectionCard} ${adminStyles.dataPanel} ${styles.panel}`} id="connections" aria-labelledby="connections-title">
      <div className={styles.toolbar}>
        <h2 id="connections-title">Connections</h2>
        <div className={styles.viewToggle} role="group" aria-label="Connections presentation">
          <button aria-pressed={view === 'table'} type="button" onClick={() => setView('table')}>Table</button>
          <button aria-pressed={view === 'selectors'} type="button" onClick={() => setView('selectors')}>Selectors</button>
        </div>
        {snapshot ? (
          <dl className={styles.snapshotMetadata}>
            <div><dt>Generated</dt><dd>{formatTimestamp(snapshot.generated_at)}</dd></div>
            <div><dt>Received</dt><dd>{formatTimestamp(snapshot.received_at)}</dd></div>
            <div><dt>Snapshot age</dt><dd>{seconds(snapshot.snapshot_age_seconds)}</dd></div>
            <div><dt>Sample interval</dt><dd>{seconds(snapshot.sample_interval_seconds)}</dd></div>
          </dl>
        ) : null}

        <div className={styles.toolbarStatus}>
          {hasRows ? <span className={adminStyles.count}>{snapshot.rows.length}</span> : null}
          <span role="status">{query.isFetching && snapshot ? 'Refreshing…' : ''}</span>
        </div>
      </div>

      {snapshot?.stale ? <p className={styles.staleWarning} role="status">Telemetry is stale. Treat the last snapshot as historical operational data.</p> : null}
      {query.isError && !isUnauthorized(query.error) ? <p className={adminStyles.alert} role="alert">Unable to load runtime telemetry.</p> : null}
      {snapshot && snapshot.unmatched_runtime_rows_count > 0 ? (
        <p className={styles.diagnostic} role="status">Unmatched runtime rows: {snapshot.unmatched_runtime_rows_count}</p>
      ) : null}

      {query.isPending && active ? <p className={adminStyles.statusLine} role="status">Loading runtime telemetry…</p> : null}
      {snapshot && !hasSnapshot ? <p className={styles.waitingState} role="status">Waiting for the first telemetry snapshot.</p> : null}
      {hasSnapshot && !hasRows ? <p className={styles.emptyState}>Snapshot received; it contains no runtime connection rows.</p> : null}

      {hasSnapshot ? (
        <div className={styles.filters} aria-label="Connection filters">
          <div className={styles.searchControls}>
            <label className={styles.searchFilter}>
              <span>Search user or configuration</span>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <InvitedByFilter compact value={attribution} onChange={setAttribution} onSessionExpired={onSessionExpired} />
          </div>
          <div className={styles.checkboxFilters}>
          <fieldset>
            <legend>Status</legend>
            <div>{statusOptions.map((option) => (
              <label key={option.value}><input
                checked={statuses.has(option.value)}
                type="checkbox"
                onChange={(event) => setStatuses(toggled(statuses, option.value, event.target.checked))}
              />{option.label}</label>
            ))}</div>
          </fieldset>
          <fieldset>
            <legend>Selector</legend>
            <div>{selectors.map((selector) => (
              <label key={selector}><input
                checked={selectedSelectors.has(selector)}
                type="checkbox"
                onChange={(event) => setSelectedSelectors(toggled(selectedSelectors, selector, event.target.checked))}
              />{selector}</label>
            ))}</div>
          </fieldset>
          <fieldset>
            <legend>Protocol</legend>
            <div>{protocolOptions.map((option) => (
              <label key={option.value}><input
                checked={protocols.has(option.value)}
                type="checkbox"
                onChange={(event) => setProtocols(toggled(protocols, option.value, event.target.checked))}
              />{option.label}</label>
            ))}</div>
          </fieldset>
            <small>No selection means all values.</small>
          </div>
        </div>
      ) : null}

      {hasRows ? <p className={styles.counterNote}>RX/TX totals are current protocol runtime counters. They are not monthly traffic, billing usage, or quota.</p> : null}
      {view === 'table' && hasRows ? (
        groups.length ? <ConnectionsTable groups={groups} sort={sort} onSort={changeSort} />
          : <p className={styles.emptyState}>No runtime connection rows match the current filters.</p>
      ) : null}
      {view === 'selectors' && snapshot ? (
        <div className={`${styles.selectorsContent} ${adminStyles.dataViewport}`}>
          {!(query.error instanceof AdminApiError && (query.error.status === 401 || query.error.status === 403))
            ? <SelectorCatalogTable snapshot={snapshot} /> : null}
          {hasRows ? <>
            {!filteredRows.length ? <p className={styles.emptyState}>No runtime connection rows match the current filters.</p> : null}
            <SelectorLoadView rows={filteredRows} />
          </> : null}
        </div>
      ) : null}
    </section>
  );
}
