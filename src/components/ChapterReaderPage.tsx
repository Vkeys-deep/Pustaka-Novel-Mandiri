import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Heart,
  Laugh,
  List,
  Music2,
  Palette,
  Pause,
  Play,
  Settings,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  Chapter,
  ChapterReactionKey,
  Novel,
  ReaderPrefs,
  ReaderUnit,
  SavedQuote,
  StyleRule,
  ThemeMode,
} from '../types/novel';
import {
  loadChapterReaction,
  loadSavedQuotes,
  saveChapterReaction,
  saveQuotesList,
} from '../lib/api';
import {
  AMBIENT_LABELS,
  AmbientPreset,
  ambientEngine,
} from '../lib/ambient';
import {
  buildRuleVarsStyle,
  chunkText,
  compileRules,
  sayOf,
  segmentParagraph,
} from '../lib/rules';
import {
  LAB_MAP,
  PIPER,
  VOICE_STYLE,
  clearPiperCache,
  gapAfter,
  getPiperError,
  isPiperFailed,
  pickVoiceName,
  playPiperUnit,
  resetPiperFlag,
  stopAudio,
  unlockAudio,
} from '../lib/tts';

interface ChapterReaderPageProps {
  novel: Novel;
  chapters: Chapter[];
  chapterIndex: number;
  paragraphs: string[];
  loadingChapter: boolean;
  chapterError: string;
  initialPara: number;
  prefs: ReaderPrefs;
  activeRules: StyleRule[];
  onChangePref: <K extends keyof ReaderPrefs>(key: K, val: ReaderPrefs[K]) => void;
  onNavigateChapter: (nextIndex: number, autoplay?: boolean) => void;
  onBackToDetail: () => void;
  onOpenStyleSettings: () => void;
  onReportActivePara: (para: number) => void;
  onPlayingStateChange: (playing: boolean) => void;
}

const RATES = [0.8, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.5];

const REACTION_ITEMS: {
  key: ChapterReactionKey;
  label: string;
  Icon: typeof Heart;
}[] = [
  { key: 'like', label: 'Suka', Icon: Heart },
  { key: 'hype', label: 'Seru', Icon: Flame },
  { key: 'laugh', label: 'Ngakak', Icon: Laugh },
  { key: 'shock', label: 'Tegang', Icon: Zap },
  { key: 'sad', label: 'Terharu', Icon: Sparkles },
];

