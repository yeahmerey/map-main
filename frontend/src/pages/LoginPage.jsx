import { useState } from 'react';
import { PasswordChecklist } from '../components/auth/PasswordChecklist';
import { FilledButton, IconButton, TextButton } from '../components/ui/Buttons';
import { Icon } from '../components/ui/Icon';
import { TextField } from '../components/ui/TextField';
import { ThemeToggleButton } from '../components/ui/ThemeSwitch';
import { BrandMark } from '../components/ui/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import { AuthException } from '../services/authService';
import { KBTU_DOMAIN, validateKbtuEmail, validateNewPassword } from '../services/passwordRules';

export function LoginPage() {
  const auth = useAuth();
  const ui = useUi();
  const [register, setRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [busy, setBusy] = useState(false);
  const [hide, setHide] = useState(true);
  const [tried, setTried] = useState(false); // после первой попытки ошибки обновляются сразу при вводе
  const [error, setError] = useState(null);

  const errors = {
    name: register && name.trim().length < 2 ? 'Введите имя' : null,
    email: validateKbtuEmail(email),
    // при входе не проверяем сложность: старые аккаунты могли иметь простой пароль
    pass: register ? validateNewPassword(pass) : !pass ? 'Введите пароль' : null,
    pass2: register ? (!pass2 ? 'Повторите пароль' : pass2 !== pass ? 'Пароли не совпадают' : null) : null,
  };
  const shown = (k) => (tried ? errors[k] : null);

  const submit = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      if (register) await auth.service.register(name, email, pass);
      else await auth.service.signIn(email, pass);
    } catch (e) {
      setError(e instanceof AuthException ? e.message : String(e?.message || e));
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    try {
      await auth.service.resetPassword(email);
      ui.snack('Письмо для сброса пароля отправлено');
    } catch (e) {
      setError(e.message);
    }
  };

  const toggle = () => {
    setRegister(!register);
    setError(null);
    setPass2('');
    setTried(false);
  };

  return (
    <div className="auth-page">
      <ThemeToggleButton className="auth-theme" />
      <form
        className="auth-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        noValidate
      >
        <BrandMark size={64} className="logo" />
        <h1 className="app-title">
          Campus <em>Tap</em>
        </h1>
        <div className="muted center-text">
          {register ? 'Регистрация по университетской почте' : 'Вход через аккаунт KBTU'}
        </div>
        {auth.isDemo && (
          <div className="demo-note">
            Демо-режим: Firebase ещё не подключён. Подойдёт любая почта @{KBTU_DOMAIN}, данные хранятся только на этом
            сервере, вы — администратор.
          </div>
        )}
        <div className="h24" />
        {register && (
          <TextField
            label="Имя и фамилия"
            prefixIcon="person"
            value={name}
            onChange={setName}
            error={shown('name')}
            autoCapitalize="words"
            autoComplete="name"
          />
        )}
        <TextField
          label="Почта"
          hint={`i_ivanov@${KBTU_DOMAIN}`}
          prefixIcon="alternate_email"
          type="email"
          value={email}
          onChange={setEmail}
          error={shown('email')}
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="off"
        />
        <TextField
          label="Пароль"
          prefixIcon="lock"
          type={hide ? 'password' : 'text'}
          value={pass}
          onChange={setPass}
          error={shown('pass')}
          autoComplete={register ? 'new-password' : 'current-password'}
          onEnter={submit}
          suffix={
            <IconButton
              icon={hide ? 'visibility' : 'visibility_off'}
              title={hide ? 'Показать пароль' : 'Скрыть пароль'}
              onClick={() => setHide(!hide)}
            />
          }
        />
        {register && (
          <>
            <PasswordChecklist password={pass} />
            <TextField
              label="Повторите пароль"
              prefixIcon="lock_outline"
              type={hide ? 'password' : 'text'}
              value={pass2}
              onChange={setPass2}
              error={shown('pass2')}
              autoComplete="new-password"
              onEnter={submit}
            />
          </>
        )}
        {error && <div className="error-text mt-12">{error}</div>}
        <div className="h20" />
        <FilledButton type="submit" className="h52 full" disabled={busy} busy={busy || undefined}>
          {register ? 'Создать аккаунт' : 'Войти'}
        </FilledButton>
        <div className="h8" />
        <TextButton onClick={toggle} className="full">
          {register ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Зарегистрироваться'}
        </TextButton>
        {!register && !auth.isDemo && (
          <TextButton onClick={forgot} className="full">
            Забыли пароль?
          </TextButton>
        )}
      </form>
    </div>
  );
}
