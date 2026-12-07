import '@fontsource-variable/onest';
import '@fontsource/lora/cyrillic-500-italic.css';
import '@fontsource/lora/latin-500-italic.css';
import 'material-icons/iconfont/filled.css';
import 'material-icons/iconfont/outlined.css';
import './styles.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { UiProvider } from './context/UiContext';
import { loadFonts } from './services/textMeasure';
import { installTheme } from './services/theme';

installTheme();

// Сначала шрифты (подписи на карте меряются по ним), потом приложение.
loadFonts().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <AuthProvider>
        <UiProvider>
          <App />
        </UiProvider>
      </AuthProvider>
    </StrictMode>,
  );
});
