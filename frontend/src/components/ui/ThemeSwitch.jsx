import { useEffect, useState } from 'react';
import { getThemeMode, isDark, onDarkChange, onThemeModeChange, setThemeMode } from '../../services/theme';
import { Icon } from './Icon';

const OPTIONS = [
  { value: 'system', label: 'Авто', icon: 'brightness_auto' },
  { value: 'light', label: 'Светлая', icon: 'light_mode' },
  { value: 'dark', label: 'Тёмная', icon: 'dark_mode' },
];

export function useThemeMode() {
  const [mode, setMode] = useState(getThemeMode);
  useEffect(() => onThemeModeChange(setMode), []);
  return mode;
}

/** Выбор темы: Авто (как в системе) / Светлая / Тёмная. */
export function ThemeSwitch() {
  const mode = useThemeMode();
  return (
    <div className="segmented theme-switch" role="radiogroup" aria-label="Тема">
      {OPTIONS.map((o) => (
        <button
          type="button"
          key={o.value}
          role="radio"
          aria-checked={mode === o.value}
          className={`segment ${mode === o.value ? 'selected' : ''}`}
          onClick={() => setThemeMode(o.value)}
        >
          <Icon name={o.icon} size={18} />
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Быстрая кнопка: переключает светлую ↔ тёмную (для экрана входа). */
export function ThemeToggleButton({ className = '' }) {
  const [dark, setDark] = useState(isDark);
  useEffect(() => onDarkChange(setDark), []);
  const title = dark ? 'Светлая тема' : 'Тёмная тема';
  return (
    <button type="button" className={`icon-btn ${className}`} title={title} aria-label={title} onClick={() => setThemeMode(dark ? 'light' : 'dark')}>
      <Icon name={dark ? 'light_mode' : 'dark_mode'} />
    </button>
  );
}
