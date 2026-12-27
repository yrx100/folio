import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { openWindow } from './window.mjs';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const { page, go, click, tab, press, close, size } = await openWindow(browser);
const mainSizes = [
  [1920, 1080], [1260, 800], [1021, 670], [1020, 650], [790, 530],
  [774, 522], [741, 520], [740, 540], [640, 450], [520, 410],
];
const quickSizes = [[510, 410], [440, 370], [424, 362], [390, 315], [350, 274]];
// Text leaves intentionally ellipsize. Only check the containers that must fit.
const containers = [
  '.titlebar', '.titlebar-leading', '.titlebar-tools', '.window-controls',
  '.start-screen', '.start-actions', '.home-content', '.home-hero', '.breadcrumbs',
  '.workspace-layout', '.workspace-column', '.folder-heading', '.folder-summary',
  '.folder-tools', '.workspace-toolbar', '.batch-selection', '.batch-toolbar',
  '.workspace-footer', '.entry-columns', '.file-row', '.file-card', '.inspector',
  '.inspector-scroll', '.note-identity', '.note-pad', '.pad-footer', '.file-properties',
  '.settings-body', '.settings-header', '.settings-header nav', '.settings-cover',
  '.models-page', '.model-form', '.model-actions', '.model-scroll', '.provider-options',
  '.batch-body', '.batch-header', '.batch-actions', '.batch-rows', '.quick-editor',
  '.quick-actions', '.quick-models', 'dialog[open]',
].join(', ');
let cases = 0;

async function check(view, sizes = mainSizes) {
  for (const [width, height] of sizes) {
    await size(width, height);
    const errors = await page.evaluate(async selectors => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return Array.from(document.querySelectorAll(selectors))
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map(el => [el.className, el.scrollWidth - el.clientWidth]);
    }, containers);
    assert.deepEqual(errors, [], [view, width, height, JSON.stringify(errors)].join(' '));
    cases++;
  }
}

try {
  await go();
  await page.locator('#welcome-title').waitFor();
  await check('welcome');
  await click('开始使用');
  await page.locator('.driver-popover').waitFor();
  await press('Escape');
  await page.locator('.driver-popover').waitFor({ state: 'hidden' });
  await check('home');
  await go('delayed');
  await page.locator('.entry-skeletons').waitFor();
  await page.evaluate(() => {
    const { items, notes, finish } = window.fixture;
    for (const item of items) {
      item.name = '西南山区摄影采风与野外地质调查手册 ·'.repeat(10) + item.name;
      notes[item.path] = '极长备注测试，'.repeat(item.dir ? 20 : 280);
    }
    finish();
  });
  await page.locator('.file-row:nth-child(4) .entry-name').click();
  await check('list');
  await tab('卡片视图');
  await check('cards');
  await press('Control+a');
  await page.locator('.batch-toolbar').waitFor();
  await check('selection');
  await click('批量 AI 生成');
  await check('batch');
  await click('取消');
  await press('Control+,');
  for (const section of ['模型设置', '外观偏好', '资源管理器', '使用帮助']) {
    await click(section);
    await check(section, mainSizes.slice(3));
  }
  await click('关闭设置');
  await go('quick');
  await page.locator('.quick-editor').waitFor();
  await check('quick editor', quickSizes);
  await click('模型设置');
  await check('quick settings', quickSizes);
  await close();
  console.log('PASS: ' + cases + ' layout checks including long names, long notes and narrow windows');
} finally {
  await browser.close();
}
