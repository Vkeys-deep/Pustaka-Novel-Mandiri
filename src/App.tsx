import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import {
  Chapter,
  FontFamilyKey,
  Novel,
  PageView,
  ReaderPrefs,
  StyleRule,
} from './types/novel';
import {
  addNovelRemote,
  apiGet,
  apiPost,
  extractDocId,
  fetchChapterContent,
  fetchChapterList,
  fetchNovels,
  filterAndMergeNovels,
  loadLocalPos,
  loadNovelMeta,
  loadPrefs,
  loadRulesFromLS,
  lsGet,
  lsRemove,
  lsSet,
  saveLocalPos,
  saveNovelMeta,
  saveNovelMetaRemote,
  savePrefs,
  saveRulesToLS,
} from './lib/api';
import { DEF_RULES, needFormatting, normR } from './lib/rules';
import { HomePage } from './components/HomePage';
import { NovelDetailPage } from './components/NovelDetailPage';
import { ChapterReaderPage } from './components/ChapterReaderPage';
import { NovelFormModal } from './components/NovelFormModal';
import { StyleRulesModal } from './components/StyleRulesModal';

const FONT_MAP: Record<FontFamilyKey, string> = {
  Lora: "'Lora', Georgia, serif",
  Merriweather: "'Merriweather', Georgia, serif",
  Literata: "'Literata', Georgia, serif",
  'Plus Jakarta Sans': "'Plus Jakarta Sans', system-ui, sans-serif",
  Georgia: 'Georgia, serif',
  'system-ui': 'system-ui, sans-serif',
};

