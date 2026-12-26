import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icon } from './icons.tsx'

export type ButtonVariant = 'primary' | 'secondary' | 'solid' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  block?: boolean
  icon?: ReactNode
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  block = false,
  icon,
  disabled,
  children,
  className = '',
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`btn btn--${variant} btn--${size}${block ? ' btn--block' : ''}${className ? ` ${className}` : ''}`}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="btn__spinner" aria-hidden="true" /> : icon}
      {children}
    </button>
  )
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode
  'aria-label': string
  size?: 'sm' | 'md'
  active?: boolean
}

export function IconButton({
  icon,
  size = 'md',
  active = false,
  className = '',
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`icon-btn${size === 'sm' ? ' icon-btn--sm' : ''}${active ? ' icon-btn--active' : ''}${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {icon}
    </button>
  )
}

/** Convenience wrapper around Icon for icon-button usage. */
export function Glyph({ name, size = 20 }: { name: Parameters<typeof Icon>[0]['name']; size?: number }) {
  return <Icon name={name} size={size} />
}
