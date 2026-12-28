import React from 'react';
import ReactDOM from 'react-dom/client';
import { setGlassTempo } from '@/components/liquid-glass';
import { initThemeRuntime } from '@/utils/themeRuntime';
import App from './App';
import './styles/index.css';

initThemeRuntime();

// Use Emil Kowalski's crisp quick timings across all Liquid Glass controls
setGlassTempo('quick');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
