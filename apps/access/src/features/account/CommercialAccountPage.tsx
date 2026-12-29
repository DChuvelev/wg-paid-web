import { type AccountSurfaceProps } from './PilotAccountPage';
import { AppShell } from '../../app/AppShell';
import { useLocale } from '../../i18n/localeContext';
import { BillingSection } from '../billing/BillingSection';
import { ReferralsSection } from '../referrals/ReferralsSection';
import { ConfigurationsSection } from './ConfigurationsSection';
import { DisplayNameForm } from './DisplayNameForm';
import { ClaudePreference } from './ClaudePreference';
import { SupportSection } from './SupportSection';
import styles from './Account.module.css';
import commercial from './CommercialAccount.module.css';
import { AccountHelp, HelpEntry } from '../help/AccountHelp';
import { useHelpAnchor } from '../help/helpContext';

type CommercialProps = AccountSurfaceProps & { onEarnedAccepted: (ids: string[]) => Promise<void>; onEarnedChanged: () => Promise<void> };

export function CommercialAccountPage(props: CommercialProps) {
  return <AccountHelp userId={props.account.user_id} ready={props.helpReady && !props.logoutPending}><CommercialContent {...props} /></AccountHelp>;
}

function CommercialContent(props: CommercialProps) {
  const { t } = useLocale();
  const { account } = props;
  const headerAnchor = useHelpAnchor('account');
  return (
    <AppShell title={t('account')}>
      {props.notice ? <p className={styles.notice} role="status">{t('signedIn')}</p> : null}
      <div {...headerAnchor} className={styles.header}>
        <p className={styles.email}>{account.email}</p>
        <button className={styles.button} type="button" disabled={props.logoutPending} onClick={props.onLogout}>{t('logout')}</button>
      </div>
      {props.logoutError ? <p className={styles.error} role="alert">{t('logoutFailed')}</p> : null}
      <div className={commercial.sections}>
        <section><h2>{t('profile')}</h2><DisplayNameForm account={account} onError={props.onError} />
          <ClaudePreference account={account} onError={props.onError} />
        </section>
        <BillingSection account={account} configurations={props.configurations} onUnauthorized={props.onError} onEarnedAccepted={props.onEarnedAccepted} onChanged={props.onEarnedChanged} />
        <ConfigurationsSection account={account} configurations={props.configurations} onChanged={props.onChanged} onError={props.onError} />
        <ReferralsSection capability={account.referrals} ownerId={account.user_id} historyAvailable={props.historyAvailable} commercial programActive={account.billing?.commercial?.program_active === true} onUnauthorized={props.onError} />
        <SupportSection onError={props.onError} />
      </div>
      <HelpEntry />
    </AppShell>
  );
}
