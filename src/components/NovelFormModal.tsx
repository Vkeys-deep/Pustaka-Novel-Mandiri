import { useEffect, useState } from 'react';
import { X, Link2, Image as ImageIcon, FileText, KeyRound, Settings2 } from 'lucide-react';
import { Novel } from '../types/novel';
import {
  DEFAULT_API_KEY,
  DEFAULT_API_URL,
  getApiConfig,
  lsGet,
  lsSet,
  setApiConfig,
} from '../lib/api';
import { CoverArt } from './CoverArt';

interface NovelFormModalProps {
  open: boolean;
  mode: 'add' | 'edit' | 'connection';
  novel?: Novel | null;
  onClose: () => void;
  onAddNovel: (payload: {
    docUrl: string;
    title: string;
    cover: string;
    bio: string;
    adminKey: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onEditNovelMeta: (
    novelId: string,
    payload: { title: string; cover: string; bio: string }
  ) => void;
  onConnectionSaved: () => void;
}

export function NovelFormModal({
  open,
  mode,
  novel,
  onClose,
  onAddNovel,
  onEditNovelMeta,
  onConnectionSaved,
}: NovelFormModalProps) {
  const [docUrl, setDocUrl] = useState('');
  const [title, setTitle] = useState('');
  const [cover, setCover] = useState('');
  const [bio, setBio] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [apiUrl, setApiUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMessage('');
    setIsError(false);
    setBusy(false);

    if (mode === 'add') {
      setDocUrl('');
      setTitle('');
      setCover('');
      setBio('');
      setAdminKey(lsGet('nv_admin') || '');
    } else if (mode === 'edit' && novel) {
      setTitle(novel.title || '');
      setCover(novel.cover || '');
      setBio(novel.bio || '');
    } else if (mode === 'connection') {
      const cfg = getApiConfig();
      setApiUrl(cfg.url);
      setApiKey(cfg.key);
    }
  }, [open, mode, novel]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setIsError(false);

    if (mode === 'add') {
      if (!docUrl.trim()) {
        setIsError(true);
        setMessage('Tempel link Google Doc terlebih dahulu.');
        return;
      }
      if (!adminKey.trim()) {
        setIsError(true);
        setMessage('Masukkan kunci admin (ADMIN_KEY dari Code.gs).');
        return;
      }
      lsSet('nv_admin', adminKey.trim());
      setBusy(true);
      setMessage('Menambahkan novel & membaca tab Google Doc…');
      const res = await onAddNovel({
        docUrl: docUrl.trim(),
        title: title.trim(),
        cover: cover.trim(),
        bio: bio.trim(),
        adminKey: adminKey.trim(),
      });
      setBusy(false);
      if (!res.ok) {
        setIsError(true);
        setMessage(res.error || 'Gagal menambahkan novel.');
      } else {
        onClose();
      }
      return;
    }

    if (mode === 'edit' && novel) {
      onEditNovelMeta(novel.id, {
        title: title.trim(),
        cover: cover.trim(),
        bio: bio.trim(),
      });
      onClose();
      return;
    }

    if (mode === 'connection') {
      setApiConfig(apiUrl, apiKey);
      onConnectionSaved();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--bd)] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-[var(--surface)] border-b border-[var(--bd)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'connection' ? (
              <Settings2 className="w-5 h-5 text-[var(--pri)] shrink-0" />
            ) : (
              <FileText className="w-5 h-5 text-[var(--pri)] shrink-0" />
            )}
            <h2 className="text-base font-bold truncate">
              {mode === 'add'
                ? 'Tambah Novel Baru'
                : mode === 'edit'
                ? 'Edit Info & Sampul Novel'
                : 'Koneksi Apps Script'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-alt)] text-[var(--mut)] transition-colors"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {mode === 'connection' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  URL Web App Apps Script (API_URL)
                </label>
                <input
                  type="url"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/…/exec"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  API Key (API_KEY di Code.gs)
                </label>
                <input
                  type="text"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Masukkan API Key"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setApiUrl(DEFAULT_API_URL);
                    setApiKey(DEFAULT_API_KEY);
                  }}
                  className="text-xs font-semibold text-[var(--mut)] hover:text-[var(--tx)] underline"
                >
                  Kembalikan default
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl border border-[var(--bd)] text-sm font-semibold hover:bg-[var(--surface-alt)]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold hover:bg-[var(--pri-hover)]"
                  >
                    Simpan & Muat Ulang
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {mode === 'add' && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--mut)] mb-1.5">
                    <Link2 className="w-3.5 h-3.5" />
                    Link Google Doc
                  </label>
                  <input
                    type="text"
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                    placeholder="https://docs.google.com/document/d/..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                    required
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  {mode === 'add' ? 'Judul Novel (opsional)' : 'Judul Novel'}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    mode === 'add'
                      ? 'Otomatis diambil dari nama Google Doc jika kosong'
                      : 'Judul novel'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                />
              </div>

              <div className="flex gap-3 items-start">
                <div className="w-20 aspect-[3/4] shrink-0 rounded-xl overflow-hidden">
                  <CoverArt
                    title={title || novel?.title || 'Preview'}
                    coverUrl={cover}
                    className="w-full h-full rounded-xl"
                    size="sm"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--mut)] mb-1.5">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Link Cover Photo (Placeholder Sheet)
                  </label>
                  <input
                    type="url"
                    value={cover}
                    onChange={(e) => setCover(e.target.value)}
                    placeholder="https://.../cover.jpg (disimpan lokal sementara)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                  />
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--mut)]">
                    Pratinjau sampul langsung tampil di kiri. Disimpan di browser sampai kolom
                    cover pada Google Sheet aktif.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  Isi Bio / Sinopsis (Placeholder Sheet)
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tulis ringkasan cerita atau catatan novel di sini..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)] resize-y"
                />
              </div>

              {mode === 'add' && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--mut)] mb-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    Kunci Admin
                  </label>
                  <input
                    type="password"
                    value={adminKey}
                    onChange={(e) => setAdminKey(e.target.value)}
                    placeholder="ADMIN_KEY dari Code.gs"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                    required
                  />
                </div>
              )}

              {message && (
                <div
                  className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                    isError
                      ? 'bg-red-500/10 border-red-500/30 text-red-500'
                      : 'bg-[var(--surface-alt)] border-[var(--bd)] text-[var(--mut)]'
                  }`}
                >
                  {message}
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-[var(--bd)] text-sm font-semibold hover:bg-[var(--surface-alt)] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-[2] py-2.5 px-4 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold hover:bg-[var(--pri-hover)] disabled:opacity-60 transition-colors"
                >
                  {busy
                    ? 'Memproses…'
                    : mode === 'add'
                    ? '+ Tambah Novel'
                    : 'Simpan Perubahan'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
