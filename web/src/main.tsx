import { createRoot } from 'react-dom/client';
import App from './App';
import { initSocket } from './net/socket';
import './styles.css';

initSocket();

// block page scroll/zoom gestures (mobile)
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(<App />);
