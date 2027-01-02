// SPDX-License-Identifier: MPL-2.0
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowUpRight,
  ArrowsOutSimple,
  CaretDown,
  GithubLogo,
  List,
  MoonStars,
  PlayCircle,
  Sun,
  WindowsLogo,
  X,
  Sidebar,
  SquaresFour,
  Sparkle,
  MouseRightClick,
} from '@phosphor-icons/react';
import { PaperFlight } from '../src/components/PaperFlight';
import { animateThemeChange } from '../src/utils/theme-transition';
import { DemoPlayer } from './DemoPlayer';
import { Sandbox } from './Sandbox';

const repo = 'https://github.com/yrx100/folio';
const version = '1.2.3';
const release = repo + '/releases/tag/v' + version;
const installer = repo + '/releases/download/v' + version + '/Folio-Setup-' + version + '-x64.exe';
const links = [
  ['home', '首页'],
  ['try', '功能体验'],
  ['gallery', '界面预览'],
  ['faq', '常见问题'],
];

function Brand() {
  return (
    <a href="#home" className="brand">
      <img src="folio-mark.svg" alt="" width="42" height="42" />
      Folio
    </a>
  );
}

function Download() {
  return (
    <a href={installer} className="cta primary">
      <WindowsLogo weight="fill" size={24} />
      下载 Windows 版
    </a>
  );
}

