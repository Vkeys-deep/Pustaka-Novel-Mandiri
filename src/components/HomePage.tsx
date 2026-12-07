import { useMemo, useState } from 'react';
import {
  BookOpen,
  Clock,
  Link2,
  Moon,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import { Novel, ThemeMode } from '../types/novel';
import { formatDuration, loadLocalPos } from '../lib/api';
import { CoverArt } from './CoverArt';

interface HomePageProps {
  novels: Novel[];
  activeNovelId: string;
  loading: boolean;
  error: string;
  theme: ThemeMode;
  syncingNovelId: string | null;
  onChangeTheme: (t: ThemeMode) => void;
  onOpenNovelDetail: (novelId: string) => void;
  onQuickReadNovel: (novelId: string) => void;
  onOpenAddNovel: () => void;
  onOpenEditNovel: (novel: Novel) => void;
  onOpenStyleSettings: (novelId?: string) => void;
  onOpenConnectionSettings: () => void;
  onSyncNovel: (novelId: string) => void;
  onDeleteNovel: (novelId: string) => Promise<void>;
  onRetryLoad: () => void;
}

export function HomePage({
  novels,
  activeNovelId,
  loading,
  error,
  theme,
  syncingNovelId,
  onChangeTheme,
  onOpenNovelDetail,
  onQuickReadNovel,
  onOpenAddNovel,
  onOpenEditNovel,
  onOpenStyleSettings,
  onOpenConnectionSettings,
  onSyncNovel,
  onDeleteNovel,
  onRetryLoad,
}: HomePageProps) {
  const [query, setQuery] = useState('');
  const [confirmDeleteNovel, setConfirmDeleteNovel] = useState<Novel | null>(null);
  const [deleting, setDeleting] = useState(false);

  const getDisplayPos = (n: Novel) => {
    const loc = loadLocalPos(n.id);
    if (loc && (!n.pos || (loc.ts || 0) > (n.pos.ts || 0))) return loc;
    return n.pos || null;
  };

  const totalReadingSecs = useMemo(
    () => novels.reduce((acc, n) => acc + (n.secs || 0), 0),
    [novels]
  );

  const featuredNovel = useMemo(() => {
    if (!novels.length) return null;
    return novels.find((n) => n.id === activeNovelId) || novels[0];
  }, [novels, activeNovelId]);

  const filteredNovels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return novels;
    return novels.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        (n.bio || '').toLowerCase().includes(q)
    );
  }, [novels, query]);

  const handleConfirmDelete = async () => {
    if (!confirmDeleteNovel) return;
    setDeleting(true);
    await onDeleteNovel(confirmDeleteNovel.id);
    setDeleting(false);
    setConfirmDeleteNovel(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Clean Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--bd)] bg-[var(--surface)]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 text-left"
          >
            Pustaka Novel
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAddNovel}
              className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-[var(--pri)] text-white text-xs sm:text-sm font-semibold hover:bg-[var(--pri-hover)] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Novel</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-24 md:pb-8 space-y-5 sm:space-y-8">
        {/* Error Banner */}
        {error && (
          <div className="p-4 rounded-2xl border border-red-500/30 bg-red-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-red-500 font-medium">{error}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenConnectionSettings}
                className="px-3.5 py-2 rounded-xl border border-[var(--bd)] bg-[var(--surface)] text-xs font-semibold"
              >
                Atur Koneksi
              </button>
              <button
                type="button"
                onClick={onRetryLoad}
                className="px-3.5 py-2 rounded-xl bg-[var(--pri)] text-white text-xs font-semibold"
              >
                Coba Lagi
              </button>
            </div>
          </div>
        )}

        {/* Loading Skeleton */}
        {loading && !novels.length && (
          <div className="space-y-6">
            <div className="h-52 rounded-2xl bg-[var(--surface)] border border-[var(--bd)] animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-40 rounded-2xl bg-[var(--surface)] border border-[var(--bd)] animate-pulse"
                />
              ))}
            </div>
          </div>
        )}

        {/* Featured Continue Reading Spotlight */}
        {featuredNovel && (
          <section aria-label="Lanjutkan Membaca">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="min-w-0">
                <h1 className="text-lg sm:text-2xl font-bold tracking-tight">
                  Lanjutkan Membaca
                </h1>
                <p className="text-xs sm:text-sm text-[var(--mut)] mt-0.5 leading-snug">
                  Total baca:{' '}
                  <span className="font-semibold text-[var(--tx)] tabular-nums whitespace-nowrap">
                    {formatDuration(totalReadingSecs)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenStyleSettings(featuredNovel.id)}
                className="text-xs sm:text-sm font-semibold text-[var(--pri)] hover:underline whitespace-nowrap shrink-0 pt-0.5"
              >
                Atur Gaya Teks →
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--bd)] p-3.5 sm:p-6 space-y-3.5 sm:space-y-0 sm:flex sm:flex-row sm:gap-5 sm:items-stretch">
              <div className="flex gap-3.5 sm:contents items-start">
                <button
                  type="button"
                  onClick={() => onOpenNovelDetail(featuredNovel.id)}
                  className="w-20 sm:w-36 aspect-[3/4] shrink-0 rounded-xl overflow-hidden self-start focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
                >
                  <CoverArt
                    title={featuredNovel.title}
                    coverUrl={featuredNovel.cover}
                    className="w-full h-full rounded-xl"
                    size="lg"
                  />
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 sm:gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-[var(--mut)] mb-1">
                      <span className="whitespace-nowrap">
                        {featuredNovel.extraDocs?.length
                          ? `${1 + featuredNovel.extraDocs.length} Dokumen`
                          : 'Google Docs'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums whitespace-nowrap">
                        {formatDuration(featuredNovel.secs)} dibaca
                      </span>
                    </div>

                    <h2
                      onClick={() => onOpenNovelDetail(featuredNovel.id)}
                      className="text-base sm:text-2xl font-bold leading-snug tracking-tight cursor-pointer hover:text-[var(--pri)] transition-colors line-clamp-2 sm:line-clamp-none [text-wrap:balance]"
                    >
                      {featuredNovel.title}
                    </h2>

                    {getDisplayPos(featuredNovel)?.title && (
                      <p className="mt-1 text-[11px] sm:text-xs font-medium text-[var(--pri)] truncate">
                        Terakhir: {getDisplayPos(featuredNovel)?.title}
                      </p>
                    )}

                    <p className="mt-1.5 text-xs sm:text-sm text-[var(--mut)] line-clamp-2 sm:line-clamp-3 leading-relaxed">
                      {featuredNovel.bio ||
                        'Belum ada sinopsis. Klik Edit Info untuk menambahkan link sampul, bio & Doc lanjutan.'}
                    </p>
                  </div>

                  {/* Desktop actions */}
                  <div className="hidden sm:flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onQuickReadNovel(featuredNovel.id)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold hover:bg-[var(--pri-hover)] transition-colors whitespace-nowrap"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>
                        {getDisplayPos(featuredNovel)?.title ? 'Lanjut Baca' : 'Mulai Baca'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenNovelDetail(featuredNovel.id)}
                      className="px-4 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
                    >
                      Detail &amp; Bab
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenEditNovel(featuredNovel)}
                      className="px-3.5 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:border-[var(--pri)] transition-colors whitespace-nowrap"
                    >
                      Edit Info
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile compact action row */}
              <div className="flex sm:hidden items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onQuickReadNovel(featuredNovel.id)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[var(--pri)] text-white text-xs font-semibold hover:bg-[var(--pri-hover)] transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {getDisplayPos(featuredNovel)?.title ? 'Lanjut Baca' : 'Mulai Baca'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNovelDetail(featuredNovel.id)}
                  className="px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
                >
                  Detail &amp; Bab
                </button>
                <button
                  type="button"
                  onClick={() => onOpenEditNovel(featuredNovel)}
                  className="px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:border-[var(--pri)] transition-colors whitespace-nowrap"
                >
                  Edit Info
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Quick Home Settings Bar (Theme, Global/Per-Novel Styling, Sheet Connection) */}
        <section
          aria-label="Pengaturan Beranda"
          className="rounded-2xl bg-[var(--surface)] border border-[var(--bd)] p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4"
        >
          <div className="relative flex-1 lg:max-w-md">
            <Search className="w-4 h-4 text-[var(--mut)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul atau sinopsis novel…"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
            {/* Theme segmented selector */}
            <div className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-xl bg-[var(--bg)] border border-[var(--bd)]">
              {(
                [
                  ['light', 'Terang', Sun],
                  ['sepia', 'Sepia', BookOpen],
                  ['dark', 'Gelap', Moon],
                ] as const
              ).map(([val, label, Icon]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onChangeTheme(val)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    theme === val
                      ? 'bg-[var(--surface)] text-[var(--pri)] shadow-xs border border-[var(--bd)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenStyleSettings(featuredNovel?.id)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
              >
                <Palette className="w-4 h-4 text-[var(--pri)] shrink-0" />
                <span>Gaya Teks</span>
              </button>

              <button
                type="button"
                onClick={onOpenConnectionSettings}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm font-semibold hover:border-[var(--pri)] transition-colors whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4 text-[var(--mut)] shrink-0" />
                <span>Koneksi Sheet</span>
              </button>
            </div>
          </div>
        </section>

        {/* Library Grid */}
        <section id="koleksi" aria-label="Daftar Novel">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold tracking-tight">
              Perpustakaan Novel{' '}
              <span className="text-sm font-medium text-[var(--mut)] tabular-nums">
                ({filteredNovels.length})
              </span>
            </h2>
          </div>

          {!loading && filteredNovels.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--bd)] bg-[var(--surface)] p-10 text-center space-y-3">
              <p className="text-sm text-[var(--mut)]">
                {query
                  ? `Tidak ada novel yang cocok dengan "${query}".`
                  : 'Belum ada novel di perpustakaan. Tambahkan link Google Doc pertamamu.'}
              </p>
              {!query && (
                <button
                  type="button"
                  onClick={onOpenAddNovel}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Novel</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredNovels.map((n) => {
                const pos = getDisplayPos(n);
                const isSyncing = syncingNovelId === n.id;
                const docCount = 1 + (n.extraDocs?.length || 0);
                return (
                  <article
                    key={n.id}
                    className="group rounded-2xl bg-[var(--surface)] border border-[var(--bd)] p-3 sm:p-3.5 flex gap-3 sm:gap-3.5 hover:border-[var(--pri)]/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenNovelDetail(n.id)}
                      className="w-20 sm:w-24 aspect-[3/4] shrink-0 rounded-xl overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--pri)]"
                    >
                      <CoverArt
                        title={n.title}
                        coverUrl={n.cover}
                        className="w-full h-full rounded-xl"
                        size="md"
                      />
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <h3
                          onClick={() => onOpenNovelDetail(n.id)}
                          className="font-bold text-sm sm:text-base leading-snug line-clamp-2 cursor-pointer group-hover:text-[var(--pri)] transition-colors"
                        >
                          {n.title}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)] mt-1 tabular-nums">
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="whitespace-nowrap">{formatDuration(n.secs)}</span>
                          {docCount > 1 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap">{docCount} Doc</span>
                            </>
                          )}
                          {pos?.title && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{pos.title}</span>
                            </>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs text-[var(--mut)] line-clamp-2 leading-relaxed">
                          {n.bio || 'Ketuk Edit untuk menambahkan bio & foto sampul.'}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--bd)]">
                        <button
                          type="button"
                          onClick={() => onQuickReadNovel(n.id)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--pri-soft)] text-[var(--pri)] text-xs font-semibold hover:bg-[var(--pri)] hover:text-white transition-colors whitespace-nowrap"
                        >
                          Baca
                        </button>
                        <div className="flex items-center gap-0.5 sm:gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenEditNovel(n)}
                            className="p-2 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surface-alt)] transition-colors"
                            title="Edit Info, Cover & Link Doc"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSyncNovel(n.id)}
                            disabled={isSyncing}
                            className="p-2 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surface-alt)] transition-colors disabled:opacity-50"
                            title="Sync bab dari Google Doc"
                          >
                            <RefreshCw
                              className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteNovel(n)}
                            className="p-2 rounded-lg text-[var(--mut)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
                            title="Hapus dari perpustakaan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Mobile bottom quick bar (fixed, compact h-14) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 border-t border-[var(--bd)] bg-[var(--surface)]/95 backdrop-blur-md px-2 grid grid-cols-4 gap-1">
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex flex-col items-center justify-center rounded-xl text-[var(--pri)]"
        >
          <BookOpen className="w-4.5 h-4.5" />
          <span className="text-[10px] font-semibold mt-0.5">Beranda</span>
        </button>
        <button
          type="button"
          onClick={() => onOpenStyleSettings(featuredNovel?.id)}
          className="flex flex-col items-center justify-center rounded-xl text-[var(--mut)]"
        >
          <Palette className="w-4.5 h-4.5" />
          <span className="text-[10px] font-medium mt-0.5">Gaya Teks</span>
        </button>
        <button
          type="button"
          onClick={onOpenConnectionSettings}
          className="flex flex-col items-center justify-center rounded-xl text-[var(--mut)]"
        >
          <Link2 className="w-4.5 h-4.5" />
          <span className="text-[10px] font-medium mt-0.5">Sheet</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeTheme(
              theme === 'dark' ? 'light' : theme === 'light' ? 'sepia' : 'dark'
            )
          }
          className="flex flex-col items-center justify-center rounded-xl text-[var(--mut)]"
        >
          {theme === 'dark' ? (
            <Moon className="w-4.5 h-4.5" />
          ) : (
            <Sun className="w-4.5 h-4.5" />
          )}
          <span className="text-[10px] font-medium mt-0.5">Tema</span>
        </button>
      </nav>

      {/* Delete Confirmation Modal */}
      {confirmDeleteNovel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setConfirmDeleteNovel(null);
            }
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-[var(--surface)] border border-[var(--bd)] p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold">Hapus Novel dari Perpustakaan?</h3>
            <p className="text-sm text-[var(--mut)] leading-relaxed">
              <strong className="text-[var(--tx)]">{confirmDeleteNovel.title}</strong> beserta
              total waktu baca dan posisi terakhirmu akan dihapus dari Sheet. File Google Doc
              asli tidak ikut terhapus.
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteNovel(null)}
                className="flex-1 py-2.5 rounded-xl border border-[var(--bd)] text-sm font-semibold hover:bg-[var(--surface-alt)]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? 'Menghapus…' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
