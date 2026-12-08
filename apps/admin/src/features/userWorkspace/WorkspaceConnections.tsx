import type { AdminRuntimeConnectionsResponse, UserWorkspace } from '@wg-paid/api';
import { useId } from 'react';
import { formatBytes, formatTimestamp, protocolBadge, runtimeStatus } from '../connections/connectionsDomain';
import { SelectorCatalogTable } from '../connections/SelectorCatalogTable';
import styles from './UserWorkspace.module.css';

const time = (value: string | null) => formatTimestamp(value, 'ru');
const rate = (bytesPerSecond: number) => `${new Intl.NumberFormat('ru', { maximumFractionDigits: 1 }).format(bytesPerSecond * 8)} бит/с`;

export function WorkspaceConnections({ data, latest }: {
  data: UserWorkspace; latest?: AdminRuntimeConnectionsResponse;
}) {
  const { runtime, user } = data;
  const heading = useId();
  const newer = latest?.received_at && runtime.received_at && Date.parse(latest.received_at) >= Date.parse(runtime.received_at);
  const stale = runtime.stale || Boolean(newer && latest.stale);
  const changed = Boolean(newer && (latest.generated_at !== runtime.generated_at || latest.received_at !== runtime.received_at));
  const usable = !stale && !changed && runtime.generated_at !== null && runtime.received_at !== null;
  const retired = new Set(data.retired_configuration_ids);
  const profiles = new Map(user.profiles.map(profile => [profile.id, profile]));
  const joined = new Set(user.configurations.flatMap(config => config.variants.map(variant => variant.profile_id)));
  const rows = new Map(runtime.rows.filter(row => row.user_id === user.user_id)
    .map(row => [`${row.configuration_id}/${row.profile_id}`, row]));
  return <section aria-labelledby={heading}>
    <h3 id={heading}>Конфигурации и наблюдения</h3>
    <p>Снимок создан {time(runtime.generated_at)} · получен {time(runtime.received_at)}.</p>
    <p>{stale ? 'Устаревший снимок.' : usable ? 'Активность и скорости показаны на момент снимка.'
      : 'Свежесть наблюдений неизвестна.'} Текущее состояние можно уточнить обновлением карточки. RX/TX — наблюдавшиеся счётчики протокола.</p>
    {runtime.unmatched_runtime_rows_count ? <p>Несопоставленных строк в общем снимке: {runtime.unmatched_runtime_rows_count}.</p> : null}
    {!user.configurations.length ? <p>Сохранённых конфигураций нет.</p> : null}
    {user.configurations.map(config => <article className={styles.group} key={config.configuration_id}>
      <h4>#{config.ordinal}{config.label?.trim() ? ` · ${config.label}` : ''}</h4>
      <p>{config.routing_mode === 'forced' ? `Принудительно: ${config.forced_selector ?? '—'} · до ${time(config.forced_until)}` : 'Автоматический выбор селектора'}
        {retired.has(config.configuration_id) ? ' · Выведена из эксплуатации' : ''}</p>
      {config.variants.map(variant => {
        const profile = profiles.get(variant.profile_id);
        const row = rows.get(`${config.configuration_id}/${variant.profile_id}`);
        const disabled = retired.has(config.configuration_id) || variant.status === 'disabled' || profile?.status === 'disabled';
        return <div key={variant.profile_id}>
          <strong>{protocolBadge(variant.protocol)} · {variant.status} · {variant.tunnel_ip ?? profile?.tunnel_ip ?? '—'}</strong>
          <dl className={styles.fields}>
            <div><dt>Активность на момент снимка</dt><dd>{disabled ? 'Отключён' : usable && row ? runtimeStatus(row) : 'Неизвестно'}</dd></div>
            <div><dt>Селектор на момент снимка</dt><dd>{row?.selector ?? '—'}</dd></div>
            <div><dt>Последняя активность / handshake</dt><dd>{time(row?.last_active_at ?? null)} / {time(row?.last_handshake_at ?? null)}</dd></div>
            <div><dt>Наблюдавшиеся RX / TX</dt><dd>{row ? `${formatBytes(row.rx_bytes)} / ${formatBytes(row.tx_bytes)}` : '—'}</dd></div>
            <div><dt>Скорость RX / TX на момент снимка</dt><dd>{row && usable && !disabled ? `${rate(row.rx_bytes_per_second)} / ${rate(row.tx_bytes_per_second)}` : '—'}</dd></div>
          </dl>
        </div>;
      })}
    </article>)}
    {user.profiles.some(profile => !joined.has(profile.id)) ? <details>
      <summary>Профили без сопоставленной конфигурации</summary>
      <ul>{user.profiles.filter(profile => !joined.has(profile.id)).map(profile =>
        <li key={profile.id}>{profile.protocol === 'wireguard' || profile.protocol === 'amneziawg' ? protocolBadge(profile.protocol) : profile.protocol} · {profile.status} · {profile.tunnel_ip ?? '—'}</li>)}</ul>
    </details> : null}
    <details><summary>Каталог селекторов</summary><SelectorCatalogTable snapshot={runtime} /></details>
  </section>;
}
