import { useEffect, useRef, useState } from 'react';
import { FilledButton, TextButton } from '../components/ui/Buttons';
import { Icon } from '../components/ui/Icon';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../context/AuthContext';
import { useUi } from '../context/UiContext';
import { ThemeToggleButton } from '../components/ui/ThemeSwitch';

export function VerifyEmailPage() {
  const auth = useAuth();
  const ui = useUi();
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(60); // письмо только что ушло при регистрации
  const tick = useRef(null);

  const startCooldown = () => {
    clearInterval(tick.current);
    setCooldown(60);
    tick.current = setInterval(() => {
      setCooldown((c) => {
        if (c <= 1) clearInterval(tick.current);
        return c - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    // Сами проверяем каждые 5 секунд: перешли по ссылке — карта откроется без кнопки.
    const poll = setInterval(() => auth.service.checkVerified(), 5000);
    startCooldown();
    return () => {
      clearInterval(poll);
      clearInterval(tick.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resend = async () => {
    try {
      await auth.service.sendVerificationEmail();
      startCooldown();
      ui.snack('Письмо отправлено ещё раз');
    } catch (e) {
      ui.snack(e.message);
    }
  };

  return (
    <div className="auth-page">
      <ThemeToggleButton className="auth-theme" />
      <div className="auth-form">
        <div className="center-text">
          <Icon name="mark_email_unread" size={64} />
        </div>
        <h2 className="headline-small center-text">Подтвердите почту</h2>
        <div className="center-text body">
          Мы отправили письмо на {auth.user?.email || 'вашу почту'}. Откройте ссылку из письма — карта откроется сама.
        </div>
        <div className="note-box">
          Письмо может идти до 5–10 минут. Если его нет, проверьте папки «Нежелательная почта» и «Другие». Отправитель:
          noreply@kbtu-map-app.firebaseapp.com.
        </div>
        <div className="row center gap-8 muted">
          <Spinner size={14} stroke={2} />
          <span>Ждём подтверждения…</span>
        </div>
        <FilledButton
          className="full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await auth.service.reloadUser();
            } finally {
              setBusy(false);
            }
          }}
        >
          Я подтвердил
        </FilledButton>
        <TextButton className="full" disabled={cooldown > 0} onClick={resend}>
          {cooldown > 0 ? `Отправить ещё раз можно через ${cooldown} с` : 'Отправить письмо ещё раз'}
        </TextButton>
        <TextButton className="full" onClick={() => auth.service.signOut()}>
          Выйти
        </TextButton>
      </div>
    </div>
  );
}
