// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { openWindow } from './window.mjs';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const seen = page => page.evaluate(() => localStorage.getItem('folio.welcome.v1'));
const prefs = page => page.evaluate(() => JSON.parse(localStorage.getItem('folio.ui.prefs.v5')));
const checkVisible = async locator => {
  await locator.waitFor({ state: 'visible' });
  const visible = await locator.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
  });
  assert(visible, String(locator) + ' is outside the viewport');
};

async function firstGuide() {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const { page, go, press, click, close } = await openWindow(browser, { reducedMotion });
    const tour = page.locator('.driver-popover');
    const home = page.locator('#home-title');
    await go();
    await page.locator('#welcome-title').waitFor();
    if (reducedMotion === 'no-preference') {
      await page.waitForFunction(() => document.querySelector('.paper-plane').transform.baseVal.getItem(0).matrix.e > 527);
      assert.equal(await tour.count(), 0);
      await click('开始使用');
    } else {
      await press('Enter');
    }
    await home.waitFor();
    await checkVisible(tour);
    assert.equal(await tour.locator('.driver-popover-title').innerText(), '打开本地文件夹');
    assert.equal(await tour.locator('.driver-popover-progress-text').innerText(), '1 / 4');
    assert(await page.locator('[data-tour="open"]').evaluate(el => el.classList.contains('driver-active-element')));
    assert.equal(await seen(page), '1');
    if (reducedMotion === 'no-preference') {
      await tour.locator('.driver-popover-close-btn').click();
      await tour.waitFor({ state: 'hidden' });
      await click('欢迎页');
      await page.locator('#welcome-title').waitFor();
      await page.waitForSelector('html:not([data-start-transition])');
      await click('开始使用');
      await home.waitFor();
      await page.locator('.home-content').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      assert.equal(await tour.count(), 0, 'replaying the welcome must not restart the guide');
    }
    // Reloading while the guide is still open must also count as a visit.
    await page.reload();
    await home.waitFor();
    await page.locator('.home-content').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    assert.equal(await tour.count(), 0, 'the next launch must stay on the home page');
    await press('F1');
    await checkVisible(tour);
    await press('Escape');
    await tour.waitFor({ state: 'hidden' });
    await close();
  }
}

async function interruptedGuide() {
  const { page, go, press, click, close } = await openWindow(browser, { reducedMotion: 'no-preference' });
  await go('delayedPick');
  await page.addStyleTag({ content: '.home-content { animation-play-state: paused !important }' });
  await click('开始使用');
  await page.locator('#home-title').waitFor();
  await press('Control+o');
  await page.waitForFunction(() => window.fixture.finishPick);
  await page.locator('.home-content').evaluate(el => {
    const animations = el.getAnimations();
    if (!animations.length) throw new Error('Expected a pending home animation');
    for (const animation of animations) animation.finish();
  });
  await page.evaluate(() => window.fixture.finishPick());
  await page.locator('.file-list').waitFor();
  assert.equal(await page.locator('.driver-active').count(), 0, 'home guide followed the picker into the workspace');
  await close();
}

async function legacyGuide() {
  const { page, go, click, close } = await openWindow(browser);
  await page.addInitScript(() => localStorage.setItem('folio.first-run.v1', '1'));
  await go();
  await click('开始使用');
  await page.locator('#home-title').waitFor();
  assert.equal(await page.locator('.driver-popover').count(), 0, 'previous users already saw the original guide');
  await click('快速上手');
  await checkVisible(page.locator('.driver-popover'));
  await close();
}

