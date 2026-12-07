import { describe, expect, test } from 'vitest';
import { validateKbtuEmail, validateNewPassword } from './passwordRules';
import { normalize } from './text';

describe('требования к паролю', () => {
  test('как в прежнем приложении', () => {
    expect(validateNewPassword('Kbtu2026!')).toBeNull();
    expect(validateNewPassword('Kb2!')).not.toBeNull(); // короткий
    expect(validateNewPassword('kbtu2026!')).not.toBeNull(); // нет A-Z
    expect(validateNewPassword('KBTU2026!')).not.toBeNull(); // нет a-z
    expect(validateNewPassword('KbtuKbtu!')).not.toBeNull(); // нет цифры
    expect(validateNewPassword('Kbtu2026a')).not.toBeNull(); // нет спецсимвола
    expect(validateNewPassword('Kbtu 2026')).not.toBeNull(); // пробел — не спецсимвол
  });
});

test('почта @kbtu.kz', () => {
  expect(validateKbtuEmail('i_ivanov@kbtu.kz')).toBeNull();
  expect(validateKbtuEmail(' I_Ivanov@KBTU.kz ')).toBeNull();
  expect(validateKbtuEmail('a@gmail.com')).toMatch('@kbtu.kz');
  expect(validateKbtuEmail('')).toBe('Введите почту');
});

test('нормализация для поиска', () => {
  expect(normalize('24a')).toBe('24а');
  expect(normalize('  Ёлка — 216b ')).toBe('елка 216б');
});
