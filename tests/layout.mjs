// SPDX-License-Identifier: MPL-2.0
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
  '.quick-actions', '.quick-models', '.quick-name', '.quick-path', '.column-hint',
  '.column-status', 'dialog[open]',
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

async function checkPanel(side, width, drawer) {
  const right = side === 'right';
  await size(width, 480);
  await go('workspace');
  await page.locator('.file-list, .file-cards').waitFor();
  const toggle = page.locator(right ? '[aria-controls="inspector-panel"]' : '.nav-heading button');
  const content = right ? page.getByRole('complementary', { name: '备注详情栏' }) : page.getByRole('tree');
  const scroller = page.locator(right ? '.inspector-scroll' : '.tree-scroll');
  const position = await scroller.evaluate(el => { el.scrollTop = 72; return el.scrollTop; });
  assert(position > 0);

  for (const opening of [drawer, !drawer]) {
    // Sample the actual CSS transitions without timing assertions tied to machine speed.
    const { before, mid, after } = await toggle.evaluate(async (button, right) => {
      const panel = document.querySelector(right ? '.inspector-slot' : '.directory-nav');
      const heading = document.querySelector('.nav-heading');
      const column = document.querySelector('.workspace-column');
      const mask = document.querySelector(right ? '.inspector-mask' : '.tree-mask');
      const layout = document.querySelector('.workspace-layout');
      const editor = document.querySelector('#inspector-note-input');
      const measure = () => ({
        width: panel.getBoundingClientRect().width, title: heading.getBoundingClientRect().width,
        edge: column.getBoundingClientRect()[right ? 'right' : 'left'], dim: Number(getComputedStyle(mask).opacity),
        editor: editor.getBoundingClientRect().width, overflow: layout.scrollWidth - layout.clientWidth,
      });
      const before = measure();
      const expanded = button.ariaExpanded;
      button.click();
      // Closing the editor checks for unsaved changes before updating the DOM.
      for (let frame = 0; button.ariaExpanded === expanded && frame < 10; frame++) {
        await new Promise(requestAnimationFrame);
      }
      const transitions = document.getAnimations().filter(a => a instanceof CSSTransition);
      for (const a of transitions) {
        a.pause();
        a.currentTime = a.effect.getTiming().duration / 2;
      }
      const mid = measure();
      for (const a of transitions) a.finish();
      return { before, mid, after: measure() };
    }, right);
    assert(opening ? before.width < mid.width && mid.width < after.width
      : before.width > mid.width && mid.width > after.width, side + ' panel should animate in both directions');
    for (const frame of [before, mid, after]) {
      assert.equal(frame.overflow, 0);
      assert.equal(frame.editor, before.editor);
      if (!right) assert.equal(frame.title, frame.width);
      if (drawer) assert.equal(frame.edge, before.edge);
      else if (right) assert.equal(frame.edge + frame.width, before.edge + before.width);
      else assert.equal(frame.edge, frame.width);
    }
    if (drawer) {
      assert(mid.dim > 0 && mid.dim < 1);
    }
    assert.equal(await toggle.getAttribute('aria-expanded'), String(opening));
    assert.equal(await content.count(), Number(opening));
    assert.equal(await scroller.evaluate(el => el.scrollTop), position);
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
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await checkPanel('left', 1260, false);
  await checkPanel('left', 880, true);
  await checkPanel('right', 1260, false);
  await checkPanel('right', 640, true);
  await click('在详情栏编辑目录备注');
  await page.locator('#inspector-note-input:focus').waitFor();
  await press('Escape');
  await page.locator('.inspector-slot').waitFor({ state: 'hidden' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await press('Control+\\');
  await page.getByRole('tree').waitFor();
  assert.equal(await page.locator('.directory-nav').evaluate(el => el.getAnimations().length), 0);
  await press('Escape');
  await page.getByRole('tree').waitFor({ state: 'hidden' });
  await press('Control+i');
  await page.getByRole('button', { name: '关闭详情栏' }).waitFor();
  assert.equal(await page.locator('.inspector-slot').evaluate(el => el.getAnimations().length), 0);
  await press('Escape');
  await page.getByRole('button', { name: '展开详情栏' }).waitFor();
  console.log('PASS: both side panels, drawer masks, editor width, scroll positions, keyboard and reduced motion');
  await go('quickDir');
  await page.locator('.column-status').waitFor();
  await page.evaluate(() => {
    document.querySelector('.quick-name h1').textContent = '这是一个很长的文件夹名称'.repeat(10);
    document.querySelector('.column-parent').textContent = '上级目录名称'.repeat(20);
    document.querySelector('.quick-path span:last-child').textContent = 'D:\\' + 'photos\\'.repeat(20);
  });
  await check('folder quick editor', quickSizes);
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
