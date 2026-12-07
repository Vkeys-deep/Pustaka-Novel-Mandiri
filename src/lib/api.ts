import {
  Chapter,
  ChapterReactionKey,
  Novel,
  NovelLocalMeta,
  ReaderPrefs,
  ReadingPos,
  SavedQuote,
  StyleRule,
} from '../types/novel';
import { normR } from './rules';

export const DEFAULT_API_URL =
  'https://script.google.com/macros/s/AKfycbwbq4ll4M1-UrC90BczvKBUyGBKD9DRzWgoJHSKPXv96b8v5RhWloU-Lnt2WwXKgqE/exec';
export const DEFAULT_API_KEY = '989900Loop';

export function getApiConfig() {
  const url = lsGet('nv_api_url') || DEFAULT_API_URL;
  const key = lsGet('nv_api_key') || DEFAULT_API_KEY;
  return { url, key };
}

export function setApiConfig(url: string, key: string) {
  if (url.trim()) lsSet('nv_api_url', url.trim());
  else lsRemove('nv_api_url');
  if (key.trim()) lsSet('nv_api_key', key.trim());
  else lsRemove('nv_api_key');
}

export function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function lsSet(key: string, val: string) {
  try {
    localStorage.setItem(key, val);
  } catch {
    // ignore storage errors
  }
}

export function lsRemove(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export const DEFAULT_PREFS: ReaderPrefs = {
  theme: 'dark',
  font: 'Lora',
  size: 18,
  lh: 1.9,
  rate: 1,
  voice: '',
  dvoice: '',
  color: true,
  scroll: true,
  auto: true,
  focusMode: false,
  dropCap: true,
};

export function loadPrefs(): ReaderPrefs {
  try {
    const raw = JSON.parse(lsGet('nv_p') || '{}');
    return { ...DEFAULT_PREFS, ...raw };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(p: ReaderPrefs) {
  lsSet('nv_p', JSON.stringify(p));
}

export function loadNovelMeta(novelId: string): NovelLocalMeta {
  try {
    return JSON.parse(lsGet('nv_meta_' + novelId) || '{}') || {};
  } catch {
    return {};
  }
}

export function saveNovelMeta(novelId: string, meta: NovelLocalMeta) {
  lsSet('nv_meta_' + novelId, JSON.stringify(meta));
}

export function loadLocalPos(novelId: string): ReadingPos | null {
  try {
    return JSON.parse(lsGet('nv_pos_' + novelId) || 'null');
  } catch {
    return null;
  }
}

export function saveLocalPos(novelId: string, pos: ReadingPos) {
  lsSet('nv_pos_' + novelId, JSON.stringify(pos));
}

export function loadRulesFromLS(key: string): StyleRule[] | null {
  try {
    const arr = JSON.parse(lsGet(key) || 'null');
    return Array.isArray(arr) ? arr.map(normR) : null;
  } catch {
    return null;
  }
}

export function saveRulesToLS(key: string, rules: StyleRule[] | null) {
  lsSet(key, JSON.stringify(rules));
}

export function loadSavedQuotes(novelId: string): SavedQuote[] {
  try {
    const arr = JSON.parse(lsGet('nv_quotes_' + novelId) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveQuotesList(novelId: string, quotes: SavedQuote[]) {
  lsSet('nv_quotes_' + novelId, JSON.stringify(quotes));
}

export function loadChapterReaction(novelId: string, chapterId: string): ChapterReactionKey | null {
  const val = lsGet(`nv_react_${novelId}_${chapterId}`);
  return (val as ChapterReactionKey) || null;
}

export function saveChapterReaction(
  novelId: string,
  chapterId: string,
  reaction: ChapterReactionKey | null
) {
  const key = `nv_react_${novelId}_${chapterId}`;
  if (reaction) lsSet(key, reaction);
  else lsRemove(key);
}

export function extractDocId(input: string): string {
  const match = input.match(/\/d\/([\w-]+)/);
  return match ? match[1] : input.trim();
}

export function buildDocUrl(docId: string): string {
  return `https://docs.google.com/document/d/${docId}/edit`;
}

export function getAllMergedChildDocIds(novels?: Novel[]): Set<string> {
  const merged = new Set<string>();
  try {
    if (Array.isArray(novels)) {
      novels.forEach((n) => {
        if (Array.isArray(n.extraDocs)) {
          n.extraDocs.forEach((id) => {
            if (id) merged.add(id);
          });
        }
      });
    }
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('nv_meta_')) {
        const meta = JSON.parse(localStorage.getItem(k) || '{}') as NovelLocalMeta;
        if (Array.isArray(meta.extraDocs)) {
          meta.extraDocs.forEach((id) => {
            if (id) merged.add(id);
          });
        }
      }
    }
  } catch {
    // ignore
  }
  return merged;
}

export async function apiGet<T = Record<string, unknown>>(
  params: Record<string, string | number | undefined | null>,
  docId = '',
  keepalive = false
): Promise<T & { ok?: boolean; error?: string }> {
  const { url, key } = getApiConfig();
  const u = new URL(url);
  const allParams: Record<string, string | number | undefined | null> = {
    k: key,
    doc: docId,
    ...params,
  };
  Object.entries(allParams).forEach(([k, v]) => {
    if (v !== '' && v != null) {
      u.searchParams.set(k, String(v));
    }
  });
  const res = await fetch(u.toString(), keepalive ? { keepalive: true } : undefined);
  return res.json();
}

export async function apiPost<T = Record<string, unknown>>(
  body: Record<string, unknown>
): Promise<T & { ok?: boolean; error?: string }> {
  const { url, key } = getApiConfig();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ k: key, ...body }),
  });
  return res.json();
}

