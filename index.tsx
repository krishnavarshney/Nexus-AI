import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { SettingsProvider, ToastProvider } from './contexts/AppContexts';
import { TooltipProvider } from './components/ui/tooltip';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <SettingsProvider>
      <TooltipProvider delayDuration={240}>
        <ToastProvider>
          <App />
        </ToastProvider>
      </TooltipProvider>
    </SettingsProvider>
  </React.StrictMode>
);