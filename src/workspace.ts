// SPDX-License-Identifier: MPL-2.0
import { rpc } from '@/bridge';
import type { EntryItem, NotesMap } from '@/types';

// Keep the entire example session behind the same small data interface as
// the real folder. No example path should reach WebView2 or local storage.
export interface Workspace {
  readonly example: boolean;
  list: (path: string) => Promise<EntryItem[]>;
  read: (path: string, paths: string[]) => Promise<NotesMap>;
  save: (item: EntryItem, value: string, original: string) => Promise<string>;
  suggest: (path: string) => Promise<string>;
  cancel: () => void;
}

export const localWorkspace: Workspace = {
  example: false,
  list: path => rpc('list', { path }),
  read: (path, paths) => rpc('notes', { path, paths }),
  save: (item, value, original) => rpc('save', { path: item.path, value, original }),
  suggest: path => rpc('suggest', { path }),
  cancel: () => { rpc('cancel').catch(() => {}); },
};

export const exampleRoot = '山野手记';
export function createExample(): Workspace {
  const directories: Record<string, EntryItem[]> = {};
  const notes: NotesMap = { [exampleRoot]: '秋天的山间旅行，整理照片和路上的故事。' };
  const drafts: Record<string, string> = { [exampleRoot]: '秋日山野旅行的拍摄与行程记录' };
  let sequence = 0;

  function add(parent: string, name: string, note: string, draft: string, size?: number) {
    const path = parent + '\\' + name;
    const dir = size === undefined;
    const modified = new Date(2026, 9, 21 - sequence, 16, 32 + sequence++).getTime();
    (directories[parent] ??= []).push({ name, path, dir, size, modified, link: false });
    notes[path] = note;
    drafts[path] = draft;
    return path;
  }

  const photos = add(exampleRoot, '沿途风景', '精选照片，按拍摄地点归档', '收录按地点整理的旅途摄影作品');
  const journal = add(exampleRoot, '旅行日记', '每天晚上写的手记，待排版', '保存每日行程与旅途随笔');
  const material = add(exampleRoot, '出版素材', '', '整理画册排版和印刷素材');
  add(exampleRoot, '徒步路线.pdf', '离线地图，标好了三个观景点', '记录登山路线和沿途观景点', 4385736);
  add(exampleRoot, '山间小屋.jpg', '画册封面候选，拍于日落前', '展示日落前的山间木屋', 8966184);
  add(exampleRoot, '行李清单.xlsx', '', '整理徒步装备及携带数量', 32501);
  add(exampleRoot, '给未来的信.md', '明年秋天再读一次', '记录旅途中的感受和期许', 3627);
  add(exampleRoot, '湖畔原片.zip', '', '备份湖畔拍摄的原始照片', 54313121);
  add(photos, '北坡晨光.jpg', '第一张日出，保留原色', '记录雪山日出时的光线变化', 7876642);
  add(photos, '云海.jpg', '', '记录清晨山谷中的云海', 8545670);
  add(journal, '第一天.md', '在湖边搭帐篷', '记录抵达营地的经历', 2081);
  add(journal, '第二天.md', '', '记录登顶和下山经过', 3792);
  add(material, '印刷稿', '', '收集可直接送印的画册文件');
  add(material, '画册草稿.pdf', '第三版，缺封底', '用于校对画册图文排版', 15345292);

  let cancelDraft: (() => void) | undefined;
  return {
    example: true,
    async list(path) { return directories[path] ?? []; },
    async read(_, paths) { return Object.fromEntries(paths.map(path => [path, notes[path]])); },
    async save(item, value) {
      const clean = item.dir ? value.replace(/[\r\n\t]+/g, ' ') : value;
      return notes[item.path] = clean.trim();
    },
    suggest(path) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          cancelDraft = undefined;
          resolve(drafts[path]);
        }, 650);
        cancelDraft = () => {
          clearTimeout(timer);
          cancelDraft = undefined;
          reject(new Error('已取消示例拟稿。'));
        };
      });
    },
    cancel() { cancelDraft?.(); },
  };
}
