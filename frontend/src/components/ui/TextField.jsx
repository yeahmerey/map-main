import { useId } from 'react';
import { Icon } from './Icon';

/** Поле ввода (заполненное, со всплывающей подписью) — как TextField в прежнем приложении. */
export function TextField({
  label,
  hint,
  value,
  onChange,
  error,
  helper,
  prefixIcon,
  suffix,
  type = 'text',
  multiline = false,
  rows = 2,
  maxRows = 4,
  autoFocus,
  onEnter,
  className = '',
  inputRef,
  plain = false,
  ...rest
}) {
  const id = useId();
  const Tag = multiline ? 'textarea' : 'input';
  const filled = value != null && String(value).length > 0;
  return (
    <div className={`tf ${plain ? 'tf-plain' : ''} ${error ? 'tf-error' : ''} ${label ? 'tf-labeled' : ''} ${className}`}>
      <div className="tf-box">
        {prefixIcon && <Icon name={prefixIcon} className="tf-prefix" size={24} />}
        <div className="tf-input-wrap">
          <Tag
            id={id}
            ref={inputRef}
            className={`tf-input ${filled ? 'has-value' : ''}`}
            type={multiline ? undefined : type}
            value={value}
            placeholder={hint || ' '}
            rows={multiline ? rows : undefined}
            style={multiline ? { maxHeight: `${maxRows * 24 + 16}px` } : undefined}
            onChange={(e) => onChange?.(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !multiline && onEnter) {
                e.preventDefault();
                onEnter();
              }
            }}
            autoFocus={autoFocus}
            {...rest}
          />
          {label && (
            <label htmlFor={id} className="tf-label">
              {label}
            </label>
          )}
        </div>
        {suffix && <div className="tf-suffix">{suffix}</div>}
      </div>
      {(error || helper) && <div className={`tf-support ${error ? 'is-error' : ''}`}>{error || helper}</div>}
    </div>
  );
}
