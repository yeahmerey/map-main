/** Строка списка: значок слева, заголовок, подзаголовок, элемент справа. */
export function ListTile({ leading, title, subtitle, trailing, onClick, disabled, threeLine, className = '', dense, style }) {
  const clickable = !!onClick && !disabled;
  return (
    <div
      className={`list-tile ${clickable ? 'clickable' : ''} ${disabled ? 'disabled' : ''} ${threeLine ? 'three-line' : ''} ${dense ? 'dense' : ''} ${className}`}
      onClick={clickable ? onClick : undefined}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick(e) : undefined}
      style={style}
    >
      {leading != null && <div className="lt-leading">{leading}</div>}
      <div className="lt-text">
        <div className="lt-title">{title}</div>
        {subtitle != null && <div className="lt-subtitle">{subtitle}</div>}
      </div>
      {trailing != null && <div className="lt-trailing">{trailing}</div>}
    </div>
  );
}

/** Круглая аватарка (CircleAvatar). */
export function Avatar({ children, bg, color, size = 40, className = '' }) {
  return (
    <div className={`avatar ${className}`} style={{ width: size, height: size, background: bg, color }}>
      {children}
    </div>
  );
}
