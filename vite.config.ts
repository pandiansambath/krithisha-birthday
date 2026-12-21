import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Absolute site URL for the WhatsApp/iMessage link preview image.
// Vercel and Netlify expose it automatically at build time; set SITE_URL yourself anywhere else.
function siteUrl(): string {
  const env = process.env;
  if (env.SITE_URL) return env.SITE_URL.replace(/\/$/, '');
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (env.URL) return env.URL.replace(/\/$/, ''); // Netlify
  return '';
}

function ogImage(): Plugin {
  return {
    name: 'og-image-url',
    transformIndexHtml(html) {
      const base = siteUrl();
      return html.replace('__OG_IMAGE__', base ? `${base}/og.jpg` : './og.jpg');
    },
  };
}

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react(), ogImage(), ...(mode === 'singlefile' ? [viteSingleFile()] : [])],
  build: {
    outDir: mode === 'singlefile' ? 'dist-preview' : 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: mode === 'singlefile' ? 100_000_000 : 4096,
  },
}));
