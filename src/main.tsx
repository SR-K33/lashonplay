import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/rubik';
import '@fontsource-variable/assistant';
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
