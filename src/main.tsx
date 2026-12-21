import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bodoni-moda/opsz.css';
import '@fontsource-variable/bodoni-moda/opsz-italic.css';
import '@fontsource/great-vibes/400.css';
import '@fontsource-variable/jost/index.css';
import '@fontsource-variable/caveat/index.css';
import '@fontsource-variable/noto-serif-tamil/index.css';
import '@fontsource/kavivanar/tamil-400.css';
import './styles/global.css';
import { App } from './App';

// Warm up the faces that canvases draw with (her name in the fireworks, the cake topper, the book).
if (document.fonts?.load) {
  document.fonts.load('600 64px "Bodoni Moda Variable"');
  document.fonts.load('64px "Great Vibes"');
  document.fonts.load('500 64px "Noto Serif Tamil Variable"', 'இனிய');
  document.fonts.load('600 32px "Caveat Variable"');
  document.fonts.load('500 16px "Jost Variable"');
}

createRoot(document.getElementById('root')!).render(<App />);
