export type ThemeMode = 'light' | 'sepia' | 'dark';

export type FontFamilyKey =
  | 'Lora'
  | 'Merriweather'
  | 'Literata'
  | 'Plus Jakarta Sans'
  | 'Georgia'
  | 'system-ui';

export interface ReadingPos {
  tab: string;
  title: string;
  para: number;
  docId?: string;
  ts?: number;
}

export interface Novel {
  id: string;
  title: string;
  secs?: number;
  pos?: ReadingPos | null;
  cover?: string;
  bio?: string;
  extraDocs?: string[];
  sortChaptersNumeric?: boolean;
}

export interface NovelLocalMeta {
  cover?: string;
  bio?: string;
  customTitle?: string;
  extraDocs?: string[];
  sortChaptersNumeric?: boolean;
  pendingSync?: boolean;
}

export interface Chapter {
  id: string;
  title: string;
  sourceDocId?: string;
  partIndex?: number;
}

export type RuleKind = 'wrap' | 'prefix' | 'contains' | 'italic';
export type RuleScope = 'match' | 'sentence' | 'para';
export type RuleVoice = 'narr' | 'dialog' | 'thought' | 'radio' | 'sys' | 'skip';
export type CardStyle = 'none' | 'box' | 'dialog' | 'system' | 'letter' | 'whisper';

export interface StyleRule {
  id: string;
  name: string;
  kind: RuleKind;
  on: boolean;
  scope: RuleScope;
  size: number;
  color: string;
  bg: string;
  card: boolean;
  cardStyle: CardStyle;
  label: string;
  emoji: string;
  bold: boolean;
  italic: boolean;
  voice: RuleVoice;
  exact: boolean;
  open: string;
  close: string;
  words: string[];
}

export interface ReaderPrefs {
  theme: ThemeMode;
  font: FontFamilyKey;
  size: number;
  lh: number;
  rate: number;
  voice: string;
  dvoice: string;
  color: boolean;
  scroll: boolean;
  auto: boolean;
  focusMode: boolean;
  dropCap: boolean;
}

export interface ReaderUnit {
  el: HTMLElement | null;
  p: HTMLElement | null;
  type: RuleVoice | 'break';
  say: string;
  segId: string;
  pi: number;
}

export interface SavedQuote {
  id: string;
  novelId: string;
  chapterTitle: string;
  chapterIndex: number;
  text: string;
  ts: number;
}

export type ChapterReactionKey = 'like' | 'hype' | 'sad' | 'laugh' | 'shock';

export type PageView = 'home' | 'detail' | 'reader';
