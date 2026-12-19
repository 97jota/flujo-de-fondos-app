import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyThemeToDocument, readStoredTheme } from './hooks/useTheme';
import './index.css';

applyThemeToDocument(readStoredTheme());

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore registration failures in restricted sandbox/preview contexts.
    });
  });
}
