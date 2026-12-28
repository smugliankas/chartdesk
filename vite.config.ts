import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { hoverOnly } from './src/build/hoverOnly.ts';

/**
 * The web build gets the desktop app's Content Security Policy (src-tauri/tauri.conf.json, the
 * one place it is kept) as a <meta> tag, so both say the same about what the page may load and
 * where it may connect. The web version talks to Telegram itself (the desktop app does it in
 * Rust). The desktop build (run by Tauri) is left alone: Tauri sends the policy itself. The
 * desktop IPC addresses stay in, so the desktop app works even if a tag gets there.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'chartdesk-csp',
    apply: 'build',
    transformIndexHtml(html) {
      if (process.env.TAURI_ENV_PLATFORM) return html;
      const conf = JSON.parse(readFileSync(new URL('./src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
      const csp: Record<string, string> = { ...conf.app.security.csp };
      csp['connect-src'] += ' https://api.telegram.org';
      const policy = Object.entries(csp)
        .map(([k, v]) => `${k} ${v}`)
        .join('; ');
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}">`);
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the same build works at any address
  // (GitHub Pages under /chartdesk/, a local file server, or the desktop app).
  base: './',
  // The desktop app (npm run desktop) opens this address: keep the port fixed, and keep
  // Tauri's own messages on screen.
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  plugins: [contentSecurityPolicy()],
  // Hover looks only for a pointer that hovers: a tapped button keeps no hover look on a phone.
  css: { postcss: { plugins: [hoverOnly()] } },
  build: {
    // Symbol icons (flags, coins: src/symbols/icon.ts) stay files next to the page, loaded when
    // one is shown, instead of going into the app's script.
    assetsInlineLimit: (file) => (/(node_modules\/cryptocurrency-icons|src\/symbols\/flags)\//.test(file) ? false : undefined),
    // The chart library is its own file, next to the app's script: each stays under Vite's
    // 500 kB warning, and an app-only change leaves the library's file (and its cache) alone.
    // So are the UI texts of every language (src/i18n/<language>/), which change apart from the code,
    // and the drawing tools (src/drawings/), the biggest part of the app's own code (the app's
    // script passed 500 kB with the phone's round of 2026-12-27).
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'lightweight-charts', test: /node_modules[\\/](lightweight-charts|fancy-canvas)[\\/]/ },
            { name: 'texts', test: /src[\\/]i18n[\\/][a-z]{2}[\\/]/ },
            { name: 'drawings', test: /src[\\/]drawings[\\/]/ },
          ],
        },
      },
    },
  },
});
