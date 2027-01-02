// SPDX-License-Identifier: MPL-2.0
import { useState } from 'react';
import {
  ArrowClockwise, ArrowRight, ClockCounterClockwise, FolderOpen, GearSix, Moon,
  Play, PlayCircle, Question, Sun, X,
} from '@phosphor-icons/react';
import { useReducedMotion } from '@/utils/motion';
import { leafName } from '@/utils/paths';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { TitleBar, Wordmark } from './TitleBar';
import { PaperFlight } from './PaperFlight';
import alpineFolder from '@/assets/alpine-folder.webp';
import folder from '@/assets/folio.webp';
import valley from '@/assets/valley.webp';

function NightSky() {
  return (
    <svg className="night-sky" width="100%" height="100%" viewBox="0 0 1400 800" preserveAspectRatio="xMidYMid slice">
      <g fill="#b5cdfc" opacity=".54">
        {[[72, 235], [111, 179], [175, 130], [217, 192], [298, 156], [325, 240], [401, 182],
          [417, 110], [551, 178], [614, 138], [709, 78], [807, 126], [861, 85], [954, 151],
          [1037, 107], [1130, 147], [1281, 187], [1190, 266], [1081, 242], [1356, 219], [1308, 294],
          [1262, 351], [1042, 362], [1290, 457], [1201, 480], [104, 512], [280, 578], [75, 408],
          [467, 589], [538, 639], [726, 682], [843, 591], [911, 640], [995, 600]].map(([x, y], i) =>
          <circle cx={x} cy={y} r={i % 3 === 0 ? 1.65 : 1} key={x} />)}
      </g>
      <g fill="#ffedbe">
        {[[236, 146], [469, 214], [919, 102], [1258, 279], [1153, 390], [365, 605]].map(([x, y]) =>
          <path key={x} transform={'translate(' + x + ' ' + y + ')'} d="M0-6Q.7-.6 4.5 0Q.7.6 0 6Q-.7.6-4.5 0Q-.7-.6 0-6" />)}
      </g>
      <path className="crescent" fill="#ffedbe" d="M1137 180a25 25 0 1 0 28 31 27 27 0 0 1-28-31" />
    </svg>
  );
}

interface WelcomeProps {
  intro: boolean;
  isDark: boolean;
  recentRoots: string[];
  onOpen: () => void;
  onBegin: () => void;
  onExample: () => void;
  onReplay: () => void;
  onOpenRecent: (path: string) => void;
  onForget: (path: string) => void;
  onTour: () => void;
  onSettings: () => void;
  onToggleTheme: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function Welcome({
  intro, isDark, recentRoots, onOpen, onBegin, onExample, onReplay, onOpenRecent,
  onForget, onTour, onSettings, onToggleTheme,
}: WelcomeProps) {
  const [take, setTake] = useState(0);
  const reduced = useReducedMotion();
  const recent = recentRoots.length > 0;
  const themeLabel = isDark ? '切换为浅色' : '切换为深色';
  const actions = (
    <div className="start-actions">
      {intro ? (
        <Button variant="primary" size="lg" onClick={onBegin}>
          开始使用 <ArrowRight size={18} weight="bold" />
        </Button>
      ) : (
        <Button variant="primary" size="lg" data-tour="open" title="打开文件夹 (Ctrl+O)" onClick={onOpen}>
          <FolderOpen size={20} weight="duotone" /> 打开文件夹 <kbd>Ctrl O</kbd>
        </Button>
      )}
      <Button variant="ghost" size="lg" data-tour="example" onClick={onExample}
        title="在示例文件夹里试写备注，不会改动本地文件">
        <PlayCircle size={20} /> 体验示例
      </Button>
    </div>
  );

  return (
    <div className={cn('start-screen', intro ? 'intro-screen' : recent ? 'recent-screen' : 'empty-screen')}>
      <div className="sky" aria-hidden="true">{isDark && <NightSky />}</div>
      <TitleBar rightSlot={
        <>
          {intro ? !reduced && (
            <Button variant="ghost" size="sm" aria-label="重播欢迎动画" onClick={() => setTake(n => n + 1)}>
              <ArrowClockwise size={17} /> <span>重播动画</span>
            </Button>
          ) : (
            <>
              <Button variant="ghost" size="sm" title="欢迎页" onClick={onReplay}>
                <Play size={14} weight="fill" /> <span>欢迎页</span>
              </Button>
              <Button variant="icon" size="sm" title="快速上手 (F1)" aria-label="快速上手" onClick={onTour}>
                <Question size={19} />
              </Button>
              <Button variant="icon" size="sm" data-tour="settings" title="设置 (Ctrl+,)" aria-label="设置" onClick={onSettings}>
                <GearSix size={19} />
              </Button>
            </>
          )}
          <Button variant="icon" size="sm" data-tour="theme" title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
            {isDark ? <Sun size={19} /> : <Moon size={18} />}
          </Button>
        </>
      }>
        <Wordmark />
      </TitleBar>

      {intro ? (
        <main className="intro-main" aria-labelledby="welcome-title">
          <div className="intro-stage" key={take}>
            <section className="intro-copy">
              <h1 id="welcome-title">欢迎使用 <strong>Folio</strong></h1>
              <p>文件名写不下的，留给备注。</p>
              <p>记下文件和文件夹的用途，下次搜一句话就能找到。</p>
              {actions}
            </section>
            <div className="intro-art" aria-hidden="true">
              <PaperFlight />
              <div className="folder-shadow" />
              <img className="alpine-folder" alt="" src={alpineFolder} draggable={false} />
            </div>
          </div>
        </main>
      ) : (
        <main className="home-main" aria-labelledby="home-title">
          <img alt="" className="valley" src={valley} draggable={false} />
          <div className="home-content">
            <section className="home-hero">
              <img src={folder} alt="" draggable={false} />
              <div>
                <h1 id="home-title">{recent ? '欢迎回来' : '从一个文件夹开始'}</h1>
                <p>{recent ? '打开本地文件夹，或从上次的地方继续。' : '为文件和文件夹添加备注，随时按名称或备注查找。'}</p>
                {actions}
              </div>
            </section>
            {recent && (
              <section className="recent-section" aria-labelledby="recent-title">
                <h2 id="recent-title"><ClockCounterClockwise size={17} />最近打开</h2>
                <ul className="recent-list">
                  {recentRoots.map(dir => (
                    <li key={dir}>
                      <button type="button" title={dir} onClick={() => onOpenRecent(dir)}>
                        <img src={folder} alt="" draggable={false} />
                        <span><strong>{leafName(dir)}</strong><small>{dir}</small></span>
                      </button>
                      <Button variant="icon" size="xs" title="从最近打开移除" aria-label={'从最近打开移除 ' + leafName(dir)}
                        onClick={() => onForget(dir)}>
                        <X size={14} />
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </main>
      )}
    </div>
  );
}
