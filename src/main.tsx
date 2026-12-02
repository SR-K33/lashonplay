import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/frank-ruhl-libre';
import '@fontsource/ibm-plex-sans-hebrew/400.css';
import '@fontsource/ibm-plex-sans-hebrew/500.css';
import '@fontsource/ibm-plex-sans-hebrew/600.css';
import '@fontsource-variable/noto-serif-hebrew';
import './styles/index.css';
import { App } from './app/App';
import { Besd } from './components/Besd';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Besd />
    <App />
  </StrictMode>,
);