export function ChapterReaderPage({
  novel,
  chapters,
  chapterIndex,
  paragraphs,
  loadingChapter,
  chapterError,
  initialPara,
  prefs,
  activeRules,
  onChangePref,
  onNavigateChapter,
  onBackToDetail,
  onOpenStyleSettings,
  onReportActivePara,
  onPlayingStateChange,
}: ChapterReaderPageProps) {
  const [immersive, setImmersive] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chapters' | 'quotes'>('chapters');
  const [showSettings, setShowSettings] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [activeUnitIdx, setActiveUnitIdx] = useState(0);
  const [paraCount, setParaCount] = useState(0);
  const [sliderVal, setSliderVal] = useState(0);
  const [ttsStatus, setTtsStatus] = useState('');
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [scrollProgress, setScrollProgress] = useState(0);

  // Anti-boredom engagement states
  const [ambientPreset, setAmbientPreset] = useState<AmbientPreset>('off');
  const [ambientVolume, setAmbientVolume] = useState(0.45);
  const [selectedQuoteText, setSelectedQuoteText] = useState('');
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>(() =>
    loadSavedQuotes(novel.id)
  );
  const [justSavedQuote, setJustSavedQuote] = useState(false);
  const [reaction, setReaction] = useState<ChapterReactionKey | null>(null);

  const textContainerRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const unitsRef = useRef<ReaderUnit[]>([]);
  const tokenRef = useRef(0);
  const playingRef = useRef(false);
  const uiRef = useRef(0);
  const lastPRef = useRef<HTMLElement | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const slidingRef = useRef(false);
  const slidingTimeoutRef = useRef<number | undefined>(undefined);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const currentChapter = chapters[chapterIndex];

  const estReadMins = useMemo(() => {
    const words = paragraphs.join(' ').trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 220));
  }, [paragraphs]);

  const ruleVars = useMemo(
    () => buildRuleVarsStyle(activeRules, prefs.theme),
    [activeRules, prefs.theme]
  );

  useEffect(() => {
    setSavedQuotes(loadSavedQuotes(novel.id));
  }, [novel.id]);

  const chapterReactionKey = currentChapter
    ? `${
        currentChapter.sourceDocId && currentChapter.sourceDocId !== novel.id
          ? `${currentChapter.sourceDocId}_`
          : ''
      }${currentChapter.id}`
    : '';

  useEffect(() => {
    if (chapterReactionKey) {
      setReaction(loadChapterReaction(novel.id, chapterReactionKey));
    }
  }, [novel.id, chapterReactionKey]);

  useEffect(() => {
    onPlayingStateChange(playing);
  }, [playing, onPlayingStateChange]);

  // Ambient soundscape lifecycle
  useEffect(() => {
    ambientEngine.play(ambientPreset, ambientVolume);
  }, [ambientPreset, ambientVolume]);

  useEffect(() => {
    return () => {
      ambientEngine.stop();
    };
  }, []);

  // Load browser speech synthesis voices
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const loadVoices = () => {
      const all = speechSynthesis.getVoices();
      const id = all.filter((v) => /^id|^in/i.test(v.lang));
      setBrowserVoices(id.length ? id : all);
    };
    loadVoices();
    speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Listen for text selection so readers can save favorite quotes
  useEffect(() => {
    const onSelectionChange = () => {
      const sel = window.getSelection();
      const text = sel ? sel.toString().trim() : '';
      if (
        text.length >= 10 &&
        text.length <= 420 &&
        sel?.anchorNode &&
        textContainerRef.current?.contains(sel.anchorNode)
      ) {
        setSelectedQuoteText(text);
        setJustSavedQuote(false);
      } else if (!text) {
        setSelectedQuoteText('');
      }
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const acquireWakeLock = useCallback(async (on: boolean) => {
    try {
      if (on && 'wakeLock' in navigator) {
        wakeLockRef.current = await navigator.wakeLock.request('screen');
      } else if (!on && wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      // ignore
    }
  }, []);

  const clearMark = useCallback(() => {
    const box = textContainerRef.current;
    if (!box) return;
    box.querySelectorAll('.u.on').forEach((el) => el.classList.remove('on'));
    box.querySelectorAll('p.reading').forEach((el) => el.classList.remove('reading'));
    lastPRef.current = null;
  }, []);

  const centerEl = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const hid = document.body.dataset.immersive === '1';
    const h = hid ? 0 : (headerRef.current?.offsetHeight || 56) + 14;
    const pl = hid ? 0 : (dockRef.current?.offsetHeight || 110) + 12;
    const r = el.getBoundingClientRect();
    const area = window.innerHeight - h - pl;
    const top = r.top + window.scrollY - (h + area / 2 - r.height / 2);
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, []);

  const markUnit = useCallback(
    (u: ReaderUnit) => {
      const box = textContainerRef.current;
      if (!box) return;
      box.querySelectorAll('.u.on').forEach((el) => el.classList.remove('on'));
      if (lastPRef.current !== u.p) {
        box.querySelectorAll('p.reading').forEach((el) => el.classList.remove('reading'));
        if (u.p && u.p.tagName === 'P') u.p.classList.add('reading');
      }
      if (u.type !== 'break' && u.el) u.el.classList.add('on');
      if (prefsRef.current.scroll && u.p) {
        const tall = u.p.offsetHeight > window.innerHeight * 0.45;
        const target = tall ? u.el : u.p;
        if (tall || lastPRef.current !== u.p) centerEl(target);
      }
      lastPRef.current = u.p;
      onReportActivePara(u.pi);
    },
    [centerEl, onReportActivePara]
  );

  const stopAll = useCallback(
    (quiet = false) => {
      playingRef.current = false;
      setPlaying(false);
      if (!quiet) setKeepPlaying(false);
      tokenRef.current++;
      stopAudio();
      clearMark();
      uiRef.current = 0;
      setActiveUnitIdx(0);
      acquireWakeLock(false);
    },
    [acquireWakeLock, clearMark]
  );

  const speakRef = useRef<(tk: number) => void>(() => {});

  const startFrom = useCallback(
    (idx: number) => {
      const units = unitsRef.current;
      if (!units.length) return;
      stopAudio();
      tokenRef.current++;
      const clamped = Math.max(0, Math.min(idx, units.length - 1));
      uiRef.current = clamped;
      setActiveUnitIdx(clamped);
      if (units[clamped]) setSliderVal(Math.max(0, units[clamped].pi - 1));
      playingRef.current = true;
      setPlaying(true);
      setKeepPlaying(true);
      acquireWakeLock(true);
      unlockAudio(prefsRef.current.voice, prefsRef.current.dvoice);
      speakRef.current(tokenRef.current);
    },
    [acquireWakeLock]
  );

  const pauseReading = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    setKeepPlaying(false);
    tokenRef.current++;
    stopAudio();
    acquireWakeLock(false);
  }, [acquireWakeLock]);

  useEffect(() => {
    speakRef.current = (tk: number) => {
      const units = unitsRef.current;
      if (tk !== tokenRef.current || !playingRef.current) return;
      if (uiRef.current >= units.length) {
        playingRef.current = false;
        setPlaying(false);
        setKeepPlaying(false);
        acquireWakeLock(false);
        clearMark();
        if (prefsRef.current.auto && chapterIndex < chapters.length - 1) {
          setKeepPlaying(true);
          window.setTimeout(() => {
            onNavigateChapter(chapterIndex + 1, true);
          }, 900);
        }
        return;
      }

      const idx = uiRef.current;
      const u = units[idx];
      setActiveUnitIdx(idx);
      setSliderVal(Math.max(0, u.pi - 1));
      markUnit(u);

      if (u.type === 'break' || !u.say || !/[\p{L}\p{N}]/u.test(u.say)) {
        const wait =
          u.type === 'break' ? 900 : /…|\.{2,}/.test(u.say || '') ? 650 : 50;
        window.setTimeout(() => {
          if (tk === tokenRef.current && playingRef.current) {
            uiRef.current = idx + 1;
            speakRef.current(tk);
          }
        }, wait);
        return;
      }

      const st =
        VOICE_STYLE[u.type === 'skip' ? 'narr' : u.type] || VOICE_STYLE.narr;
      const p = prefsRef.current;
      const voiceName = pickVoiceName(u, p.voice, p.dvoice, browserVoices);

      if (voiceName === PIPER) {
        playPiperUnit(
          units,
          idx,
          p.rate,
          st,
          p.voice,
          p.dvoice,
          browserVoices,
          () => tk === tokenRef.current && playingRef.current,
          (msg) => setTtsStatus(msg),
          () => {
            setTtsStatus('');
            if (tk === tokenRef.current) {
              uiRef.current = idx;
              speakRef.current(tk);
            }
          },
          () => {
            setTtsStatus('');
            if (tk !== tokenRef.current || !playingRef.current) return;
            const g = gapAfter(units, idx, p.rate);
            uiRef.current = idx + 1;
            window.setTimeout(() => speakRef.current(tk), g);
          }
        );
        return;
      }

      const utter = new SpeechSynthesisUtterance(u.say);
      const foundVoice = browserVoices.find((v) => v.name === voiceName) || null;
      if (foundVoice) {
        utter.voice = foundVoice;
        utter.lang = foundVoice.lang;
      } else {
        utter.lang = 'id-ID';
      }
      utter.rate = Math.min(3, p.rate * st.r);
      utter.pitch = st.p;
      (window as unknown as { _activeUtter?: SpeechSynthesisUtterance })._activeUtter =
        utter;
      utter.onend = () => {
        if (tk !== tokenRef.current || !playingRef.current) return;
        const g = gapAfter(units, idx, prefsRef.current.rate);
        uiRef.current = idx + 1;
        window.setTimeout(() => speakRef.current(tk), g);
      };
      utter.onerror = (ev) => {
        if (tk !== tokenRef.current) return;
        if (ev.error === 'canceled' || ev.error === 'interrupted') return;
        uiRef.current = idx + 1;
        speakRef.current(tk);
      };
      speechSynthesis.speak(utter);
    };
  }, [
    acquireWakeLock,
    browserVoices,
    chapterIndex,
    chapters.length,
    clearMark,
    markUnit,
    onNavigateChapter,
  ]);

  // Build paragraph DOM & TTS unit list
  useEffect(() => {
    const box = textContainerRef.current;
    if (!box || loadingChapter) return;

    const wasPlaying = playingRef.current;
    if (wasPlaying) pauseReading();

    const compiled = compileRules(activeRules);
    box.innerHTML = '';
    const newUnits: ReaderUnit[] = [];
    let pi = 0;

    paragraphs.forEach((txt) => {
      pi += 1;
      const currentPi = pi;
      const sg = segmentParagraph(txt, compiled);
      if (sg.brk) {
        const div = document.createElement('div');
        div.className = 'brk';
        div.dataset.pi = String(currentPi);
        div.textContent = '✦ ✦ ✦';
        box.appendChild(div);
        newUnits.push({
          el: div,
          p: div,
          type: 'break',
          say: '',
          segId: 'brk',
          pi: currentPi,
        });
        return;
      }

      const p = document.createElement('p');
      p.dataset.pi = String(currentPi);
      const nonEmpty = sg.toks.filter((t) => t.x.trim());
      const pr =
        sg.para ||
        (nonEmpty.length === 1 && nonEmpty[0].r?.cardStyle !== 'none'
          ? nonEmpty[0].r
          : null);
      const cardStyle = pr && pr.cardStyle !== 'none' ? pr.cardStyle : 'none';
      let badgeHasEmoji = false;
      if (cardStyle !== 'none' && pr) {
        p.className = `rule-card-${cardStyle}`;
        p.style.setProperty('--cc', pr.color ? `var(--c_${pr.id})` : 'var(--pri)');
        if (pr.label) {
          const badge = document.createElement('span');
          badge.className = 'rule-badge';
          badge.textContent = pr.emoji ? `${pr.emoji} ${pr.label}` : pr.label;
          badgeHasEmoji = !!pr.emoji;
          p.appendChild(badge);
        }
      }

      sg.toks.forEach((t, tokIdx) => {
        if (!t.r && !t.x.trim()) {
          p.appendChild(document.createTextNode(t.x));
          return;
        }
        const r = t.r;
        const s = document.createElement('span');
        let cl = 'seg';
        if (r) {
          if (r.color) {
            cl += ' rc';
            s.style.setProperty('--c', `var(--c_${r.id})`);
          }
          if (r.bg || (r.cardStyle !== 'none' && cardStyle === 'none')) {
            cl += ' rb';
            s.style.setProperty(
              '--b',
              r.bg
                ? `var(--b_${r.id})`
                : 'color-mix(in srgb, var(--mut) 18%, transparent)'
            );
          }
          if (r.size && r.size !== 100) {
            cl += ' rs';
            s.style.setProperty('--fs2', `${r.size}%`);
          }
          if (r.bold) cl += ' rB';
          if (r.italic) cl += ' rI';
          if (r.emoji && !badgeHasEmoji) {
            const em = document.createElement('span');
            em.className = 'rule-emoji';
            em.setAttribute('aria-hidden', 'true');
            em.textContent = r.emoji;
            s.appendChild(em);
          }
        }
        s.className = cl;
        const segId = `${currentPi}-${tokIdx}`;
        const parts = chunkText(t.x);
        parts.forEach((c, ci) => {
          const u = document.createElement('span');
          u.className = 'u';
          u.textContent = c;
          s.appendChild(u);
          const v = r ? r.voice || 'narr' : 'narr';
          const unitIdx = newUnits.length;
          u.ondblclick = () => {
            window.getSelection()?.removeAllRanges();
            startFrom(unitIdx);
          };
          newUnits.push({
            el: u,
            p,
            type: v === 'skip' ? 'narr' : v,
            say: sayOf(t, c, ci, parts.length),
            segId,
            pi: currentPi,
          });
        });
        p.appendChild(s);
      });

      box.appendChild(p);
    });

    unitsRef.current = newUnits;
    clearPiperCache();
    setParaCount(pi);

    if (initialPara > 1) {
      const targetUnitIdx = newUnits.findIndex((u) => u.pi === initialPara);
      if (targetUnitIdx >= 0) {
        uiRef.current = targetUnitIdx;
        setActiveUnitIdx(targetUnitIdx);
        setSliderVal(initialPara - 1);
      }
      const el = box.querySelector(`[data-pi="${initialPara}"]`) as HTMLElement | null;
      if (el) {
        requestAnimationFrame(() => el.scrollIntoView({ block: 'center' }));
      }
    } else {
      uiRef.current = 0;
      setActiveUnitIdx(0);
      setSliderVal(0);
      window.scrollTo(0, 0);
    }

    if (keepPlaying && newUnits.length > 0) {
      startFrom(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paragraphs, activeRules, loadingChapter]);

  useEffect(() => {
    return () => {
      stopAll(false);
    };
  }, [stopAll]);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const h = document.documentElement;
        const max = Math.max(1, h.scrollHeight - h.clientHeight);
        const ratio = Math.min(1, Math.max(0, window.scrollY / max));
        setScrollProgress(ratio);

        if (!playingRef.current && !slidingRef.current && paraCount > 0) {
          setSliderVal(Math.round(ratio * (paraCount - 1)));
        }

        const midEl = document.elementFromPoint(
          window.innerWidth / 2,
          window.innerHeight * 0.45
        );
        const pEl = midEl?.closest('[data-pi]') as HTMLElement | null;
        if (pEl?.dataset.pi) {
          onReportActivePara(Number(pEl.dataset.pi));
        }
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [paraCount, onReportActivePara]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !/INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement)?.tagName || '')
      ) {
        e.preventDefault();
        if (playingRef.current) pauseReading();
        else startFrom(uiRef.current);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pauseReading, startFrom]);

  useEffect(() => {
    document.body.dataset.immersive = immersive ? '1' : '0';
    return () => {
      delete document.body.dataset.immersive;
    };
  }, [immersive]);

  const handleTogglePlay = () => {
    if (playing) pauseReading();
    else startFrom(uiRef.current);
  };

  const handleSkipParagraph = (dir: -1 | 1) => {
    const units = unitsRef.current;
    if (!units.length) return;
    const p0 = units[uiRef.current]?.p || null;
    let i = uiRef.current;
    if (dir > 0) {
      while (i < units.length && units[i].p === p0) i++;
    } else {
      while (i > 0 && units[i].p === p0) i--;
      const pp = units[i]?.p;
      while (i > 0 && units[i - 1].p === pp) i--;
    }
    i = Math.max(0, Math.min(i, units.length - 1));
    if (playing) startFrom(i);
    else {
      uiRef.current = i;
      setActiveUnitIdx(i);
      setSliderVal(Math.max(0, units[i].pi - 1));
      markUnit(units[i]);
    }
  };

  const handleCycleRate = () => {
    const idx = RATES.findIndex((r) => r > prefs.rate + 1e-6);
    const next = idx < 0 ? RATES[0] : RATES[idx];
    onChangePref('rate', next);
    if (playingRef.current) startFrom(uiRef.current);
  };

  const handleSeek = (val: number) => {
    slidingRef.current = true;
    window.clearTimeout(slidingTimeoutRef.current);
    slidingTimeoutRef.current = window.setTimeout(() => {
      slidingRef.current = false;
    }, 600);
    setSliderVal(val);
    const units = unitsRef.current;
    const i = units.findIndex((u) => u.pi === val + 1);
    if (i < 0) return;
    if (playing) {
      startFrom(i);
    } else {
      uiRef.current = i;
      setActiveUnitIdx(i);
      const u = units[i];
      const box = textContainerRef.current;
      if (box) {
        box.querySelectorAll('p.reading').forEach((e) => e.classList.remove('reading'));
        if (u.p && u.p.tagName === 'P') u.p.classList.add('reading');
      }
      lastPRef.current = u.p;
      centerEl(u.p);
      onReportActivePara(u.pi);
    }
  };

  const handleSaveQuote = () => {
    if (!selectedQuoteText || !currentChapter) return;
    const next: SavedQuote[] = [
      {
        id: 'q' + Date.now(),
        novelId: novel.id,
        chapterTitle: currentChapter.title,
        chapterIndex,
        text: selectedQuoteText,
        ts: Date.now(),
      },
      ...savedQuotes,
    ];
    setSavedQuotes(next);
    saveQuotesList(novel.id, next);
    setJustSavedQuote(true);
    window.getSelection()?.removeAllRanges();
    window.setTimeout(() => {
      setSelectedQuoteText('');
      setJustSavedQuote(false);
    }, 1400);
  };

  const handleDeleteQuote = (id: string) => {
    const next = savedQuotes.filter((q) => q.id !== id);
    setSavedQuotes(next);
    saveQuotesList(novel.id, next);
  };

  const handleReact = (key: ChapterReactionKey) => {
    if (!chapterReactionKey) return;
    const next = reaction === key ? null : key;
    setReaction(next);
    saveChapterReaction(novel.id, chapterReactionKey, next);
  };

  const handleMainTap = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, select, a, input')) return;
    if (String(window.getSelection())) return;
    setImmersive((prev) => !prev);
  };

  const activeUnit = unitsRef.current[activeUnitIdx];
  const speakableUnits = unitsRef.current.filter((u) => u.type !== 'break');
  const currentSpeakablePos = unitsRef.current
    .slice(0, activeUnitIdx)
    .filter((u) => u.type !== 'break').length;

  const statusText = ttsStatus
    ? ttsStatus
    : activeUnit
    ? `${LAB_MAP[activeUnit.type] || 'Narasi'} · ${Math.min(
        currentSpeakablePos + 1,
        Math.max(1, speakableUnits.length)
      )}/${speakableUnits.length}${
        isPiperFailed() && (prefs.voice === PIPER || prefs.dvoice === PIPER)
          ? ' · suara perangkat'
          : ''
      }`
    : 'Siap membaca';

  return (
    <div className="min-h-screen pb-40 sm:pb-44 pt-18 sm:pt-20">
      {/* Top 3px Reading Progress Bar */}
      <div
        className="fixed top-0 left-0 right-0 h-[3px] bg-[var(--pri)] z-50 origin-left transition-none pointer-events-none"
        style={{ transform: `scaleX(${scrollProgress})` }}
      />

      {/* Floating Auto-Hiding Top Bar */}
      <header
        ref={headerRef}
        className={`fixed top-2 sm:top-2.5 left-2.5 right-2.5 sm:left-3 sm:right-3 max-w-3xl mx-auto z-40 rounded-2xl border border-[var(--bd)] bg-[var(--surface)]/90 backdrop-blur-md shadow-lg transition-all duration-200 ${
          immersive ? '-translate-y-[140%] opacity-0 pointer-events-none' : ''
        }`}
      >
        <div className="px-2 py-1.5 sm:px-2.5 sm:py-2 flex items-center justify-between gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              stopAll(false);
              onBackToDetail();
            }}
            className="min-w-[38px] min-h-[38px] sm:min-w-[40px] sm:min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-alt)] text-[var(--tx)] transition-colors shrink-0"
            aria-label="Kembali ke detail novel"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              stopAll(false);
              onBackToDetail();
            }}
            className="flex-1 min-w-0 text-left px-1"
          >
            <div className="text-xs sm:text-sm font-bold truncate">{novel.title}</div>
          </button>

          <button
            type="button"
            onClick={() => onChangePref('focusMode', !prefs.focusMode)}
            className={`min-w-[36px] h-9 px-2 sm:px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1 transition-colors shrink-0 ${
              prefs.focusMode
                ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--tx)]'
            }`}
            title="Mode Baca Fokus (redupkan paragraf lain)"
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Fokus</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('chapters');
              setShowDrawer(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-xs font-bold whitespace-nowrap shrink-0 hover:border-[var(--pri)] transition-colors"
          >
            <span>Bab {chapterIndex + 1}</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Reading Card */}
      <main className="max-w-3xl mx-auto px-2.5 sm:px-5" onClick={handleMainTap}>
        <article className="rounded-2xl bg-[var(--surface)] border border-[var(--bd)] px-4 py-5 sm:px-9 sm:py-8 shadow-sm">
          {/* Top Chapter Nav */}
          <div className="flex items-center gap-2 sm:gap-2.5 mb-5 sm:mb-6">
            <button
              type="button"
              disabled={chapterIndex <= 0}
              onClick={() => {
                stopAll(false);
                onNavigateChapter(chapterIndex - 1);
              }}
              className="flex-1 py-2.5 px-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm font-semibold disabled:opacity-35 hover:border-[var(--pri)] transition-colors whitespace-nowrap"
            >
              ← Sebelumnya
            </button>
            <button
              type="button"
              disabled={chapterIndex >= chapters.length - 1}
              onClick={() => {
                stopAll(false);
                onNavigateChapter(chapterIndex + 1);
              }}
              className="flex-1 py-2.5 px-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm font-semibold disabled:opacity-35 hover:border-[var(--pri)] transition-colors whitespace-nowrap"
            >
              Berikutnya →
            </button>
          </div>

          <h1 className="text-lg sm:text-2xl font-bold text-center leading-snug [text-wrap:balance]">
            {currentChapter?.title || 'Memuat…'}
          </h1>
          <p className="text-center text-xs text-[var(--mut)] mt-1.5 mb-4 sm:mb-5 tabular-nums">
            Bab {chapterIndex + 1} dari {chapters.length}
            {!loadingChapter && paragraphs.length > 0 ? ` · ~${estReadMins} mnt baca` : ''}
          </p>

          <hr className="border-[var(--bd)] mb-6" />

          {chapterError && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-500 mb-6">
              {chapterError}
            </div>
          )}

          {loadingChapter && (
            <div className="space-y-3 py-2">
              <div className="h-4 rounded bg-[var(--surface-alt)] animate-pulse w-full" />
              <div className="h-4 rounded bg-[var(--surface-alt)] animate-pulse w-11/12" />
              <div className="h-4 rounded bg-[var(--surface-alt)] animate-pulse w-4/5" />
              <div className="h-4 rounded bg-[var(--surface-alt)] animate-pulse w-full" />
            </div>
          )}

          {/* Segmented Chapter Prose */}
          <div
            ref={textContainerRef}
            style={ruleVars as React.CSSProperties}
            className={`reader-prose ${prefs.color ? 'color' : ''} ${
              prefs.focusMode ? 'focus-mode' : ''
            } ${prefs.dropCap ? 'dropcap' : ''} ${loadingChapter ? 'hidden' : ''}`}
          />

          {/* End-of-Chapter Reaction Bar */}
          {!loadingChapter && paragraphs.length > 0 && (
            <div className="mt-10 pt-6 border-t border-[var(--bd)] space-y-3">
              <p className="text-center text-xs font-semibold text-[var(--mut)]">
                Bagaimana bab ini?
              </p>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {REACTION_ITEMS.map(({ key, label, Icon }) => {
                  const active = reaction === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleReact(key)}
                      className={`py-2.5 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 text-[10px] sm:text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                          : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Bottom Chapter Nav */}
          <div className="flex items-center gap-2 sm:gap-2.5 mt-6 pt-6 border-t border-[var(--bd)]">
            <button
              type="button"
              disabled={chapterIndex <= 0}
              onClick={() => {
                stopAll(false);
                onNavigateChapter(chapterIndex - 1);
              }}
              className="flex-1 py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm font-semibold disabled:opacity-35 hover:border-[var(--pri)] transition-colors whitespace-nowrap"
            >
              ← Sebelumnya
            </button>
            <button
              type="button"
              disabled={chapterIndex >= chapters.length - 1}
              onClick={() => {
                stopAll(false);
                onNavigateChapter(chapterIndex + 1);
              }}
              className="flex-1 py-2.5 sm:py-3 px-3 sm:px-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm font-semibold disabled:opacity-35 hover:border-[var(--pri)] transition-colors whitespace-nowrap"
            >
              Berikutnya →
            </button>
          </div>
        </article>
      </main>

      {/* Floating Save Quote Pill when user selects text */}
      {(selectedQuoteText || justSavedQuote) && (
        <div className="fixed bottom-32 left-1/2 -translate-x-1/2 z-50">
          <button
            type="button"
            onClick={handleSaveQuote}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[var(--pri)] text-white text-xs font-bold shadow-xl hover:bg-[var(--pri-hover)] transition-transform active:scale-95"
          >
            {justSavedQuote ? (
              <>
                <BookmarkCheck className="w-4 h-4" />
                <span>Kutipan Tersimpan!</span>
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" />
                <span>Simpan Kutipan</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Floating Bottom TTS & Navigation Dock */}
      <div
        ref={dockRef}
        className={`fixed left-0 right-0 bottom-2.5 sm:bottom-3 z-40 flex flex-col items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 pointer-events-none transition-all duration-200 ${
          immersive ? 'translate-y-[150%] opacity-0' : ''
        }`}
      >
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-center shadow-lg hover:border-[var(--pri)] transition-colors"
            title="Pengaturan Pembaca"
            aria-label="Pengaturan Pembaca"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerTab('chapters');
              setShowDrawer(true);
            }}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-center shadow-lg hover:border-[var(--pri)] transition-colors"
            title="Daftar Bab & Kutipan"
            aria-label="Daftar Bab & Kutipan"
          >
            <List className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => handleSkipParagraph(-1)}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-center shadow-lg hover:border-[var(--pri)] transition-colors"
            title="Paragraf sebelumnya"
            aria-label="Paragraf sebelumnya"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-[var(--pri)] text-white flex items-center justify-center shadow-xl hover:bg-[var(--pri-hover)] transition-colors"
            title="Putar / Jeda (Spasi)"
            aria-label={playing ? 'Jeda suara' : 'Putar suara'}
          >
            {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => handleSkipParagraph(1)}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-center shadow-lg hover:border-[var(--pri)] transition-colors"
            title="Paragraf berikutnya"
            aria-label="Paragraf berikutnya"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleCycleRate}
            className="h-10 sm:h-11 min-w-[44px] sm:min-w-[48px] px-2.5 sm:px-3 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md text-xs font-bold tabular-nums shadow-lg hover:border-[var(--pri)] transition-colors"
            title="Kecepatan baca"
          >
            {prefs.rate}×
          </button>
        </div>

        {/* Paragraph Scrubber Bar */}
        <div className="pointer-events-auto w-full max-w-lg flex items-center gap-2">
          <button
            type="button"
            disabled={chapterIndex <= 0}
            onClick={() => {
              stopAll(false);
              onNavigateChapter(chapterIndex - 1);
            }}
            className="w-10 h-10 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-center shadow-md disabled:opacity-35 shrink-0"
            title="Bab sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            className="flex-1 h-10 px-3.5 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center gap-2.5 shadow-md"
            title={statusText}
          >
            <span className="text-xs font-bold text-[var(--mut)] tabular-nums w-6 text-right">
              {paraCount > 0 ? sliderVal + 1 : 0}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, paraCount - 1)}
              value={sliderVal}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="flex-1 accent-[var(--pri)] min-w-0 cursor-pointer"
              aria-label="Posisi paragraf"
            />
            <span className="text-xs font-bold text-[var(--mut)] tabular-nums w-6">
              {paraCount}
            </span>
          </div>

          <button
            type="button"
            disabled={chapterIndex >= chapters.length - 1}
            onClick={() => {
              stopAll(false);
              onNavigateChapter(chapterIndex + 1);
            }}
            className="w-10 h-10 rounded-full border border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md flex items-center justify-center shadow-md disabled:opacity-35 shrink-0"
            title="Bab berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chapter List & Saved Quotes Drawer */}
      {showDrawer && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDrawer(false);
          }}
        >
          <div className="w-full sm:max-w-lg max-h-[82vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--bd)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--bd)]">
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg)] border border-[var(--bd)]">
                <button
                  type="button"
                  onClick={() => setDrawerTab('chapters')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    drawerTab === 'chapters'
                      ? 'bg-[var(--surface)] text-[var(--pri)] shadow-xs'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  Daftar Bab ({chapters.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('quotes')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    drawerTab === 'quotes'
                      ? 'bg-[var(--surface)] text-[var(--pri)] shadow-xs'
                      : 'text-[var(--mut)]'
                  }`}
                >
                  Kutipan ({savedQuotes.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {drawerTab === 'chapters' ? (
              <div className="p-3 overflow-y-auto space-y-1">
                {chapters.map((c, idx) => {
                  const isCur = idx === chapterIndex;
                  const multiDoc = (novel.extraDocs?.length || 0) > 0;
                  return (
                    <button
                      key={`${c.sourceDocId || 'main'}-${c.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        setShowDrawer(false);
                        stopAll(false);
                        onNavigateChapter(idx);
                      }}
                      className={`w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                        isCur
                          ? 'bg-[var(--pri-soft)] text-[var(--pri)]'
                          : 'hover:bg-[var(--surface-alt)]'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                          isCur
                            ? 'bg-[var(--pri)] text-white'
                            : 'bg-[var(--bg)] text-[var(--mut)] border border-[var(--bd)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate">{c.title}</div>
                        {(isCur || multiDoc) && (
                          <div className="flex items-center gap-1.5 text-[11px] opacity-85">
                            {multiDoc && <span>Doc {(c.partIndex || 0) + 1}</span>}
                            {multiDoc && isCur && <span aria-hidden="true">·</span>}
                            {isCur && <span>Sedang dibaca</span>}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="p-4 overflow-y-auto space-y-3">
                {savedQuotes.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[var(--mut)]">
                    Belum ada kutipan tersimpan. Sorot/blok kalimat saat membaca untuk
                    menyimpan kutipan favoritmu.
                  </div>
                ) : (
                  savedQuotes.map((q) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] space-y-2"
                    >
                      <p className="text-sm italic leading-relaxed">
                        &ldquo;{q.text}&rdquo;
                      </p>
                      <div className="flex items-center justify-between text-xs text-[var(--mut)]">
                        <button
                          type="button"
                          onClick={() => {
                            setShowDrawer(false);
                            stopAll(false);
                            onNavigateChapter(q.chapterIndex);
                          }}
                          className="font-semibold text-[var(--pri)] hover:underline truncate"
                        >
                          {q.chapterTitle}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuote(q.id)}
                          className="p-1.5 rounded-lg hover:text-red-500"
                          title="Hapus kutipan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Reader Settings Drawer */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSettings(false);
          }}
        >
          <div className="w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--bd)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--bd)]">
              <h3 className="text-base font-bold">Pengaturan Pembaca</h3>
              <button
                type="button"
                onClick={() => setShowSettings(false)}
                className="px-3 py-1.5 rounded-xl border border-[var(--bd)] text-xs font-semibold hover:bg-[var(--surface-alt)]"
              >
                Tutup
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Theme */}
              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-2">
                  Tema
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['light', '☀ Terang'],
                      ['sepia', '📜 Sepia'],
                      ['dark', '🌙 Gelap'],
                    ] as [ThemeMode, string][]
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onChangePref('theme', val)}
                      className={`py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                        prefs.theme === val
                          ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                          : 'border-[var(--bd)] bg-[var(--bg)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ambient Soundscape */}
              <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--bd)] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                    <Music2 className="w-3.5 h-3.5 text-[var(--pri)]" />
                    Suara Latar (Ambien)
                  </span>
                  <span className="text-[11px] text-[var(--mut)]">
                    {AMBIENT_LABELS[ambientPreset]}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(AMBIENT_LABELS) as AmbientPreset[]).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmbientPreset(preset)}
                      className={`py-2 px-1.5 rounded-xl border text-[11px] font-semibold transition-colors ${
                        ambientPreset === preset
                          ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                          : 'border-[var(--bd)] bg-[var(--surface)]'
                      }`}
                    >
                      {AMBIENT_LABELS[preset]}
                    </button>
                  ))}
                </div>
                {ambientPreset !== 'off' && (
                  <div>
                    <div className="flex justify-between text-[11px] text-[var(--mut)] mb-1">
                      <span>Volume ambien</span>
                      <span className="tabular-nums">{Math.round(ambientVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={ambientVolume}
                      onChange={(e) => setAmbientVolume(Number(e.target.value))}
                      className="w-full accent-[var(--pri)]"
                    />
                  </div>
                )}
              </div>

              {/* Font */}
              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  Font baca
                </label>
                <select
                  value={prefs.font}
                  onChange={(e) =>
                    onChangePref('font', e.target.value as ReaderPrefs['font'])
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm font-medium"
                >
                  <option value="Lora">Lora (serif)</option>
                  <option value="Merriweather">Merriweather</option>
                  <option value="Literata">Literata</option>
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans (sans)</option>
                  <option value="Georgia">Georgia</option>
                  <option value="system-ui">Sistem</option>
                </select>
              </div>

              {/* Font Size & Line Height */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-[var(--mut)] mb-1">
                  <span>Ukuran font</span>
                  <span className="tabular-nums">{prefs.size}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={30}
                  step={1}
                  value={prefs.size}
                  onChange={(e) => onChangePref('size', Number(e.target.value))}
                  className="w-full accent-[var(--pri)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-[var(--mut)] mb-1">
                  <span>Jarak baris</span>
                  <span className="tabular-nums">{prefs.lh}</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={2.4}
                  step={0.1}
                  value={prefs.lh}
                  onChange={(e) => onChangePref('lh', Number(e.target.value))}
                  className="w-full accent-[var(--pri)]"
                />
              </div>

              <hr className="border-[var(--bd)]" />

              {/* TTS Speed & Voices */}
              <div>
                <div className="flex justify-between text-xs font-semibold text-[var(--mut)] mb-1">
                  <span>Kecepatan baca suara</span>
                  <span className="tabular-nums">{prefs.rate}×</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={2.5}
                  step={0.05}
                  value={prefs.rate}
                  onChange={(e) => {
                    onChangePref('rate', Number(e.target.value));
                    if (playingRef.current) startFrom(uiRef.current);
                  }}
                  className="w-full accent-[var(--pri)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  Suara narasi
                </label>
                <select
                  value={prefs.voice}
                  onChange={(e) => onChangePref('voice', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm"
                >
                  <option value={PIPER}>
                    Piper — Indonesia (offline, open source)
                  </option>
                  {browserVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  Suara dialog
                </label>
                <select
                  value={prefs.dvoice}
                  onChange={(e) => onChangePref('dvoice', e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm"
                >
                  <option value="">— sama dengan narasi —</option>
                  <option value={PIPER}>
                    Piper — Indonesia (offline, open source)
                  </option>
                  {browserVoices.map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetPiperFlag();
                    setTtsStatus('Piper akan dicoba lagi saat ▶ ditekan');
                    setShowSettings(false);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-[var(--bd)] text-xs font-semibold hover:border-[var(--pri)]"
                >
                  Coba Piper lagi
                </button>
                {isPiperFailed() && (
                  <span className="text-[11px] text-[var(--mut)]">
                    Info: {getPiperError()}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowSettings(false);
                  onOpenStyleSettings();
                }}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm font-semibold hover:border-[var(--pri)] transition-colors"
              >
                <Palette className="w-4 h-4 text-[var(--pri)]" />
                <span>Atur gaya teks (warna, kartu, simbol)…</span>
              </button>

              <div className="space-y-3 pt-1">
                <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
                  <span>Mode Baca Fokus (redupkan paragraf lain)</span>
                  <input
                    type="checkbox"
                    checked={prefs.focusMode}
                    onChange={(e) => onChangePref('focusMode', e.target.checked)}
                    className="w-5 h-5 accent-[var(--pri)]"
                  />
                </label>
                <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
                  <span>Huruf awal besar (Drop Cap)</span>
                  <input
                    type="checkbox"
                    checked={prefs.dropCap}
                    onChange={(e) => onChangePref('dropCap', e.target.checked)}
                    className="w-5 h-5 accent-[var(--pri)]"
                  />
                </label>
                <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
                  <span>Aktifkan gaya teks</span>
                  <input
                    type="checkbox"
                    checked={prefs.color}
                    onChange={(e) => onChangePref('color', e.target.checked)}
                    className="w-5 h-5 accent-[var(--pri)]"
                  />
                </label>
                <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
                  <span>Auto-scroll (teks aktif di tengah)</span>
                  <input
                    type="checkbox"
                    checked={prefs.scroll}
                    onChange={(e) => onChangePref('scroll', e.target.checked)}
                    className="w-5 h-5 accent-[var(--pri)]"
                  />
                </label>
                <label className="flex items-center justify-between text-sm font-semibold cursor-pointer">
                  <span>Lanjut otomatis ke bab berikutnya</span>
                  <input
                    type="checkbox"
                    checked={prefs.auto}
                    onChange={(e) => onChangePref('auto', e.target.checked)}
                    className="w-5 h-5 accent-[var(--pri)]"
                  />
                </label>
              </div>

              <p className="text-[11px] leading-relaxed text-[var(--mut)]">
                Tips: blok kalimat untuk menyimpannya sebagai kutipan favorit. Ketuk layar
                sekali untuk menyembunyikan tombol, ketuk dua kali untuk mulai TTS dari
                kalimat tersebut. Status: <span className="text-[var(--tx)]">{statusText}</span>.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
