// Ширина текста — для подбора размера подписей комнат (как TextPainter в прежнем приложении).
export const FONT = '"Roboto Variable", Roboto, Arial, sans-serif';

let ctx = null;
const cache = new Map();

/** Ширина текста при размере шрифта 100 px; для другого размера — пропорционально. */
function width100(text, weight) {
  const key = `${weight}|${text}`;
  let w = cache.get(key);
  if (w === undefined) {
    ctx ??= document.createElement('canvas').getContext('2d');
    ctx.font = `${weight} 100px ${FONT}`;
    w = ctx.measureText(text).width;
    cache.set(key, w);
  }
  return w;
}

export const textWidth = (text, size, weight = 400, letterSpacing = 0) =>
  (width100(text, weight) * size) / 100 + letterSpacing * text.length;

export function clearMeasureCache() {
  cache.clear();
}

/** Ждём шрифты карты (текст и значки), чтобы подписи сразу встали правильно. */
export async function loadFonts() {
  if (!document.fonts?.load) return;
  try {
    await Promise.all([
      document.fonts.load(`400 16px ${FONT}`, 'Аб12'),
      document.fonts.load(`600 16px ${FONT}`, 'Аб12'),
      document.fonts.load(`800 16px ${FONT}`, 'Аб12'),
      document.fonts.load('24px "Material Icons"', 'stairs'),
      document.fonts.load('24px "Material Icons Outlined"', 'class'),
    ]);
  } catch {
    // без шрифтов тоже работает, просто подписи будут системным шрифтом
  }
  clearMeasureCache();
}
