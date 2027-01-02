// SPDX-License-Identifier: MPL-2.0
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { ArrowClockwise, WarningCircle } from '@phosphor-icons/react';
import { rpc } from '@/bridge';
import type { BootPayload } from '@/types';
import { applyThemeToDocument, loadPreferences } from '@/utils/prefs';
import { App } from '@/App';
import { QuickEdit } from '@/components/QuickEdit';
import { TitleBar, Wordmark } from '@/components/TitleBar';
import { Button } from '@/components/ui/button';
import folder from '@/assets/folio.webp';

const initialPrefs = loadPreferences();
applyThemeToDocument(initialPrefs.theme, initialPrefs.accent, initialPrefs.density);
const mount = createRoot(document.getElementById('root')!);

function LaunchScreen({ error }: { error?: string }) {
  return (
    <div className="start-screen">
      <div className="sky" aria-hidden="true" />
      <TitleBar><Wordmark /></TitleBar>
      <main className="launch-screen">
        <img alt="" src={folder} draggable={false} />
        {error ? (
          <>
            <h1><WarningCircle weight="duotone" size={21} /> 无法启动 Folio</h1>
            <p role="alert">{error}</p>
            <Button variant="primary" onClick={() => window.location.reload()}>
              <ArrowClockwise size={17} /> 重新加载
            </Button>
          </>
        ) : <p role="status">正在打开 Folio…</p>}
      </main>
    </div>
  );
}

async function launch() {
  // Most local launches return before the waiting screen would be perceptible.
  const loading = setTimeout(() => mount.render(<LaunchScreen />), 240);
  const slow = setTimeout(() => mount.render(
    <LaunchScreen error="暂未收到桌面程序的响应。可以继续等待，或重新加载。" />
  ), 15000);
  try {
    const boot = await rpc<BootPayload>('init');
    mount.render(
      <MotionConfig reducedMotion="user">
        {boot.quick ? <QuickEdit boot={boot} /> : <App boot={boot} />}
      </MotionConfig>
    );
  } catch (err) {
    mount.render(<LaunchScreen error={err instanceof Error ? err.message : String(err)} />);
  } finally {
    clearTimeout(loading);
    clearTimeout(slow);
  }
}

launch();
