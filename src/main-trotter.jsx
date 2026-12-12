import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import './styles/site.css';
import './styles/chart.css';
import './styles/trotter.css';
import { createRoot } from 'react-dom/client';
import { AppTheme } from './components/Shell.jsx';
import Trotter from './pages/Trotter.jsx';

createRoot(document.getElementById('root')).render(<AppTheme><Trotter /></AppTheme>);
