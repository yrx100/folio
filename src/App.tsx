// SPDX-License-Identifier: MPL-2.0
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowSquareOut, Keyboard, X } from '@phosphor-icons/react';
import { onHostEvent, rpc } from '@/bridge';
import {
  AiProposal,
  BootPayload,
  EntryItem,
  FilterMode,
  ModelProfiles,
  NotesMap,
  SettingsPage,
  SortMode,
  ThemeMode,
  UiPreferences,
  UndoRecord,
} from '@/types';
import { buildBreadcrumbs, folderItem, parentPath } from '@/utils/paths';
import {
  applyThemeToDocument,
  loadPreferences,
  needsWelcome,
  needsFirstGuide,
  finishWelcome,
  pushRecentRoot,
  resolveDarkTheme,
  savePreferences,
} from '@/utils/prefs';
import { animateThemeChange } from '@/utils/theme-transition';
import { transitionStartScreen } from '@/utils/motion';
import { showGuide } from '@/utils/guide';
import { cn } from '@/lib/utils';
import { localWorkspace, createExample, exampleRoot, type Workspace } from '@/workspace';
import { useDiscardPrompt } from '@/components/ui/discard-prompt';
import { FolderState } from '@/components/FolderState';
import { BatchDialog, type Batch } from '@/components/BatchDialog';
import { BatchSelection } from '@/components/BatchSelection';
import { FileCards } from '@/components/FileCards';
import { FileList } from '@/components/FileList';
import { FolderHeader } from '@/components/FolderHeader';
import { Inspector } from '@/components/Inspector';
import { SettingsDialog } from '@/components/SettingsDialog';
import { Sidebar } from '@/components/Sidebar';
import { WorkspaceTitle } from '@/components/WorkspaceTitle';
import { Welcome } from '@/components/Welcome';
import { WorkspaceToolbar } from '@/components/WorkspaceToolbar';
import { Button } from '@/components/ui/button';
import { ToastBar } from '@/components/ui/toast-bar';

const entryNames = new Intl.Collator('zh-CN', { numeric: true });

