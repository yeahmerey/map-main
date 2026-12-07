import { createContext, useContext, useEffect, useState } from 'react';
import { api, setCredentials } from '../services/api';
import { FirebaseAuthService, LocalAuthService } from '../services/authService';

const AuthContext = createContext(null);

/** Вход: Firebase или демо (режим сообщает сервер в /api/config). */
export function AuthProvider({ children }) {
  const [service, setService] = useState(null);
  const [state, setState] = useState({ initializing: true, user: null, emailVerified: false, isDemo: false });
  const [configError, setConfigError] = useState(null);

  useEffect(() => {
    let svc = null;
    let cancelled = false;
    api
      .config()
      .then((cfg) => {
        if (cancelled) return;
        svc = cfg.demo ? new LocalAuthService(setState) : new FirebaseAuthService(setState);
        setCredentials(() => svc.headers());
        setState(svc.state);
        setService(svc);
      })
      .catch((e) => !cancelled && setConfigError(e.message));
    return () => {
      cancelled = true;
      svc?.dispose();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, service, configError }}>{children}</AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
