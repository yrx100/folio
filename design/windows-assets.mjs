// SPDX-License-Identifier: MPL-2.0
import { chromium } from 'playwright-core';
import { readFile, writeFile } from 'node:fs/promises';

// Export the shared SVG for Win32, plus @2x wizard artwork for Inno Setup.
// The generated files are checked in. Only run this when the artwork changes.
const browser = await chromium.launch({ headless: true, channel: 'msedge' });
const asset = async (name, mime = 'image/webp') =>
  'data:' + mime + ';base64,' + (await readFile('src/assets/' + name)).toString('base64');
const mark = await asset('folio-mark.svg', 'image/svg+xml');
const mountains = await asset('valley.webp');
const folder = await asset('alpine-folder.webp');

try {
  const page = await browser.newPage();
  await page.setContent('<body style="margin:0"><img style="width:100%" src="' + mark + '"></body>');
  await page.locator('img').evaluate(img => img.decode());
  const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 150, 256];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  const images = [header];
  let offset = header.length;
  for (const [index, size] of sizes.entries()) {
    await page.setViewportSize({ width: size, height: size });
    const png = await page.screenshot({ omitBackground: true });
    const start = 6 + index * 16;
    header[start] = header[start + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, start + 4);
    header.writeUInt16LE(32, start + 6);
    header.writeUInt32LE(png.length, start + 8);
    header.writeUInt32LE(offset, start + 12);
    images.push(png);
    offset += png.length;
  }
  await writeFile('installer/Folio.ico', Buffer.concat(images));
  await page.setViewportSize({ width: 110, height: 110 });
  await page.screenshot({ path: 'installer/wizard-small.png', omitBackground: true });
  await page.setViewportSize({ width: 328, height: 628 });
  await page.setContent(`
    <style>
      body { margin: 0; overflow: hidden; background: linear-gradient(155deg, #fff 0%, #eff5ff 41%, #c4dafa 100%); }
      .wordmark { margin-top: 65px; color: #13213c; font: 750 53px 'Segoe UI Variable Display', 'Segoe UI', sans-serif; letter-spacing: -2px; text-align: center; }
      .folder { position: absolute; top: 171px; width: 260px; left: 34px; filter: drop-shadow(0 18px 13px #2c4aa02a); }
      .landscape { position: absolute; bottom: -2px; left: -254px; width: 582px; height: 196px; }
    </style>
    <div class="wordmark">Folio</div>
    <img class="folder" src="${folder}">
    <img class="landscape" src="${mountains}">
  `);
  await page.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())));
  await page.screenshot({ path: 'installer/wizard.png' });
} finally {
  await browser.close();
}