export function App({ boot }: { boot: BootPayload }) {
  const [prefs, setPrefs] = useState<UiPreferences>(() => loadPreferences());
  const [isDark, setIsDark] = useState(() => resolveDarkTheme(prefs.theme));
  const requestedTheme = useRef(prefs.theme);

  const [intro, setIntro] = useState(() => !boot.root && needsWelcome());
  const [root, setRoot] = useState(boot.root);
  const [currentPath, setCurrentPath] = useState(boot.root);
  const [workspace, setWorkspace] = useState<Workspace>(localWorkspace);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth > 1020);
  // The inspector floats above small windows. Its temporary visibility must
  // not overwrite the side-by-side layout preference on larger screens.
  const [drawerOpen, setDrawerOpen] = useState<boolean | null>(() => window.innerWidth <= 740 ? false : null);
  const [listError, setListError] = useState('');
  const [readError, setReadError] = useState('');
  const discard = useDiscardPrompt();
  const [lists, setLists] = useState<Record<string, EntryItem[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [treeLimits, setTreeLimits] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<NotesMap>({});

  const [selectedItem, setSelectedItem] = useState<EntryItem | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [batch, setBatch] = useState<Batch | null>(null);
  const [batchDirty, setBatchDirty] = useState(false);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [sort, setSort] = useState<SortMode>('default');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(Boolean(boot.root));
  const [readingNotes, setReadingNotes] = useState(false);
  const [toast, setToast] = useState<{ text: string; isError: boolean }>({ text: '', isError: false });
  const [undo, setUndo] = useState<UndoRecord | null>(null);

  // Settings modal state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modelDirty, setModelDirty] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPage>('models');

  // Inspector & editing state
  const [inspectorDraft, setInspectorDraft] = useState('');
  const [inspectorOriginal, setInspectorOriginal] = useState('');
  const [inspectorError, setInspectorError] = useState('');
  const [inspectorFocusNonce, setInspectorFocusNonce] = useState(0);

  // Inline row editor state (used when inspector is closed)
  const [inlineItem, setInlineItem] = useState<EntryItem | null>(null);
  const [inlineDraft, setInlineDraft] = useState('');
  const [inlineOriginal, setInlineOriginal] = useState('');

  // Only one editor may own the active note at a time.
  const [folderEditing, setFolderEditing] = useState(false);
  const [folderInlineDirty, setFolderInlineDirty] = useState(false);

  // AI generation & proposal review state
  const [working, setWorking] = useState(false);
  const [aiGeneratingPath, setAiGeneratingPath] = useState<string | null>(null);
  const [aiProposal, setAiProposal] = useState<AiProposal | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const guideRef = useRef<ReturnType<typeof showGuide> | null>(null);
  const pendingHomeGuide = useRef(false);

  const epochRef = useRef(0);
  const fetchIdRef = useRef(0);
  const readTickets = useRef(new Map<string, symbol>());
  const saving = useRef(false);
  const dirtyRef = useRef(false);
  const aiAfterSettingsRef = useRef<EntryItem | null>(null);
  const batchAfterSettingsRef = useRef<Batch | null>(null);

  const directory = useMemo(() => (currentPath ? folderItem(currentPath) : null), [currentPath]);
  const activeTarget = selectedItem ?? directory;
  const items = lists[currentPath] || [];
  const inWorkspace = Boolean(currentPath) && !intro;
  const crumbs = useMemo(() => buildBreadcrumbs(root, currentPath), [root, currentPath]);

  useLayoutEffect(() => {
    setIsDark(applyThemeToDocument(prefs.theme, prefs.accent, prefs.density));
  }, [prefs.theme, prefs.accent, prefs.density]);

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    if (prefs.theme !== 'system' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setIsDark(applyThemeToDocument('system', prefs.accent, prefs.density));
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [prefs.theme, prefs.accent, prefs.density]);

  function updatePrefs(patch: Partial<UiPreferences>) {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }

  function changeTheme(theme: ThemeMode, event: React.MouseEvent<HTMLButtonElement>) {
    if (theme === requestedTheme.current) return;
    requestedTheme.current = theme;
    animateThemeChange(resolveDarkTheme(theme), event, () => updatePrefs({ theme }));
  }

  function showNotice(text: string) {
    setToast({ text, isError: false });
  }

  function showError(err: any) {
    setToast({ text: err?.message || String(err), isError: true });
  }

  const activePath = activeTarget?.path ?? '';
  const activeSavedNote = activePath ? notes[activePath] : undefined;

  useEffect(() => {
    setInspectorError('');
    if (!activePath) {
      setInspectorDraft('');
      setInspectorOriginal('');
      return;
    }
    const nextValue = typeof activeSavedNote === 'string' ? activeSavedNote : '';
    setInspectorOriginal(nextValue);
    setInspectorDraft(nextValue);
  }, [activePath]);

  useEffect(() => {
    if (!activePath || typeof activeSavedNote !== 'string') return;
    if (inspectorDraft === inspectorOriginal) {
      setInspectorOriginal(activeSavedNote);
      setInspectorDraft(activeSavedNote);
    }
  }, [activeSavedNote]);

  const inspectorDirty =
    Boolean(activeTarget && !activeTarget.link && typeof activeSavedNote === 'string') &&
    inspectorDraft !== inspectorOriginal &&
    !aiGeneratingPath;
  const inlineDirty = Boolean(inlineItem) && inlineDraft !== inlineOriginal;
  const proposalDirty = Boolean(aiProposal);
  const isDirty = folderInlineDirty || inspectorDirty || inlineDirty || proposalDirty || batchDirty;
  const showInspector = inWorkspace && ((drawerOpen ?? prefs.inspectorOpen) ||
    inspectorDirty || proposalDirty || !!aiGeneratingPath);

  function setInspectorOpen(open: boolean) {
    if (window.innerWidth <= 740) setDrawerOpen(open);
    else updatePrefs({ inspectorOpen: open });
  }

  useEffect(() => {
    dirtyRef.current = isDirty;
    rpc('dirty', { value: isDirty || modelDirty ? '1' : '0' }).catch(() => {});
  }, [isDirty, modelDirty]);

  useEffect(() => {
    if (!toast.text) return;
    const timer = setTimeout(() => setToast({ text: '', isError: false }), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  async function confirmLeave(): Promise<boolean> {
    if (working || saving.current || batch) return false;
    return !dirtyRef.current || discard.ask();
  }

  async function requestClose() {
    if (saving.current) return;
    if (dirtyRef.current && !await discard.ask('关闭 Folio 后，尚未保存的备注会丢失。')) return;
    rpc('close', { value: 'confirmed' }).catch(showError);
  }

  function resetEditors() {
    fetchIdRef.current++;
    setInlineItem(null);
    setInlineDraft('');
    setInlineOriginal('');
    setAiProposal(null);
    setInspectorError('');
    // Discard must also reset the visible draft when the path stays the same.
    setInspectorOriginal(activeSavedNote ?? '');
    setInspectorDraft(activeSavedNote ?? '');
    setFolderEditing(false);
    setFolderInlineDirty(false);
    dirtyRef.current = false;
  }

  async function loadNotesForPaths(dirPath: string, paths: string[], version: number, source = workspace) {
    for (let i = 0; i < paths.length; i += 90) {
      if (epochRef.current !== version) return;
      const group = paths.slice(i, i + 90);
      const ticket = Symbol();
      for (const path of group) readTickets.current.set(path, ticket);
      const chunk = await source.read(dirPath, group);
      if (epochRef.current === version) {
        // A window activation read can finish after a save or a newer read.
        for (const path of group) {
          if (readTickets.current.get(path) !== ticket) delete chunk[path];
          else readTickets.current.delete(path);
        }
        setNotes((prev) => ({ ...prev, ...chunk }));
      }
    }
  }

  function begin() {
    if (intro) finishWelcome();
    setIntro(false);
  }

  function startUsing() {
    pendingHomeGuide.current = needsFirstGuide();
    transitionStartScreen(begin);
  }

  function closeMobileTree() {
    if (window.innerWidth <= 1020) setSidebarOpen(false);
  }

  async function goHome() {
    if (!await confirmLeave()) return;
    epochRef.current++;
    readTickets.current.clear();
    resetEditors();
    setRoot('');
    setCurrentPath('');
    setLists({});
    setNotes({});
    setSelectedItem(null);
    setChecked(new Set());
    setUndo(null);
    setWorkspace(localWorkspace);
    setLoading(false);
    setReadingNotes(false);
    setQuery('');
    setToast({ text: '', isError: false });
  }

  async function openDir(
    targetPath: string, asNewRoot = false, force = false,
    source = asNewRoot ? localWorkspace : workspace, choice?: EntryItem,
  ) {
    if (!targetPath || (!force && !await confirmLeave())) return;
    const version = ++epochRef.current;
    readTickets.current.clear();
    closeMobileTree();
    setDrawerOpen(previous => previous === null ? null : false);
    begin();
    setChecked(new Set());
    resetEditors();
    setLoading(true);
    setReadingNotes(true);
    setListError('');
    setReadError('');
    setUndo(null);
    if (asNewRoot) {
      setWorkspace(source);
      setRoot(targetPath);
      setExpanded(new Set([targetPath]));
      setTreeLimits({});
      setLists({});
      setNotes({});
      if (!source.example) {
        setPrefs(prev => ({ ...prev, recentRoots: pushRecentRoot(prev.recentRoots, targetPath) }));
      }
    } else {
      setExpanded(old => new Set([...old, targetPath]));
    }
    setCurrentPath(targetPath);
    setSelectedItem(null);
    setFilter('all');
    setQuery('');
    if (scrollRef.current) scrollRef.current.scrollTop = 0;

    let listed = false;
    try {
      const data = await source.list(targetPath);
      if (epochRef.current !== version) return;
      listed = true;
      setLists(prev => ({ ...prev, [targetPath]: data }));
      setLoading(false);
      const allPaths = [targetPath, ...data.filter(x => !x.link).map(x => x.path)];
      await loadNotesForPaths(targetPath, allPaths, version, source);
      if (choice && epochRef.current === version && !dirtyRef.current && !saving.current) {
        const selected = data.find(item => item.path === choice.path);
        if (selected) {
          setSelectedItem(selected);
          setInspectorOpen(true);
          setInspectorFocusNonce(n => n + 1);
        }
      }
    } catch (err) {
      if (epochRef.current === version) {
        const message = err instanceof Error ? err.message : String(err);
        if (listed) setReadError(message);
        else setListError(message);
      }
    } finally {
      if (epochRef.current === version) {
        setLoading(false);
        setReadingNotes(false);
      }
    }
  }

  async function pickWorkspace() {
    // The native picker can stay open while the home animation finishes.
    pendingHomeGuide.current = false;
    if (!await confirmLeave()) return;
    try {
      const chosen = await rpc<string | null>('pick');
      if (chosen) await openDir(chosen, true, true);
    } catch (err) {
      showError(err);
    }
  }

  async function openRecentWorkspace(path: string) {
    pendingHomeGuide.current = false;
    if (!await confirmLeave()) return;
    try {
      const confirmed = await rpc<string>('openRoot', { path });
      if (confirmed) await openDir(confirmed, true, true);
    } catch (err: any) {
      showError(err);
      // A disconnected drive can come back. Only remove entries explicitly.
    }
  }

  useEffect(() => {
    if (boot.root) openDir(boot.root, true, true);
  }, []);

  function startWalkthrough() {
    pendingHomeGuide.current = false;
    if (guideRef.current?.isActive()) return;
    guideRef.current = showGuide(inWorkspace, pickWorkspace, workspace.example);
  }

  useEffect(() => {
    if (!pendingHomeGuide.current) return;
    const home = document.querySelector('.home-content');
    if (!home || settingsOpen) {
      pendingHomeGuide.current = false;
      return;
    }

    // Wait for the first target to stop moving before Driver measures it.
    // With reduced motion the list is empty. Leaving home cancels the tour.
    void Promise.allSettled(home.getAnimations().map(animation => animation.finished)).then(() => {
      if (pendingHomeGuide.current && home.isConnected) startWalkthrough();
    });
    return () => { pendingHomeGuide.current = false; };
  }, [intro, inWorkspace, settingsOpen]);

  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 1020px)');
    const compact = window.matchMedia('(max-width: 740px)');
    const onChange = () => setSidebarOpen(!narrow.matches);
    const onCompact = () => setDrawerOpen(compact.matches ? false : null);
    narrow.addEventListener('change', onChange);
    compact.addEventListener('change', onCompact);
    return () => {
      narrow.removeEventListener('change', onChange);
      compact.removeEventListener('change', onCompact);
      guideRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    return onHostEvent(async (data) => {
      if (data.event !== 'activate' || !inWorkspace || workspace.example || batch || dirtyRef.current || working || saving.current) return;
      const version = epochRef.current;
      const currentItems = lists[currentPath] || [];
      const paths = [currentPath, ...currentItems.filter((i) => !i.link).map((i) => i.path)];
      try {
        await loadNotesForPaths(currentPath, paths, version);
      } catch (err) {
        showError(err);
      }
    });
  }, [currentPath, lists, working, batch, workspace, inWorkspace]);

  useEffect(() => {
    const dialog = settingsDialogRef.current;
    if (!dialog) return;
    if (settingsOpen && !dialog.open) dialog.showModal();
    if (!settingsOpen && dialog.open) dialog.close();
  }, [settingsOpen]);

  async function toggleTreeExpand(item: EntryItem) {
    if (item.link) return;
    if (expanded.has(item.path)) {
      setExpanded((prev) => {
        const next = new Set(prev);
        next.delete(item.path);
        return next;
      });
      return;
    }
    const version = epochRef.current;
    try {
      if (!lists[item.path]) {
        const data = await workspace.list(item.path);
        if (version !== epochRef.current) return;
        setLists((prev) => ({ ...prev, [item.path]: data }));
      }
      setExpanded((prev) => new Set([...prev, item.path]));
    } catch (err) {
      showError(err);
    }
  }

  async function refreshSingleNote(item: EntryItem): Promise<string> {
    const id = ++fetchIdRef.current;
    const version = epochRef.current;
    readTickets.current.delete(item.path);
    const result = await workspace.read(item.path, [item.path]);
    if (id !== fetchIdRef.current || version !== epochRef.current) {
      throw new Error('__stale__');
    }
    const note = result[item.path];
    if (note == null) throw new Error('此项备注暂时无法读取。');
    setNotes((prev) => ({ ...prev, [item.path]: note }));
    return note;
  }

  async function selectRow(item: EntryItem | null) {
    if (item?.path === selectedItem?.path) return;
    if (!await confirmLeave()) return;
    resetEditors();
    setSelectedItem(item);
  }

  async function openInInspector(item: EntryItem) {
    if (item.link || working || saving.current) return;
    if (activeTarget?.path === item.path && (inspectorDirty || aiProposal)) {
      setInspectorOpen(true);
      setInspectorFocusNonce(n => n + 1);
      return;
    }
    if (!await confirmLeave()) return;
    resetEditors();
    setSelectedItem(item.path === currentPath ? null : item);
    setInspectorOpen(true);
    try {
      const fresh = await refreshSingleNote(item);
      if (dirtyRef.current) return;
      setInspectorOriginal(fresh);
      setInspectorDraft(fresh);
      setInspectorFocusNonce((n) => n + 1);
    } catch (err: any) {
      if (err.message !== '__stale__') showError(err);
    }
  }

  async function startInlineRowEdit(item: EntryItem) {
    if (item.link) return;
    if (!await confirmLeave()) return;
    resetEditors();
    setSelectedItem(item);
    try {
      const fresh = await refreshSingleNote(item);
      setInlineItem(item);
      setInlineOriginal(fresh);
      setInlineDraft(fresh);
    } catch (err: any) {
      if (err.message !== '__stale__') showError(err);
    }
  }

  async function persistNote(item: EntryItem, value: string, original: string) {
    if (saving.current) throw new Error('正在保存，请稍候。');
    saving.current = true;
    fetchIdRef.current++;
    try {
      const saved = await workspace.save(item, value, original);
      readTickets.current.delete(item.path);
      setNotes((prev) => ({ ...prev, [item.path]: saved }));
      if (item.path === activeTarget?.path) {
        setInspectorOriginal(saved);
        setInspectorDraft(saved);
      }
      return saved;
    } finally {
      saving.current = false;
    }
  }

  async function saveNoteForItem(item: EntryItem, value: string, original: string, fromAi = false) {
    if (working || saving.current) return false;
    setWorking(true);
    setInspectorError('');
    try {
      const saved = await persistNote(item, value, original);
      if (fromAi && saved !== original) {
        setUndo({ item, previous: original, saved });
      } else {
        setUndo(null);
      }
      setInlineItem(null);
      setAiProposal(null);
      dirtyRef.current = false;
      showNotice(workspace.example ? '已在示例中保存，本地文件保持不变' : `已保存「${item.name}」的备注`);
      return true;
    } catch (err: any) {
      const message = err?.message || String(err);
      setInspectorError(message);
      showError(err);
      return false;
    } finally {
      setWorking(false);
    }
  }

  async function startAiForItem(item: EntryItem) {
    if (item.link || working || aiGeneratingPath) return;
    const previous = aiProposal && activeTarget?.path === item.path ? aiProposal : null;
    if (!previous && !await confirmLeave()) return;
    if (previous && previous.text !== previous.generated &&
      !await discard.ask('重新生成后，您对候选备注的修改会被替换。')) return;
    resetEditors();
    setSelectedItem(item.path === currentPath ? null : item);
    setInspectorOpen(true);

    try {
      const fresh = await refreshSingleNote(item);
      if (dirtyRef.current) return;
      setInspectorOriginal(fresh);
      setInspectorDraft(fresh);
      const request = fetchIdRef.current;
      const profile = workspace.example ? { ready: true } : await rpc<ModelProfiles>('getSettings');
      if (request !== fetchIdRef.current || saving.current || dirtyRef.current) return;
      if (!profile.ready) {
        aiAfterSettingsRef.current = item;
        setSettingsPage('models');
        setSettingsOpen(true);
        return;
      }
      await runAiGeneration(item, previous);
    } catch (err: any) {
      if (err.message !== '__stale__') showError(err);
    }
  }

  async function runAiGeneration(item: EntryItem, previous: AiProposal | null = null) {
    if (working || aiGeneratingPath) return;
    setWorking(true);
    setAiGeneratingPath(item.path);
    setInspectorError('');
    setAiProposal(null);
    try {
      const generated = await workspace.suggest(item.path);
      if (!generated.trim()) throw new Error('没有生成有效的备注。');
      if (generated.length > (item.dir ? 200 : 2000)) throw new Error('生成的备注超过长度限制。');
      setAiProposal({ path: item.path, text: generated, generated });
      setInspectorFocusNonce((n) => n + 1);
    } catch (err: any) {
      setAiProposal(previous);
      setInspectorError(err?.message || String(err));
    } finally {
      setAiGeneratingPath(null);
      setWorking(false);
    }
  }

  async function undoAiSave() {
    if (!undo || working || !await confirmLeave()) return;
    resetEditors();
    setWorking(true);
    try {
      await persistNote(undo.item, undo.previous, undo.saved);
      showNotice(`已撤销「${undo.item.name}」的 AI 备注`);
      setUndo(null);
    } catch (err) {
      showError(err);
    } finally {
      setWorking(false);
    }
  }

  function openSettings(page: SettingsPage = 'models') {
    setSettingsPage(page);
    setSettingsOpen(true);
  }

  function closeSettings() {
    aiAfterSettingsRef.current = null;
    batchAfterSettingsRef.current = null;
    setSettingsOpen(false);
    setModelDirty(false);
  }

  async function requestCloseSettings() {
    if (modelDirty && !await discard.ask('模型设置尚未保存。关闭后，这些修改会丢失。')) return false;
    closeSettings();
    return true;
  }

  const stats = useMemo(() => {
    let folders = 0;
    let noted = 0;
    let pending = 0;
    for (const item of items) {
      if (item.dir) folders++;
      const note = notes[item.path];
      if (note) noted++;
      else if (note === '') pending++;
    }
    return {
      folders,
      files: items.length - folders,
      all: items.length,
      noted,
      pending,
    };
  }, [items, notes]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = !q && filter === 'all' ? items : items.filter((item) => {
      const note = notes[item.path];
      if (filter === 'noted' && !note) return false;
      if (filter === 'pending' && note !== '') return false;
      if (!q) return true;
      return `${item.name} ${note || ''}`.toLowerCase().includes(q);
    });

    if (sort === 'default') return filtered;

    const copy = [...filtered];
    if (sort === 'name') {
      copy.sort((a, b) => entryNames.compare(a.name, b.name));
    } else if (sort === 'modified') {
      copy.sort((a, b) => (b.modified || 0) - (a.modified || 0));
    } else if (sort === 'pending') {
      copy.sort((a, b) => {
        const aPending = notes[a.path] === '' ? 0 : 1;
        const bPending = notes[b.path] === '' ? 0 : 1;
        if (aPending !== bPending) return aPending - bPending;
        if (a.dir !== b.dir) return a.dir ? -1 : 1;
        return entryNames.compare(a.name, b.name);
      });
    }
    return copy;
  }, [items, notes, filter, query, sort]);

  const editable = useMemo(() => visibleItems.filter(item => !item.link && typeof notes[item.path] === 'string'),
    [visibleItems, notes]);
  const selected = useMemo(() => checked.size ? editable.filter(item => checked.has(item.path)) : [], [editable, checked]);
  const selection = {
    checked,
    toggle: (item: EntryItem) => setChecked(prev => {
      const next = new Set(prev);
      if (!next.delete(item.path)) next.add(item.path);
      return next;
    }),
  };

  function toggleAll() {
    if (readingNotes) return;
    setChecked(selected.length === editable.length ? new Set() : new Set(editable.map(item => item.path)));
  }

  async function startBatch(mode: Batch['mode']) {
    if (isDirty || working || batch) return;
    const targets = mode === 'clear' ? selected.filter(item => notes[item.path]) : selected;
    if (!targets.length) return;
    resetEditors();
    if (mode === 'ai') {
      setWorking(true);
      try {
        const profile = workspace.example ? { ready: true } : await rpc<ModelProfiles>('getSettings');
        if (!profile.ready) {
          batchAfterSettingsRef.current = { mode, items: targets, notes };
          openSettings('models');
          return;
        }
      } catch (err) {
        showError(err);
        return;
      } finally {
        setWorking(false);
      }
    }
    setUndo(null);
    setBatch({ mode, items: targets, notes });
  }

  async function toggleInspector() {
    // Never hide the only copy of an unsaved editor without confirming.
    if (showInspector || inlineItem) {
      if (!await confirmLeave()) return;
      resetEditors();
    }
    setInspectorOpen(!showInspector);
  }

  async function changeFilter(next: FilterMode, clearQuery = false) {
    if (!await confirmLeave()) return;
    resetEditors();
    setChecked(new Set());
    setFilter(next);
    setSelectedItem(null);
    if (clearQuery) setQuery('');
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }

  async function changeQuery(next: string) {
    if (inlineItem) {
      if (!await confirmLeave()) return;
      resetEditors();
    }
    setChecked(new Set());
    setQuery(next);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }

  async function changeView(view: UiPreferences['view']) {
    if (prefs.view === view) return;
    if (inlineItem) {
      if (!await confirmLeave()) return;
      resetEditors();
    }
    updatePrefs({ view });
  }

  function toggleTheme(event: React.MouseEvent<HTMLButtonElement>) {
    changeTheme(resolveDarkTheme(requestedTheme.current) ? 'light' : 'dark', event);
  }

  function locate(path: string) {
    if (!workspace.example) rpc('locate', { path }).catch(showError);
  }

  function editTreeFile(item: EntryItem) {
    const parent = parentPath(item.path, root);
    closeMobileTree();
    if (parent && parent !== currentPath) openDir(parent, false, false, workspace, item);
    else openInInspector(item);
  }

  // Keyboard selection needs to follow visual order, including card groups.
  const navigationItems = useMemo(() => prefs.view === 'cards'
    ? [...visibleItems.filter(item => item.dir), ...visibleItems.filter(item => !item.dir)]
    : visibleItems, [visibleItems, prefs.view]);

  useEffect(() => {
    const onKeyDown = async (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || guideRef.current?.isActive() ||
        batch || settingsOpen || document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      const inEditable = target?.matches('textarea, input:not([type=checkbox]), select, [contenteditable=true]');
      const key = e.key.toLowerCase();
      if (e.key === 'Escape') pendingHomeGuide.current = false;
      if (e.ctrlKey && key === 'o') {
        e.preventDefault();
        pickWorkspace();
        return;
      }
      if (intro) {
        if (e.key === 'Escape' || (e.key === 'Enter' && !target?.closest('button'))) {
          e.preventDefault();
          if (e.key === 'Enter') startUsing();
          else transitionStartScreen(begin);
        }
        return;
      }
      if (e.ctrlKey && key === ',') {
        e.preventDefault();
        openSettings();
        return;
      }
      if (e.key === 'F1') {
        e.preventDefault();
        startWalkthrough();
        return;
      }
      if (!inWorkspace) return;
      if (!inEditable && e.ctrlKey && key === 'a') {
        e.preventDefault();
        if (readingNotes) showNotice('正在读取备注，请稍后再全选。');
        else setChecked(new Set(editable.map(item => item.path)));
        return;
      }
      if (e.ctrlKey && key === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
        return;
      }
      if (e.ctrlKey && e.key === '\\') {
        e.preventDefault();
        setSidebarOpen(v => !v);
        return;
      }
      if (e.ctrlKey && key === 'i') {
        e.preventDefault();
        toggleInspector();
        return;
      }
      if (e.ctrlKey && key === 's') {
        e.preventDefault();
        if (working || saving.current) return;
        if (folderEditing) {
          document.querySelector<HTMLFormElement>('.directory-note form')?.requestSubmit();
        } else if (inlineItem && inlineDirty) {
          saveNoteForItem(inlineItem, inlineDraft, inlineOriginal);
        } else if (aiProposal && activeTarget && aiProposal.path === activeTarget.path) {
          if (aiProposal.text.trim()) saveNoteForItem(activeTarget, aiProposal.text, inspectorOriginal, true);
        } else if (activeTarget && inspectorDirty) {
          saveNoteForItem(activeTarget, inspectorDraft, inspectorOriginal);
        }
        return;
      }
      if (e.key === 'F5') {
        e.preventDefault();
        openDir(currentPath);
        return;
      }
      if (e.altKey && e.key === 'ArrowUp') {
        e.preventDefault();
        if (currentPath !== root) openDir(parentPath(currentPath, root));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        if (sidebarOpen && window.innerWidth <= 1020) closeMobileTree();
        else if (inlineItem || aiProposal) {
          if (await confirmLeave()) resetEditors();
        } else if (checked.size) setChecked(new Set());
        else if (query) changeQuery('');
        else if (showInspector && window.innerWidth <= 740) toggleInspector();
        else if (selectedItem && !inEditable) selectRow(null);
        return;
      }
      if (inEditable || !navigationItems.length) return;
      if (e.key === 'Enter' && selectedItem && !selectedItem.link &&
        !target?.closest('button, input, [role=tab], [role=menu]')) {
        e.preventDefault();
        if (selectedItem.dir) openDir(selectedItem.path);
        else openInInspector(selectedItem);
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = selectedItem ? navigationItems.findIndex(i => i.path === selectedItem.path) : -1;
        const next = e.key === 'ArrowDown' ? (idx + 1) % navigationItems.length
          : idx > 0 ? idx - 1 : navigationItems.length - 1;
        await selectRow(navigationItems[next]);
        if (target?.closest('button,input')) target.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const entries = {
    selection, items: visibleItems, notes, selectedPath: selectedItem?.path ?? null,
    scrollRef, working, onSelect: selectRow, onOpenDir: (path: string) => openDir(path),
    onEditInspector: openInInspector, onStartAi: startAiForItem,
  };
  const filtered = Boolean(query.trim()) || filter !== 'all';
  const showState = Boolean(listError || loading || !visibleItems.length);
  const example = workspace.example;

  return (
    <div className={cn('folio-app', sidebarOpen && 'tree-expanded', showInspector && 'has-inspector')}>
      {!inWorkspace ? (
        <Welcome
          intro={intro}
          isDark={isDark}
          recentRoots={prefs.recentRoots}
          onOpen={pickWorkspace}
          onBegin={startUsing}
          onExample={() => openDir(exampleRoot, true, false, createExample())}
          onReplay={() => transitionStartScreen(() => setIntro(true))}
          onOpenRecent={openRecentWorkspace}
          onForget={path => updatePrefs({ recentRoots: prefs.recentRoots.filter(p => p !== path) })}
          onTour={startWalkthrough}
          onSettings={() => openSettings()}
          onToggleTheme={toggleTheme}
        />
      ) : (
        <>
          <WorkspaceTitle
            crumbs={crumbs}
            sidebar={sidebarOpen}
            inspector={showInspector}
            query={query}
            searchRef={searchRef}
            onQueryChange={changeQuery}
            onToggleSidebar={() => setSidebarOpen(open => !open)}
            onToggleInspector={toggleInspector}
            onOpenDir={path => openDir(path)}
            onRefresh={() => openDir(currentPath)}
            onHome={goHome}
            onClose={requestClose}
          />
          <div className="workspace-layout">
            <div className="tree-mask" aria-hidden="true" onClick={closeMobileTree} />
            <Sidebar
              open={sidebarOpen}
              root={root}
              currentPath={currentPath}
              selectedPath={selectedItem?.path ?? null}
              lists={lists}
              expanded={expanded}
              treeLimits={treeLimits}
              notes={notes}
              isDark={isDark}
              example={example}
              onHome={goHome}
              onPickRoot={pickWorkspace}
              onToggleExpand={toggleTreeExpand}
              onOpenDir={p => openDir(p)}
              onSelectFile={editTreeFile}
              onExpandMore={p => setTreeLimits(prev => ({ ...prev, [p]: (prev[p] || 120) + 120 }))}
              onOpenSettings={() => openSettings()}
              onStartTour={startWalkthrough}
              onToggleTheme={toggleTheme}
            />
            <main className="workspace-column">
              <FolderHeader
                directory={directory!}
                loading={loading}
                example={example}
                folderCount={stats.folders}
                fileCount={stats.files}
                notedCount={stats.noted}
                totalCount={stats.all}
                directoryNote={listError || (readError && notes[currentPath] === undefined) ? null : notes[currentPath]}
                working={working}
                editing={folderEditing}
                onEditingChange={async next => {
                  if (next) {
                    if (!await confirmLeave()) return;
                    resetEditors();
                  }
                  setFolderEditing(next);
                }}
                onSaveFolderNote={(val, orig) => saveNoteForItem(directory!, val, orig)}
                onStartFolderAi={() => directory && startAiForItem(directory)}
                onOpenFolderInInspector={() => directory && openInInspector(directory)}
                onLocateFolder={() => locate(currentPath)}
                onError={showError}
                onInlineDirtyChange={setFolderInlineDirty}
                onConfirmCancel={() => discard.ask()}
              />
              <WorkspaceToolbar
                filter={filter}
                sort={sort}
                view={prefs.view}
                counts={{ all: stats.all, noted: stats.noted, pending: stats.pending }}
                onFilterChange={next => changeFilter(next)}
                onSortChange={setSort}
                onViewChange={changeView}
              />
              {readError && (
                <div className="read-error" role="alert">
                  <span>部分备注读取失败。{readError}</span>
                  <Button size="xs" onClick={() => openDir(currentPath)}>重试</Button>
                </div>
              )}
              {showState ? (
                <FolderState
                  loading={loading || (readingNotes && filtered)}
                  error={listError}
                  filtered={filtered}
                  query={query}
                  filter={filter}
                  example={example}
                  onLocate={() => locate(currentPath)}
                  onReset={() => changeFilter('all', true)}
                  onRetry={() => openDir(currentPath)}
                  onPick={pickWorkspace}
                />
              ) : (
                <>
                  <BatchSelection
                    count={selected.length}
                    total={editable.length}
                    reading={readingNotes}
                    noted={selected.filter(item => notes[item.path]).length}
                    list={prefs.view === 'list'}
                    disabled={working || isDirty}
                    onToggleAll={toggleAll}
                    onCancel={() => setChecked(new Set())}
                    onStart={startBatch}
                  />
                  {prefs.view === 'list' ? (
                    <FileList
                      {...entries}
                      inlineItem={inlineItem}
                      inlineDraft={inlineDraft}
                      density={prefs.density}
                      inspectorOpen={showInspector}
                      onStartInline={startInlineRowEdit}
                      onInlineChange={setInlineDraft}
                      onInlineSave={() => {
                        if (inlineItem) saveNoteForItem(inlineItem, inlineDraft, inlineOriginal);
                      }}
                      onInlineCancel={async () => {
                        if (await confirmLeave()) resetEditors();
                      }}
                    />
                  ) : <FileCards {...entries} />}
                </>
              )}
              <footer className="workspace-footer">
                <span className="truncate">
                  {inlineItem ? '正在编辑 ' + inlineItem.name : selectedItem ? '已选择 ' + selectedItem.name
                    : loading ? '读取中…' : filtered ? '找到 ' + visibleItems.length + ' 项' : '共 ' + stats.all + ' 项'}
                </span>
                <button type="button" className="footer-help" title="查看快捷键" onClick={() => openSettings('help')}>
                  <Keyboard size={16} /> ↑↓ 切换　Enter 打开
                </button>
                {example ? (
                  <button type="button" onClick={goHome}><X size={14} /> 退出示例</button>
                ) : (
                  <button type="button" onClick={() => locate(activeTarget?.path || currentPath)}>
                    在资源管理器中显示 <ArrowSquareOut size={15} />
                  </button>
                )}
              </footer>
            </main>
            <div className="inspector-mask" onClick={toggleInspector} aria-hidden="true" />
            <div className="inspector-slot" id="inspector-panel" inert={!showInspector}>
              <Inspector
                target={activeTarget}
                example={example}
                isCurrentFolder={activeTarget?.path === currentPath}
                savedNote={listError || (readError && activeSavedNote === undefined) ? null : activeSavedNote}
                draft={inspectorDraft}
                dirty={inspectorDirty}
                working={working || folderEditing || !!inlineItem}
                aiGenerating={Boolean(aiGeneratingPath && aiGeneratingPath === activeTarget?.path)}
                aiProposal={
                  aiProposal && activeTarget && aiProposal.path === activeTarget.path ? aiProposal : null
                }
                error={inspectorError}
                focusNonce={inspectorFocusNonce}
                onDraftChange={setInspectorDraft}
                onProposalChange={(next) =>
                  setAiProposal((prev) => (prev ? { ...prev, text: next } : null))
                }
                onSave={() => {
                  if (activeTarget) saveNoteForItem(activeTarget, inspectorDraft, inspectorOriginal);
                }}
                onRevert={() => {
                  setInspectorDraft(inspectorOriginal);
                  setInspectorError('');
                }}
                onClearNote={() => {
                  if (activeTarget) saveNoteForItem(activeTarget, '', inspectorOriginal);
                }}
                onStartAi={() => {
                  if (activeTarget) startAiForItem(activeTarget);
                }}
                onCancelAi={workspace.cancel}
                onAcceptProposal={() => {
                  if (activeTarget && aiProposal?.text.trim()) {
                    saveNoteForItem(activeTarget, aiProposal.text, inspectorOriginal, true);
                  }
                }}
                onDiscardProposal={async () => {
                  if (aiProposal && aiProposal.text !== aiProposal.generated &&
                    !await discard.ask('候选备注已被修改。放弃后，这些修改会丢失。')) return;
                  setAiProposal(null);
                  setInspectorError('');
                }}
                onOpenFolder={(p) => openDir(p)}
                onLocate={locate}
                onClose={toggleInspector}
              />
            </div>
          </div>
        </>
      )}
      {discard.prompt}
      {batch && (
        <BatchDialog batch={batch} workspace={workspace} onSave={persistNote} onDirty={setBatchDirty} onClose={done => {
          setBatch(null);
          setBatchDirty(false);
          if (done) setChecked(new Set());
          // Refresh external edits (including conflicts) made during review.
          loadNotesForPaths(currentPath, batch.items.map(item => item.path), epochRef.current).catch(showError);
        }} />
      )}
      <ToastBar
        message={toast.text}
        isError={toast.isError}
        undo={undo}
        working={working}
        onUndo={undoAiSave}
        onDismiss={() => {
          setUndo(null);
          setToast({ text: '', isError: false });
        }}
      />

      <dialog
        ref={settingsDialogRef}
        aria-labelledby="settings-heading"
        onCancel={(e) => {
          e.preventDefault();
          requestCloseSettings();
        }}
        onClick={(e) => {
          if (e.target === settingsDialogRef.current) requestCloseSettings();
        }}
        className="folio-dialog settings-dialog"
      >
        {settingsOpen && (
          <SettingsDialog
            page={settingsPage}
            prefs={prefs}
            onNavigate={setSettingsPage}
            onChangeTheme={changeTheme}
            onUpdatePrefs={updatePrefs}
            onClose={requestCloseSettings}
            onModelDirty={setModelDirty}
            onReplay={async () => {
              if (!await confirmLeave()) return;
              if (!await requestCloseSettings()) return;
              resetEditors();
              setIntro(true);
            }}
            onTour={async () => {
              if (!await requestCloseSettings()) return;
              requestAnimationFrame(startWalkthrough);
            }}
            onSaveModels={async (profiles) => {
              if (batchAfterSettingsRef.current && profiles.ready) {
                setUndo(null);
                setBatch(batchAfterSettingsRef.current);
                closeSettings();
                return;
              }
              const pending = aiAfterSettingsRef.current;
              if (!pending || !profiles.ready) return;
              aiAfterSettingsRef.current = null;
              closeSettings();
              await runAiGeneration(pending);
            }}
          />
        )}
      </dialog>
    </div>
  );
}
