import { useLayoutEffect, useRef, useState } from 'react';

export interface MagicFragmentCredential {
  kind: 'token' | 'review' | 'personal' | null;
  ready: boolean;
  token: string | null;
  takePersonalToken?: () => string | null;
}

export interface InviteFragmentCredential {
  kind: 'invite' | 'campaign' | null;
  ready: boolean;
  token: string | null;
}

function clearFragment() {
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
}

export function useMagicFragmentCredential(): MagicFragmentCredential {
  const consumed = useRef(false);
  const [state, setState] = useState<MagicFragmentCredential>({ kind: null, ready: false, token: null });

  useLayoutEffect(() => {
    if (consumed.current) {
      return;
    }
    consumed.current = true;

    const parameters = new URLSearchParams(window.location.hash.slice(1));
    clearFragment();
    const token = parameters.get('token');
    const review = parameters.get('review');
    const personal = parameters.getAll('personal');
    if (personal.length > 0) {
      let personalToken = personal.length === 1 && !parameters.has('token') && !parameters.has('review')
        ? parameters.get('personal')
        : null;
      setState({
        kind: 'personal',
        ready: true,
        token: null,
        takePersonalToken: personalToken ? () => {
          const value = personalToken;
          personalToken = null;
          return value;
        } : undefined
      });
    } else if (parameters.has('token') && parameters.has('review')) {
      setState({ kind: null, ready: true, token: null });
    } else if (token) {
      setState({ kind: 'token', ready: true, token });
    } else if (review) {
      setState({ kind: 'review', ready: true, token: review });
    } else {
      setState({ kind: null, ready: true, token: null });
    }
  }, []);

  return state;
}

export function useInviteFragmentCredential(): InviteFragmentCredential {
  const consumed = useRef(false);
  const [state, setState] = useState<InviteFragmentCredential>({ kind: null, ready: false, token: null });

  useLayoutEffect(() => {
    if (consumed.current) return;
    consumed.current = true;
    const parameters = new URLSearchParams(window.location.hash.slice(1));
    const inviteToken = parameters.get('token');
    const campaignToken = parameters.get('campaign');
    clearFragment();
    if (inviteToken) setState({ kind: 'invite', ready: true, token: inviteToken });
    else if (campaignToken) setState({ kind: 'campaign', ready: true, token: campaignToken });
    else setState({ kind: null, ready: true, token: null });
  }, []);

  return state;
}
