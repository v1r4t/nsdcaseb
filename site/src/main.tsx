import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import DesktopApp from './desktop/DesktopApp';
import './desktop/styles/win96.css';
import './desktop/styles/os.css';
import './desktop/styles/start-search.css';
import './desktop/styles/apps.css';
import './desktop/styles/custom.css';
import './desktop/styles/recruit.css';
import './desktop/styles/admin.css';
import './desktop/styles/logon.css';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element in index.html.');

createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <DesktopApp />
    </BrowserRouter>
  </StrictMode>,
);
