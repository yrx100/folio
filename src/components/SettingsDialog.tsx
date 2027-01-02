// SPDX-License-Identifier: MPL-2.0
import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen, Check, Desktop, FolderSimple, Keyboard, ListBullets, Moon, Palette, Play,
  SlidersHorizontal, Sun, X,
} from '@phosphor-icons/react';
import alpine from '@/assets/alpine-folder.webp';
import folder from '@/assets/folio.webp';
import valley from '@/assets/valley.webp';
import { rpc } from '@/bridge';
import {
  AccentTone,
  DensityMode,
  ExplorerMenu,
  ModelProfiles,
  SettingsPage,
  ThemeMode,
  UiPreferences,
} from '@/types';
import { SPRING_PILL } from '@/lib/utils';
import { ModelSettingsForm } from './ModelSettingsForm';
import { Button } from './ui/button';
import { SpringSwitch } from './ui/switch';

interface SettingsDialogProps {
  page: SettingsPage;
  prefs: UiPreferences;
  onNavigate: (page: SettingsPage) => void;
  onChangeTheme: (theme: ThemeMode, event: React.MouseEvent<HTMLButtonElement>) => void;
  onUpdatePrefs: (patch: Partial<UiPreferences>) => void;
  onSaveModels: (profiles: ModelProfiles) => void;
  onModelDirty: (dirty: boolean) => void;
  onClose: () => void;
  onReplay: () => void;
  onTour: () => void;
}

const sections = [
  { id: 'models', label: '模型设置', Icon: SlidersHorizontal },
  { id: 'explorer', label: '资源管理器', Icon: FolderSimple },
  { id: 'appearance', label: '外观偏好', Icon: Palette },
  { id: 'help', label: '使用帮助', Icon: BookOpen },
] as const;

const themes = [
  { id: 'light', label: '浅色', desc: '明亮日间模式', Icon: Sun },
  { id: 'dark', label: '深灰', desc: '沉静夜间模式', Icon: Moon },
  { id: 'system', label: '跟随系统', desc: '与 Windows 一致', Icon: Desktop },
] as const;

const accents: { id: AccentTone; label: string; swatch: string }[] = [
  { id: 'blue', label: '澄蓝', swatch: '#315be1' },
  { id: 'ink', label: '曜石黑', swatch: '#222832' },
  { id: 'pine', label: '松绿', swatch: '#137266' },
  { id: 'vermilion', label: '朱砂', swatch: '#be402b' },
  { id: 'terracotta', label: '赤陶', swatch: '#a34f31' },
  { id: 'crimson', label: '绯红', swatch: '#be3357' },
];

const densities: { id: DensityMode; label: string; desc: string }[] = [
  { id: 'comfortable', label: '舒适', desc: '每项最多显示两行备注' },
  { id: 'compact', label: '紧凑', desc: '单行备注，同屏查看更多项目' },
];

const shortcuts = [
  ['打开文件夹', 'Ctrl O'], ['搜索名称或备注', 'Ctrl F'],
  ['切换项目', '↑ ↓'], ['进入目录或编辑文件备注', 'Enter'],
  ['保存备注', 'Ctrl S'], ['全选可编辑项', 'Ctrl A'],
  ['展开或收起侧栏', 'Ctrl \\'], ['展开或收起详情栏', 'Ctrl I'],
  ['返回上一级', 'Alt ↑'], ['刷新目录', 'F5'],
  ['设置', 'Ctrl ,'], ['快速上手', 'F1'],
];

