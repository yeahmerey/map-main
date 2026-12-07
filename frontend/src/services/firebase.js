// Firebase Authentication — тот же проект и то же веб-приложение, что и раньше,
// поэтому аккаунты, письма подтверждения и сессии в браузере сохраняются.
// Эти ключи публичные (ими пользуется любой веб-клиент); доступ к данным защищают firestore.rules.
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

export const firebaseConfig = {
  apiKey: 'AIzaSyDjN-Fuu-zHNwuhTVgN2c-MuuKXyLErsqA',
  appId: '1:412873167729:web:0c30ceb664515ceab59cd0',
  messagingSenderId: '412873167729',
  projectId: 'kbtu-map-app',
  authDomain: 'kbtu-map-app.firebaseapp.com',
  storageBucket: 'kbtu-map-app.firebasestorage.app',
};

let auth = null;

/** Firebase Auth (создаётся только когда не демо-режим). */
export function firebaseAuth() {
  if (!auth) auth = getAuth(initializeApp(firebaseConfig));
  return auth;
}
