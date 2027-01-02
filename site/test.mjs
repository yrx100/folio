// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'msedge' });
try {
  for (const [width, height] of [
    [1440, 900],
    [990, 672],
    [390, 844],
    [375, 812],
    [320, 640],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: width < 768,
      hasTouch: width < 768,
      reducedMotion: width === 390 ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(5500);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('requestfailed', (request) => {
      if (!request.url().endsWith('preview.mp4')) errors.push(request.url());
    });
    const find = (selector) => page.locator(selector);
    async function navigate(id) {
      if (width < 768) await find('.menu').click();
      const link = find('nav a[href="#' + id + '"]');
      await link.click();
      await page.waitForFunction((id) => document.querySelector('nav [aria-current]')?.hash === '#' + id, id);
      await page.waitForFunction((id) => {
        const top = document.getElementById(id).getBoundingClientRect().top;
        return (
          top <= document.querySelector('header').offsetHeight + 1 ||
          window.scrollY + innerHeight >= document.documentElement.scrollHeight - 1
        );
      }, id);
    }
    await page.goto(pathToFileURL('dist/site/index.html').href);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.match(
      await find('.hero .primary').getAttribute('href'),
      /github\.com\/yrx100\/folio\/releases\/download\/v([\d.]+)\/Folio-Setup-\1-x64.exe$/,
    );
    await find('.art').click();
    for (const theme of ['dark', 'light']) {
      await find('.utilities .icon').first().click();
      await find('[data-theme=' + theme + ']').waitFor();
      if (width !== 390) {
        await page.waitForFunction(() =>
          document.getAnimations().some((a) => a.animationName === 'folio-theme-reveal'),
        );
      }
      await find('[data-theme-transition]').waitFor({ state: 'detached' });
    }
    await find('.secondary').click();
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0);
    const video = find('video');
    await find('[aria-label=暂停]').click();
    assert.deepEqual(await video.evaluate((v) => [v.videoWidth, v.videoHeight, v.paused]), [
      2160,
      1350,
      true,
    ]);
    await find('.viewer').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const box = await video.boundingBox();
    const close = await find('.close').boundingBox();
    assert(box.width >= Math.min(width * 0.95, (height - 80) * 1.6));
    assert(close.y >= box.y + box.height && close.y + close.height <= height);
    await find('[aria-label=播放进度]').press('End');
    await find('[aria-label=重新播放]').click();
    if (width === 990) {
      await find('[aria-label=全屏播放]').click();
      await find('[aria-label=退出全屏]').click();
      await page.waitForFunction(() => !document.fullscreenElement);
    }
    await page.keyboard.press('Escape');
    await find('dialog').waitFor({ state: 'detached' });
    await navigate('try');
    if (width < 768) {
      const samplesFit = await find('.entry span').evaluateAll((cells) =>
        cells.every(
          (cell) => cell.scrollWidth <= cell.clientWidth && getComputedStyle(cell).whiteSpace === 'nowrap',
        ),
      );
      assert(samplesFit, 'Sample names and notes should fit on one line');
      const photo = find('.entry').nth(1);
      const original = await photo.boundingBox();
      await photo.tap();
      const editor = find('.edit input');
      assert.equal((await find('.edit').boundingBox()).height, original.height);
      assert(await editor.evaluate((input) => input.scrollWidth <= input.clientWidth));
      assert.match(await find('[role=status]').innerText(), /DSC_0827/);
      const longNote = '日出时拍摄的照片'.repeat(10);
      await editor.fill(longNote);
      await find('[aria-label=保存备注]').tap();
      assert.equal((await photo.boundingBox()).height, original.height);
      assert.equal(await photo.locator(':scope > span:last-of-type').textContent(), longNote);
      await photo.tap();
      assert.equal(await editor.inputValue(), longNote);
      await editor.fill('放弃这次修改');
      await find('[aria-label=取消编辑]').tap();
      assert.equal(await photo.locator(':scope > span:last-of-type').textContent(), longNote);
      await find('.status button').tap();
    }
    await find('#try .more').first().click();
    assert.equal(await find('.entry').count(), 2);
    await find('.entry').last().click();
    await find('.edit input').fill('山顶的日落');
    await find('[aria-label=保存备注]').click();
    await find('.toolbar input').fill('日落');
    assert.equal(await find('.entry').count(), 1);
    assert.match(await find('.entry').innerText(), /DSC_0827/);
    await find('.toolbar input').fill('不存在');
    await find('.empty-state .more').click();
    await find('.status button').click();
    assert.equal(await find('.entry').count(), 4);
    await navigate('gallery');
    for (const button of await find('.choices button').all()) {
      await button.click();
      await find('.screen img').evaluate((img) => img.decode());
      await find('.screen').click();
      await find('dialog img').waitFor();
      await find('.close').click();
    }
    await navigate('faq');
    for (const summary of await find('summary').all()) await summary.click();
    assert.equal(await find('details[open]').count(), 5);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await navigate('home');
    await page.waitForFunction(() => window.scrollY === 0);
    assert.deepEqual(errors, []);
    console.log('PASS: video, navigation, theme, search, editing, gallery, FAQ, layout at', width);
    await page.close();
  }
} finally {
  await browser.close();
}
