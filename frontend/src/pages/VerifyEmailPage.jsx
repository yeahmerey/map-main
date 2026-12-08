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
        <div className="verify-hero">
          <Icon name="mark_email_unread" size={34} color="var(--md-primary)" />
        </div>
        <h2 className="headline-small center-text">Проверьте почту</h2>
        <div className="center-text body muted">Мы отправили ссылку для подтверждения на</div>
        <div className="verify-email">{auth.user?.email || 'вашу почту'}</div>

        <ol className="verify-steps">
          <li>
            <span>
              Откройте письмо <b>о подтверждении почты</b>
            </span>
          </li>
          <li>
            <span>
              Нажмите на <b>ссылку</b> в письме
            </span>
          </li>
          <li>
            <span>Вернитесь сюда — карта откроется сама</span>
          </li>
        </ol>

        <div className="verify-tip">
          <Icon name="schedule" size={18} color="var(--md-primary)" />
          <div>
            <div>
              Обычно письмо приходит за <b>1–3 минуты</b>.
            </div>
            <div className="muted">
              Не видите его? Загляните в «Спам» или «Другие». Отправитель:{' '}
              <span className="verify-sender">noreply@kbtu-map-app.firebaseapp.com</span>
            </div>
          </div>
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