async function welcome() {
  const { page, role, button, click, go, press, size, close } = await openWindow(browser, { reducedMotion: 'no-preference' });
  await go();
  const plane = page.locator('.paper-plane');
  await plane.waitFor();
  const transform = await plane.getAttribute('transform');
  const fold = await plane.locator('polygon').first().getAttribute('points');
  await page.waitForFunction(initial => document.querySelector('.paper-plane')?.getAttribute('transform') !== initial, transform);
  await page.waitForFunction(initial => document.querySelector('.paper-plane polygon')?.getAttribute('points') !== initial, fold);
  await page.waitForFunction(() => document.querySelector('.paper-plane').transform.baseVal.getItem(0).matrix.e > 527);
  await checkVisible(plane);
  await checkVisible(button('开始使用'));
  assert.equal(await seen(page), null);
  await click('重播欢迎动画');
  assert((await plane.evaluate(el => el.transform.baseVal.getItem(0).matrix.e)) < 300);
  await press('Escape');
  await role('heading', '从一个文件夹开始').waitFor();
  assert.equal(await page.locator('.driver-popover').count(), 0);
  assert.equal(await seen(page), '1');
  await page.reload();
  await role('heading', '从一个文件夹开始').waitFor();
  assert.equal(await plane.count(), 0);
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
  await page.waitForSelector('html[data-theme=dark]');
  await click('欢迎页');
  await checkVisible(plane);
  assert.equal(await button('重播欢迎动画').count(), 0);
  assert((await plane.evaluate(el => el.transform.baseVal.getItem(0).matrix.e)) > 527);
  for (const [width, height] of [[1920, 1080], [1024, 640], [790, 530], [640, 458]]) {
    await size(width, height);
    await checkVisible(button('开始使用'));
    await checkVisible(button('体验示例'));
    await checkVisible(page.locator('.alpine-folder'));
  }
  await click('开始使用');
  await size(790, 530);
  await press('F1');
  const tour = page.locator('.driver-popover');
  await checkVisible(tour);
  for (let i = 0; i < 3; i++) await tour.locator('.driver-popover-next-btn').click();
  await page.getByText('一级菜单已注册。', { exact: true }).waitFor();
  await press('Escape');
  await tour.waitFor({ state: 'hidden' });
  await press('Control+,');
  await click('使用帮助');
  await click('重播欢迎动画');
  await page.locator('#welcome-title').waitFor();
  await press('Control+o');
  await page.locator('.file-list').waitFor();
  await click('返回首页');
  await role('heading', '欢迎回来').waitFor();
  assert.equal((await prefs(page)).recentRoots.length, 1);
  await page.evaluate(() => window.fixture.offline = true);
  await page.locator('.recent-list li > button:first-child').click();
  await page.getByText('此驱动器未连接').waitFor();
  await click('关闭提示');
  assert.equal((await prefs(page)).recentRoots.length, 1);
  await page.evaluate(() => window.fixture.offline = false);
  await page.locator('.recent-list li > button:first-child').click();
  await click('返回首页');
  await click('从最近打开移除 山野手记');
  await role('heading', '从一个文件夹开始').waitFor();
  assert.equal((await prefs(page)).recentRoots.length, 0);
  assert(!await page.evaluate(() => window.fixture.calls.some(q => q.op === 'setMenu')));
  await close();
}

async function example() {
  const { page, role, click, tab, go, press, close } = await openWindow(browser);
  await go();
  await click('体验示例');
  await page.locator('.file-list').waitFor();
  const editor = page.locator('#inspector-note-input');
  await click('离线地图，标好了三个观景点');
  await editor.fill('日出前集合');
  await click('退出示例');
  await click('继续编辑');
  assert.equal(await editor.inputValue(), '日出前集合');
  await editor.press('Control+s');
  await page.locator('.entry-note', { hasText: '日出前集合' }).waitFor();
  await click('关闭提示');
  await click('AI 生成草稿');
  await click('采用并保存');
  await click('撤销 AI 备注');
  await page.locator('.entry-note', { hasText: '日出前集合' }).waitFor();
  await press('Control+f');
  const search = page.getByRole('textbox', { name: '搜索名称或备注' });
  assert(await search.evaluate(el => el === document.activeElement));
  await search.fill('日出前');
  assert.equal(await page.locator('.file-row').count(), 1);
  await search.fill('不可匹配的备注');
  await role('heading', '没有匹配的项目').waitFor();
  await click('重置筛选');
  await tab('待补充');
  assert.equal(await page.locator('.file-row').count(), 3);
  await tab('全部');
  await tab('卡片视图');
  assert.equal(await page.locator('.file-card').count(), 8);
  await click('排序方式，默认排序');
  await role('menuitemradio', '待补充优先').click();
  assert.equal(await page.locator('.card-name').first().innerText(), '出版素材');
  await role('checkbox', '选择 出版素材').check();
  await click('批量 AI 生成');
  await click('开始生成');
  await click('保存所选 1 项');
  await click('完成');
  await page.locator('.entry-note', { hasText: '整理画册排版和印刷素材' }).waitFor();
  await page.locator('.card-name', { hasText: '出版素材' }).dblclick();
  await page.locator('.card-name', { hasText: '印刷稿' }).dblclick();
  await role('heading', '当前文件夹为空').waitFor();
  await press('Alt+ArrowUp');
  await page.locator('.card-name', { hasText: '画册草稿.pdf' }).waitFor();
  await press('Control+,');
  await click('使用帮助');
  await page.getByRole('dialog').getByRole('button', { name: '快速上手' }).click();
  await page.locator('.driver-popover').waitFor();
  await press('Escape');
  await page.locator('.driver-popover').waitFor({ state: 'hidden' });
  await click('退出示例');
  await role('heading', '从一个文件夹开始').waitFor();
  assert.deepEqual((await prefs(page)).recentRoots, []);
  await click('体验示例');
  await page.locator('.entry-note', { hasText: '离线地图，标好了三个观景点' }).waitFor();
  const operations = await page.evaluate(() => [...new Set(window.fixture.calls.map(query => query.op))]);
  for (const op of ['list', 'notes', 'save', 'suggest', 'cancel', 'openRoot', 'locate', 'commentColumn', 'setMenu']) {
    assert(!operations.includes(op), 'example called native ' + op);
  }
  assert(!await page.evaluate(() => JSON.stringify(localStorage).includes('山野手记')));
  await close();
}

