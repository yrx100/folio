// SPDX-License-Identifier: MPL-2.0
import { flushSync } from 'react-dom';
import type { MouseEvent } from 'react';

let activeTransition: ViewTransition | undefined;

export function animateThemeChange(
  isDark: boolean,
  event: MouseEvent<HTMLButtonElement>,
  updateTheme: () => void,
): void {
  const root = document.documentElement;
  if (activeTransition) {
    activeTransition.skipTransition();
    clearTransition();
  }

  if (
    root.dataset.theme === (isDark ? 'dark' : 'light') ||
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    updateTheme();
    return;
  }

  let { clientX: x, clientY: y } = event;
  if (event.detail === 0) {
    const button = event.currentTarget.getBoundingClientRect();
    x = button.left + button.width / 2;
    y = button.top + button.height / 2;
  }
  const radius = Math.ceil(Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  ));
  root.dataset.themeTransition = isDark ? 'shrink' : 'expand';
  root.style.setProperty('--theme-reveal-origin', `${x}px ${y}px`);
  root.style.setProperty('--theme-reveal-radius', `${radius}px`);

  const transition = document.startViewTransition(() => {
    // Skipped transitions can still run their update callbacks.
    if (activeTransition === transition) flushSync(updateTheme);
  });
  activeTransition = transition;

  void transition.ready.catch(() => {});
  const finish = () => {
    if (activeTransition === transition) clearTransition();
  };
  void transition.finished.then(finish, finish);
}

function clearTransition(): void {
  activeTransition = undefined;
  const root = document.documentElement;
  delete root.dataset.themeTransition;
  root.style.removeProperty('--theme-reveal-origin');
  root.style.removeProperty('--theme-reveal-radius');
}
