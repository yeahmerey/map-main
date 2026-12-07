// Нормализация строки для поиска (та же, что на сервере в services/search.py).
export function normalize(s) {
  return (s || '')
    .toLowerCase()
    .replaceAll('ё', 'е')
    // латиница/кириллица в номерах: 24a == 24а, 216b == 216б
    .replaceAll('a', 'а')
    .replaceAll('b', 'б')
    .replaceAll('c', 'с')
    .replace(/[\s\-–—.,№#]+/g, ' ')
    .trim();
}

/** Сравнение строк как в Dart (по кодам символов). */
export const compareStrings = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
