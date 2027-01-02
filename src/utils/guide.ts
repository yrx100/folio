// SPDX-License-Identifier: MPL-2.0
import { driver, DriveStep } from 'driver.js';
import type { PopoverDOM } from 'driver.js';
import 'driver.js/dist/driver.css';
import { rpc } from '@/bridge';
import type { ExplorerMenu } from '@/types';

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

export function showGuide(hasFolder: boolean, onOpen: () => void, example = false) {
  const steps: DriveStep[] = hasFolder ? [
    {
      element: '[data-tour="switch"]',
      popover: {
        title: '切换工作目录',
        description: '这里可以打开另一个文件夹，也可以按 Ctrl + O 选择目录。',
      },
    },
    {
      element: '[data-tour="folder-note"]',
      popover: {
        title: '写下当前目录的用途',
        description: '单击这行文字就能编辑当前目录的备注。选中文件或子文件夹后，可以在详情栏写备注。',
      },
    },
    ...example ? [] : [{
      element: '.folder-tools .column-status',
      popover: {
        title: '在资源管理器显示备注列',
        description: '这里可以开关当前目录的备注列。开启后，在详细信息视图中就能看到子文件夹的备注。关闭列不会删除备注。',
      },
    }],
    {
      element: '[data-tour="search"]',
      popover: {
        title: '记得一句话，就能找到文件',
        description: '按 Ctrl + F 搜索当前目录下的名称和备注。按 Esc 清除搜索。',
      },
    },
    {
      element: '[data-tour="filters"]',
      popover: {
        title: '找出还没写备注的项目',
        description: '切到「待补充」就能集中处理空白备注。勾选多个项目后，可以批量拟稿或清空。' +
          (example ? '示例模式只演示操作，不会请求模型。' : '拟稿需确认后才会写入。'),
      },
    },
  ] : [
    {
      element: '[data-tour="open"]',
      popover: {
        title: '打开本地文件夹',
        description: '选一个常用的文件夹，试着为里面的文件或子目录写一句备注。用 Ctrl + O 也能打开。',
      },
    },
    {
      element: '[data-tour="example"]',
      popover: {
        title: '先用示例练习',
        description: '不想动自己的文件？在「山野手记」里试试搜索、编辑和批量拟稿。退出后，示例会恢复原样。',
      },
    },
  ];

  steps.push({
    element: '[data-tour="settings"]',
    popover: {
      title: '按习惯调整工作区',
      description: '在设置中切换主题和列表密度、配置 AI 服务或查看键盘快捷键。旁边的明暗按钮可以随时切换日夜模式。',
    },
  });
  if (!example) steps.push({
    popover: {
      title: '右键直接写备注',
      description: '右键文件或文件夹，选择「Folio · 修改备注」。右键空白处，选择「Folio · 修改当前文件夹备注」。也可以稍后在设置中开启。',
      onPopoverRender: renderExplorerMenuSetup,
    },
  });

  const isDark = document.documentElement.dataset.theme === 'dark';
  const guide = driver({
    steps,
    animate: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    overlayColor: isDark ? '#070b15' : '#12213e',
    overlayOpacity: isDark ? 0.62 : 0.38,
    stagePadding: 6,
    stageRadius: 12,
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
  });

  guide.drive();
  return guide;
}
