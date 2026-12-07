import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { Novel } from '../types/novel';
import {
  DEFAULT_API_KEY,
  DEFAULT_API_URL,
  apiGet,
  buildDocUrl,
  extractDocId,
  getApiConfig,
  lsGet,
  lsRemove,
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
    payload: {
      title: string;
      cover: string;
      bio: string;
      extraDocs: string[];
      sortChaptersNumeric: boolean;
    }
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
  const [extraDocs, setExtraDocs] = useState<string[]>([]);
  const [newExtraDocUrl, setNewExtraDocUrl] = useState('');
  const [sortNumeric, setSortNumeric] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [addingExtra, setAddingExtra] = useState(false);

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
    setAddingExtra(false);
    setNewExtraDocUrl('');
    setCopiedId(null);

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
      setExtraDocs(novel.extraDocs || []);
      setSortNumeric(!!novel.sortChaptersNumeric);
      setAdminKey(lsGet('nv_admin') || '');
    } else if (mode === 'connection') {
      const cfg = getApiConfig();
      setApiUrl(cfg.url);
      setApiKey(cfg.key);
    }
  }, [open, mode, novel]);

  if (!open) return null;

  const handleCopyDocUrl = (docId: string) => {
    const url = buildDocUrl(docId);
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(docId);
    window.setTimeout(() => setCopiedId((cur) => (cur === docId ? null : cur)), 1800);
  };

  const handleAddExtraDoc = async () => {
    if (!novel) return;
    setMessage('');
    setIsError(false);
    const raw = newExtraDocUrl.trim();
    if (!raw) return;
    const newId = extractDocId(raw);
    if (!newId) {
      setIsError(true);
      setMessage('Link Google Doc tidak valid.');
      return;
    }
    if (newId === novel.id || extraDocs.includes(newId)) {
      setIsError(true);
      setMessage('Dokumen ini sudah ada dalam daftar.');
      return;
    }

    setAddingExtra(true);
    try {
      // Check if Sheet already knows this Doc
      const check = await apiGet<{ list?: unknown[] }>({ action: 'list' }, newId);
      if (!check.ok) {
        const keyToUse = adminKey.trim() || lsGet('nv_admin') || '';
        if (!keyToUse) {
          setIsError(true);
          setMessage(
            'Doc baru belum tersinkron di Sheet. Masukkan Kunci Admin di bawah lalu klik "+ Tambah Doc" lagi.'
          );
          setAddingExtra(false);
          return;
        }
        lsSet('nv_admin', keyToUse);

        // Try new Code.gs verifydoc (does not create duplicate row in Novels sheet)
        const verifyRes = await apiGet<{ id?: string; count?: number }>(
          { action: 'verifydoc', admin: keyToUse },
          raw
        );
        if (!verifyRes.ok) {
          if (/Kunci admin/i.test(verifyRes.error || '')) lsRemove('nv_admin');
          setIsError(true);
          setMessage(verifyRes.error || 'Gagal memverifikasi Doc lanjutan.');
          setAddingExtra(false);
          return;
        }

        // Fallback for older Code.gs where unknown action returns { ok: true, msg: 'Novel API aktif' } without id
        if (!verifyRes.id) {
          const addRes = await apiGet(
            {
              action: 'add',
              doc: raw,
              title: `${title.trim() || novel.title} (Bagian ${extraDocs.length + 2})`,
              admin: keyToUse,
            },
            raw
          );
          if (!addRes.ok) {
            if (/Kunci admin/i.test(addRes.error || '')) lsRemove('nv_admin');
            setIsError(true);
            setMessage(addRes.error || 'Gagal mendaftarkan Doc lanjutan ke Sheet.');
            setAddingExtra(false);
            return;
          }
        }
      }

      setExtraDocs((prev) => [...prev, newId]);
      setNewExtraDocUrl('');
      setMessage('Doc lanjutan siap & klik "Simpan Perubahan" untuk simpan ke Sheet.');
    } catch (e) {
      setIsError(true);
      setMessage('Gagal terhubung ke Sheet: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setAddingExtra(false);
    }
  };

  const moveExtraDoc = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= extraDocs.length) return;
    const copy = [...extraDocs];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setExtraDocs(copy);
  };

  const removeExtraDoc = (idx: number) => {
    setExtraDocs((prev) => prev.filter((_, i) => i !== idx));
  };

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
      if (adminKey.trim()) lsSet('nv_admin', adminKey.trim());
      onEditNovelMeta(novel.id, {
        title: title.trim(),
        cover: cover.trim(),
        bio: bio.trim(),
        extraDocs,
        sortChaptersNumeric: sortNumeric,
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
        if (e.target === e.currentTarget && !busy && !addingExtra) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--bd)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[var(--surface)] border-b border-[var(--bd)] shrink-0">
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
                ? 'Edit Info, Cover & Link Doc'
                : 'Koneksi Apps Script'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy || addingExtra}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-alt)] text-[var(--mut)] transition-colors"
            aria-label="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 overflow-y-auto">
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
                    Simpan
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
                <div className="w-18 sm:w-20 aspect-[3/4] shrink-0 rounded-xl overflow-hidden">
                  <CoverArt
                    title={title || novel?.title || 'Preview'}
                    coverUrl={cover}
                    className="w-full h-full rounded-xl"
                    size="sm"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--mut)] mb-1.5">
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Link Cover Photo</span>
                  </label>
                  <input
                    type="url"
                    value={cover}
                    onChange={(e) => setCover(e.target.value)}
                    placeholder="https://.../cover.jpg"
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)]"
                  />
                  <p className="mt-1.5 text-[11px] leading-snug text-[var(--mut)]">
                    Disimpan ke Google Sheet (butuh Code.gs terbaru) &amp; cache browser.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                  Isi Bio / Sinopsis
                </label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tulis ringkasan cerita atau catatan novel di sini..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm focus:outline-none focus:border-[var(--pri)] resize-y"
                />
              </div>

              {/* Multi-Doc Management in Edit Mode */}
              {mode === 'edit' && novel && (
                <div className="p-3.5 rounded-2xl bg-[var(--bg)] border border-[var(--bd)] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Link2 className="w-3.5 h-3.5 text-[var(--pri)]" />
                      <span>Link Google Doc &amp; Lanjutan (&gt;100 Bab)</span>
                    </div>
                    <span className="text-[11px] text-[var(--mut)] tabular-nums">
                      {1 + extraDocs.length} Dokumen
                    </span>
                  </div>

                  {/* Primary Doc (Bagian 1) */}
                  <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--bd)] flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--pri-soft)] text-[var(--pri)] text-[10px] font-bold shrink-0">
                      Doc 1
                    </span>
                    <div className="flex-1 min-w-0 text-xs text-[var(--mut)] truncate font-mono">
                      {buildDocUrl(novel.id)}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyDocUrl(novel.id)}
                      className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)] text-[var(--mut)] shrink-0"
                      title="Salin link Google Doc"
                    >
                      {copiedId === novel.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <a
                      href={buildDocUrl(novel.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)] text-[var(--mut)] shrink-0"
                      title="Buka di Google Docs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  {/* Continuation Docs (Bagian 2, 3, ...) */}
                  {extraDocs.map((docId, idx) => (
                    <div
                      key={docId}
                      className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--bd)] flex items-center gap-1.5"
                    >
                      <span className="px-2 py-0.5 rounded-md bg-[var(--surface-alt)] text-[var(--tx)] text-[10px] font-bold shrink-0">
                        Doc {idx + 2}
                      </span>
                      <div className="flex-1 min-w-0 text-xs text-[var(--mut)] truncate font-mono">
                        {docId}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyDocUrl(docId)}
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)] text-[var(--mut)]"
                        title="Salin link"
                      >
                        {copiedId === docId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <a
                        href={buildDocUrl(docId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)] text-[var(--mut)]"
                        title="Buka Doc"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => moveExtraDoc(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)] disabled:opacity-30"
                        title="Geser naik"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveExtraDoc(idx, 1)}
                        disabled={idx === extraDocs.length - 1}
                        className="p-1.5 rounded-lg hover:bg-[var(--surface-alt)] disabled:opacity-30"
                        title="Geser turun"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeExtraDoc(idx)}
                        className="p-1.5 rounded-lg hover:text-red-500"
                        title="Lepas dari novel ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {/* Add Continuation Doc Input */}
                  <div className="space-y-2 pt-1">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newExtraDocUrl}
                        onChange={(e) => setNewExtraDocUrl(e.target.value)}
                        placeholder="Tempel link Doc lanjutan (Bab 101-200)…"
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--bd)] text-xs focus:outline-none focus:border-[var(--pri)]"
                      />
                      <button
                        type="button"
                        disabled={addingExtra || !newExtraDocUrl.trim()}
                        onClick={handleAddExtraDoc}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--pri-soft)] text-[var(--pri)] text-xs font-bold hover:bg-[var(--pri)] hover:text-white disabled:opacity-50 transition-colors shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{addingExtra ? 'Cek…' : 'Tambah Doc'}</span>
                      </button>
                    </div>

                    <input
                      type="password"
                      value={adminKey}
                      onChange={(e) => setAdminKey(e.target.value)}
                      placeholder="Kunci Admin (diisi jika Doc lanjutan baru pertama kali didaftarkan)"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--bd)] text-xs focus:outline-none focus:border-[var(--pri)]"
                    />

                    <label className="flex items-center justify-between gap-2 text-xs font-medium cursor-pointer pt-1">
                      <span className="text-[var(--mut)]">
                        Urutkan gabungan bab otomatis menurut nomor bab
                      </span>
                      <input
                        type="checkbox"
                        checked={sortNumeric}
                        onChange={(e) => setSortNumeric(e.target.checked)}
                        className="w-4 h-4 accent-[var(--pri)] shrink-0"
                      />
                    </label>
                  </div>
                </div>
              )}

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

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy || addingExtra}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-[var(--bd)] text-sm font-semibold hover:bg-[var(--surface-alt)] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busy || addingExtra}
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
