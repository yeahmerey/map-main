// Палитра Campus Tap: белый фон, графитовый текст, фиолетовый акцент.
// Имена ролей (--md-*) остались прежними, чтобы компоненты и карта читали цвета как раньше.
// Тема: как в системе, светлая или тёмная — выбирает пользователь (Профиль → Тема).

export const ACCENT = '#7B5CF0';

const lightColors = {
  primary: '#7B5CF0',
  onPrimary: '#FFFFFF',
  primaryContainer: '#EEE9FE',
  onPrimaryContainer: '#2D1B7A',
  secondary: '#16151B',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#F1EFF6',
  onSecondaryContainer: '#16151B',
  tertiary: '#D9578F',
  onTertiary: '#FFFFFF',
  tertiaryContainer: '#FCEAF2',
  onTertiaryContainer: '#5E1D3B',
  error: '#D6383A',
  onError: '#FFFFFF',
  errorContainer: '#FDE7E7',
  onErrorContainer: '#5F1213',
  surface: '#FFFFFF',
  onSurface: '#16151B',
  onSurfaceVariant: '#5F5C6B',
  outline: '#CBC7D6',
  outlineVariant: '#ECEAF1',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F7F6FA',
  surfaceContainer: '#F3F1F7',
  surfaceContainerHigh: '#EFEDF4',
  surfaceContainerHighest: '#EAE7F0',
  inverseSurface: '#16151B',
  inverseOnSurface: '#F3F1F7',
  inversePrimary: '#B8A6FF',
  shadow: '#000000',
  scrim: '#000000',
};

const darkColors = {
  primary: '#A08BFF',
  onPrimary: '#1B0F52',
  primaryContainer: '#2D2459',
  onPrimaryContainer: '#E7E0FF',
  secondary: '#F1EFF6',
  onSecondary: '#16151B',
  secondaryContainer: '#2A2833',
  onSecondaryContainer: '#F1EFF6',
  tertiary: '#F08DB8',
  onTertiary: '#4A1530',
  tertiaryContainer: '#3E2030',
  onTertiaryContainer: '#FAD3E4',
  error: '#FF8A86',
  onError: '#5F1213',
  errorContainer: '#4A1C1D',
  onErrorContainer: '#FFDAD8',
  surface: '#111015',
  onSurface: '#F1EFF6',
  onSurfaceVariant: '#A7A3B4',
  outline: '#4A4755',
  outlineVariant: '#2B2934',
  surfaceContainerLowest: '#0C0B10',
  surfaceContainerLow: '#16151B',
  surfaceContainer: '#1B1A21',
  surfaceContainerHigh: '#222029',
  surfaceContainerHighest: '#2A2832',
  inverseSurface: '#F1EFF6',
  inverseOnSurface: '#16151B',
  inversePrimary: '#7B5CF0',
  shadow: '#000000',
  scrim: '#000000',
};

const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

function cssBlock(colors) {
  return Object.entries(colors)
    .map(([k, v]) => `--md-${kebab(k)}: ${v};`)
    .join('\n  ');
}

// ---------------------------------------------------------------- режим темы
// mode: 'system' — как в системе, 'light' / 'dark' — выбран вручную (хранится в браузере).

const MODE_KEY = 'campus.theme';
export const THEME_MODES = ['system', 'light', 'dark'];

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const listeners = new Set();
let mode = readMode();
let dark = resolve();

function readMode() {
  try {
    const m = localStorage.getItem(MODE_KEY);
    return THEME_MODES.includes(m) ? m : 'system';
  } catch {
    return 'system';
  }
}

function resolve() {
  return mode === 'dark' || (mode === 'system' && !!media?.matches);
}

/** Применить тему к странице: атрибут data-theme, цвет панели браузера, слушатели. */
function apply() {
  const next = resolve();
  const root = document.documentElement;
  root.dataset.theme = next ? 'dark' : 'light';
  root.style.colorScheme = next ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next ? darkColors.surface : lightColors.surface);
  if (next !== dark) {
    dark = next;
    for (const cb of listeners) cb(dark);
  }
}

/** Добавляет CSS-переменные --md-* для светлой и тёмной темы и включает выбранную. */
export function installTheme() {
  const style = document.createElement('style');
  style.textContent = `:root {
  ${cssBlock(lightColors)}
}
:root[data-theme='dark'] {
  ${cssBlock(darkColors)}
}`;
  document.head.appendChild(style);
  dark = !resolve(); // чтобы apply() точно выставил атрибут
  apply();
  media?.addEventListener('change', () => mode === 'system' && apply());
  // выбор в другой вкладке
  window.addEventListener('storage', (e) => {
    if (e.key === MODE_KEY) {
      mode = readMode();
      apply();
      for (const cb of modeListeners) cb(mode);
    }
  });
}

const modeListeners = new Set();
let switchTimer = 0;

export const getThemeMode = () => mode;

export function setThemeMode(m) {
  mode = THEME_MODES.includes(m) ? m : 'system';
  try {
    if (mode === 'system') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
  } catch {
    // без localStorage выбор действует до перезагрузки
  }
  // плавный переход цветов только в момент переключения
  const root = document.documentElement;
  root.classList.add('theme-switching');
  clearTimeout(switchTimer);
  switchTimer = setTimeout(() => root.classList.remove('theme-switching'), 300);
  apply();
  for (const cb of modeListeners) cb(mode);
}

/** Подписка на смену выбранного режима (system / light / dark). */
export function onThemeModeChange(cb) {
  modeListeners.add(cb);
  return () => modeListeners.delete(cb);
}

export function isDark() {
  return dark;
}

/** Подписка на смену фактической темы (светлая ↔ тёмная). */
export function onDarkChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function colors() {
  return dark ? darkColors : lightColors;
}
