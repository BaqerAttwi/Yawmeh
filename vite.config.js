import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

function appVersion() {
  if (/^[a-f0-9]{12}$/.test(process.env.VITE_APP_VERSION || ''))
    return process.env.VITE_APP_VERSION;
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return process.env.npm_package_version || 'development';
  }
}

async function brandColors() {
  const css = await readFile(new URL('./client/src/styles/tokens.css', import.meta.url), 'utf8');
  const color = (name) => {
    const match = css.match(new RegExp(`--${name}:\\s*(#[a-f0-9]{6})\\s*;`, 'i'));
    if (!match) throw new Error(`Missing brand color token: ${name}`);
    return match[1];
  };
  return {
    themeColor: color('ink'),
    lightBackground: color('pwa-background'),
    darkBackground: color('charcoal'),
  };
}

const version = appVersion();

async function manifestColors() {
  const { themeColor, lightBackground } = await brandColors();
  return { theme_color: themeColor, background_color: lightBackground };
}

const arabicManifest = {
  name: 'يومِه',
  short_name: 'يومِه',
  description: 'مصاريك ومهمّاتك، بمحلّ واحد.',
  lang: 'ar',
  dir: 'rtl',
  start_url: '/?lang=ar',
};

const brandMetadata = {
  name: 'brand-metadata',
  async transformIndexHtml(html) {
    const { themeColor, lightBackground, darkBackground } = await brandColors();
    return html
      .replace('__APP_VERSION__', version)
      .replace('__BRAND_THEME_COLOR__', themeColor)
      .replace('__BRAND_LIGHT_BG__', lightBackground)
      .replace('__BRAND_DARK_BG__', darkBackground);
  },
  configureServer(server) {
    const serveManifest = (arabic) => async (_req, res, next) => {
      try {
        const template = JSON.parse(
          await readFile(resolve(server.config.publicDir, 'manifest.webmanifest'), 'utf8')
        );
        res.setHeader('Content-Type', 'application/manifest+json');
        res.end(
          JSON.stringify({
            ...template,
            ...(await manifestColors()),
            ...(arabic ? arabicManifest : {}),
          })
        );
      } catch (error) {
        next(error);
      }
    };
    server.middlewares.use('/manifest.webmanifest', serveManifest(false));
    server.middlewares.use('/manifest.ar.webmanifest', serveManifest(true));
  },
  async writeBundle({ dir }) {
    const path = resolve(dir, 'manifest.webmanifest');
    const manifest = JSON.parse(await readFile(path, 'utf8'));
    const themed = { ...manifest, ...(await manifestColors()) };
    await writeFile(path, JSON.stringify(themed, null, 2) + '\n');
    await writeFile(
      resolve(dir, 'manifest.ar.webmanifest'),
      JSON.stringify({ ...themed, ...arabicManifest }, null, 2) + '\n'
    );
  },
};

// A change to the offline HTML or any of its hashed assets must update the worker.
const offlineBuild = {
  name: 'offline-build',
  async writeBundle({ dir }) {
    const page = await readFile(resolve(dir, 'offline.html'));
    const workerPath = resolve(dir, 'sw.js');
    const worker = await readFile(workerPath, 'utf8');
    const build = createHash('sha256').update(page).digest('hex').slice(0, 16);
    await writeFile(workerPath, worker.replace('__OFFLINE_BUILD__', build));
  },
};
// Preserve the browser-facing Host so the API can enforce same-origin mutations.
// Vite's string shorthand enables changeOrigin, which breaks that comparison.
export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_APP_BUILD_DATE': JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  publicDir: 'client/public',
  plugins: [react(), brandMetadata, offlineBuild],
  server: { proxy: { '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false } } },
  build: {
    outDir: 'dist',
    rollupOptions: { input: { main: 'index.html', offline: 'offline.html' } },
  },
});
