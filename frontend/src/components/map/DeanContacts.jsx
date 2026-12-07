import { Icon } from '../ui/Icon';

const telHref = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** Контакты деканата: телефон с внутренними номерами, почта по ролям, Instagram. */
export function DeanContacts({ office, showAddress = false }) {
  return (
    <div className="dean-contacts">
      {office.name && <div className="dean-school">{office.name}</div>}
      {showAddress && office.address && (
        <div className="dean-row">
          <Icon name="location_on" size={18} />
          <span>{office.address}</span>
        </div>
      )}
      {office.phone && (
        <div className="dean-row">
          <Icon name="call" size={18} />
          <span>
            <a href={telHref(office.phone)}>{office.phone}</a>
            {office.ext.length > 0 && <span className="muted"> · вн. {office.ext.join(', ')}</span>}
          </span>
        </div>
      )}
      {office.contacts.map((p) => (
        <div className="dean-row" key={p.email}>
          <Icon name="mail_outline" size={18} />
          <span className="min0">
            <span className="muted">{p.role}</span>
            <br />
            <a href={`mailto:${p.email}`}>{p.email}</a>
          </span>
        </div>
      ))}
      {office.instagram && (
        <div className="dean-row">
          <Icon name="photo_camera" size={18} />
          <a href={`https://instagram.com/${office.instagram}`} target="_blank" rel="noreferrer">
            @{office.instagram}
          </a>
        </div>
      )}
    </div>
  );
}