export function mergeNovelWithLocalMeta(n: Novel): Novel {
  const meta = loadNovelMeta(n.id);
  const sheetHasMeta =
    typeof n.cover === 'string' ||
    typeof n.bio === 'string' ||
    Array.isArray(n.extraDocs);

  if (sheetHasMeta && !meta.pendingSync) {
    const merged: Novel = {
      ...n,
      title: n.title || meta.customTitle?.trim() || n.id,
      cover: n.cover ?? meta.cover ?? '',
      bio: n.bio ?? meta.bio ?? '',
      extraDocs: Array.isArray(n.extraDocs) ? n.extraDocs : meta.extraDocs || [],
      sortChaptersNumeric:
        typeof n.sortChaptersNumeric === 'boolean'
          ? n.sortChaptersNumeric
          : !!meta.sortChaptersNumeric,
    };
    saveNovelMeta(n.id, {
      customTitle: merged.title,
      cover: merged.cover,
      bio: merged.bio,
      extraDocs: merged.extraDocs,
      sortChaptersNumeric: merged.sortChaptersNumeric,
      pendingSync: false,
    });
    return merged;
  }

  return {
    ...n,
    title: meta.customTitle?.trim() || n.title,
    cover: meta.cover !== undefined ? meta.cover.trim() : n.cover || '',
    bio: meta.bio !== undefined ? meta.bio.trim() : n.bio || '',
    extraDocs: Array.isArray(meta.extraDocs)
      ? meta.extraDocs
      : Array.isArray(n.extraDocs)
      ? n.extraDocs
      : [],
    sortChaptersNumeric:
      meta.sortChaptersNumeric !== undefined
        ? !!meta.sortChaptersNumeric
        : !!n.sortChaptersNumeric,
  };
}

export function filterAndMergeNovels(rawNovels: Novel[]): Novel[] {
  const merged = rawNovels.map(mergeNovelWithLocalMeta);
  const mergedChildIds = getAllMergedChildDocIds(merged);
  return merged.filter((n) => !mergedChildIds.has(n.id));
}

export async function fetchNovels(): Promise<{ novels: Novel[]; error?: string }> {
  const res = await apiGet<{ novels?: Novel[] }>({ action: 'novels', doc: '' });
  if (!res.ok) return { novels: [], error: res.error || 'Gagal memuat daftar novel' };
  if (!res.novels) {
    return {
      novels: [],
      error: 'Code.gs belum versi terbaru. Tempel Code.gs baru lalu Deploy -> New version.',
    };
  }
  return { novels: filterAndMergeNovels(res.novels) };
}

