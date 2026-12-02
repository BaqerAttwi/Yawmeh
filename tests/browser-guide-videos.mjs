import assert from 'node:assert/strict';
import { once } from 'node:events';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createApp } from '../server/src/app.js';

const module = process.env.PLAYWRIGHT_MODULE || 'playwright';
const { chromium, webkit } = await import(isAbsolute(module) ? pathToFileURL(module).href : module);
const server = createApp({ db: {}, authStore: {}, recoveryOptions: null }).listen(0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}`;
const topics = ['getting-started', 'record-money', 'create-task', 'receipt', 'reports'];
try {
  for (const [engine, options] of [
    [chromium, { channel: 'chrome' }],
    [webkit, {}],
  ]) {
    const browser = await engine.launch(options);
    try {
      const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
      await page.route('https://**/*', (route) => route.abort());
      await page.goto(url);
      for (const language of ['en', 'ar'])
        for (const topic of topics) {
          const stem = `/guides/${topic}.${language}`;
          const result = await page.evaluate(async (stem) => {
            const player = document.createElement('video');
            player.muted = true;
            player.controls = true;
            player.playsInline = true;
            player.preload = 'none';
            const track = document.createElement('track');
            track.kind = 'captions';
            track.src = stem + '.vtt';
            track.default = true;
            player.append(track);
            document.body.append(player);
            try {
              const poster = new Image();
              poster.src = stem + '.webp';
              player.src = stem + '.mp4';
              const loaded = new Promise((resolve, reject) => {
                const timer = setTimeout(
                  () => reject(new Error(stem + ' captions timed out')),
                  8000
                );
                track.addEventListener(
                  'load',
                  () => {
                    clearTimeout(timer);
                    resolve();
                  },
                  { once: true }
                );
              });
              track.track.mode = 'showing';
              await Promise.all([player.play(), poster.decode(), loaded]);
              const first = track.track.cues[0].text;
              track.track.mode = 'disabled';
              return {
                duration: player.duration,
                width: player.videoWidth,
                poster: poster.naturalWidth,
                caption: first,
                toggle: track.track.mode === 'disabled',
              };
            } finally {
              player.remove();
            }
          }, stem);
          assert.ok(result.duration > 1 && result.duration < 60, stem);
          assert.equal(result.width, 390, stem);
          assert.equal(result.poster, 390, stem);
          assert.equal(/\p{Script=Arabic}/u.test(result.caption), language === 'ar', stem);
          assert.equal(result.toggle, true, stem);
        }
      console.log(
        `${engine.name()} played all 10 guide clips and loaded their posters and caption tracks.`
      );
    } finally {
      await browser.close();
    }
  }
} finally {
  server.closeAllConnections();
  server.close();
}
