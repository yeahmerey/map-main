/** Круговой индикатор загрузки (как CircularProgressIndicator). */
export function Spinner({ size = 40, stroke = 4, color = 'var(--md-primary)' }) {
  const r = (size - stroke) / 2;
  return (
    <svg className="spinner" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="progressbar">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" />
    </svg>
  );
}

export const CenterSpinner = () => (
  <div className="center-fill">
    <Spinner />
  </div>
);