export function SettingsDialog({
  page,
  prefs,
  onNavigate,
  onChangeTheme,
  onUpdatePrefs,
  onSaveModels,
  onModelDirty,
  onReplay,
  onTour,
  onClose,
}: SettingsDialogProps) {
  const [menu, setMenu] = useState<ExplorerMenu | null>(null);
  const [menuError, setMenuError] = useState('');

  useEffect(() => {
    let live = true;
    rpc<ExplorerMenu>('menu')
      .then((status) => {
        if (live) setMenu(status);
      })
      .catch((err) => {
        if (live) setMenuError(err.message);
      });
    return () => {
      live = false;
    };
  }, []);

  async function toggleExplorerMenu(repair = false) {
    const previous = menu;
    setMenu(null);
    setMenuError('');
    try {
      const next = await rpc<ExplorerMenu>('setMenu', { value: repair ? 'repair' : previous === 'off' ? 'on' : 'off' });
      setMenu(next);
    } catch (err: any) {
      const actual = await rpc<ExplorerMenu>('menu').catch(() => null);
      setMenu(actual ?? previous);
      const wanted = repair || previous === 'off' ? 'modern' : 'off';
      if (actual !== wanted) setMenuError(err.message || String(err));
    }
  }

  return (
    <div className="settings-body">
      <header className="settings-header">
        <h1 id="settings-heading">设置</h1>
        <nav aria-label="设置分类">
          {sections.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => onNavigate(id)}>
              <Icon size={17} weight={page === id ? 'duotone' : 'regular'} />
              {label}
              {page === id && <motion.i aria-hidden="true" layoutId="settings-tab" transition={SPRING_PILL} />}
            </button>
          ))}
        </nav>
        <Button variant="icon" size="sm" title="关闭设置 (Esc)" aria-label="关闭设置" onClick={onClose}>
          <X size={17} />
        </Button>
      </header>

      <section hidden={page !== 'models'} className="models-page">
        <ModelSettingsForm onSave={onSaveModels} onDirtyChange={onModelDirty} />
      </section>

      {page === 'explorer' && (
        <section className="preferences-page">
          <div className="settings-cover">
            <div>
              <h2>在资源管理器里写备注</h2>
              <p>右键选中的项目可「修改备注」。右键空白处可「修改当前文件夹备注」。</p>
            </div>
            <img src={folder} alt="" draggable={false} />
          </div>
          <div className="explorer-option">
            <div>
              <h3>右键快捷修改备注</h3>
              <p>{menu === null ? menuError ? '无法获取右键菜单状态。' : '正在检查右键命令…' : menu === 'classic'
                ? '经典菜单已开启。Windows 11 若缺少一级菜单，可尝试修复。本地未签名版可能需要管理员授权。'
                : menu === 'modern' ? 'Windows 11 一级菜单已注册。' : '开启后，右键菜单会显示 Folio 的快捷操作。'}</p>
            </div>
            <SpringSwitch ariaLabel="右键菜单显示修改备注" disabled={menu === null}
              checked={menu === 'classic' || menu === 'modern'} onChange={() => toggleExplorerMenu()} />
          </div>
          {menu && menu !== 'off' && (
            <Button size="sm" onClick={() => toggleExplorerMenu(true)}>修复一级菜单</Button>
          )}
          {menuError && <div role="alert" className="form-error">{menuError}</div>}
          <div className="storage-details">
            <h3>在哪里查看备注？</h3>
            <dl>
              <div>
                <dt>文件夹</dt>
                <dd>点击文件夹名称右侧的「资源管理器备注列」开关。主窗口控制当前目录，快捷备注控制输入框下方标明的上级目录。关闭列不会删除备注。</dd>
              </div>
              <div>
                <dt>普通文件</dt>
                <dd>在 Folio 中查阅。备注保存在这台电脑的应用数据目录中，原文件内容保持不变。</dd>
              </div>
            </dl>
          </div>
        </section>
      )}

      {page === 'appearance' && (
        <section className="preferences-page appearance-page">
          <h2>界面主题</h2>
          <div className="theme-choices">
            {themes.map(({ id, label, desc, Icon }) => (
              <button key={id} type="button" aria-pressed={prefs.theme === id} aria-label={label + '，' + desc}
                className={'theme-choice ' + id} onClick={event => onChangeTheme(id, event)}>
                <div className="theme-scene">
                  <Icon size={24} weight="fill" />
                  <img src={valley} alt="" draggable={false} />
                </div>
                <div className="choice-caption">
                  <span>{label}</span>
                  {prefs.theme === id && <Check size={17} weight="bold" />}
                </div>
              </button>
            ))}
          </div>
          <h2>强调色</h2>
          <div className="swatches">
            {accents.map(({ id, label, swatch }) => (
              <button key={id} type="button" aria-pressed={prefs.accent === id} onClick={() => onUpdatePrefs({ accent: id })}>
                <i style={{ backgroundColor: swatch }}>{prefs.accent === id && <Check weight="bold" size={14} />}</i>
                {label}
              </button>
            ))}
          </div>
          <h2>列表密度</h2>
          <div className="density-choices">
            {densities.map(({ id, label, desc }) => (
              <button key={id} type="button" aria-pressed={prefs.density === id} onClick={() => onUpdatePrefs({ density: id })}>
                <ListBullets size={22} />
                <div><strong>{label}</strong><small>{desc}</small></div>
                {prefs.density === id && <Check size={17} weight="bold" />}
              </button>
            ))}
          </div>
          <p>改动即时生效，自动保存在本机。</p>
        </section>
      )}

      {page === 'help' && (
        <section className="preferences-page help-page">
          <div className="settings-cover">
            <div>
              <h2>认识 Folio</h2>
              <p>双击文件夹进入目录，点击备注直接编辑。勾选多项后，可以批量拟稿或清空备注。</p>
              <div>
                <Button size="sm" variant="primary" onClick={onTour}><BookOpen size={16} />快速上手</Button>
                <Button size="sm" onClick={onReplay}><Play size={14} weight="fill" />重播欢迎动画</Button>
              </div>
            </div>
            <img src={alpine} alt="" draggable={false} />
          </div>
          <h2 className="shortcut-heading"><Keyboard size={19} />键盘快捷键</h2>
          <dl className="keyboard-list">
            {shortcuts.map(([name, keys]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{keys.split(' ').map(key => <kbd key={key}>{key}</kbd>)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}
