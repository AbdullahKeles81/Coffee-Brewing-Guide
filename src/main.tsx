import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

window.addEventListener('vite:preloadError', (event) => {
  if (!navigator.onLine) return;
  // A stale lazy import after a service worker update gets one reload per minute.
  const key = 'drip_ratio_preload_reload';
  try {
    const now = Date.now();
    if (now - Number(sessionStorage.getItem(key)) < 60_000) return;
    sessionStorage.setItem(key, String(now));
  } catch {
    return; // Without a persistent guard a failing import could loop forever.
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
