import { Icon } from './Icon';
import { Spinner } from './Spinner';

function Btn({ variant, icon, iconEnd = false, children, busy, className = '', ...rest }) {
  return (
    <button type="button" className={`btn btn-${variant} ${icon ? 'with-icon' : ''} ${className}`} {...rest}>
      {busy ? (
        <Spinner size={busy === true ? 22 : busy} stroke={2} />
      ) : (
        <>
          {icon && !iconEnd && <Icon name={icon} size={18} />}
          {children != null && <span className="btn-label">{children}</span>}
          {icon && iconEnd && <Icon name={icon} size={18} />}
        </>
      )}
    </button>
  );
}

export const FilledButton = (p) => <Btn variant="filled" {...p} />;
export const TonalButton = (p) => <Btn variant="tonal" {...p} />;
export const OutlinedButton = (p) => <Btn variant="outlined" {...p} />;
export const TextButton = (p) => <Btn variant="text" {...p} />;

export function IconButton({ icon, outlined, title, className = '', size = 24, color, ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`} title={title} aria-label={title} {...rest}>
      <Icon name={icon} outlined={outlined} size={size} color={color} />
    </button>
  );
}
