// Вход через университетскую почту: Firebase Authentication или демо-режим без Firebase.
import {
  createUserWithEmailAndPassword,
  getIdTokenResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { api } from './api';
import { firebaseAuth } from './firebase';
import { validateKbtuEmail } from './passwordRules';

export class AuthException extends Error {}

const ROLE_LABELS = { student: 'Пользователь', admin: 'Администратор' };

function firebaseMessage(e) {
  const code = (e?.code || '').replace(/^auth\//, '');
  switch (code) {
    case 'invalid-credential':
    case 'wrong-password':
    case 'user-not-found':
      return 'Неверная почта или пароль';
    case 'email-already-in-use':
      return 'Аккаунт с этой почтой уже есть — войдите';
    case 'weak-password':
      return 'Слишком простой пароль';
    case 'too-many-requests':
      return 'Слишком много попыток, попробуйте позже';
    case 'network-request-failed':
      return 'Нет соединения с интернетом';
    case 'operation-not-allowed':
      return 'Вход по почте отключён в Firebase (Authentication → Email/Password)';
    case 'internal-error':
      if ((e?.message || '').includes('CONFIGURATION_NOT_FOUND'))
        return 'Firebase Authentication не настроен: включите Email/Password в консоли Firebase';
      break;
    default:
  }
  return e?.message || `Ошибка входа (${code})`;
}

const check = (email) => {
  const err = validateKbtuEmail(email);
  if (err) throw new AuthException(err);
  return email.trim().toLowerCase();
};

/**
 * Состояние: { initializing, user: {uid, email, name, role, roleLabel, isAdmin} | null, emailVerified, isDemo }.
 * onChange вызывается при каждом изменении.
 */
export class FirebaseAuthService {
  isDemo = false;
  state = { initializing: true, user: null, emailVerified: false, isDemo: false };

  constructor(onChange) {
    this.auth = firebaseAuth();
    this.onChange = onChange;
    this.tokenRefresh = new Map();
    this.seq = 0;
    this.unsub = onAuthStateChanged(this.auth, (u) => this.onUser(u));
  }

  dispose() {
    this.unsub?.();
  }

  set(patch) {
    this.state = { ...this.state, ...patch };
    this.onChange(this.state);
  }

  async headers() {
    const u = this.auth.currentUser;
    if (!u) return {};
    return { Authorization: `Bearer ${await u.getIdToken()}` };
  }

  async onUser(u) {
    const seq = ++this.seq;
    if (!u) {
      this.set({ user: null, initializing: false, emailVerified: false });
      return;
    }
    // Почта подтверждена, но токен мог быть выдан до подтверждения — тогда правила Firestore
    // видят email_verified=false и отказывают в доступе. Обновляем токен один раз.
    if (u.emailVerified) {
      if (!this.tokenRefresh.has(u.uid)) this.tokenRefresh.set(u.uid, this.ensureVerifiedToken(u));
      await this.tokenRefresh.get(u.uid);
    }
    let profile;
    try {
      profile = await api.me(u.displayName || '');
    } catch {
      profile = { uid: u.uid, email: u.email || '', name: u.displayName || '', role: 'student', roleLabel: ROLE_LABELS.student };
    }
    if (seq !== this.seq) return; // пришло состояние новее
    this.set({
      initializing: false,
      emailVerified: !!this.auth.currentUser?.emailVerified,
      user: { ...profile, email: u.email || profile.email, isAdmin: profile.role === 'admin' },
    });
  }

  async ensureVerifiedToken(u) {
    try {
      const r = await getIdTokenResult(u);
      if (r.claims.email_verified !== true) await u.getIdToken(true);
    } catch {
      // нет сети — попробуем при следующем входе
      this.tokenRefresh.delete(u.uid);
    }
  }

  async signIn(email, password) {
    const e = check(email);
    try {
      await signInWithEmailAndPassword(this.auth, e, password);
    } catch (err) {
      throw new AuthException(firebaseMessage(err));
    }
  }

  async register(name, email, password) {
    const e = check(email);
    try {
      const cred = await createUserWithEmailAndPassword(this.auth, e, password);
      await updateProfile(cred.user, { displayName: name.trim() });
      await sendEmailVerification(cred.user);
    } catch (err) {
      throw new AuthException(firebaseMessage(err));
    }
  }

  async sendVerificationEmail() {
    try {
      if (this.auth.currentUser) await sendEmailVerification(this.auth.currentUser);
    } catch (err) {
      throw new AuthException(firebaseMessage(err));
    }
  }

  /** Тихая проверка: подтвердил ли пользователь почту (для автопроверки на экране). */
  async checkVerified() {
    const u = this.auth.currentUser;
    if (!u || u.emailVerified) return;
    try {
      await u.reload();
    } catch {
      return; // нет сети — проверим в следующий раз
    }
    if (this.auth.currentUser?.emailVerified) await this.reloadUser();
  }

  async reloadUser() {
    const u0 = this.auth.currentUser;
    if (!u0) return;
    // Сначала свежий токен, потом reload — иначе карта успеет открыться со старым токеном.
    await u0.getIdToken(true);
    await u0.reload();
    this.tokenRefresh.delete(u0.uid);
    const u = this.auth.currentUser;
    if (u) await this.onUser(u);
  }

  async resetPassword(email) {
    const e = check(email);
    try {
      await sendPasswordResetEmail(this.auth, e);
    } catch (err) {
      throw new AuthException(firebaseMessage(err));
    }
  }

  signOut() {
    return signOut(this.auth);
  }
}

// Ключи те же, что прежнее приложение хранило в localStorage, — демо-вход сохраняется.
const DEMO_EMAIL = 'flutter.demo_email';
const DEMO_NAME = 'flutter.demo_name';

function readPref(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}
const writePref = (key, v) => localStorage.setItem(key, JSON.stringify(v));

/** Демо-режим без Firebase: любая почта @kbtu.kz, пароль не проверяется, пользователь — админ. */
export class LocalAuthService {
  isDemo = true;

  constructor(onChange) {
    this.onChange = onChange;
    const email = readPref(DEMO_EMAIL);
    this.state = {
      initializing: false,
      emailVerified: true,
      isDemo: true,
      user: email ? this.make(readPref(DEMO_NAME) || '', email) : null,
    };
  }

  dispose() {}

  make(name, email) {
    return { uid: `local-${email}`, email, name, role: 'admin', roleLabel: ROLE_LABELS.admin, isAdmin: true };
  }

  async headers() {
    return this.state.user ? { 'X-Demo-User': this.state.user.email } : {};
  }

  save(name, email) {
    writePref(DEMO_EMAIL, email);
    writePref(DEMO_NAME, name);
    this.state = { ...this.state, user: this.make(name, email) };
    this.onChange(this.state);
  }

  async signIn(email) {
    const e = check(email);
    this.save(readPref(DEMO_NAME) || '', e);
  }

  async register(name, email) {
    const e = check(email);
    this.save(name.trim(), e);
  }

  async sendVerificationEmail() {}
  async reloadUser() {}
  async checkVerified() {}
  async resetPassword() {
    throw new AuthException('В демо-режиме восстановление пароля недоступно');
  }

  async signOut() {
    localStorage.removeItem(DEMO_EMAIL);
    this.state = { ...this.state, user: null };
    this.onChange(this.state);
  }
}
