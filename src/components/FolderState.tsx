// SPDX-License-Identifier: MPL-2.0
import { ArrowClockwise, ArrowSquareOut, CheckCircle, FolderOpen, MagnifyingGlass, WarningCircle } from '@phosphor-icons/react';
import { FilterMode } from '@/types';
import folder from '@/assets/folio.webp';
import { Button } from './ui/button';

interface StateProps {
  loading: boolean;
  error: string;
  filtered: boolean;
  query: string;
  filter: FilterMode;
  example: boolean;
  onRetry: () => void;
  onReset: () => void;
  onPick: () => void;
  onLocate: () => void;
}

export function FolderState({ loading, error, filtered, query, filter, example, onRetry, onReset, onPick, onLocate }: StateProps) {
  if (loading) {
    return (
      <section className="entry-skeletons" role="status" aria-label="正在读取目录">
        {[58, 71, 35, 42, 64, 48, 28, 40, 53, 66].map((n, i) => (
          <div key={i}><i /><span className="skeleton-line" style={{ width: n + '%' }} />
            <span className="skeleton-line" style={{ width: (90 - n / 2) + '%' }} /></div>
        ))}
      </section>
    );
  }
  const searching = query.trim().length > 0;
  const complete = !searching && filter === 'pending';
  return (
    <div className="folder-state">
      <section>
        {error ? (
          <>
            <div className="state-symbol error"><WarningCircle size={42} weight="duotone" /></div>
            <h2>无法打开这个文件夹</h2>
            <p role="alert">{error}</p>
            <div className="state-actions">
              <Button onClick={onRetry}><ArrowClockwise size={16} />重试</Button>
              <Button variant="primary" onClick={onPick}><FolderOpen size={16} />选择其他文件夹</Button>
            </div>
          </>
        ) : filtered ? (
          <>
            <div className="state-symbol">{complete ? <CheckCircle size={42} weight="duotone" /> : <MagnifyingGlass size={40} />}</div>
            <h2>{searching ? '没有匹配的项目' : complete ? '没有待补充的备注' : '还没有已备注的项目'}</h2>
            <p>{searching ? '换个关键词，或清除搜索和筛选条件。' : '切回「全部」查看当前目录。'}</p>
            <Button onClick={onReset} size="sm">重置筛选</Button>
          </>
        ) : (
          <>
            <img src={folder} draggable={false} alt="" />
            <h2>当前文件夹为空</h2>
            <p>{example ? '试着给这个空文件夹写一句备注。' : '在资源管理器中放入文件，再按 F5 刷新。'}</p>
            {!example && <Button size="sm" onClick={onLocate}>打开资源管理器 <ArrowSquareOut size={15} /></Button>}
          </>
        )}
      </section>
    </div>
  );
}
