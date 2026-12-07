import { type ReactNode, useEffect, useId, useRef } from 'react';
import { CloseButton } from './CloseButton';
import styles from './Dialog.module.css';

interface Props {
  children: ReactNode;
  onClose: () => void;
  title: string;
  closeLabel?: string;
  closeDisabled?: boolean;
}

export function ModalDialog({ children, onClose, title, closeLabel = 'Close', closeDisabled = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else {
      dialog.setAttribute('open', '');
      dialog.querySelector<HTMLButtonElement>('[data-close-control]')?.focus();
    }
    return () => {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      else dialog.removeAttribute('open');
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const close = () => { if (!closeDisabled) onClose(); };

  return <dialog ref={ref} className={styles.dialog} aria-modal="true" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className={styles.body}>
      <header className={styles.header}>
        <h2 id={titleId}>{title}</h2>
        <CloseButton label={closeLabel} disabled={closeDisabled} onClick={close} />
      </header>
      {children}
    </div>
  </dialog>;
}
