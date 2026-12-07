import type { ComponentProps } from 'react';
import styles from './Dialog.module.css';

type Props = Omit<ComponentProps<'button'>, 'aria-label' | 'children' | 'type'> & { label: string };

export function CloseButton({ label, className, ...props }: Props) {
  return <button {...props} type="button" aria-label={label} data-close-control
    className={className ? `${styles.close} ${className}` : styles.close}>
    <span aria-hidden="true">×</span>
  </button>;
}
