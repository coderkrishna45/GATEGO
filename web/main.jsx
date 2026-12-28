import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import { AuthProvider } from './components/Auth';
import 'katex/dist/katex.min.css';
import './app/globals.css';
import './app/workspace.css';
import './app/desk.css';
import './app/study.css';
import './app/interior.css';

const theme = localStorage.getItem('gatego-theme');
document.documentElement.dataset.theme = ['dark', 'warm'].includes(theme) ? theme : 'light';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>
);