function Header() {
  const [active, setActive] = useState('home');
  const [menu, setMenu] = useState(false);
  const [raised, setRaised] = useState(false);
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('folio-dark') === 'true';
    } catch {
      return false;
    }
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('folio-dark', String(dark));
    } catch {
      /* Private browsing */
    }
  }, [dark]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id);
      },
      { rootMargin: '-18% 0px -56% 0px' },
    );
    links.forEach(([id]) => observer.observe(document.getElementById(id)!));
    const top = new IntersectionObserver(([entry]) => setRaised(!entry.isIntersecting));
    top.observe(document.querySelector('.top-edge')!);
    return () => {
      observer.disconnect();
      top.disconnect();
    };
  }, []);
  return (
    <>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <header
        className={raised || menu ? 'solid' : ''}
        onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}
      >
        <div
          className="bar wrap"
          onClick={(e) => {
            if ((e.target as Element).closest('a')) setMenu(false);
          }}
        >
          <Brand />
          <nav id="navigation" className={menu ? 'open' : ''} aria-label="主导航">
            {links.map(([id, label]) => (
              <a key={id} href={'#' + id} aria-current={active === id ? 'location' : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="utilities">
            <a
              href={repo}
              className="github"
              target="_blank"
              rel="noreferrer"
              aria-label="在 GitHub 查看 Folio"
            >
              <GithubLogo size={23} weight="fill" />
              <span>GitHub</span>
              <ArrowUpRight size={15} weight="bold" />
            </a>
            <button
              className="icon"
              onClick={(event) => animateThemeChange(!dark, event, () => setDark(!dark))}
              aria-label={dark ? '切换到浅色模式' : '切换到深色模式'}
            >
              {dark ? <Sun size={23} /> : <MoonStars size={22} />}
            </button>
            <button
              className="icon menu"
              aria-label={menu ? '关闭导航' : '打开导航'}
              aria-controls="navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <List />}
            </button>
          </div>
        </div>
      </header>
    </>
  );
}

function Overlay({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={close}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div className="viewer">
        <button className="icon close" onClick={close} aria-label="关闭">
          <X size={22} />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function Hero() {
  const [playing, setPlaying] = useState(false);
  const [flight, setFlight] = useState(0);
  return (
    <section id="home" className="hero">
      <div className="top-edge" />
      <img src="valley.webp" alt="" className="valley" draggable={false} />
      <div className="stage wrap">
        <div className="pitch">
          <h1>
            给文件和文件夹
            <br />
            <strong>留一句备注。</strong>
          </h1>
          <p>
            用 Folio 记下文件的用途、进度和灵感。
            <br />
            忘了文件名，也能搜备注找到它。
          </p>
          <div className="actions">
            <Download />
            <button className="cta secondary" onClick={() => setPlaying(true)}>
              <PlayCircle size={24} />
              观看演示
            </button>
          </div>
          <div className="compat">
            Windows 10 / 11 · x64 <span /> 免费开源
          </div>
        </div>
        <button
          type="button"
          className="art"
          onClick={() => setFlight((n) => n + 1)}
          aria-label="重播纸飞机动画"
        >
          <PaperFlight key={flight} />
          <span className="shade" />
          <img src="alpine-folder.webp" alt="蓝色纸艺文件夹里藏着雪山、松林与小屋" draggable={false} />
        </button>
      </div>
      {playing && (
        <Overlay label="Folio 演示" close={() => setPlaying(false)}>
          <DemoPlayer />
        </Overlay>
      )}
    </section>
  );
}

const views = [
  {
    title: '列表视图',
    icon: Sidebar,
    image: 'workspace',
    text: '左侧切换目录，右侧编辑备注。收起详情栏，直接在列表里写。',
  },
  {
    title: '卡片视图',
    icon: SquaresFour,
    image: 'cards',
    text: '按文件夹和文件类型分组，长一点的备注也能展开看。',
  },
  {
    title: '快捷备注',
    icon: MouseRightClick,
    image: 'quick',
    text: '在资源管理器里右键选中一项，点击「Folio · 修改备注」，按 Ctrl + Enter 保存。',
  },
  {
    title: 'AI 拟稿',
    icon: Sparkle,
    image: 'draft',
    text: '接入自己的模型，先看候选备注。改到满意，再确认写入。',
  },
];

function Gallery() {
  const [view, setView] = useState(0);
  const [zoom, setZoom] = useState(false);
  const current = views[view];
  const screenshot = <img alt={'Folio ' + current.title} src={current.image + '.png'} loading="lazy" />;
  return (
    <section id="gallery" className="section gallery">
      <div className="wrap">
        <h2>在熟悉的地方写备注</h2>
        <div className="choices" role="group" aria-label="界面预览">
          {views.map(({ title, icon: Icon }, i) => (
            <button key={title} aria-pressed={i === view} onClick={() => setView(i)}>
              <Icon size={21} />
              {title}
            </button>
          ))}
        </div>
        <p aria-live="polite">{current.text}</p>
        <button
          className={'screen ' + current.image}
          onClick={() => setZoom(true)}
          aria-label={'放大' + current.title}
        >
          <span key={view}>{screenshot}</span>
          <ArrowsOutSimple size={20} />
        </button>
      </div>
      {zoom && (
        <Overlay label={current.title} close={() => setZoom(false)}>
          {screenshot}
        </Overlay>
      )}
    </section>
  );
}

const questions = [
  [
    '支持哪些 Windows 版本？',
    <>
      支持 Windows 10 1809 及更新版本和 Windows 11 的 x64 系统。运行需要 .NET Framework 4.6.2 或以上版本，以及
      Microsoft Edge WebView2 Runtime。下载前可在<a href={release}>发布页</a>查看安装说明和 SHA-256 校验值。
    </>,
  ],
  [
    '备注保存在哪里？',
    <>
      文件夹备注写入该目录的
      desktop.ini，在上级目录的资源管理器「备注」列可以查看。普通文件的备注只保存在本机的{' '}
      <code>%LOCALAPPDATA%\ProjectNotesLite\file-notes.json</code>，不会改动原文件内容。
    </>,
  ],
  [
    '怎么在右键菜单里找到 Folio？',
    <>
      安装时勾选「在资源管理器中添加 Folio 右键操作」。当前安装包和扩展未签名，Windows 11
      注册一级菜单时会请求管理员授权。未授权时，可从「显示更多选项」进入经典菜单。Windows 10
      直接使用经典菜单。
    </>,
  ],
  [
    '不用 AI 也能写备注吗？',
    <>
      可以。手写和搜索都在本机完成。只有使用 AI
      拟稿时，才会向你配置的模型服务发送文件名、目录结构、已有备注以及部分可读文件的摘录。模型服务可能收费。
    </>,
  ],
  [
    'Folio 免费吗？可以修改源码吗？',
    <>
      Folio 可免费下载使用。项目代码采用 <a href={repo + '/blob/main/LICENSE'}>MPL-2.0</a>
      ，支持修改和商用。名称、Logo 和插画遵循<a href={repo + '/blob/main/BRANDING.md'}>单独的授权说明</a>。
    </>,
  ],
] as const;

function FAQ() {
  return (
    <section id="faq" className="section wrap faq">
      <div>
        <h2>常见问题</h2>
        <a className="more" href={repo + '/issues'}>
          去 GitHub 提问 <ArrowUpRight size={17} />
        </a>
      </div>
      <div>
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <CaretDown size={19} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Sandbox />
        <Gallery />
        <FAQ />
      </main>
      <footer>
        <div className="wrap ending">
          <Brand />
          <a href={release}>
            v{version} 版本说明 <ArrowUpRight size={15} />
          </a>
          <a href={repo}>GitHub</a>
          <a href={repo + '/blob/main/BRANDING.md'}>品牌授权</a>
          <Download />
        </div>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
