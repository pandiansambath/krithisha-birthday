import { createRoot } from 'react-dom/client';
import '@fontsource/tiro-tamil/400.css';
import '@fontsource/tiro-tamil/400-italic.css';
import '@fontsource/kavivanar/400.css';
import './styles/global.css';
import { App } from './App';

// Warm up the fonts (the fireworks draw her name with them on a canvas).
if (document.fonts?.load) {
  document.fonts.load('64px "Tiro Tamil"');
  document.fonts.load('64px "Tiro Tamil"', 'இனிய');
  document.fonts.load('32px "Kavivanar"');
}

createRoot(document.getElementById('root')!).render(<App />);
