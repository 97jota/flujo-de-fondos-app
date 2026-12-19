import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { applyThemeToDocument, readStoredTheme } from './hooks/useTheme';
import './index.css';

applyThemeToDocument(readStoredTheme());

createRoot(document.getElementById('root')!).render(<App />);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const baseUrl = import.meta.env.BASE_URL;
    navigator.serviceWorker.register(`${baseUrl}sw.js`, { scope: baseUrl }).catch(() => {
      // Ignore registration failures in restricted sandbox/preview contexts.
    });
  });
}
