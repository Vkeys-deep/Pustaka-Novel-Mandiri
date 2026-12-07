import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  ChevronRight,
  Palette,
  Pencil,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Chapter, Novel } from '../types/novel';
import { formatDuration, loadLocalPos, lsGet } from '../lib/api';
import { CoverArt } from './CoverArt';

interface NovelDetailPageProps {
  novel: Novel;
  chapters: Chapter[];
  loadingChapters: boolean;
  error: string;
  syncing: boolean;
  onBack: () => void;
  onStartReading: (chapterIndex: number) => void;
  onEditNovel: () => void;
  onOpenStyleSettings: () => void;
  onSyncNovel: () => void;
}

export function NovelDetailPage({
  novel,
  chapters,
  loadingChapters,
  error,
  syncing,
  onBack,
  onStartReading,
  onEditNovel,
  onOpenStyleSettings,
  onSyncNovel,
}: NovelDetailPageProps) {
  const [chapterQuery, setChapterQuery] = useState('');
  const [newestFirst, setNewestFirst] = useState(true);
  const [bioExpanded, setBioExpanded] = useState(false);

  const lastPos = useMemo(() => {
    const loc = loadLocalPos(novel.id);
    let pos = novel.pos && novel.pos.tab ? novel.pos : null;
    if (loc && (!pos || (loc.ts || 0) > (pos.ts || 0))) pos = loc;
    if (pos) {
      let idx = chapters.findIndex(
        (c) =>
          c.id === pos?.tab &&
          (!pos?.docId || !c.sourceDocId || c.sourceDocId === pos.docId)
      );
      if (idx < 0) idx = chapters.findIndex((c) => c.id === pos?.tab);
      if (idx < 0) idx = chapters.findIndex((c) => c.title === pos?.title);
      if (idx >= 0) return { idx, title: chapters[idx].title, para: pos.para || 0 };
    }
    const savedIdx = parseInt(lsGet('nv_ch_' + novel.id) || '', 10);
    if (!Number.isNaN(savedIdx) && savedIdx >= 0 && savedIdx < chapters.length) {
      return { idx: savedIdx, title: chapters[savedIdx].title, para: 0 };
    }
    return null;
  }, [novel, chapters]);

  const docCount = 1 + (novel.extraDocs?.length || 0);

  const displayedChapters = useMemo(() => {
    const indexed = chapters.map((c, idx) => ({ ...c, origIndex: idx }));
    const q = chapterQuery.trim().toLowerCase();
    const filtered = q
      ? indexed.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            String(c.origIndex + 1).includes(q)
        )
      : indexed;
    return newestFirst ? [...filtered].reverse() : filtered;
  }, [chapters, chapterQuery, newestFirst]);

  const bioText =
    novel.bio ||
    'Belum ada sinopsis atau bio untuk novel ini. Tambahkan bio dan foto sampul lewat tombol Edit Info.';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--bd)] bg-[var(--surface)]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-2 -ml-2 rounded-xl hover:bg-[var(--surface-alt)] text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Perpustakaan</span>
          </button>

          <span className="text-sm font-semibold truncate text-[var(--mut)] hidden sm:block">
            {novel.title}
          </span>

          <button
            type="button"
            onClick={onOpenStyleSettings}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
          >
            <Palette className="w-3.5 h-3.5 text-[var(--pri)]" />
            <span>Gaya Teks</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto pb-12">
        {/* Atmospheric Banner Header */}
        <section className="relative overflow-hidden border-b border-[var(--bd)] bg-[var(--surface)]">
          {novel.cover ? (
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-cover bg-center blur-2xl scale-110 opacity-25 pointer-events-none"
              style={{ backgroundImage: `url(${novel.cover})` }}
            />
          ) : null}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[var(--surface)]/40 via-[var(--surface)]/80 to-[var(--surface)] pointer-events-none"
          />

          <div className="relative z-10 px-3.5 sm:px-6 py-4 sm:py-8 space-y-4 sm:space-y-6">
            <div className="flex flex-row gap-3.5 sm:gap-5 items-start">
              <div className="w-24 sm:w-36 aspect-[3/4] shrink-0 rounded-xl sm:rounded-2xl overflow-hidden shadow-lg">
                <CoverArt
                  title={novel.title}
                  coverUrl={novel.cover}
                  className="w-full h-full rounded-xl sm:rounded-2xl"
                  size="lg"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-2.5 sm:space-y-3">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-[var(--mut)]">
                  <span>Novel</span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    {docCount > 1 ? `${docCount} Google Docs` : 'Google Docs'}
                  </span>
                </div>

                <h1 className="text-lg sm:text-3xl font-bold leading-snug tracking-tight [text-wrap:balance]">
                  {novel.title}
                </h1>

                {/* Desktop 3-Column Metrics Strip */}
                <div className="hidden sm:grid grid-cols-3 divide-x divide-[var(--bd)] rounded-2xl bg-[var(--bg)]/85 border border-[var(--bd)] py-3 px-2 max-w-md">
                  <div className="px-3 text-center">
                    <div className="text-lg font-bold tabular-nums">
                      {loadingChapters ? '…' : chapters.length}
                    </div>
                    <div className="text-[11px] text-[var(--mut)]">Total Bab</div>
                  </div>
                  <div className="px-3 text-center">
                    <div className="text-lg font-bold tabular-nums whitespace-nowrap">
                      {formatDuration(novel.secs)}
                    </div>
                    <div className="text-[11px] text-[var(--mut)]">Waktu Baca</div>
                  </div>
                  <div className="px-3 text-center">
                    <div className="text-lg font-bold tabular-nums truncate">
                      {lastPos ? `Bab ${lastPos.idx + 1}` : 'Baru'}
                    </div>
                    <div className="text-[11px] text-[var(--mut)]">Terakhir</div>
                  </div>
                </div>

                {/* Desktop Primary & Secondary Actions */}
                <div className="hidden sm:flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={loadingChapters || chapters.length === 0}
                    onClick={() => onStartReading(lastPos ? lastPos.idx : 0)}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold hover:bg-[var(--pri-hover)] disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>
                      {lastPos
                        ? `Lanjut Bab ${lastPos.idx + 1}`
                        : 'Mulai Baca'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onEditNovel}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
                  >
                    <Pencil className="w-4 h-4" />
                    <span>Edit Info &amp; Doc</span>
                  </button>

                  <button
                    type="button"
                    onClick={onSyncNovel}
                    disabled={syncing}
                    className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm font-semibold hover:border-[var(--pri)] disabled:opacity-50 transition-colors whitespace-nowrap"
                    title="Sync bab dari Google Doc"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                    <span>{syncing ? 'Sync…' : 'Sync Bab'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Mobile Metrics Strip */}
            <div className="grid sm:hidden grid-cols-3 divide-x divide-[var(--bd)] rounded-xl bg-[var(--bg)]/85 border border-[var(--bd)] py-2.5 px-1">
              <div className="px-2 text-center">
                <div className="text-sm font-bold tabular-nums">
                  {loadingChapters ? '…' : chapters.length}
                </div>
                <div className="text-[10px] text-[var(--mut)]">Total Bab</div>
              </div>
              <div className="px-2 text-center">
                <div className="text-sm font-bold tabular-nums whitespace-nowrap">
                  {formatDuration(novel.secs)}
                </div>
                <div className="text-[10px] text-[var(--mut)]">Waktu Baca</div>
              </div>
              <div className="px-2 text-center">
                <div className="text-sm font-bold tabular-nums truncate">
                  {lastPos ? `Bab ${lastPos.idx + 1}` : 'Baru'}
                </div>
                <div className="text-[10px] text-[var(--mut)]">Terakhir</div>
              </div>
            </div>

            {/* Mobile Action Row */}
            <div className="flex sm:hidden items-center gap-2">
              <button
                type="button"
                disabled={loadingChapters || chapters.length === 0}
                onClick={() => onStartReading(lastPos ? lastPos.idx : 0)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[var(--pri)] text-white text-xs font-semibold hover:bg-[var(--pri-hover)] disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lastPos ? `Lanjut Bab ${lastPos.idx + 1}` : 'Mulai Baca'}
                </span>
              </button>

              <button
                type="button"
                onClick={onEditNovel}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit &amp; Doc</span>
              </button>

              <button
                type="button"
                onClick={onSyncNovel}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[var(--pri)] disabled:opacity-50 transition-colors whitespace-nowrap"
                title="Sync bab dari Google Doc"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Sync…' : 'Sync'}</span>
              </button>
            </div>

            {/* Bio / Synopsis */}
            <div className="pt-2.5 border-t border-[var(--bd)]">
              <p
                className={`text-xs sm:text-sm leading-relaxed text-[var(--mut)] ${
                  bioExpanded ? '' : 'line-clamp-3'
                }`}
              >
                {bioText}
              </p>
              {bioText.length > 140 && (
                <button
                  type="button"
                  onClick={() => setBioExpanded(!bioExpanded)}
                  className="mt-1 text-xs font-semibold text-[var(--pri)] hover:underline"
                >
                  {bioExpanded ? 'Ringkas' : 'Selengkapnya'}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Chapter List Section */}
        <section className="px-3.5 sm:px-6 pt-5 sm:pt-6 space-y-3.5 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <h2 className="text-base sm:text-lg font-bold tracking-tight tabular-nums">
              Daftar Bab · {chapters.length}
            </h2>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={chapterQuery}
                  onChange={(e) => setChapterQuery(e.target.value)}
                  placeholder="Cari bab…"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                />
              </div>
              <button
                type="button"
                onClick={() => setNewestFirst(!newestFirst)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--bd)] text-xs font-semibold hover:border-[var(--pri)] whitespace-nowrap"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>{newestFirst ? 'Terbaru' : 'Awal'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-500">
              {error}
            </div>
          )}

          {loadingChapters ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="h-14 rounded-xl bg-[var(--surface)] border border-[var(--bd)] animate-pulse"
                />
              ))}
            </div>
          ) : displayedChapters.length === 0 ? (
            <div className="p-8 rounded-2xl border border-dashed border-[var(--bd)] text-center text-sm text-[var(--mut)]">
              {chapterQuery
                ? 'Tidak ada bab yang cocok dengan pencarian.'
                : 'Belum ada bab. Tekan "Sync Bab" untuk membaca tab dari Google Doc.'}
            </div>
          ) : (
            <div className="divide-y divide-[var(--bd)] rounded-2xl border border-[var(--bd)] bg-[var(--surface)] overflow-hidden">
              {displayedChapters.map((c) => {
                const isLast = lastPos?.idx === c.origIndex;
                return (
                  <button
                    key={`${c.sourceDocId || 'main'}-${c.id}-${c.origIndex}`}
                    type="button"
                    onClick={() => onStartReading(c.origIndex)}
                    className={`w-full text-left px-3 sm:px-4 py-3 sm:py-3.5 min-h-[54px] flex items-center gap-3 sm:gap-3.5 hover:bg-[var(--surface-alt)] transition-colors ${
                      isLast ? 'bg-[var(--pri-soft)]' : ''
                    }`}
                  >
                    <span
                      className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-xs font-bold tabular-nums shrink-0 ${
                        isLast
                          ? 'bg-[var(--pri)] text-white'
                          : 'bg-[var(--bg)] text-[var(--mut)] border border-[var(--bd)]'
                      }`}
                    >
                      {c.origIndex + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{c.title}</div>
                      {(isLast || docCount > 1) && (
                        <div className="flex items-center gap-1.5 text-[11px] mt-0.5">
                          {docCount > 1 && (
                            <span className="text-[var(--mut)]">
                              Doc {(c.partIndex || 0) + 1}
                            </span>
                          )}
                          {docCount > 1 && isLast && (
                            <span className="text-[var(--mut)]" aria-hidden="true">
                              ·
                            </span>
                          )}
                          {isLast && (
                            <span className="font-medium text-[var(--pri)] truncate">
                              Terakhir dibaca
                              {lastPos?.para && lastPos.para > 1
                                ? ` · Paragraf ${lastPos.para}`
                                : ''}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--mut)] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
