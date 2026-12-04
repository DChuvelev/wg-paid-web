import type { AdminRuntimeConnectionsResponse } from '@wg-paid/api';
import { formatTimestamp, selectors } from './connectionsDomain';
import styles from './Connections.module.css';

export function SelectorCatalogTable({ snapshot }: { snapshot: AdminRuntimeConnectionsResponse }) {
  const stale = snapshot.selector_catalog_stale === true;
  return <section aria-labelledby="selector-catalog-title">
    <h3 id="selector-catalog-title">Selector catalog</h3>
    {stale ? <p role="status" className={styles.staleWarning}>Selector catalog is stale.</p> : null}
    {snapshot.selector_catalog_generated_at || snapshot.selector_source_generation ? <p>
      {formatTimestamp(snapshot.selector_catalog_generated_at ?? null)} · Generation {snapshot.selector_source_generation ?? 'Unavailable'}
    </p> : null}
    <div className={styles.catalogOverflow}>
      <table aria-labelledby="selector-catalog-title" className={styles.catalogTable}>
        <thead><tr><th>Selector</th><th>Location</th><th>Endpoint IP</th><th>Public IP</th><th>Freshness</th></tr></thead>
        <tbody>{selectors.map((id, index) => {
          const row = snapshot.selectors?.find(selector => selector.selector === index + 1);
          const freshness = !row?.public_ip || !row.ip_state || row.ip_state === 'unavailable' ? 'Unavailable'
            : stale || row.ip_state === 'stale' ? 'Stale' : row.ip_state === 'observed' ? 'Observed' : 'Unavailable';
          return <tr key={id}>
            <th scope="row">{id.toUpperCase()}</th>
            <td>{row?.display_name || 'Unavailable'}</td>
            <td>{row?.endpoint_ip || 'Unavailable'}{row?.endpoint_ip && row.endpoint_port != null ? <small> · {row.endpoint_port}</small> : null}</td>
            <td>{row?.public_ip || 'Unavailable'}</td>
            <td>{freshness}{row?.ip_observed_at ? <> · {formatTimestamp(row.ip_observed_at)}</> : null}
              {row?.ip_age_seconds != null ? <> · {row.ip_age_seconds} s</> : null}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}
