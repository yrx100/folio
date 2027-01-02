// SPDX-License-Identifier: MPL-2.0
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const appUrl = pathToFileURL(path.resolve('bin/index.html')).href;

// All scenarios run the actual bundled page with a deterministic, isolated
// desktop bridge. No local directory or real model service is needed.
function desktopFixture() {
  const mode = location.search.slice(1);
  const root = 'D:\\摄影\\山野手记';
  const names = ['沿途风景', '旅行日记', '出版素材', '徒步路线.pdf', '山间小屋.jpg', '行李清单.xlsx', '给未来的信.md', '湖畔原片.zip'];
  const notes = ['精选照片，按拍摄地点归档', '每天晚上写的手记，待排版', '', '离线地图，标好了三个观景点',
    '画册封面候选，拍于日落前', '', '明年秋天再读一次', ''];
  const items = names.map((name, i) => ({
    name, path: root + '\\' + name, dir: i < 3, link: false, size: i > 2 ? 1245789 * i : -1,
    modified: new Date(2026, 9, 21 - i, 16, 32 + i).getTime(),
  }));
  const map = Object.fromEntries(items.map((item, i) => [item.path, notes[i]]));
  map[root] = '秋天的山间旅行，整理照片和路上的故事。';
  const prompt = '为所选文件或目录写一句简短的中文备注，概括主要用途。';
  const settings = {
    active: 'deepseek', ready: true, prompt, defaultPrompt: prompt,
    profiles: {
      deepseek: { url: 'https://api.deepseek.com/chat/completions', model: 'deepseek-flash', hasKey: true },
      custom: { url: '', model: '', hasKey: false },
    },
  };
  const events = new EventTarget();
  const state = window.fixture = { calls: [], column: mode !== 'column', menu: 'modern', notes: map, items };
  const quick = mode === 'quick' || mode === 'quickDir' || mode === 'quickRetry';
  const target = quick ? (mode === 'quickDir' ? root : items[3].path) :
    ['workspace', 'column', 'empty', 'delayed', 'error'].includes(mode) ? root : '';
  const bridge = Object.assign(events, {
    postMessage(q) {
      state.calls.push(q);
      const reply = (value, error) => events.dispatchEvent(new MessageEvent('message', {
        data: { id: q.id, ok: !error, value, error },
      }));
      switch (q.op) {
        case 'init':
          if (mode === 'unavailable' && !sessionStorage.retry) {
            sessionStorage.retry = '1';
            return reply(null, '桌面服务暂时不可用');
          }
          return reply({ root: target, quick, dir: !quick || mode === 'quickDir', parent: 'D:\\摄影', settings });
        case 'getSettings':
          if (state.settingsOffline) {
            state.settingsOffline = false;
            return reply(null, '服务配置暂时无法读取');
          }
          return reply(settings);
        case 'menu': return reply(state.menu);
        case 'list':
          if (mode === 'delayed') { state.finish = () => reply(items); return; }
          if (mode === 'error' && !state.retried) {
            state.retried = true;
            return reply(null, '暂时没有权限读取此目录');
          }
          return reply(q.path === root && mode !== 'empty' ? items : []);
        case 'notes':
          if (mode === 'quickRetry' && !state.retried) {
            state.retried = true;
            return reply(null, '无法读取此项备注');
          }
          return reply(Object.fromEntries(q.paths.map(p => [p, map[p] ?? ''])));
        case 'save': map[q.path] = q.value; return reply(q.value);
        case 'pick':
          if (mode === 'delayedPick') { state.finishPick = () => reply(root); return; }
          return reply(root);
        case 'openRoot': return state.offline ? reply(null, '此驱动器未连接') : reply(root);
        case 'suggest': return reply('记录登山路线和沿途观景点');
        case 'commentColumn':
          if (q.value === 'Enable') state.column = true;
          if (q.value === 'Disable') state.column = false;
          return reply(state.column);
        default: return reply(null);
      }
    },
  });
  window.chrome ??= {};
  Object.defineProperty(window.chrome, 'webview', { value: bridge });
}

export async function openWindow(browser, options = {}) {
  const page = await browser.newPage({
    viewport: { width: 1260, height: 800 }, locale: 'zh-CN',
    reducedMotion: 'reduce', colorScheme: 'light', ...options,
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text().slice(0, 240)); });
  page.on('request', request => {
    if (/^https?:/.test(request.url())) errors.push('unexpected request: ' + request.url());
  });
  await page.addInitScript(desktopFixture);
  const role = (type, name) => page.getByRole(type, { name, exact: true });
  const button = name => role('button', name);
  const click = name => button(name).click();
  const tab = name => role('tab', name).click();
  const go = (mode = '') => page.goto(appUrl + (mode ? '?' + mode : ''));
  const size = (width, height) => page.setViewportSize({ width, height });
  const press = key => page.keyboard.press(key);
  const close = async () => {
    await page.close();
    assert.deepEqual(errors, []);
  };
  return { page, role, button, click, tab, size, go, press, close };
}
