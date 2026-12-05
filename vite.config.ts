import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devvit } from '@devvit/start/vite';

/**
 * Devvit requires stable entry filenames (`game.js`, `splash.js`), so Vite cannot
 * content-hash them. Without a hash a browser keeps serving the previous deploy's
 * bundle from cache — the server is new, the JS is days old, and a fixed bug
 * still looks broken. This stamps every asset reference with the build time, so
 * each deploy asks for a URL the browser has never seen.
 */
function cacheBust(): Plugin {
  const stamp = Date.now().toString(36);
  return {
    name: 'deadstock-cache-bust',
    transformIndexHtml: {
      order: 'post',
      handler(html: string): string {
        return html.replace(
          /(src|href)="(\/[^"?#]+\.(?:js|css))"/g,
          (_match: string, attr: string, url: string) => `${attr}="${url}?v=${stamp}"`
        );
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwind(), devvit(), cacheBust()],
});
