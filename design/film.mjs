// SPDX-License-Identifier: MPL-2.0
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile } from 'node:fs/promises';
import { openWindow } from '../tests/window.mjs';

const site = process.argv.includes('--site');
const fps = site ? 36 : 48;
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const destination = site ? 'bin/site-preview.mp4' : 'dist/Folio-' + version + '-preview.mp4';
await mkdir('dist', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-lcd-text'] });
const { page, go, close } = await openWindow(browser, {
  viewport: site ? { width: 1440, height: 900 } : { width: 1280, height: 800 },
  reducedMotion: 'no-preference', deviceScaleFactor: 1.5,
});
const encoder = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-vcodec', 'png',
  '-framerate', String(fps), '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'fast',
  '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', destination],
  { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] });
const encoded = once(encoder, 'exit');
const send = async buffer => {
  if (!encoder.stdin.write(buffer)) await once(encoder.stdin, 'drain');
};

// Render the real bundled screen on a stepped timeline so encoding time
// can't cause frame drops. No video files or recording hooks ship in Folio.
await page.addInitScript(() => {
  let time = 100;
  let id = 0;
  let requests = new Map();
  const starts = new WeakMap();
  window.requestAnimationFrame = cb => { requests.set(++id, cb); return id; };
  window.cancelAnimationFrame = key => requests.delete(key);
  performance.now = () => time;
  window.nextFrame = milliseconds => {
    time = 100 + milliseconds;
    const callbacks = requests;
    requests = new Map();
    for (const fn of callbacks.values()) fn(time);
    for (const a of document.getAnimations()) {
      if (!starts.has(a)) {
        starts.set(a, time);
        a.pause();
      }
      const end = a.effect.getComputedTiming().endTime;
      const position = time - starts.get(a);
      if (position < end) a.currentTime = position;
      else if (a.playState !== 'finished') a.finish();
    }
  };
});

let frame = 0;
let last;
const frames = async (seconds, prepare) => {
  const count = Math.round(fps * seconds);
  for (let i = 0; i < count; i++) {
    if (prepare) await prepare((i + 1) / count);
    await page.evaluate(ms => window.nextFrame(ms), frame * 1000 / fps);
    last = await page.screenshot({ caret: 'hide' });
    await send(last);
    frame++;
  }
};
const hold = async seconds => {
  for (let i = 0; i < Math.round(seconds * fps); i++) { await send(last); frame++; }
};
const until = selector => page.waitForFunction(sel => !!document.querySelector(sel), selector, { polling: 15 });
const action = async selector => {
  await until(selector);
  await page.evaluate(sel => document.querySelector(sel).click(), selector);
};
const assets = () => page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all(Array.from(document.images).filter(img => img.getClientRects().length).map(img => img.decode()));
});
async function releaseFilm() {
  await go();
  await until('.paper-plane');
  await assets();
  await frames(2.7);
  await hold(.95);
  console.log('welcome', frame / fps);
  await action('.intro-copy .button-primary');
  await until('.empty-screen');
  await assets();
  await frames(1.25);
  await until('.driver-popover');
  await hold(1.2);
  await action('.driver-popover-close-btn');
  await frames(.55);
  console.log('home', frame / fps);
  await action('[data-tour="theme"]');
  await until('html[data-theme=dark]');
  await frames(2.65);
  await hold(.45);
  console.log('night', frame / fps);
  await action('[data-tour="example"]');
  await until('.file-list .entry-note:enabled');
  await assets();
  await frames(.45);
  await hold(.5);
  await action('.file-row:nth-child(4) .entry-name');
  await until('.file-row[data-selected=true]');
  await frames(.4);
  await hold(.95);
  await action('button[title="卡片视图"]');
  await until('.file-cards');
  await frames(.55);
  await hold(1.45);
  await action('[data-tour="settings"]');
  await until('.settings-header');
  await action('.settings-header nav button:nth-child(3)');
  await until('.appearance-page');
  await page.evaluate(() => document.activeElement?.blur());
  await assets();
  await frames(.5);
  await hold(1.65);
  console.log('workspace', frame / fps);
}
try {
  if (site) {
    const { siteFilm } = await import('./site-film.mjs');
    await siteFilm({ page, go, until, action, assets, frames, hold });
  } else await releaseFilm();
  await close();
} finally {
  encoder.stdin.end();
  await browser.close();
  const [code] = await encoded;
  if (code) throw new Error('ffmpeg failed with code ' + code);
}
if (site) {
  const { copyFile } = await import('node:fs/promises');
  await copyFile(destination, 'site/preview.mp4');
}
console.log(destination);
