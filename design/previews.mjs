// SPDX-License-Identifier: MPL-2.0
import { chromium } from 'playwright-core';
import { openWindow } from '../tests/window.mjs';

// Use the bundled app and a private profile. Never photograph the developer's
// actual recent folders, file paths, personal notes or model configuration.
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-lcd-text'] });
const { page, go, click, tab, size, close } = await openWindow(browser, {
  deviceScaleFactor: 1.5, reducedMotion: 'no-preference',
});
const shot = async (name) => {
  await page.mouse.move(3, 3);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images).filter(img => img.getClientRects().length).map(img => img.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: 'docs/' + name + '.png', animations: 'disabled', caret: 'hide' });
};

try {
  await go();
  await page.locator('#welcome-title').waitFor();
  await page.waitForFunction(() => document.querySelector('.paper-plane').transform.baseVal.getItem(0).matrix.e >= 527.99);
  await shot('welcome');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await click('开始使用');
  await page.locator('.driver-popover').waitFor();
  await shot('guide');
  await page.keyboard.press('Escape');
  await page.locator('.driver-popover').waitFor({ state: 'hidden' });
  await shot('home');
  await click('切换为深色');
  await page.waitForSelector('html[data-theme=dark]');
  await shot('night');
  await click('切换为浅色');
  await go('workspace');
  await page.locator('.entry-name', { hasText: '徒步路线.pdf' }).click();
  await page.waitForFunction(() => document.querySelector('#inspector-note-input')?.value.includes('离线地图'));
  await shot('workspace');
  await click('AI 生成草稿');
  await page.locator('#proposal-input').waitFor();
  await shot('draft');
  await click('放弃候选');
  await click('设置');
  await click('外观偏好');
  await shot('appearance');
  await click('关闭设置');
  await click('切换为深色');
  await tab('卡片视图');
  await page.waitForSelector('html[data-theme=dark]');
  await shot('cards');
  await click('切换为浅色');
  await click('返回首页');
  await page.evaluate(() => {
    const key = 'folio.ui.prefs.v5';
    const prefs = JSON.parse(localStorage.getItem(key));
    prefs.recentRoots = ['D:\\摄影\\山野手记', 'D:\\团队资料\\品牌设计规范', 'E:\\项目\\Folio', 'D:\\生活\\周末计划'];
    localStorage.setItem(key, JSON.stringify(prefs));
  });
  await go();
  await page.locator('.recent-list').waitFor();
  await shot('recent');
  await size(510, 410);
  await go('quick');
  await page.locator('#quick-note-box:enabled').waitFor();
  await page.locator('#quick-note-box').evaluate(box => { box.setSelectionRange(box.value.length, box.value.length); });
  await shot('quick');
  await close();
} finally {
  await browser.close();
}
