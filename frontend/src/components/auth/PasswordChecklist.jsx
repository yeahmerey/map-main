import { passwordRules } from '../../services/passwordRules';
import { Icon } from '../ui/Icon';

/** Список требований к паролю с галочками, обновляется при вводе. */
export function PasswordChecklist({ password }) {
  return (
    <div className="pw-checklist">
      {passwordRules.map(([label, ok]) => {
        const good = ok(password);
        return (
          <span key={label} className="pw-rule">
            <Icon
              name={good ? 'check_circle' : 'radio_button_unchecked'}
              size={16}
              color={good ? '#2E9D57' : 'var(--md-outline)'}
            />
            <span style={{ color: good ? 'var(--md-on-surface)' : 'var(--md-on-surface-variant)' }}>{label}</span>
          </span>
        );
      })}
    </div>
  );
}
