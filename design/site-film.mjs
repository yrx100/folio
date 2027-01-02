// SPDX-License-Identifier: MPL-2.0
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Cursor } from '@phosphor-icons/react';

export async function siteFilm({ page, go, until, action, assets, frames, hold }) {
  // Start as a returning user. The real desktop bundle runs against tests/window.mjs.
  await page.addInitScript(() => {
    localStorage.setItem('folio.welcome.v1', '1');
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      // Attach before the first compositor frame. The recorder can then step
      // the native snapshot animation even when a screenshot takes >320 ms.
      window.revealReady = transition.ready.then(() => {
        const animation = document.getAnimations().find((a) => a.animationName === 'folio-theme-reveal');
        if (!animation) throw new Error('Missing circular theme animation');
        animation.pause();
        animation.effect.updateTiming({ duration: 720 });
        animation.currentTime = 0;
      });
      return transition;
    };
  });
  await go();
  await until('.empty-screen');
  await assets();
  await page.evaluate(
    (markup) => {
      const pointer = document.createElement('div');
      pointer.id = 'film-cursor';
      pointer.innerHTML = markup;
      pointer.style.cssText =
        'position:fixed;left:-6px;top:-6px;pointer-events:none;z-index:99999;transform-origin:6px 6px;filter:drop-shadow(0 2px 2px #00143c55);transform:translate(992px,330px)';
      const cursor = pointer.querySelector('svg');
      cursor.style.cssText = 'stroke:white;stroke-width:18;paint-order:stroke;stroke-linejoin:round';
      document.body.append(pointer);
    },
    renderToStaticMarkup(createElement(Cursor, { weight: 'fill', size: 28, color: '#162447' })),
  );

  let x = 992,
    y = 330;
  async function click(selector, seconds = 0.56) {
    await until(selector);
    const [toX, toY] = await page.evaluate((sel) => {
      const node = document.querySelector(sel);
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height || node.disabled) throw new Error('Unavailable: ' + sel);
      // Keep the cursor below the line that is about to be typed.
      if (node instanceof HTMLTextAreaElement) return [box.x + box.width * 0.66, box.y + box.height * 0.62];
      return [box.x + Math.min(72, box.width / 2), box.y + Math.min(21, box.height / 2)];
    }, selector);
    await frames(seconds, (t) => {
      const p = t * t * (3 - 2 * t);
      return page.evaluate(
        ([left, top, s]) => {
          document.querySelector('#film-cursor').style.transform =
            'translate(' + left + 'px,' + top + 'px) scale(' + s + ')';
        },
        [
          x + (toX - x) * p,
          y + (toY - y) * p - 24 * Math.sin(Math.PI * p),
          t > 0.76 ? 1 - 0.27 * Math.sin(((t - 0.76) * Math.PI) / 0.24) : 1,
        ],
      );
    });
    x = toX;
    y = toY;
    await action(selector);
  }
  async function theme() {
    await click('[data-tour="theme"]');
    await page.evaluate(() => window.revealReady);
    await frames(0.86);
    await until('html:not([data-theme-transition])');
  }
  await frames(0.9);
  await theme();
  console.log('Day to night');
  await frames(1.32);
  await click('[data-tour="open"]', 0.72);
  await until('.file-list .entry-note:enabled');
  await assets();
  await frames(0.52);
  await hold(0.55);
  await click('.entry-name[title^="山间小屋.jpg"]');
  await until('#inspector-note-input:enabled');
  await frames(0.4);
  await hold(0.52);
  await click('#inspector-note-input');
  const editor = page.locator('#inspector-note-input');
  await editor.selectText({ force: true });
  for (const word of ['日出', '时的', '小屋，', '用作', '画册', '封面']) {
    await page.keyboard.insertText(word);
    await frames(0.14);
  }
  await hold(0.4);
  await click('button[title="保存备注 (Ctrl+S)"]');
  await until('.file-row[data-selected=true] .entry-note');
  await frames(0.4);
  await hold(0.6);
  console.log('Saved note');
  await click('.workspace-search input');
  await page.locator('.workspace-search input').focus();
  for (const word of ['日', '出']) {
    await page.keyboard.insertText(word);
    await frames(0.24);
  }
  await until('.file-row:only-child');
  await hold(1.15);
  await click('[aria-label="清除搜索"]', 0.36);
  await frames(0.3);
  await theme();
  console.log('Night to day');
  await hold(1.25);
}
