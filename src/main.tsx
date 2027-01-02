import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import App from './App';
import { ErrorBoundary } from './app/ErrorBoundary';
import { installBackButton } from './platform/backButton';
import { installDeepLinks } from './platform/deepLinks';

installBackButton();
// Pressing and holding a link (or a picture) must not pick it up to drag it around, as a web page would. (Reordering collections does not use this.)
document.addEventListener('dragstart', (e) => { if (e.target instanceof Element && e.target.closest('a, img')) e.preventDefault(); });
installDeepLinks();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
