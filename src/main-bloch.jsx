import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import './styles/site.css';
import './styles/bloch.css';
import { createRoot } from 'react-dom/client';
import { AppTheme } from './components/Shell.jsx';
import Bloch from './pages/Bloch.jsx';

createRoot(document.getElementById('root')).render(<AppTheme><Bloch /></AppTheme>);
