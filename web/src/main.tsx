import { createRoot } from 'react-dom/client';
import App from './App';
import { initSocket } from './net/socket';
import { unlockAudio } from './audio/sound';
import './styles.css';

initSocket();

// iOS keeps WebAudio suspended until a user gesture — retry on every tap until
// the context actually runs (a single `once` listener can miss the activation)
window.addEventListener('pointerdown', unlockAudio);

// block page scroll/zoom gestures (mobile)
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(<App />);