async function desktop() {
  const { page, role, button, click, go, press, size, close } = await openWindow(browser);
  await go('unavailable');
  await role('heading', '无法启动 Folio').waitFor();
  await click('重新加载');
  await page.locator('#welcome-title').waitFor();
  await go('delayed');
  await role('status', '正在读取目录').waitFor();
  await page.evaluate(() => window.fixture.finish());
  await page.locator('.file-list').waitFor();
  await go('error');
  await role('heading', '无法打开这个文件夹').waitFor();
  await click('重试');
  await page.locator('.file-list').waitFor();
  await go('empty');
  await role('heading', '当前文件夹为空').waitFor();
  await size(640, 460);
  await go('workspace');
  await checkVisible(button('展开详情栏'));
  await click('展开详情栏');
  await page.locator('#inspector-note-input').fill('检查缩放后保留的草稿');
  await size(1260, 800);
  await size(644, 465);
  await checkVisible(button('关闭详情栏'));
  await click('关闭详情栏');
  await click('放弃修改');
  await checkVisible(button('展开详情栏'));
  await size(1260, 800);
  await checkVisible(button('收起详情栏'));
  await click('收起详情栏');
  await size(790, 530);
  await click('离线地图，标好了三个观景点');
  const field = page.locator('.inline-note input');
  await field.fill('行内编辑也能保存');
  await field.press('Enter');
  await page.locator('.entry-note', { hasText: '行内编辑也能保存' }).waitFor();
  assert.equal(await seen(page), null);
  await size(440, 370);
  await go('quick');
  await checkVisible(button('保存备注'));
  const note = page.locator('#quick-note-box');
  await note.fill('新的快捷备注');
  await click('AI 拟稿');
  await click('撤销拟稿');
  assert.equal(await note.inputValue(), '新的快捷备注');
  await click('模型设置');
  await page.locator('.quick-models').waitFor();
  await press('Escape');
  await note.press('Control+Enter');
  await page.waitForFunction(() => window.fixture.calls.some(q => q.op === 'close'));
  assert.equal(await page.evaluate(() => window.fixture.calls.find(q => q.op === 'save').value), '新的快捷备注');
  await go('quickDir');
  await checkVisible(button('保存备注'));
  assert.equal(await note.getAttribute('maxlength'), '200');
  assert.equal(await seen(page), null);
  await go('quickRetry');
  await click('重新读取');
  await page.locator('#quick-note-box:enabled').waitFor();
  assert.equal(await note.inputValue(), '离线地图，标好了三个观景点');
  await page.evaluate(() => { window.fixture.settingsOffline = true; });
  await click('模型设置');
  await click('重新读取');
  await page.locator('#model-name:enabled').waitFor();
  await size(790, 530);
  await go('column');
  await role('checkbox', '本次使用不再自动询问').check();
  await click('暂不开启');
  await page.locator('.entry-name', { hasText: '出版素材' }).dblclick();
  await role('heading', '当前文件夹为空').waitFor();
  const column = role('switch', '资源管理器备注列');
  await column.waitFor();
  assert.equal(await column.getAttribute('aria-checked'), 'false');
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert(!await page.evaluate(() => window.fixture.calls.some(q => q.op === 'commentColumn' && q.value !== 'Check')));
  await column.click();
  await page.locator('.column-status[aria-checked=true]').waitFor();
  await go();
  await page.locator('#welcome-title').waitFor();
  await close();
}

