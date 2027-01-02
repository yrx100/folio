// SPDX-License-Identifier: MPL-2.0
import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

// Windows can change this setting while the application is already open.
const preference = window.matchMedia('(prefers-reduced-motion: reduce)');

function subscribe(onChange: () => void) {
  preference.addEventListener('change', onChange);
  return () => preference.removeEventListener('change', onChange);
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => preference.matches);
}

export function transitionStartScreen(update: () => void) {
  const root = document.documentElement;
  if (preference.matches || !document.startViewTransition || root.dataset.themeTransition) {
    update();
    return;
  }
  if (root.hasAttribute('data-start-transition')) return;
  root.setAttribute('data-start-transition', '');
  const transition = document.startViewTransition(() => flushSync(update));
  const finish = () => root.removeAttribute('data-start-transition');
  void transition.ready.catch(() => {});
  void transition.finished.then(finish, finish);
}
