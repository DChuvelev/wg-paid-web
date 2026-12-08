import { UserWorkspaceDrawer } from '../features/userWorkspace/UserWorkspaceDrawer';
import type { SourceNavigation } from '../features/invitationSources/invitationSourceDomain';
import { BillingPanel } from '../features/billing/BillingPanel';
import { useEffect, useRef, useState } from 'react';
import { Navigate, NavLink, useLocation, useNavigate } from 'react-router';
import { productName } from '@wg-paid/common';
import { AdministrationPanel } from '../features/administration/AdministrationPanel';
import { InvitesPanel } from '../features/invites/InvitesPanel';
import { ConnectionsPanel } from '../features/connections/ConnectionsPanel';
import { UsersPanel } from '../features/users/UsersPanel';
import { isUnauthorized, logoutAdmin } from '../lib/adminApi';
import styles from './Admin.module.css';

interface AdminDashboardProps {
  onSessionExpired: () => void;
  onSignedOut: () => void;
}

export function AdminDashboard({ onSessionExpired, onSignedOut }: AdminDashboardProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const workspaceId = new URLSearchParams(location.search).get('user');
  const sourceNavigation = location.state?.sourceNavigation as SourceNavigation | undefined;
  const wasOpen = useRef(false);

  useEffect(() => {
    if (wasOpen.current && workspaceId === null && document.activeElement === document.body) {
      const current = document.querySelector<HTMLElement>('nav[aria-label="Admin areas"] [aria-current="page"]');
      current?.focus({ preventScroll: true });
    }
    wasOpen.current = workspaceId !== null;
  }, [workspaceId]);

  function closeWorkspace() {
    const depth = location.state?.workspaceDepth;
    if (Number.isSafeInteger(depth) && depth > 0) {
      navigate(-depth);
      return;
    }
    const params = new URLSearchParams(location.search);
    params.delete('user');
    navigate({ pathname: location.pathname, search: params.toString() }, { replace: true, state: location.state });
  }

  const activeArea = location.pathname === '/billing' || location.pathname === '/users' || location.pathname === '/invites' || location.pathname === '/connections' || location.pathname === '/administration'
    ? location.pathname.slice(1) as 'billing' | 'users' | 'invites' | 'connections' | 'administration'
    : null;
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const signOut = async () => {
    if (logoutPending) return;
    setLogoutPending(true);
    setLogoutError('');
    try {
      await logoutAdmin();
      onSignedOut();
    } catch (error) {
      if (isUnauthorized(error)) onSessionExpired();
      else setLogoutError('Unable to sign out.');
    } finally {
      setLogoutPending(false);
    }
  };

  if (activeArea === null) return <Navigate to="/users" replace />;

  return (
    <div className={styles.app} data-area={activeArea}>
      <header className={styles.appHeader}>
        <div>
          <p className={styles.eyebrow}>{productName}</p>
          <h1>Operations admin</h1>
          <p className={styles.sessionState}><span aria-hidden="true" /> Admin session active</p>
        </div>
        <div className={styles.headerActions}>
          <nav aria-label="Admin areas">
            {(['users', 'invites', 'connections', 'administration', 'billing'] as const).map((area) => (
              <NavLink
                aria-current={activeArea === area ? 'page' : undefined}
                key={area}
                to={`/${area}`}
              >
                {area[0]!.toUpperCase() + area.slice(1)}
              </NavLink>
            ))}
          </nav>
          <button className={styles.secondaryButton} disabled={logoutPending} type="button" onClick={signOut}>
            {logoutPending ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </header>
      {logoutError ? <p className={styles.alert} role="alert">{logoutError}</p> : null}
      <main className={styles.dashboard}>
        {activeArea === 'billing' ? <div><BillingPanel onSessionExpired={onSessionExpired} /></div> : null}
        <div hidden={activeArea !== 'users'}><UsersPanel sourceNavigation={activeArea === 'users' ? sourceNavigation : undefined} onSessionExpired={onSessionExpired} /></div>
        <div hidden={activeArea !== 'invites'}><InvitesPanel active={activeArea === 'invites'} onSessionExpired={onSessionExpired} /></div>
        <div hidden={activeArea !== 'connections'}>
          <ConnectionsPanel sourceNavigation={activeArea === 'connections' ? sourceNavigation : undefined} active={activeArea === 'connections'} onSessionExpired={onSessionExpired} />
        </div>
        <div hidden={activeArea !== 'administration'}><AdministrationPanel active={activeArea === 'administration'} onSessionExpired={onSessionExpired} /></div>
      </main>
      {workspaceId !== null ? <UserWorkspaceDrawer id={workspaceId} close={closeWorkspace}
        onSessionExpired={onSessionExpired} observeConnections={activeArea === 'connections'} /> : null}
    </div>
  );
}
