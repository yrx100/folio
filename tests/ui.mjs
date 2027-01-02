// SPDX-License-Identifier: MPL-2.0
// Run against the actual bundle with a deterministic in-memory WebView2 bridge.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1260, height: 800 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(4500);
  page.on('pageerror', err => errors.push(err.message));
  page.on('dialog', dialog => dialog.accept());
  await page.addInitScript(() => {
    localStorage.setItem('folio.ui.prefs.v4', JSON.stringify({accent:'blue', density:'compact'}));
    const root = 'D:\\测试目录';
    const items = ['报表', '图片', '说明.txt', '链接', '无权限'].map((name, i) => ({
      path: root + '\\' + name, name, dir: i !== 2, link: i === 3,
    }));
    if (location.search === '?large') {
      for (let i=0; i<100; i++) {
        const name = '归档' + i;
        items.push({path: root + '\\' + name, name, dir: true, link: false});
      }
    }
    const values = Object.fromEntries(items.map((item,i) => [item.path, i === 4 ? null : i === 0 ? '旧备注' : '']));
    values[root] = '';
    const profile = { active:'deepseek', ready:true, prompt:'默认提示词', defaultPrompt:'默认提示词',
      profiles: { deepseek: {url:'https://example.test',model:'demo',hasKey:true}, custom:{url:'',model:'',hasKey:false} } };
    const events = new EventTarget();
    const emit = data => events.dispatchEvent(new MessageEvent('message', {data}));
    const mode = location.search;
    const state = window.testState = { items, values, profile, column: mode === '?unknown' ? null : mode === '?large', calls: [], activate: () => emit({event:'activate'}) };
    let pending;
    const bridge = Object.assign(events, {
      postMessage(q) {
        state.calls.push(q);
        const reply = (value, error) => emit({id:q.id, ok:!error, value, error});
        switch (q.op) {
          case 'init': return reply({root, dir:true, quick:mode === '?quick', parent:'D:\\', currentFolder:true, settings:profile});
          case 'list': return reply(q.path === root ? items : []);
          case 'notes': {
            const results = Object.fromEntries(q.paths.map(p => [p, values[p]]));
            if (state.delayRead || (mode === '?large' && !q.paths.includes(root) && !state.finishRead)) {
              state.delayRead = false;
              state.finishRead = () => reply(results);
              return;
            }
            return reply(results);
          }
          case 'commentColumn':
            if (state.columnError && q.value !== 'Check') return reply(null, '无法切换备注列');
            if (q.value !== 'Check') state.column = q.value === 'Enable';
            return reply(state.column);
          case 'getSettings': return reply({...profile});
          case 'settings': profile.prompt = q.prompt; profile.ready = true; return reply({...profile});
          case 'resetPrompt': profile.prompt = profile.defaultPrompt; return reply({...profile});
          case 'menu': return reply(state.menu ?? 'modern');
          case 'setMenu':
            if (state.denyMenu) return reply(null, '模拟授权取消');
            state.menu = q.value === 'off' ? 'off' : 'modern';
            if (state.delayedMenu) return reply(null, '模拟注册状态延迟');
            return reply(state.menu);
          case 'suggest':
            if (state.pending) { pending = reply; return; }
            if (state.fail === q.path) return reply(null, '模拟失败');
            return reply(q.path.endsWith('报表') ? '归档销售报表' : '批量压缩图片');
          case 'cancel': pending?.(null, '取消'); return reply();
          case 'save':
            if (q.original !== values[q.path]) return reply(null, '备注冲突');
            values[q.path] = q.value;
            return reply(q.value);
          default: return reply(null);
        }
      }
    });
    window.chrome ??= {};
    Object.defineProperty(window.chrome, 'webview', {value:bridge});
  });
  await page.goto(pathToFileURL(path.resolve('bin/index.html')).href);
  const button = name => page.getByRole('button', {name, exact:true});
  const check = name => page.getByRole('checkbox', {name, exact:true});
  const click = name => button(name).click();
  const read = () => page.evaluate(() => testState.items.map(i => testState.values[i.path]));
  const all = check('全选当前可编辑的项目');
  const wait = text => page.getByText(text, {exact:true}).first().waitFor();
  const column = page.getByRole('switch', {name:'资源管理器备注列', exact:true});
  const expectColumn = async on => {
    await page.locator('.column-status:enabled[aria-checked="' + on + '"]').waitFor();
    assert.equal(await column.locator('.column-state').innerText(), on ? '开' : '关');
  };
  const columnStyle = () => column.evaluate(el =>
    [el, el.querySelector('.column-track'), el.querySelector('.column-paper')].map(node => {
      const {width, height, color, fontSize, background, transform} = getComputedStyle(node);
      return {width, height, color, fontSize, background, transform};
    }));
  await click('开启备注列');
  await expectColumn(true);
  await column.click();
  await expectColumn(false);
  await column.click();
  await expectColumn(true);
  await page.keyboard.press('F1');
  const guideNext = page.locator('.driver-popover-next-btn');
  await guideNext.click();
  await guideNext.click();
  await page.locator('.column-status.driver-active-element').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.driver-popover').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('html').getAttribute('data-accent'), 'ink');
  assert.equal(await page.locator('html').getAttribute('data-density'), 'compact');
  assert.equal(await check('选择 链接').isDisabled(), true);
  assert.equal(await check('选择 无权限').isDisabled(), true);
  await check('选择 报表').check();
  assert.equal(await all.evaluate(el => el.indeterminate), true);
  await page.getByRole('tab', { name: '卡片视图' }).click();
  assert.equal(await check('选择 报表').isChecked(), true);
  await check('选择 图片').check();
  await click('批量 AI 生成');
  assert.equal(await page.evaluate(() => testState.calls.some(q => q.op === 'suggest')), false);
  await page.evaluate(() => { testState.fail = testState.items[1].path; });
  await click('开始生成');
  await wait('模拟失败');
  await page.evaluate(() => { testState.fail = null; });
  await click('生成剩余项');
  await button('保存所选 2 项').waitFor();
  assert.deepEqual((await read()).slice(0,2), ['旧备注','']);
  await page.getByLabel('候选备注 图片').fill('压缩商品主图');
  await click('保存所选 2 项');
  await click('完成');
  assert.deepEqual((await read()).slice(0,2), ['归档销售报表','压缩商品主图']);
  await page.getByRole('tab', { name: '列表视图' }).click();
  await all.check();
  await click('批量清空');
  await button('确认清空 2 条').waitFor();
  await click('取消');
  assert.deepEqual((await read()).slice(0,2), ['归档销售报表','压缩商品主图']);
  await all.check();
  await click('批量清空');
  await page.evaluate(() => { testState.values[testState.items[1].path] = '外部新值'; });
  await click('确认清空 2 条');
  await wait('备注冲突');
  await click('完成');
  assert.deepEqual((await read()).slice(0,2), ['', '外部新值']);
  await page.getByPlaceholder('搜索名称或备注').fill('报表');
  await all.check();
  await page.evaluate(() => { testState.pending = true; });
  await click('批量 AI 生成');
  await click('开始生成');
  await click('停止生成');
  await button('生成剩余项').waitFor();
  await click('取消');
  assert.equal(await page.evaluate(() => testState.calls.filter(q => q.op === 'suggest').length), 4);
  await page.getByPlaceholder('搜索名称或备注').fill('');
  await page.evaluate(() => { testState.pending = false; testState.activate(); });
  await button('外部新值').click();
  const editor = page.locator('#inspector-note-input');
  await page.waitForFunction(() => document.querySelector('#inspector-note-input')?.value === '外部新值');
  await page.evaluate(() => { testState.delayRead = true; testState.activate(); });
  await page.waitForFunction(() => !!testState.finishRead);
  for (const note of ['第一次修改', '第二次修改', '最新备注']) {
    await editor.fill(note);
    await editor.press('Control+s');
    await button(note).waitFor();
  }
  await page.evaluate(() => testState.finishRead());
  await page.waitForTimeout(80);
  assert.equal(await editor.inputValue(), '最新备注');
  assert.equal((await read())[1], '最新备注');
  await editor.fill('未保存的旧草稿');
  await click('关闭详情栏');
  await click('继续编辑');
  assert.equal(await editor.inputValue(), '未保存的旧草稿');
  await click('关闭详情栏');
  await click('放弃修改');
  await click('展开详情栏');
  assert.equal(await editor.inputValue(), '最新备注');
  await click('为当前目录补充一句用途说明…');
  const header = page.getByLabel('当前文件夹备注');
  await header.fill('整理项目报表');
  assert.equal(await editor.isDisabled(), true);
  await header.press('Control+s');
  await button('整理项目报表').waitFor();
  assert.equal(await editor.isEnabled(), true);
  assert.equal((await read())[1], '最新备注');
  await click('设置');
  await page.locator('#model-prompt').fill('只描述核心用途');
  await click('保存模型设置');
  await wait('已保存配置');
  await click('关闭设置');
  await click('设置');
  await page.waitForFunction(() => document.querySelector('#model-prompt')?.value === '只描述核心用途');
  await click('还原内置提示词');
  await wait('已还原并保存内置提示词');
  assert.equal(await page.locator('#model-prompt').inputValue(), '默认提示词');
  await click('关闭设置');
  await page.evaluate(() => { testState.menu = 'classic'; testState.denyMenu = true; });
  await click('设置');
  await click('资源管理器');
  await click('修复一级菜单');
  await wait('模拟授权取消');
  await page.evaluate(() => { testState.denyMenu = false; testState.delayedMenu = true; });
  await click('修复一级菜单');
  await page.getByText(/Windows 11 一级菜单已注册/).waitFor();
  assert.equal(await page.getByRole('alert').count(), 0);
  await click('关闭设置');
  await page.setViewportSize({ width: 790, height: 530 });
  await page.keyboard.press('Control+i');
  await all.check();
  await page.waitForTimeout(300);
  for (const name of ['批量 AI 生成','批量清空']) {
    const bounds = await button(name).boundingBox();
    assert(bounds && bounds.x + bounds.width <= 790 && bounds.y + bounds.height < 530);
  }
  await page.evaluate(() => { testState.profile.ready = false; });
  await click('批量 AI 生成');
  await click('保存模型设置');
  await button('开始生成').waitFor();
  await click('取消');
  await click('设置');
  await click('外观偏好');
  await page.getByRole('button', {name:/深灰.*夜间/}).click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await click('关闭设置');
  assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).getPropertyValue('--accent').trim()), '#f0f0f0');
  const home = pathToFileURL(path.resolve('bin/index.html')).href;
  await page.goto(home + '?unknown');
  await button('打开并开启').waitFor();
  await click('暂不开启');
  await page.evaluate(() => testState.activate());
  await page.waitForTimeout(100);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await expectColumn(false);
  assert.match(await column.getAttribute('title'), /将打开/);
  const offStyle = await columnStyle();
  await column.click();
  await expectColumn(true);
  await page.mouse.move(1, 1);
  const onStyle = await columnStyle();
  await page.setViewportSize({width:440,height:370});
  await page.goto(home + '?quick');
  await wait('当前文件夹');
  await expectColumn(false);
  assert.equal(await page.locator('.column-parent').innerText(), 'D:\\');
  assert.deepEqual(await columnStyle(), offStyle);
  await column.focus();
  await page.keyboard.press('Space');
  await expectColumn(true);
  assert.deepEqual(await columnStyle(), onStyle);
  await column.locator('.column-track').click();
  await expectColumn(false);
  await page.evaluate(() => { testState.column = null; testState.activate(); });
  await page.locator('.column-status[title*="将打开"]').waitFor();
  await page.mouse.move(1, 1);
  assert.deepEqual(await columnStyle(), offStyle);
  await page.evaluate(() => { testState.columnError = true; });
  await column.click();
  await wait('无法切换备注列');
  await expectColumn(false);
  await page.evaluate(() => { testState.columnError = false; });
  await column.click();
  await expectColumn(true);
  assert.equal(await page.getByRole('alert').count(), 0);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  const quickBox = page.locator('#quick-note-box');
  await quickBox.fill('留在原目录');
  const target = path => page.evaluate(path => window.chrome.webview.dispatchEvent(
    new MessageEvent('message', {data:{event:'quickTarget', path, currentFolder:true}})), path);
  await target('D:\\报表');
  await button('保存并切换').waitFor();
  await target('D:\\图片');
  await page.locator('.quick-switch[open]', {hasText:'D:\\图片'}).waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 1);
  await page.keyboard.press('Escape');
  await page.locator('.quick-switch[open]').waitFor({state:'hidden'});
  assert.equal(await quickBox.inputValue(), '留在原目录');
  await quickBox.fill('');
  await click('模型设置');
  await page.locator('#model-prompt').fill('自定义用途');
  await click('保存模型设置');
  await page.locator('#quick-note-box').waitFor();
  assert.equal(await page.evaluate(() => testState.profile.prompt), '自定义用途');
  await page.evaluate(() => { testState.profile.ready = false; });
  await click('AI 拟稿');
  await page.locator('#model-prompt').waitFor();
  await page.keyboard.press('Escape');
  await click('模型设置');
  await click('保存模型设置');
  await page.locator('#quick-note-box').waitFor();
  assert.equal(await page.evaluate(() => testState.calls.some(q => q.op === 'suggest')), false);
  await page.setViewportSize({width:1260,height:800});
  await page.goto(home + '?large');
  await page.waitForFunction(() => !!testState.finishRead);
  assert.equal(await all.isDisabled(), true);
  await page.keyboard.press('Control+a');
  await wait('正在读取备注，请稍后再全选。');
  await page.evaluate(() => testState.finishRead());
  await all.check();
  await wait('已选 103 项');
  await click('批量 AI 生成');
  await click('下一页');
  await wait('归档27');
  await click('取消');
  assert.deepEqual(errors, []);
  console.log('PASS: column prompt, theme migration, selection, pagination, review, retry, clear, conflict, cancel, stale reads, editor isolation, prompt reset, narrow layout');
} finally {
  await browser.close();
}
