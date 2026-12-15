import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles/tokens.css';
import './styles/themes.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/components.css';
import './styles/overview.css';
import './styles/project.css';
import './styles/resources.css';
import './styles/usage.css';
import './styles/incidents.css';
import './styles/connections.css';
import './styles/polish.css';
import './styles/features.css';
import App from './App';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
