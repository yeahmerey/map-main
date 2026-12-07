/** Значок Material Icons. outlined — контурный вариант. */
export function Icon({ name, outlined = false, size = 24, color, className = '', style }) {
  return (
    <span
      className={`${outlined ? 'material-icons-outlined' : 'material-icons'} icon ${className}`}
      style={{ fontSize: size, width: size, height: size, color, ...style }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}

/** Значок по паре [имя, контурный] (см. categoryStyle). */
export const CatIcon = ({ icon, ...rest }) => <Icon name={icon[0]} outlined={icon[1]} {...rest} />;
