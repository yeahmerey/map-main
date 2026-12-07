// Цвета Material 3 из того же фирменного цвета КБТУ (#1E4FA3) и тем же алгоритмом (tonal spot),
// что и в прежнем приложении. Тема светлая или тёмная — как в системе.
import { Hct, MaterialDynamicColors, SchemeTonalSpot, argbFromHex, hexFromArgb } from '@material/material-color-utilities';

export const KBTU_BLUE = '#1E4FA3';

const ROLES = [
  'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
  'secondary', 'onSecondary', 'secondaryContainer', 'onSecondaryContainer',
  'tertiary', 'onTertiary', 'tertiaryContainer', 'onTertiaryContainer',
  'error', 'onError', 'errorContainer', 'onErrorContainer',
  'surface', 'onSurface', 'onSurfaceVariant', 'outline', 'outlineVariant',
  'surfaceContainerLowest', 'surfaceContainerLow', 'surfaceContainer',
  'surfaceContainerHigh', 'surfaceContainerHighest',
  'inverseSurface', 'inverseOnSurface', 'inversePrimary', 'shadow', 'scrim',
];

const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

export function schemeColors(dark) {
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(KBTU_BLUE)), dark, 0);
  const out = {};
  for (const r of ROLES) out[r] = hexFromArgb(MaterialDynamicColors[r].getArgb(scheme));
  return out;
}

const light = schemeColors(false);
const dark = schemeColors(true);

function cssBlock(colors) {
  return Object.entries(colors)
    .map(([k, v]) => `--md-${kebab(k)}: ${v};`)
    .join('\n  ');
}

/** Добавляет CSS-переменные --md-* для светлой и тёмной темы. */
export function installTheme() {
  const style = document.createElement('style');
  style.textContent = `:root {\n  color-scheme: light;\n  ${cssBlock(light)}\n}\n@media (prefers-color-scheme: dark) {\n  :root {\n  color-scheme: dark;\n  ${cssBlock(dark)}\n  }\n}`;
  document.head.appendChild(style);
}

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function isDark() {
  return !!media?.matches;
}

export function onDarkChange(cb) {
  if (!media) return () => {};
  const h = () => cb(media.matches);
  media.addEventListener('change', h);
  return () => media.removeEventListener('change', h);
}

export function colors() {
  return isDark() ? dark : light;
}
