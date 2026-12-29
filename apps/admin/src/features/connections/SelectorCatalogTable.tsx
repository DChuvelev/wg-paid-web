import { useId } from 'react';
import type { AdminRuntimeConnectionsResponse } from '@wg-paid/api';
import { defaultAdminLocale, localizedText } from '../../lib/adminLocale';
import { formatSelectorAge, formatTimestamp, selectors } from './connectionsDomain';
import styles from './Connections.module.css';

export function SelectorCatalogTable({ snapshot }: { snapshot: AdminRuntimeConnectionsResponse }) {
  const titleId = useId();
  const locale = defaultAdminLocale;
  const t = localizedText(locale);
  const unavailable = t('Нет данных', 'Unavailable');
  const stale = snapshot.selector_catalog_stale === true;
  const claudeStates = {
    compatible: t('Совместим', 'Compatible'),
    blocked_403: t('Подтверждён HTTP 403', 'Confirmed HTTP 403'),
    temporary_error: t('Временная ошибка', 'Temporary error'),
    unknown: t('Неизвестно', 'Unknown'),
    stale: t('Устарело', 'Stale')
  };
  return <section lang={locale} aria-labelledby={titleId}>
    <h3 id={titleId}>{t('Каталог селекторов', 'Selector catalog')}</h3>
    {stale ? <p role="status" className={styles.staleWarning}>{t('Данные каталога селекторов устарели.', 'Selector catalog is stale.')}</p> : null}
    {snapshot.selector_catalog_generated_at || snapshot.selector_source_generation ? <p>
      {formatTimestamp(snapshot.selector_catalog_generated_at ?? null, locale)} · {t('Поколение', 'Generation')} {snapshot.selector_source_generation ?? unavailable}
    </p> : null}
    <div className={styles.catalogOverflow} tabIndex={0} role="region" aria-label={t('Таблица селекторов', 'Selector table')}>
      <table aria-labelledby={titleId} className={styles.catalogTable}>
        <colgroup>
          <col className={styles.catalogSelector} />
          <col className={styles.catalogLocation} />
          <col className={styles.catalogEndpoint} />
          <col className={styles.catalogIp} />
          <col className={styles.catalogFreshness} />
          <col className={styles.catalogClaude} />
        </colgroup>
        <thead><tr><th>{t('Селектор', 'Selector')}</th><th>{t('Местоположение', 'Location')}</th><th>{t('IP узла', 'Endpoint IP')}</th><th>{t('Публичный IP', 'Public IP')}</th><th>{t('Свежесть', 'Freshness')}</th><th>Claude</th></tr></thead>
        <tbody>{selectors.map((id, index) => {
          const row = snapshot.selectors?.find(selector => selector.selector === index + 1);
          const freshness = !row?.public_ip || !row.ip_state || row.ip_state === 'unavailable' ? unavailable
            : stale || row.ip_state === 'stale' ? t('Устарело', 'Stale') : row.ip_state === 'observed' ? t('Наблюдалось', 'Observed') : unavailable;
          const age = formatSelectorAge(row?.ip_age_seconds, locale);
          return <tr key={id}>
            <th scope="row">{id.toUpperCase()}</th>
            <td>{row?.display_name || unavailable}</td>
            <td>{row?.endpoint_ip || unavailable}{row?.endpoint_ip && row.endpoint_port != null ? <small> · {row.endpoint_port}</small> : null}</td>
            <td>{row?.public_ip || unavailable}</td>
            <td>{freshness}{row?.ip_observed_at ? <time dateTime={row.ip_observed_at}> · {formatTimestamp(row.ip_observed_at, locale)}</time> : null}
              {age ? <span className={styles.catalogAge}> · {age}</span> : null}</td>
            <td>{claudeStates[row?.claude_state ?? 'unknown']}
              {row?.claude_observed_at ? <time dateTime={row.claude_observed_at}> · {formatTimestamp(row.claude_observed_at, locale)}</time> : null}
            </td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}
