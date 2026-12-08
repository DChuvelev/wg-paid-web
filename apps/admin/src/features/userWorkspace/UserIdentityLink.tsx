import type { ReactNode } from 'react';
import { Link, useInRouterContext, useLocation } from 'react-router';

import { isUserUuid } from './userUuid';

export function UserIdentityLink({ id, children }: { id: string | null | undefined; children: ReactNode }) {
  const inRouter = useInRouterContext();
  return inRouter && isUserUuid(id) ? <WorkspaceLink id={id}>{children}</WorkspaceLink> : <>{children}</>;
}

function WorkspaceLink({ id, children }: { id: string; children: ReactNode }) {
  const { pathname, search, state } = useLocation();

  const params = new URLSearchParams(search);
  const previous = params.get('user');
  const workspaceDepth = previous ? (state?.workspaceDepth ?? 0) : 0;
  params.set('user', id);
  return <Link
    to={{ pathname, search: params.toString() }}
    state={{ ...state, workspaceDepth: previous && !workspaceDepth ? 0 : workspaceDepth + 1 }}
    preventScrollReset
    onClick={event => event.currentTarget.focus({ preventScroll: true })}
  >{children}</Link>;
}
