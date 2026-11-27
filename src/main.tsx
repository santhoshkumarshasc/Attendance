import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {initDevToolsProtection} from './lib/disableDevTools.ts';
import './index.css';

initDevToolsProtection();

createRoot(document.getElementById('root')!).render(<App />);
