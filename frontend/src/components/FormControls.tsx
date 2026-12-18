import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { Icon } from './icons.tsx'

export interface FormFieldProps {
  label: string
  htmlFor?: string
  hint?: string
  error?: string
  optional?: boolean
  children: ReactNode
}

export function FormField({ label, htmlFor, hint, error, optional, children }: FormFieldProps) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>
        {label}
        {optional ? <span className="field__optional"> (optional)</span> : null}
      </label>
      {children}
      {error ? (
        <span className="field__error" role="alert">
          <Icon name="x" size={14} /> {error}
        </span>
      ) : hint ? (
        <span className="field__hint" id={htmlFor ? `${htmlFor}-hint` : undefined}>
          {hint}
        </span>
      ) : null}
    </div>
  )
}

interface ControlProps {
  label?: string
  hint?: string
  error?: string
  optional?: boolean
}

export function Input({ label, hint, error, optional, id, className = '', ...rest }: ControlProps & InputHTMLAttributes<HTMLInputElement>) {
  const autoId = useId()
  const controlId = id ?? autoId
  const control = (
    <input
      id={controlId}
      className={`field__control${error ? ' field__control--error' : ''}${className ? ` ${className}` : ''}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={hint && !error ? `${controlId}-hint` : undefined}
      {...rest}
    />
  )
  if (!label) return control
  return (
    <FormField label={label} htmlFor={controlId} hint={hint} error={error} optional={optional}>
      {control}
    </FormField>
  )
}

export function Textarea({ label, hint, error, optional, id, className = '', ...rest }: ControlProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const autoId = useId()
  const controlId = id ?? autoId
  const control = (
    <textarea
      id={controlId}
      className={`field__control${error ? ' field__control--error' : ''}${className ? ` ${className}` : ''}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={hint && !error ? `${controlId}-hint` : undefined}
      {...rest}
    />
  )
  if (!label) return control
  return (
    <FormField label={label} htmlFor={controlId} hint={hint} error={error} optional={optional}>
      {control}
    </FormField>
  )
}

export function Select({ label, hint, error, optional, id, className = '', children, ...rest }: ControlProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const autoId = useId()
  const controlId = id ?? autoId
  const control = (
    <select
      id={controlId}
      className={`field__control${error ? ' field__control--error' : ''}${className ? ` ${className}` : ''}`}
      aria-invalid={error ? true : undefined}
      {...rest}
    >
      {children}
    </select>
  )
  if (!label) return control
  return (
    <FormField label={label} htmlFor={controlId} hint={hint} error={error} optional={optional}>
      {control}
    </FormField>
  )
}

export interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  onClear?: () => void
  placeholder?: string
}

export function SearchInput({ onClear, placeholder = 'Search products, stores…', className = '', value, ...rest }: SearchInputProps) {
  const autoId = useId()
  return (
    <div className={`search-input${className ? ` ${className}` : ''}`}>
      <span className="search-input__icon" aria-hidden="true">
        <Icon name="search" size={18} />
      </span>
      <input
        id={rest.id ?? autoId}
        type="search"
        className="field__control"
        placeholder={placeholder}
        value={value}
        aria-label={placeholder}
        {...rest}
      />
      {value ? (
        <button type="button" className="icon-btn icon-btn--sm search-input__clear" onClick={onClear} aria-label="Clear search">
          <Icon name="x" size={16} />
        </button>
      ) : null}
    </div>
  )
}
