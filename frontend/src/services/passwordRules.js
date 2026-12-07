// Требования к паролю при регистрации: [описание, проверка].
export const passwordRules = [
  ['Не меньше 8 символов', (p) => p.length >= 8],
  ['Заглавная буква A–Z', (p) => /[A-Z]/.test(p)],
  ['Строчная буква a–z', (p) => /[a-z]/.test(p)],
  ['Цифра 0–9', (p) => /[0-9]/.test(p)],
  ['Спецсимвол (!@#$%…)', (p) => /[^A-Za-z0-9\s]/.test(p)],
];

/** null — пароль подходит, иначе первое невыполненное требование. */
export function validateNewPassword(v) {
  const p = v || '';
  for (const [label, ok] of passwordRules) {
    if (!ok(p)) return `Нужно: ${label[0].toLowerCase()}${label.slice(1)}`;
  }
  return null;
}

export const KBTU_DOMAIN = 'kbtu.kz';

export function validateKbtuEmail(v) {
  const email = (v || '').trim().toLowerCase();
  if (!email) return 'Введите почту';
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return 'Некорректная почта';
  if (!email.endsWith(`@${KBTU_DOMAIN}`)) return `Нужна университетская почта @${KBTU_DOMAIN}`;
  return null;
}
