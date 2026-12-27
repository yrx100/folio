import { driver, DriveStep } from 'driver.js';
import type { PopoverDOM } from 'driver.js';
import 'driver.js/dist/driver.css';
import { rpc } from '@/bridge';
import type { ExplorerMenu } from '@/types';

const FIRST_RUN_KEY = 'folio.first-run.v1';

export function hasSeenGuide(): boolean {
  try {
    return localStorage.getItem(FIRST_RUN_KEY) === '1';
  } catch {
    return false;
  }
}

function renderExplorerMenuSetup({ description, nextButton }: PopoverDOM) {
  const controls = document.createElement('div');
  controls.className = 'folio-guide-menu-setup';

  const enableButton = document.createElement('button');
  enableButton.type = 'button';
  enableButton.textContent = '开启右键菜单';
  enableButton.disabled = true;

  const feedback = document.createElement('div');
  feedback.setAttribute('role', 'status');
  feedback.textContent = '正在检查右键菜单…';
  controls.append(enableButton, feedback);
  description.append(controls);

  function showStatus(menu: ExplorerMenu) {
    if (!controls.isConnected) return;
    const enabled = menu !== 'off';
    if (enabled && document.activeElement === enableButton) nextButton.focus();
    enableButton.hidden = enabled;
    enableButton.disabled = enabled;
    feedback.textContent = menu === 'modern' ? '一级菜单已注册。' :
      menu === 'classic' ? '经典菜单已开启。Windows 11 可在设置中修复一级菜单。' : '';
  }

  function showError(error: unknown) {
    if (!controls.isConnected) return;
    enableButton.disabled = false;
    feedback.textContent = error instanceof Error ? error.message : String(error);
  }

  enableButton.addEventListener('click', () => {
    enableButton.disabled = true;
    feedback.textContent = '正在开启右键菜单…';
    rpc<ExplorerMenu>('setMenu', { value: 'on' }).then(showStatus, showError);
  });

  rpc<ExplorerMenu>('menu').then(showStatus, showError);
}

export function showGuide(hasFolder: boolean, onOpen: () => void) {
  const steps: DriveStep[] = [
    {
      element: hasFolder ? '[data-tour="switch"]' : '[data-tour="open"]',
      popover: {
        title: '打开本地工作区',
        description: '选择任意本地目录，左侧目录树会完整呈现层级结构并支持快速切换。',
      },
    },
    {
      element: hasFolder ? '[data-tour="folder-note"]' : '[data-tour="example"]',
      popover: {
        title: '为目录和文件写备注',
        description: '顶部可编辑当前目录的备注。选中项目后在详情栏编写，勾选多项可批量生成或清空备注。',
      },
    },
    {
      element: '[data-tour="settings"]',
      popover: {
        title: '模型与外观设置',
        description: '在模型设置里配置 DeepSeek 或兼容接口、编辑或还原提示词。外观偏好可调整强调色和列表密度。',
      },
    },
    {
      element: '[data-tour="theme"]',
      popover: {
        title: '切换浅色与夜间模式',
        description: '侧栏底部的月亮或太阳按钮可快速切换主题。切到浅色时，浅色从点击处展开，切到深色时则收回。也可以在「设置 → 外观偏好」中选择跟随 Windows。',
      },
    },
    {
      popover: {
        title: '开启资源管理器右键菜单',
        description: '可以在这里开启，也可以在「设置 → 资源管理器」中切换「右键快捷修改备注」。',
        onPopoverRender: renderExplorerMenuSetup,
      },
    },
    {
      popover: {
        title: '用右键菜单修改备注',
        description: '右键文件、文件夹或目录空白处，选择「Folio · 修改备注」。Windows 11 一级菜单缺失时，可在「设置 → 资源管理器」点击「修复一级菜单」。',
      },
    },
  ];

  const isDark = document.documentElement.dataset.theme === 'dark';
  const guide = driver({
    steps,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    overlayColor: isDark ? '#0A0A0A' : '#171717',
    overlayOpacity: isDark ? 0.62 : 0.38,
    stagePadding: 6,
    stageRadius: 10,
    disableActiveInteraction: true,
    allowClose: true,
    showProgress: true,
    progressText: '{{current}} / {{total}}',
    nextBtnText: '下一步',
    prevBtnText: '上一步',
    doneBtnText: hasFolder ? '完成' : '选择文件夹',
    closeBtnLabel: '关闭引导',
    popoverClass: 'folio-guide',
    onDoneClick: () => {
      guide.destroy();
      if (!hasFolder) onOpen();
    },
    onDestroyed: () => {
      try {
        localStorage.setItem(FIRST_RUN_KEY, '1');
      } catch {}
    },
  });

  guide.drive();
  return guide;
}
