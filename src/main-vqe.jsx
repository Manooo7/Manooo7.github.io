import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import '@astryxdesign/theme-neutral/theme.css';
import './styles/site.css';
import './styles/steps.css';
import './styles/protocols.css';
import './styles/chart.css';
import './styles/vqe.css';
import { createRoot } from 'react-dom/client';
import { AppTheme } from './components/Shell.jsx';
import Vqe from './pages/Vqe.jsx';

createRoot(document.getElementById('root')).render(<AppTheme><Vqe /></AppTheme>);
