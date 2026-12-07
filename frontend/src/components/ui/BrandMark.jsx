/**
 * Знак Campus Tap: главный корпус КБТУ сверху (два крыла и фасад на Толе би с входом),
 * от входа — маршрут к метке. Тот же рисунок, что и public/logo.svg (иконка вкладки).
 */
export function BrandMark({ size = 40, className = '' }) {
  return (
    <svg className={`brand-mark ${className}`} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Campus Tap">
      <rect width="64" height="64" rx="15" fill="#16151B" />
      <path d="M17 13V49H26.5M37.5 49H47V13" fill="none" stroke="#FFFFFF" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M32 50.5V35" fill="none" stroke="#8F74FF" strokeWidth="3.6" strokeLinecap="round" strokeDasharray="0.1 6.2" />
      <path
        d="M32 37.5c-0.4 0-0.8-0.2-1-0.6C27.6 31.4 24.5 28 24.5 24a7.5 7.5 0 0 1 15 0c0 4-3.1 7.4-6.5 12.9-0.2 0.4-0.6 0.6-1 0.6z"
        fill="#8F74FF"
      />
      <circle cx="32" cy="24" r="2.9" fill="#16151B" />
    </svg>
  );
}