async function largeDirectory() {
  const { page, go, press, tab, role, size, close } = await openWindow(browser);
  await go('delayed');
  await role('status', '正在读取目录').waitFor();
  await page.evaluate(() => {
    const { items, notes, finish } = window.fixture;
    const example = items[3];
    items.length = 0;
    for (let i = 0; i < 3000; i++) {
      const name = i < 500 ? '项目目录 ' + i : '摄影手册 ' + i + '.pdf';
      const path = example.path + i;
      items.push({ ...example, dir: i < 500, path, name });
      notes[path] = i % 3 ? '样本 ' + i : '';
    }
    finish();
  });
  await page.locator('.batch-selection input:enabled').waitFor();
  const tree = page.getByRole('tree');
  await tree.locator('.tree-entry').first().focus();
  await press('ArrowDown');
  assert.equal(await tree.locator(':focus').innerText(), '项目目录 0');
  await press('ArrowLeft');
  assert.equal(await tree.locator(':focus').innerText(), '山野手记');
  await press('ArrowLeft');
  await page.locator('.tree-row[aria-expanded=false][aria-level="1"]').waitFor();
  await press('ArrowRight');
  await page.locator('.tree-row[aria-expanded=true][aria-level="1"]').waitFor();
  await page.locator('.tree-entry:focus').blur();
  const selectedCard = page.locator('.file-card[data-selected="true"]');
  const last = '摄影手册 2999.pdf';
  await press('ArrowUp');
  await page.locator('.file-row[data-selected="true"]', { hasText: last }).waitFor();
  await tab('卡片视图');
  await selectedCard.filter({ hasText: last }).waitFor();
  await checkVisible(selectedCard);
  assert(await page.locator('.file-card').count() < 100);
  await press('ArrowDown');
  await selectedCard.filter({ hasText: '项目目录 0' }).waitFor();
  await checkVisible(selectedCard);
  await size(790, 530);
  await press('ArrowUp');
  await selectedCard.filter({ hasText: last }).waitFor();
  await checkVisible(selectedCard);
  await page.locator('.file-cards').evaluate(el => { el.scrollTop = el.scrollHeight / 2; });
  await page.locator('.file-card[data-selected=true]').waitFor({ state: 'detached' });
  await page.locator('.file-card').first().waitFor();
  await press('Control+a');
  await page.getByText('已选 3000 项', { exact: true }).waitFor();
  await press('Escape');
  await page.getByRole('textbox', { name: '搜索名称或备注' }).fill('样本 2999');
  assert.equal(await page.locator('.file-card').count(), 1);
  await checkVisible(page.locator('.card-name'));
  assert.equal(await page.locator('.card-name').innerText(), last);
  await close();
}

async function draftProtection() {
  const { page, go, click, press, close } = await openWindow(browser);
  await go();
  await click('体验示例');
  await click('秋天的山间旅行，整理照片和路上的故事。');
  const directory = page.getByLabel('当前文件夹备注');
  await directory.fill('整理中的旅行资料');
  await directory.press('Escape');
  await click('继续编辑');
  assert.equal(await directory.inputValue(), '整理中的旅行资料');
  await click('取消编辑目录备注');
  await click('放弃修改');
  await click('AI 生成草稿');
  const proposal = page.locator('#proposal-input');
  await proposal.fill('我修改过的候选');
  await click('重新生成');
  await click('继续编辑');
  assert.equal(await proposal.inputValue(), '我修改过的候选');
  await click('放弃候选');
  await click('放弃修改');
  await click('设置');
  const model = page.locator('#model-name');
  await model.fill('尚未保存的设置');
  await page.getByText('自定义接口', { exact: true }).click();
  await click('继续编辑');
  assert.equal(await model.inputValue(), '尚未保存的设置');
  await click('外观偏好');
  await click('关闭设置');
  await click('继续编辑');
  await click('模型设置');
  assert.equal(await model.inputValue(), '尚未保存的设置');
  await press('Escape');
  await click('放弃修改');
  const mainNote = page.locator('#inspector-note-input');
  await mainNote.fill('主窗口草稿');
  await click('关闭窗口');
  await click('继续编辑');
  assert.equal(await mainNote.inputValue(), '主窗口草稿');
  assert(!await page.evaluate(() => window.fixture.calls.some(q => q.op === 'close')));
  await page.setViewportSize({ width: 440, height: 370 });
  await go('quick');
  const quickNote = page.locator('#quick-note-box');
  await quickNote.fill('快捷窗口草稿');
  await press('Escape');
  await click('继续编辑');
  await click('模型设置');
  await model.fill('新的服务');
  await click('返回');
  await click('放弃修改');
  assert.equal(await quickNote.inputValue(), '快捷窗口草稿');
  await click('取消');
  await click('放弃修改');
  assert.equal(await page.evaluate(() => window.fixture.calls.filter(q => q.op === 'close').length), 1);
  assert(!await page.evaluate(() => window.fixture.calls.some(q => q.op === 'save' || q.op === 'settings')));
  await close();
}

try {
  await firstGuide();
  await interruptedGuide();
  await legacyGuide();
  await welcome();
  await example();
  await desktop();
  await draftProtection();
  await largeDirectory();
  console.log('PASS: one-time guide, interrupted launch, legacy tour, motion and replay, recents, offline example, keyboard, launch recovery, responsive editors, 3000 entries');
} finally {
  await browser.close();
}
