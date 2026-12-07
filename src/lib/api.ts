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
  return {
    ...n,
    title: meta.customTitle?.trim() || n.title,
    cover: meta.cover?.trim() || n.cover || '',
    bio: meta.bio?.trim() || n.bio || '',
  };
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
  return { novels: res.novels.map(mergeNovelWithLocalMeta) };
}

export async function fetchChapterList(novelId: string): Promise<{ list: Chapter[]; error?: string }> {
  const res = await apiGet<{ list?: Chapter[] }>({ action: 'list' }, novelId);
  if (!res.ok) return { list: [], error: res.error || 'Gagal memuat daftar bab' };
  return { list: res.list || [] };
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