export async function addNovelRemote(payload: {
  docUrl: string;
  title: string;
  cover: string;
  bio: string;
  adminKey: string;
}): Promise<{ ok?: boolean; novels?: Novel[]; error?: string }> {
  const postRes = await apiPost<{ novels?: Novel[] }>({
    action: 'add',
    doc: payload.docUrl,
    title: payload.title,
    cover: payload.cover,
    bio: payload.bio,
    admin: payload.adminKey,
  });
  if (postRes.ok || !/Aksi tidak dikenal/i.test(postRes.error || '')) {
    return postRes;
  }
  // Fallback untuk Code.gs versi lama yang hanya menerima add lewat GET
  return apiGet<{ novels?: Novel[] }>(
    {
      action: 'add',
      doc: payload.docUrl,
      title: payload.title,
      cover: payload.cover,
      bio: payload.bio,
      admin: payload.adminKey,
    },
    payload.docUrl
  );
}

export async function saveNovelMetaRemote(
  novelId: string,
  payload: {
    title: string;
    cover: string;
    bio: string;
    extraDocs: string[];
    sortChaptersNumeric: boolean;
  }
): Promise<{ ok?: boolean; novels?: Novel[]; error?: string }> {
  return apiPost<{ novels?: Novel[] }>({
    action: 'updatemeta',
    doc: novelId,
    title: payload.title,
    cover: payload.cover,
    bio: payload.bio,
    extraDocs: payload.extraDocs,
    sortChaptersNumeric: payload.sortChaptersNumeric,
  });
}

function extractChapterNum(title: string): number | null {
  const m = title.match(/(?:bab|chapter|ch|ep|bagian)\s*(\d+(?:\.\d+)?)/i) || title.match(/^(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

export async function fetchChapterList(
  novelId: string,
  extraDocs: string[] = [],
  sortNumeric = false
): Promise<{ list: Chapter[]; error?: string }> {
  const docIds = [novelId, ...extraDocs.filter((id) => id && id !== novelId)];
  const results = await Promise.all(
    docIds.map(async (docId, partIdx) => {
      const res = await apiGet<{ list?: Chapter[] }>({ action: 'list' }, docId);
      if (!res.ok) {
        return { ok: false, error: res.error || `Gagal memuat bab dari dokumen #${partIdx + 1}`, list: [] as Chapter[] };
      }
      return {
        ok: true,
        error: '',
        list: (res.list || []).map((c) => ({
          ...c,
          sourceDocId: docId,
          partIndex: partIdx,
        })),
      };
    })
  );

  const primary = results[0];
  if (!primary.ok) {
    return { list: [], error: primary.error };
  }

  let combined = results.flatMap((r) => (r.ok ? r.list : []));
  if (sortNumeric) {
    combined = [...combined].sort((a, b) => {
      const na = extractChapterNum(a.title);
      const nb = extractChapterNum(b.title);
      if (na !== null && nb !== null && na !== nb) return na - nb;
      return (a.partIndex || 0) - (b.partIndex || 0);
    });
  }
  const firstPartialErr = results.slice(1).find((r) => !r.ok)?.error;
  return { list: combined, error: firstPartialErr || undefined };
}

export async function fetchChapterContent(
  novelId: string,
  chapterId: string,
  needFmt: boolean
): Promise<{ paragraphs: string[]; error?: string }> {
  const res = await apiGet<{ paragraphs?: string[] }>(
    { action: 'chapter', id: chapterId, fmt: needFmt ? '1' : '' },
    novelId
  );
  if (!res.ok) return { paragraphs: [], error: res.error || 'Gagal memuat isi bab' };
  return { paragraphs: res.paragraphs || [] };
}

export function formatDuration(secs?: number): string {
  const s = Math.floor(secs || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} j ${m} m`;
  return `${m} m`;
}