export default function App() {
  const [page, setPage] = useState<PageView>('home');
  const [prefs, setPrefs] = useState<ReaderPrefs>(() => loadPrefs());

  const [novels, setNovels] = useState<Novel[]>([]);
  const [loadingNovels, setLoadingNovels] = useState(true);
  const [novelsError, setNovelsError] = useState('');
  const [activeNovelId, setActiveNovelId] = useState<string>(() => lsGet('nv_novel') || '');

  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [chaptersError, setChaptersError] = useState('');
  const [syncingNovelId, setSyncingNovelId] = useState<string | null>(null);

  const [chapterIndex, setChapterIndex] = useState(0);
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [loadingChapter, setLoadingChapter] = useState(false);
  const [chapterError, setChapterError] = useState('');
  const [initialPara, setInitialPara] = useState(0);
  const [lastFetchedFmt, setLastFetchedFmt] = useState(false);

  const [globalRules, setGlobalRules] = useState<StyleRule[]>(
    () => loadRulesFromLS('nv_gr') || DEF_RULES.map(normR)
  );
  const [novelRulesMap, setNovelRulesMap] = useState<Record<string, StyleRule[] | null>>({});
  const [styleModalOpen, setStyleModalOpen] = useState(false);
  const [styleTargetNovelId, setStyleTargetNovelId] = useState('');
  const [styleSyncNote, setStyleSyncNote] = useState('');

  const [formModal, setFormModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit' | 'connection';
    novel?: Novel | null;
  }>({ open: false, mode: 'add', novel: null });

  const [adminPrompt, setAdminPrompt] = useState<{
    open: boolean;
    reason: string;
    onConfirm: (key: string) => void;
  } | null>(null);
  const [adminInput, setAdminInput] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  // Refs for reading time & progress sync
  const isPlayingRef = useRef(false);
  const lastActivityRef = useRef(Date.now());
  const pendSecsRef = useRef(0);
  const activeParaRef = useRef(1);
  const lastSentRef = useRef({ tab: '', para: -1 });
  const saveTimersRef = useRef<Record<string, number>>({});

  const activeNovel = useMemo(
    () => novels.find((n) => n.id === activeNovelId) || novels[0] || null,
    [novels, activeNovelId]
  );

  const activeRules = useMemo(() => {
    const id = activeNovel?.id || '';
    const custom = id ? novelRulesMap[id] ?? loadRulesFromLS('nv_nr_' + id) : null;
    return custom || globalRules;
  }, [activeNovel?.id, novelRulesMap, globalRules]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? '' : cur));
    }, 3200);
  }, []);

  // Apply theme & typography CSS vars
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.classList.toggle('dark', prefs.theme === 'dark');
    root.style.setProperty('--fs', `${prefs.size}px`);
    root.style.setProperty('--lh', String(prefs.lh));
    root.style.setProperty('--ff', FONT_MAP[prefs.font] || FONT_MAP.Lora);
  }, [prefs]);

  const handleChangePref = useCallback(
    <K extends keyof ReaderPrefs>(key: K, val: ReaderPrefs[K]) => {
      setPrefs((prev) => {
        const next = { ...prev, [key]: val };
        savePrefs(next);
        return next;
      });
    },
    []
  );

  // Flush reading progress & time to Sheet
  const flushProgress = useCallback(
    (keepalive = false) => {
      if (page !== 'reader' || !activeNovel || !chapters[chapterIndex] || !paragraphs.length) {
        return;
      }
      const c = chapters[chapterIndex];
      const para = activeParaRef.current || 1;
      const pos = {
        tab: c.id,
        title: c.title,
        para,
        ts: Date.now(),
        docId: c.sourceDocId || activeNovel.id,
      };
      saveLocalPos(activeNovel.id, pos);

      const secs = pendSecsRef.current;
      if (!secs && lastSentRef.current.tab === c.id && lastSentRef.current.para === para) {
        return;
      }
      pendSecsRef.current = 0;
      lastSentRef.current = { tab: c.id, para };

      setNovels((prev) =>
        prev.map((n) =>
          n.id === activeNovel.id ? { ...n, secs: (n.secs || 0) + secs, pos } : n
        )
      );

      apiGet(
        {
          action: 'progress',
          tab: c.id,
          title: c.title,
          para,
          secs,
          docId: c.sourceDocId || activeNovel.id,
        },
        activeNovel.id,
        keepalive
      ).catch(() => {
        pendSecsRef.current += secs;
      });
    },
    [activeNovel, chapterIndex, chapters, page, paragraphs.length]
  );

  // Activity & interval timers for reading duration
  useEffect(() => {
    const bump = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ['scroll', 'touchstart', 'pointerdown', 'keydown'] as const;
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));

    const secTimer = window.setInterval(() => {
      if (
        page === 'reader' &&
        document.visibilityState === 'visible' &&
        chapters.length > 0 &&
        (isPlayingRef.current || Date.now() - lastActivityRef.current < 60000)
      ) {
        pendSecsRef.current += 5;
      }
    }, 5000);

    const flushTimer = window.setInterval(() => flushProgress(false), 30000);
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushProgress(true);
    };
    const onPageHide = () => flushProgress(true);

    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      window.clearInterval(secTimer);
      window.clearInterval(flushTimer);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [chapters.length, flushProgress, page]);

  // Load styles from Apps Script for a given novel
  const loadRemoteStyles = useCallback((novelId: string) => {
    if (!novelId) return;
    apiGet<{ global?: string; novel?: string }>({ action: 'styles' }, novelId)
      .then((res) => {
        if (!res.ok) return;
        if (res.global) {
          try {
            const arr = JSON.parse(res.global);
            if (Array.isArray(arr)) {
              const norm = arr.map(normR);
              setGlobalRules(norm);
              saveRulesToLS('nv_gr', norm);
            }
          } catch {
            // ignore bad JSON
          }
        }
        if (res.novel) {
          try {
            const arr = JSON.parse(res.novel);
            const norm = Array.isArray(arr) ? arr.map(normR) : null;
            setNovelRulesMap((prev) => ({ ...prev, [novelId]: norm }));
            saveRulesToLS('nv_nr_' + novelId, norm);
          } catch {
            // ignore bad JSON
          }
        }
      })
      .catch(() => {});
  }, []);

  // Load initial novel list
  const loadAllNovels = useCallback(async () => {
    setLoadingNovels(true);
    setNovelsError('');
    try {
      const res = await fetchNovels();
      if (res.error) {
        setNovelsError(res.error);
        setLoadingNovels(false);
        return;
      }
      setNovels(res.novels);
      const saved = lsGet('nv_novel');
      const targetId = res.novels.some((n) => n.id === saved)
        ? saved!
        : res.novels[0]?.id || '';
      if (targetId) {
        setActiveNovelId(targetId);
        lsSet('nv_novel', targetId);
        loadRemoteStyles(targetId);
      }
    } catch (e) {
      setNovelsError(
        'Gagal terhubung ke Apps Script: ' + (e instanceof Error ? e.message : String(e))
      );
    } finally {
      setLoadingNovels(false);
    }
  }, [loadRemoteStyles]);

  useEffect(() => {
    loadAllNovels();
  }, [loadAllNovels]);

  // Load chapter list for a novel (including merged continuation Docs)
  const ensureChaptersForNovel = useCallback(
    async (
      novelId: string,
      overrideMeta?: { extraDocs?: string[]; sortChaptersNumeric?: boolean }
    ): Promise<Chapter[]> => {
      setLoadingChapters(true);
      setChaptersError('');
      try {
        const meta = loadNovelMeta(novelId);
        const extraDocs = overrideMeta?.extraDocs ?? meta.extraDocs ?? [];
        const sortNumeric =
          overrideMeta?.sortChaptersNumeric ?? !!meta.sortChaptersNumeric;
        const res = await fetchChapterList(novelId, extraDocs, sortNumeric);
        if (res.error) {
          setChaptersError(res.error);
        }
        if (res.list.length > 0) {
          setChapters(res.list);
          return res.list;
        }
        setChapters([]);
        return [];
      } catch (e) {
        setChaptersError(e instanceof Error ? e.message : String(e));
        setChapters([]);
        return [];
      } finally {
        setLoadingChapters(false);
      }
    },
    []
  );

  // Open a specific chapter in Reader (routing to its sourceDocId when multi-doc)
  const openChapter = useCallback(
    async (novelId: string, list: Chapter[], idx: number, para = 1) => {
      if (!list[idx]) return;
      flushProgress(false);
      setChapterIndex(idx);
      setInitialPara(para);
      activeParaRef.current = para || 1;
      lsSet('nv_ch_' + novelId, String(idx));
      setPage('reader');
      setLoadingChapter(true);
      setChapterError('');

      const custom = novelRulesMap[novelId] ?? loadRulesFromLS('nv_nr_' + novelId);
      const fmt = needFormatting(custom || globalRules);
      setLastFetchedFmt(fmt);

      const targetDocId = list[idx].sourceDocId || novelId;

      try {
        const res = await fetchChapterContent(targetDocId, list[idx].id, fmt);
        if (res.error) {
          setChapterError(res.error);
          setParagraphs([]);
        } else {
          setParagraphs(res.paragraphs);
        }
      } catch (e) {
        setChapterError(e instanceof Error ? e.message : String(e));
        setParagraphs([]);
      } finally {
        setLoadingChapter(false);
      }
    },
    [flushProgress, globalRules, novelRulesMap]
  );

  // Re-fetch chapter if italic rule is enabled after fetching without fmt=1
  useEffect(() => {
    if (
      page === 'reader' &&
      !loadingChapter &&
      activeNovel &&
      chapters[chapterIndex] &&
      needFormatting(activeRules) &&
      !lastFetchedFmt
    ) {
      openChapter(activeNovel.id, chapters, chapterIndex, activeParaRef.current);
    }
  }, [
    activeNovel,
    activeRules,
    chapterIndex,
    chapters,
    lastFetchedFmt,
    loadingChapter,
    openChapter,
    page,
  ]);

  const handleOpenNovelDetail = useCallback(
    async (novelId: string) => {
      flushProgress(false);
      setActiveNovelId(novelId);
      lsSet('nv_novel', novelId);
      loadRemoteStyles(novelId);
      setPage('detail');
      window.scrollTo(0, 0);
      await ensureChaptersForNovel(novelId);
    },
    [ensureChaptersForNovel, flushProgress, loadRemoteStyles]
  );

  const handleQuickReadNovel = useCallback(
    async (novelId: string) => {
      setActiveNovelId(novelId);
      lsSet('nv_novel', novelId);
      loadRemoteStyles(novelId);
      const list = await ensureChaptersForNovel(novelId);
      if (!list.length) {
        setPage('detail');
        return;
      }
      const n = novels.find((x) => x.id === novelId);
      const loc = loadLocalPos(novelId);
      let pos = n?.pos && n.pos.tab ? n.pos : null;
      if (loc && (!pos || (loc.ts || 0) > (pos.ts || 0))) pos = loc;
      let idx = -1;
      let para = 1;
      if (pos) {
        idx = list.findIndex(
          (c) =>
            c.id === pos?.tab &&
            (!pos?.docId || !c.sourceDocId || c.sourceDocId === pos.docId)
        );
        if (idx < 0) idx = list.findIndex((c) => c.id === pos?.tab);
        if (idx < 0) idx = list.findIndex((c) => c.title === pos?.title);
        if (idx >= 0) para = pos.para || 1;
      }
      if (idx < 0) {
        const s = parseInt(lsGet('nv_ch_' + novelId) || '', 10);
        idx = !Number.isNaN(s) && s >= 0 && s < list.length ? s : 0;
      }
      await openChapter(novelId, list, idx, para);
    },
    [ensureChaptersForNovel, loadRemoteStyles, novels, openChapter]
  );

  // Admin key helper using in-app modal instead of window.prompt
  const requestAdminKey = useCallback(
    (reason: string, action: (key: string) => void) => {
      const saved = lsGet('nv_admin') || '';
      if (saved) {
        action(saved);
        return;
      }
      setAdminInput('');
      setAdminPrompt({ open: true, reason, onConfirm: action });
    },
    []
  );

  const handleAddNovel = useCallback(
    async (payload: {
      docUrl: string;
      title: string;
      cover: string;
      bio: string;
      adminKey: string;
    }) => {
      try {
        const res = await addNovelRemote(payload);
        if (!res.ok) {
          if (/Kunci admin/i.test(res.error || '')) lsRemove('nv_admin');
          return { ok: false, error: res.error || 'Gagal menambahkan novel.' };
        }
        const docId = extractDocId(payload.docUrl);
        if (payload.cover || payload.bio || payload.title) {
          saveNovelMeta(docId, {
            cover: payload.cover || undefined,
            bio: payload.bio || undefined,
            customTitle: payload.title || undefined,
            pendingSync: false,
          });
        }
        const nextNovels = filterAndMergeNovels(res.novels || []);
        setNovels(nextNovels);
        showToast('Novel & info berhasil disimpan ke Sheet.');
        await handleOpenNovelDetail(docId);
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error: 'Gagal: ' + (e instanceof Error ? e.message : String(e)),
        };
      }
    },
    [handleOpenNovelDetail, showToast]
  );

  const handleEditNovelMeta = useCallback(
    (
      novelId: string,
      payload: {
        title: string;
        cover: string;
        bio: string;
        extraDocs: string[];
        sortChaptersNumeric: boolean;
      }
    ) => {
      const prev = loadNovelMeta(novelId);
      saveNovelMeta(novelId, {
        ...prev,
        customTitle: payload.title || undefined,
        cover: payload.cover,
        bio: payload.bio,
        extraDocs: payload.extraDocs,
        sortChaptersNumeric: payload.sortChaptersNumeric,
        pendingSync: true,
      });

      const mergedSet = new Set(payload.extraDocs);
      setNovels((list) =>
        list
          .filter((n) => !mergedSet.has(n.id))
          .map((n) =>
            n.id === novelId
              ? {
                  ...n,
                  title: payload.title || n.title,
                  cover: payload.cover,
                  bio: payload.bio,
                  extraDocs: payload.extraDocs,
                  sortChaptersNumeric: payload.sortChaptersNumeric,
                }
              : n
          )
      );

      if (activeNovelId === novelId) {
        ensureChaptersForNovel(novelId, {
          extraDocs: payload.extraDocs,
          sortChaptersNumeric: payload.sortChaptersNumeric,
        });
      }

      showToast('Menyimpan info ke Google Sheet…');

      saveNovelMetaRemote(novelId, payload)
        .then((res) => {
          if (res.ok) {
            saveNovelMeta(novelId, {
              customTitle: payload.title || undefined,
              cover: payload.cover,
              bio: payload.bio,
              extraDocs: payload.extraDocs,
              sortChaptersNumeric: payload.sortChaptersNumeric,
              pendingSync: false,
            });
            if (Array.isArray(res.novels)) {
              setNovels(filterAndMergeNovels(res.novels));
            }
            showToast('Info cover, bio & list doc tersimpan di Sheet.');
          } else if (/Aksi tidak dikenal/i.test(res.error || '')) {
            showToast('Tersimpan lokal (perbarui Code.gs untuk sinkron Sheet).');
          } else {
            showToast('Tersimpan lokal: ' + (res.error || 'gagal sinkron ke Sheet.'));
          }
        })
        .catch(() => {
          showToast('Tersimpan di perangkat ini saja (offline).');
        });
    },
    [activeNovelId, ensureChaptersForNovel, showToast]
  );

  const handleSyncNovel = useCallback(
    (novelId: string) => {
      requestAdminKey('Masukkan Kunci Admin untuk sync bab dari Google Doc:', async (ad) => {
        setSyncingNovelId(novelId);
        try {
          const meta = loadNovelMeta(novelId);
          const docIds = [
            novelId,
            ...(meta.extraDocs || []).filter((id) => id && id !== novelId),
          ];
          const results = await Promise.all(
            docIds.map((id) => apiGet<{ list?: Chapter[] }>({ action: 'sync', admin: ad }, id))
          );

          const badAuth = results.find((r) => !r.ok && /Kunci admin/i.test(r.error || ''));
          if (badAuth) {
            lsRemove('nv_admin');
            showToast(badAuth.error || 'Kunci admin salah.');
            return;
          }

          if (!results[0].ok) {
            showToast(results[0].error || 'Sync gagal.');
            return;
          }

          let totalCount = 0;
          results.forEach((r) => {
            if (r.ok && Array.isArray(r.list)) totalCount += r.list.length;
          });

          if (novelId === activeNovelId) {
            const list = await ensureChaptersForNovel(novelId);
            totalCount = list.length;
          }

          const partialFail = results.slice(1).find((r) => !r.ok);
          if (partialFail) {
            showToast(
              `Sync sebagian (${totalCount} bab). Dokumen lanjutan error: ${partialFail.error || 'gagal'}`
            );
          } else {
            showToast(
              docIds.length > 1
                ? `Sync selesai: ${totalCount} bab (${docIds.length} dokumen).`
                : `Sync selesai: ${totalCount} bab.`
            );
          }
        } catch (e) {
          showToast('Gagal sync: ' + (e instanceof Error ? e.message : String(e)));
        } finally {
          setSyncingNovelId(null);
        }
      });
    },
    [activeNovelId, ensureChaptersForNovel, requestAdminKey, showToast]
  );

  const handleDeleteNovel = useCallback(
    async (novelId: string) => {
      return new Promise<void>((resolve) => {
        requestAdminKey('Masukkan Kunci Admin untuk menghapus novel:', async (ad) => {
          try {
            const res = await apiGet<{ novels?: Novel[] }>(
              { action: 'remove', admin: ad },
              novelId
            );
            if (!res.ok) {
              if (/Kunci admin/i.test(res.error || '')) lsRemove('nv_admin');
              showToast(res.error || 'Gagal menghapus novel.');
              resolve();
              return;
            }
            const nextNovels = filterAndMergeNovels(res.novels || []);
            setNovels(nextNovels);
            if (activeNovelId === novelId) {
              const nextId = nextNovels[0]?.id || '';
              setActiveNovelId(nextId);
              if (nextId) lsSet('nv_novel', nextId);
            }
            showToast('Novel dihapus dari perpustakaan.');
          } catch (e) {
            showToast('Gagal menghapus: ' + (e instanceof Error ? e.message : String(e)));
          }
          resolve();
        });
      });
    },
    [activeNovelId, requestAdminKey, showToast]
  );

  // Sync style rules to Apps Script (debounced)
  const syncRulesToSheet = useCallback(
    (scope: 'global' | 'novel', docId: string, data: StyleRule[] | null) => {
      setStyleSyncNote('Menyimpan…');
      window.clearTimeout(saveTimersRef.current[scope]);
      saveTimersRef.current[scope] = window.setTimeout(() => {
        apiPost({
          action: 'setstyles',
          scope,
          doc: docId,
          json: JSON.stringify(data),
        })
          .then((r) => {
            setStyleSyncNote(
              r.ok ? 'Tersimpan & disinkron ke Sheet.' : 'Gagal sinkron: ' + r.error
            );
          })
          .catch(() => {
            setStyleSyncNote('Tersimpan di perangkat ini saja (sinkron gagal).');
          });
      }, 600);
    },
    []
  );

  const handleUpdateGlobalRules = useCallback(
    (rules: StyleRule[]) => {
      setGlobalRules(rules);
      saveRulesToLS('nv_gr', rules);
      syncRulesToSheet('global', activeNovelId, rules);
    },
    [activeNovelId, syncRulesToSheet]
  );

  const handleUpdateNovelRules = useCallback(
    (novelId: string, rules: StyleRule[] | null) => {
      setNovelRulesMap((prev) => ({ ...prev, [novelId]: rules }));
      saveRulesToLS('nv_nr_' + novelId, rules);
      syncRulesToSheet('novel', novelId, rules);
    },
    [syncRulesToSheet]
  );

  const openStyleSettingsFor = useCallback(
    (novelId?: string) => {
      const target = novelId || activeNovelId || novels[0]?.id || '';
      setStyleTargetNovelId(target);
      setStyleSyncNote('');
      if (target) loadRemoteStyles(target);
      setStyleModalOpen(true);
    },
    [activeNovelId, loadRemoteStyles, novels]
  );

  const styleTargetRules = useMemo(() => {
    if (!styleTargetNovelId) return null;
    if (styleTargetNovelId in novelRulesMap) return novelRulesMap[styleTargetNovelId];
    return loadRulesFromLS('nv_nr_' + styleTargetNovelId);
  }, [novelRulesMap, styleTargetNovelId]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--tx)]">
      {page === 'home' && (
        <HomePage
          novels={novels}
          activeNovelId={activeNovelId}
          loading={loadingNovels}
          error={novelsError}
          theme={prefs.theme}
          syncingNovelId={syncingNovelId}
          onChangeTheme={(t) => handleChangePref('theme', t)}
          onOpenNovelDetail={handleOpenNovelDetail}
          onQuickReadNovel={handleQuickReadNovel}
          onOpenAddNovel={() => setFormModal({ open: true, mode: 'add' })}
          onOpenEditNovel={(n) => setFormModal({ open: true, mode: 'edit', novel: n })}
          onOpenStyleSettings={openStyleSettingsFor}
          onOpenConnectionSettings={() => setFormModal({ open: true, mode: 'connection' })}
          onSyncNovel={handleSyncNovel}
          onDeleteNovel={handleDeleteNovel}
          onRetryLoad={loadAllNovels}
        />
      )}

      {page === 'detail' && activeNovel && (
        <NovelDetailPage
          novel={activeNovel}
          chapters={chapters}
          loadingChapters={loadingChapters}
          error={chaptersError}
          syncing={syncingNovelId === activeNovel.id}
          onBack={() => {
            setPage('home');
            window.scrollTo(0, 0);
          }}
          onStartReading={(idx) => {
            const loc = loadLocalPos(activeNovel.id);
            const pos =
              loc && (!activeNovel.pos || (loc.ts || 0) > (activeNovel.pos.ts || 0))
                ? loc
                : activeNovel.pos;
            const para =
              pos &&
              chapters[idx] &&
              (pos.tab === chapters[idx].id || pos.title === chapters[idx].title) &&
              (!pos.docId ||
                !chapters[idx].sourceDocId ||
                pos.docId === chapters[idx].sourceDocId)
                ? pos.para || 1
                : 1;
            openChapter(activeNovel.id, chapters, idx, para);
          }}
          onEditNovel={() =>
            setFormModal({ open: true, mode: 'edit', novel: activeNovel })
          }
          onOpenStyleSettings={() => openStyleSettingsFor(activeNovel.id)}
          onSyncNovel={() => handleSyncNovel(activeNovel.id)}
        />
      )}

      {page === 'reader' && activeNovel && (
        <ChapterReaderPage
          novel={activeNovel}
          chapters={chapters}
          chapterIndex={chapterIndex}
          paragraphs={paragraphs}
          loadingChapter={loadingChapter}
          chapterError={chapterError}
          initialPara={initialPara}
          prefs={prefs}
          activeRules={activeRules}
          onChangePref={handleChangePref}
          onNavigateChapter={(nextIdx) =>
            openChapter(activeNovel.id, chapters, nextIdx, 1)
          }
          onBackToDetail={() => {
            flushProgress(false);
            setPage('detail');
            window.scrollTo(0, 0);
          }}
          onOpenStyleSettings={() => openStyleSettingsFor(activeNovel.id)}
          onReportActivePara={(para) => {
            activeParaRef.current = para;
          }}
          onPlayingStateChange={(p) => {
            isPlayingRef.current = p;
          }}
        />
      )}

      {/* Add / Edit / Connection Modal */}
      <NovelFormModal
        open={formModal.open}
        mode={formModal.mode}
        novel={formModal.novel}
        onClose={() => setFormModal({ open: false, mode: 'add', novel: null })}
        onAddNovel={handleAddNovel}
        onEditNovelMeta={handleEditNovelMeta}
        onConnectionSaved={loadAllNovels}
      />

      {/* Global & Per-Novel Style Rules Modal */}
      <StyleRulesModal
        open={styleModalOpen}
        theme={prefs.theme}
        novels={novels}
        selectedNovelId={styleTargetNovelId}
        onSelectNovelId={(id) => {
          setStyleTargetNovelId(id);
          loadRemoteStyles(id);
        }}
        globalRules={globalRules}
        novelRules={styleTargetRules}
        syncNote={styleSyncNote}
        onUpdateGlobalRules={handleUpdateGlobalRules}
        onUpdateNovelRules={handleUpdateNovelRules}
        onClose={() => setStyleModalOpen(false)}
      />

      {/* In-App Admin Key Prompt Modal */}
      {adminPrompt?.open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAdminPrompt(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const k = adminInput.trim();
              if (!k) return;
              lsSet('nv_admin', k);
              const fn = adminPrompt.onConfirm;
              setAdminPrompt(null);
              fn(k);
            }}
            className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--bd)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-base">
                <KeyRound className="w-4 h-4 text-[var(--pri)]" />
                <span>Kunci Admin</span>
              </div>
              <button
                type="button"
                onClick={() => setAdminPrompt(null)}
                className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[var(--mut)]">{adminPrompt.reason}</p>
            <input
              type="password"
              autoFocus
              value={adminInput}
              onChange={(e) => setAdminInput(e.target.value)}
              placeholder="ADMIN_KEY dari Code.gs"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
              required
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAdminPrompt(null)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--bd)] text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold"
              >
                Lanjutkan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Subtle Toast */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[80] max-w-[90vw] truncate px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--bd)] shadow-xl text-xs sm:text-sm font-semibold">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
