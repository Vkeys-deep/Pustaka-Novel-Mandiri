import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  FileText,
  Layers,
  MessageCircle,
  MessageSquareQuote,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  Terminal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  CardStyle,
  Novel,
  RuleKind,
  RuleScope,
  RuleVoice,
  StyleRule,
  ThemeMode,
} from '../types/novel';
import {
  CARD_STYLE_LABELS,
  DEF_RULES,
  PAIRS,
  SCOPE_LABELS,
  VOICE_LABELS,
  adaptColor,
  buildRuleVarsStyle,
  compileRules,
  normR,
  sampleForRule,
  segmentParagraph,
  summarizeRule,
  uid,
} from '../lib/rules';

interface StyleRulesModalProps {
  open: boolean;
  theme: ThemeMode;
  novels: Novel[];
  selectedNovelId: string;
  onSelectNovelId: (id: string) => void;
  globalRules: StyleRule[];
  novelRules: StyleRule[] | null;
  syncNote: string;
  onUpdateGlobalRules: (rules: StyleRule[]) => void;
  onUpdateNovelRules: (novelId: string, rules: StyleRule[] | null) => void;
  onClose: () => void;
}

const TEXT_SWATCHES = [
  '#b45309',
  '#7c3aed',
  '#0e7490',
  '#be185d',
  '#0f766e',
  '#2563eb',
  '#dc2626',
  '#64748b',
];

const BG_SWATCHES = [
  '#fde68a',
  '#ddd6fe',
  '#cffafe',
  '#fbcfe8',
  '#d1fae5',
  '#dbeafe',
  '#fee2e2',
  '#e2e8f0',
];

const EMOJI_PRESETS = [
  '💬',
  '💭',
  '🖥️',
  '⚡',
  '📜',
  '🔮',
  '❤️',
  '⚠️',
  '✨',
  '🗡️',
  '📢',
  '🤫',
];

const RULE_TEMPLATES: { label: string; rule: Partial<StyleRule> }[] = [
  {
    label: 'Gelembung Dialog 💬',
    rule: {
      name: 'Dialog Gelembung',
      kind: 'wrap',
      open: '“',
      close: '”',
      color: '#b45309',
      card: true,
      cardStyle: 'dialog',
      emoji: '💬',
      voice: 'dialog',
    },
  },
  {
    label: 'Jendela Sistem 🖥️',
    rule: {
      name: 'Pesan Sistem',
      kind: 'wrap',
      open: '[',
      close: ']',
      color: '#0e7490',
      card: true,
      cardStyle: 'system',
      label: 'SISTEM',
      emoji: '🖥️',
      voice: 'sys',
    },
  },
  {
    label: 'Surat / Catatan 📜',
    rule: {
      name: 'Surat / Catatan',
      kind: 'wrap',
      open: '『',
      close: '』',
      color: '#b45309',
      card: true,
      cardStyle: 'letter',
      label: 'CATATAN',
      emoji: '📜',
      italic: true,
    },
  },
  {
    label: 'Telepati / Bisikan 🔮',
    rule: {
      name: 'Telepati',
      kind: 'prefix',
      words: ['—', '-'],
      color: '#7c3aed',
      card: true,
      cardStyle: 'whisper',
      label: 'TELEPATI',
      emoji: '🔮',
      voice: 'radio',
    },
  },
  {
    label: 'Pemicu Huruf / Kata',
    rule: {
      name: 'Sorotan Kata',
      kind: 'contains',
      words: ['♡', 'ahh', '~'],
      scope: 'sentence',
      color: '#be185d',
      bg: '#fbcfe8',
    },
  },
];

const CARD_STYLE_OPTIONS: {
  key: CardStyle;
  label: string;
  desc: string;
  Icon: typeof Layers;
}[] = [
  { key: 'none', label: 'Tanpa Kartu', desc: 'Teks biasa dalam paragraf', Icon: FileText },
  { key: 'box', label: 'Kotak Rapi', desc: 'Bingkai lembut & latar tipis', Icon: Layers },
  { key: 'dialog', label: 'Gelembung Dialog', desc: 'Balon percakapan berekor', Icon: MessageCircle },
  { key: 'system', label: 'Jendela Sistem', desc: 'HUD RPG garis atas & siku', Icon: Terminal },
  { key: 'letter', label: 'Surat / Catatan', desc: 'Kertas bergaris & bingkai ganda', Icon: MessageSquareQuote },
  { key: 'whisper', label: 'Telepati / Bisikan', desc: 'Kapsul putus melayang', Icon: Radio },
];

export function StyleRulesModal({
  open,
  theme,
  novels,
  selectedNovelId,
  onSelectNovelId,
  globalRules,
  novelRules,
  syncNote,
  onUpdateGlobalRules,
  onUpdateNovelRules,
  onClose,
}: StyleRulesModalProps) {
  const [tab, setTab] = useState<'global' | 'novel'>('global');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<StyleRule | null>(null);
  const [editorErr, setEditorErr] = useState('');
  const [prefixInput, setPrefixInput] = useState('');
  const [wordsInput, setWordsInput] = useState('');

  const activeSet = tab === 'novel' ? novelRules : globalRules;
  const activeNovel = novels.find((n) => n.id === selectedNovelId) || novels[0];

  const previewRendered = useMemo(() => {
    if (!draft) return null;
    const text = sampleForRule(draft);
    const compiled = compileRules([{ ...draft, on: true }]);
    return segmentParagraph(text, compiled);
  }, [draft]);

  if (!open) return null;

  const commitSet = (next: StyleRule[]) => {
    if (tab === 'novel') {
      if (activeNovel) onUpdateNovelRules(activeNovel.id, next);
    } else {
      onUpdateGlobalRules(next);
    }
  };

  const toggleRule = (idx: number, checked: boolean) => {
    if (!activeSet) return;
    commitSet(activeSet.map((r, i) => (i === idx ? { ...r, on: checked } : r)));
  };

  const moveRule = (idx: number, dir: -1 | 1) => {
    if (!activeSet) return;
    const target = idx + dir;
    if (target < 0 || target >= activeSet.length) return;
    const copy = [...activeSet];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    commitSet(copy);
  };

  const deleteRule = (idx: number) => {
    if (!activeSet) return;
    commitSet(activeSet.filter((_, i) => i !== idx));
  };

  const toggleUseNovelRules = (enabled: boolean) => {
    if (!activeNovel) return;
    onUpdateNovelRules(
      activeNovel.id,
      enabled ? JSON.parse(JSON.stringify(globalRules)) : null
    );
  };

  const resetRules = () => {
    if (tab === 'novel') {
      if (activeNovel) {
        onUpdateNovelRules(activeNovel.id, JSON.parse(JSON.stringify(globalRules)));
      }
    } else {
      onUpdateGlobalRules(DEF_RULES.map(normR));
    }
  };

  const openEditor = (idx: number, template?: Partial<StyleRule>) => {
    if (!activeSet) return;
    setEditorErr('');
    const base =
      idx >= 0
        ? normR(JSON.parse(JSON.stringify(activeSet[idx])))
        : normR(
            template
              ? { id: uid(), ...template }
              : {
                  id: uid(),
                  name: 'Aturan baru',
                  kind: 'contains',
                  words: ['♡'],
                  color: '#be185d',
                }
          );
    setEditingIndex(idx);
    setDraft(base);
    setPrefixInput(base.kind === 'prefix' ? base.words.join(', ') : '');
    setWordsInput(base.kind === 'contains' ? base.words.join(', ') : '');
  };

  const saveEditor = () => {
    if (!draft || !activeSet) return;
    const splitList = (s: string) =>
      s
        .split(/[,\n]+/)
        .map((x) => x.trim())
        .filter(Boolean);

    const updated: StyleRule = {
      ...draft,
      name: draft.name.trim() || 'Aturan',
      card: draft.cardStyle !== 'none',
      words:
        draft.kind === 'prefix'
          ? splitList(prefixInput)
          : draft.kind === 'contains'
          ? splitList(wordsInput)
          : draft.words,
    };

    if (updated.kind === 'wrap' && !updated.open) {
      setEditorErr('Isi tanda buka terlebih dahulu.');
      return;
    }
    if (updated.kind === 'prefix' && !updated.words.length) {
      setEditorErr('Isi minimal satu awalan baris.');
      return;
    }
    if (updated.kind === 'contains' && !updated.words.length) {
      setEditorErr('Isi minimal satu huruf, kata, atau simbol pemicu.');
      return;
    }

    const next = [...activeSet];
    if (editingIndex !== null && editingIndex >= 0) {
      next[editingIndex] = updated;
    } else {
      next.push(updated);
    }
    commitSet(next);
    setDraft(null);
    setEditingIndex(null);
  };

  const matchedPairIdx = draft
    ? PAIRS.findIndex((p) => p[1] === draft.open && p[2] === (draft.close || draft.open))
    : -1;

  const previewCardClass =
    previewRendered?.para?.cardStyle && previewRendered.para.cardStyle !== 'none'
      ? `rule-card-${previewRendered.para.cardStyle}`
      : previewRendered &&
        previewRendered.toks.filter((t) => t.x.trim()).length === 1 &&
        previewRendered.toks.find((t) => t.x.trim())?.r?.cardStyle &&
        previewRendered.toks.find((t) => t.x.trim())?.r?.cardStyle !== 'none'
      ? `rule-card-${previewRendered.toks.find((t) => t.x.trim())?.r?.cardStyle}`
      : '';

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full sm:max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--bd)] shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--bd)]">
            <div>
              <h2 className="text-base sm:text-lg font-bold">Labeling &amp; Gaya Teks</h2>
              <p className="text-xs text-[var(--mut)] mt-0.5">
                Atur warna, kotak cerita, pemicu huruf, dan intonasi suara
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-alt)] text-[var(--mut)] transition-colors"
              aria-label="Tutup"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-4">
            {/* Global vs Per Novel Segmented Switch */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg)] border border-[var(--bd)]">
              <button
                type="button"
                onClick={() => setTab('global')}
                className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  tab === 'global'
                    ? 'bg-[var(--surface)] text-[var(--pri)] shadow-xs border border-[var(--bd)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                Umum (Semua Novel)
              </button>
              <button
                type="button"
                onClick={() => setTab('novel')}
                className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  tab === 'novel'
                    ? 'bg-[var(--surface)] text-[var(--pri)] shadow-xs border border-[var(--bd)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                Khusus Per Novel
              </button>
            </div>

            {tab === 'novel' && (
              <div className="p-4 rounded-2xl bg-[var(--bg)] border border-[var(--bd)] space-y-3">
                {novels.length > 1 && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--mut)] mb-1.5">
                      Pilih Novel Target
                    </label>
                    <select
                      value={activeNovel?.id || ''}
                      onChange={(e) => onSelectNovelId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--bd)] text-sm font-semibold"
                    >
                      {novels.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-sm font-semibold">
                      Aktifkan aturan khusus untuk novel ini
                    </div>
                    <div className="text-xs text-[var(--mut)]">
                      {novelRules
                        ? 'Menimpa aturan umum dengan daftar di bawah.'
                        : 'Saat ini mengikuti aturan Umum. Aktifkan untuk menyalin & menyesuaikan.'}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={novelRules !== null}
                    onChange={(e) => toggleUseNovelRules(e.target.checked)}
                    className="w-5 h-5 accent-[var(--pri)] rounded cursor-pointer shrink-0"
                  />
                </label>
              </div>
            )}

            {/* Quick Add Templates */}
            {activeSet && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--mut)]">
                    Tambah cepat dari template:
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RULE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => openEditor(-1, tpl.rule)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[var(--pri)] hover:text-[var(--pri)] transition-colors"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{tpl.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Rules List */}
            {activeSet && (
              <div className="space-y-2">
                {activeSet.length === 0 ? (
                  <div className="p-8 rounded-2xl border border-dashed border-[var(--bd)] text-center text-sm text-[var(--mut)]">
                    Belum ada aturan. Pilih template cepat di atas atau klik &ldquo;+ Aturan
                    Kustom&rdquo;.
                  </div>
                ) : (
                  activeSet.map((r, i) => {
                    const adaptedText = r.color ? adaptColor(r.color, theme) : undefined;
                    const adaptedBg = r.bg
                      ? `color-mix(in srgb, ${adaptColor(r.bg, theme)} 24%, transparent)`
                      : r.cardStyle !== 'none'
                      ? `color-mix(in srgb, ${adaptedText || 'var(--mut)'} 12%, transparent)`
                      : undefined;
                    return (
                      <div
                        key={r.id}
                        className={`rounded-2xl border border-[var(--bd)] bg-[var(--bg)] p-3 flex items-center gap-3 transition-opacity ${
                          r.on ? '' : 'opacity-45'
                        }`}
                      >
                        {/* Mini Visual Sample Badge */}
                        <div
                          className={`w-11 h-11 rounded-xl border flex items-center justify-center text-sm shrink-0 select-none ${
                            r.cardStyle === 'system'
                              ? 'font-mono border-dashed'
                              : 'border-[var(--bd)]'
                          }`}
                          style={{
                            color: adaptedText || 'var(--tx)',
                            backgroundColor: adaptedBg || 'var(--surface)',
                            fontWeight: r.bold ? 700 : 500,
                            fontStyle: r.italic ? 'italic' : 'normal',
                          }}
                          title="Pratinjau gaya"
                        >
                          {r.emoji ? r.emoji : 'Aa'}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold truncate">{r.name}</span>
                            {r.label && (
                              <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--mut)]">
                                · {r.label}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--mut)] truncate mt-0.5">
                            {summarizeRule(r)} · {VOICE_LABELS[r.voice]}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="checkbox"
                            checked={r.on}
                            onChange={(e) => toggleRule(i, e.target.checked)}
                            className="w-4 h-4 mr-1 accent-[var(--pri)] cursor-pointer"
                            aria-label={`Aktifkan ${r.name}`}
                          />
                          <button
                            type="button"
                            onClick={() => moveRule(i, -1)}
                            disabled={i === 0}
                            className="p-2 rounded-lg border border-[var(--bd)] bg-[var(--surface)] disabled:opacity-30 hover:border-[var(--pri)]"
                            title="Naikkan prioritas"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveRule(i, 1)}
                            disabled={i === activeSet.length - 1}
                            className="p-2 rounded-lg border border-[var(--bd)] bg-[var(--surface)] disabled:opacity-30 hover:border-[var(--pri)]"
                            title="Turunkan prioritas"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditor(i)}
                            className="p-2 rounded-lg border border-[var(--bd)] bg-[var(--surface)] hover:border-[var(--pri)]"
                            title="Edit aturan"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRule(i)}
                            className="p-2 rounded-lg border border-[var(--bd)] bg-[var(--surface)] hover:border-red-500 hover:text-red-500"
                            title="Hapus aturan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {activeSet && (
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => openEditor(-1)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold hover:bg-[var(--pri-hover)] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Aturan Kustom</span>
                </button>
                <button
                  type="button"
                  onClick={resetRules}
                  className="inline-flex items-center gap-1.5 py-3 px-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm font-semibold hover:bg-[var(--surface-alt)] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
            )}

            {syncNote && (
              <p className="text-xs text-[var(--mut)] text-center">{syncNote}</p>
            )}
          </div>
        </div>
      </div>

      {/* Redesigned 3-Section Rule Editor Modal */}
      {draft && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDraft(null);
          }}
        >
          <div className="w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[var(--surface)] border border-[var(--bd)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--bd)]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--pri)]" />
                <h3 className="text-base font-bold">
                  {editingIndex !== null && editingIndex >= 0
                    ? 'Edit Aturan Gaya'
                    : 'Buat Aturan Gaya'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl hover:bg-[var(--surface-alt)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {/* Live Sticky-Look Preview */}
              <div className="rounded-2xl border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-[var(--mut)]">
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    Pratinjau Langsung
                  </span>
                  <span>Tema {theme === 'dark' ? 'Gelap' : theme === 'sepia' ? 'Sepia' : 'Terang'}</span>
                </div>
                <div
                  style={buildRuleVarsStyle([draft], theme) as React.CSSProperties}
                  className="reader-prose color"
                >
                  {previewRendered && !previewRendered.brk && (
                    <p
                      className={`${previewCardClass} !mb-0`}
                      style={
                        previewRendered.para || previewCardClass
                          ? ({
                              '--cc': draft.color
                                ? `var(--c_${draft.id})`
                                : 'var(--pri)',
                            } as React.CSSProperties)
                          : undefined
                      }
                    >
                      {previewCardClass && draft.label && (
                        <span className="rule-badge">
                          {draft.emoji ? `${draft.emoji} ` : ''}
                          {draft.label}
                        </span>
                      )}
                      {previewRendered.toks.map((t, idx) => {
                        if (!t.r) return <span key={idx}>{t.x}</span>;
                        const r = t.r;
                        const cls = [
                          'seg',
                          r.color ? 'rc' : '',
                          r.bg || (r.cardStyle !== 'none' && !previewCardClass) ? 'rb' : '',
                          r.size !== 100 ? 'rs' : '',
                          r.bold ? 'rB' : '',
                          r.italic ? 'rI' : '',
                        ]
                          .filter(Boolean)
                          .join(' ');
                        const styleObj: Record<string, string> = {};
                        if (r.color) styleObj['--c'] = `var(--c_${r.id})`;
                        if (r.bg) styleObj['--b'] = `var(--b_${r.id})`;
                        else if (r.cardStyle !== 'none' && !previewCardClass)
                          styleObj['--b'] = 'color-mix(in srgb, var(--mut) 18%, transparent)';
                        if (r.size !== 100) styleObj['--fs2'] = `${r.size}%`;
                        const showInlineEmoji =
                          !!r.emoji && !(previewCardClass && !!draft.label);
                        return (
                          <span
                            key={idx}
                            className={cls}
                            style={styleObj as React.CSSProperties}
                          >
                            {showInlineEmoji && (
                              <span className="rule-emoji" aria-hidden="true">
                                {r.emoji}
                              </span>
                            )}
                            {t.x}
                          </span>
                        );
                      })}
                    </p>
                  )}
                </div>
              </div>

              {/* Section 1: Trigger */}
              <div className="space-y-3">
                <div className="text-xs font-bold text-[var(--mut)] tracking-wide">
                  1. Pemicu &amp; Nama Aturan
                </div>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Contoh: Dialog Karakter, Status Sistem…"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm font-medium focus:outline-none focus:border-[var(--pri)]"
                />

                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['wrap', 'Diapit'],
                      ['prefix', 'Awalan'],
                      ['contains', 'Huruf/Kata'],
                      ['italic', 'Miring Docs'],
                    ] as [RuleKind, string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        const next = { ...draft, kind: k };
                        if (k === 'prefix' && !prefixInput) setPrefixInput('-');
                        if (k === 'contains' && !wordsInput) setWordsInput('♡, ahh, ~');
                        setDraft(next);
                      }}
                      className={`py-2 px-2 rounded-xl border text-xs font-semibold transition-colors ${
                        draft.kind === k
                          ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                          : 'border-[var(--bd)] bg-[var(--bg)] text-[var(--mut)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {draft.kind === 'wrap' && (
                  <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] space-y-2.5">
                    <select
                      value={matchedPairIdx >= 0 ? String(matchedPairIdx) : ''}
                      onChange={(e) => {
                        const p = PAIRS[Number(e.target.value)];
                        if (p) setDraft({ ...draft, open: p[1], close: p[2] });
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--bd)] text-sm"
                    >
                      <option value="">Pilih pasangan tanda atau isi manual…</option>
                      {PAIRS.map((p, idx) => (
                        <option key={p[0]} value={idx}>
                          {p[0]}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={draft.open}
                        onChange={(e) => setDraft({ ...draft, open: e.target.value })}
                        placeholder="Tanda buka"
                        className="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--bd)] text-sm"
                      />
                      <input
                        type="text"
                        value={draft.close}
                        onChange={(e) => setDraft({ ...draft, close: e.target.value })}
                        placeholder="Tanda tutup (opsional)"
                        className="px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--bd)] text-sm"
                      />
                    </div>
                  </div>
                )}

                {draft.kind === 'prefix' && (
                  <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)]">
                    <label className="block text-xs text-[var(--mut)] mb-1.5">
                      Awalan baris (pisahkan dengan koma)
                    </label>
                    <input
                      type="text"
                      value={prefixInput}
                      onChange={(e) => {
                        setPrefixInput(e.target.value);
                        setDraft({
                          ...draft,
                          words: e.target.value
                            .split(/[,\n]+/)
                            .map((x) => x.trim())
                            .filter(Boolean),
                        });
                      }}
                      placeholder="-, –, —, ㄴ"
                      className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--bd)] text-sm"
                    />
                  </div>
                )}

                {draft.kind === 'contains' && (
                  <div className="p-3.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] space-y-2.5">
                    <div>
                      <label className="block text-xs text-[var(--mut)] mb-1.5">
                        Huruf, kata, atau simbol pemicu (pisahkan koma)
                      </label>
                      <input
                        type="text"
                        value={wordsInput}
                        onChange={(e) => {
                          setWordsInput(e.target.value);
                          setDraft({
                            ...draft,
                            words: e.target.value
                              .split(/[,\n]+/)
                              .map((x) => x.trim())
                              .filter(Boolean),
                          });
                        }}
                        placeholder="♡, ahh, ~, [Status]"
                        className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--bd)] text-sm"
                      />
                    </div>
                    <label className="flex items-center justify-between text-xs font-semibold cursor-pointer">
                      <span>Cocokkan persis (tanpa pengulangan huruf)</span>
                      <input
                        type="checkbox"
                        checked={draft.exact}
                        onChange={(e) => setDraft({ ...draft, exact: e.target.checked })}
                        className="w-4 h-4 accent-[var(--pri)]"
                      />
                    </label>
                  </div>
                )}

                {(draft.kind === 'contains' || draft.kind === 'italic') && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--mut)] mb-1">
                      Cakupan efek gaya
                    </label>
                    <select
                      value={draft.scope}
                      onChange={(e) =>
                        setDraft({ ...draft, scope: e.target.value as RuleScope })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm"
                    >
                      {Object.entries(SCOPE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Section 2: Visual Style & Card Mode */}
              <div className="space-y-3 pt-2 border-t border-[var(--bd)]">
                <div className="text-xs font-bold text-[var(--mut)] tracking-wide">
                  2. Warna, Tipografi &amp; Gaya Kartu
                </div>

                {/* Text & BG Color Swatches */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)] space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Warna Teks</span>
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, color: '' })}
                        className={`text-[11px] ${
                          !draft.color ? 'text-[var(--pri)] font-bold' : 'text-[var(--mut)]'
                        }`}
                      >
                        {draft.color ? 'Hapus warna' : 'Default'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {TEXT_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setDraft({ ...draft, color: hex })}
                          className={`w-6 h-6 rounded-full border transition-transform ${
                            draft.color.toLowerCase() === hex
                              ? 'scale-115 ring-2 ring-[var(--pri)] ring-offset-1'
                              : 'border-black/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Warna ${hex}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={draft.color || '#2563eb'}
                        onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                        className="w-7 h-7 rounded-lg border border-[var(--bd)] bg-transparent p-0 cursor-pointer"
                        title="Pilih warna kustom"
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)] space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Sorotan Latar</span>
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, bg: '' })}
                        className={`text-[11px] ${
                          !draft.bg ? 'text-[var(--pri)] font-bold' : 'text-[var(--mut)]'
                        }`}
                      >
                        {draft.bg ? 'Hapus latar' : 'Tanpa latar'}
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {BG_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setDraft({ ...draft, bg: hex })}
                          className={`w-6 h-6 rounded-full border transition-transform ${
                            draft.bg.toLowerCase() === hex
                              ? 'scale-115 ring-2 ring-[var(--pri)] ring-offset-1'
                              : 'border-black/15'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Latar ${hex}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={draft.bg || '#fde68a'}
                        onChange={(e) => setDraft({ ...draft, bg: e.target.value })}
                        className="w-7 h-7 rounded-lg border border-[var(--bd)] bg-transparent p-0 cursor-pointer"
                        title="Pilih latar kustom"
                      />
                    </div>
                  </div>
                </div>

                {/* Card Style Selector */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[var(--mut)]">
                    Gaya Kartu (bila 1 paragraf penuh / cakupan paragraf)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {CARD_STYLE_OPTIONS.map(({ key, label, desc, Icon }) => {
                      const active = draft.cardStyle === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              cardStyle: key,
                              card: key !== 'none',
                            })
                          }
                          className={`text-left p-2.5 rounded-xl border transition-colors ${
                            active
                              ? 'border-[var(--pri)] bg-[var(--pri-soft)]'
                              : 'border-[var(--bd)] bg-[var(--bg)] hover:border-[var(--mut)]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <Icon
                              className={`w-3.5 h-3.5 ${
                                active ? 'text-[var(--pri)]' : 'text-[var(--mut)]'
                              }`}
                            />
                            <span>{label}</span>
                          </div>
                          <div className="text-[11px] text-[var(--mut)] mt-0.5 leading-tight">
                            {desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {draft.cardStyle !== 'none' && (
                  <div>
                    <label className="block text-xs font-semibold text-[var(--mut)] mb-1">
                      Label Header Kartu (opsional)
                    </label>
                    <input
                      type="text"
                      value={draft.label}
                      onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                      placeholder="Contoh: SISTEM, STATUS, TELEPATI, CATATAN"
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm"
                    />
                  </div>
                )}

                {/* Emoticon / Emoji Awalan */}
                <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)] space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Emoticon / Emoji Awalan (tidak dibaca TTS)</span>
                    {draft.emoji && (
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, emoji: '' })}
                        className="text-[11px] text-[var(--pri)] font-bold"
                      >
                        Hapus emoji
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {EMOJI_PRESETS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setDraft({ ...draft, emoji: em })}
                        className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center transition-colors ${
                          draft.emoji === em
                            ? 'border-[var(--pri)] bg-[var(--pri-soft)]'
                            : 'border-[var(--bd)] bg-[var(--surface)] hover:border-[var(--mut)]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={draft.emoji}
                    onChange={(e) => setDraft({ ...draft, emoji: e.target.value })}
                    placeholder="Atau ketik / tempel emoji lain (misal: 💬, ✦, (•̀ᴗ•́)و)"
                    className="w-full px-3 py-2 rounded-lg bg-[var(--surface)] border border-[var(--bd)] text-sm"
                  />
                </div>

                {/* Typography toggles */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, bold: !draft.bold })}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                      draft.bold
                        ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                        : 'border-[var(--bd)] bg-[var(--bg)]'
                    }`}
                  >
                    Tebal (Bold)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, italic: !draft.italic })}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-semibold italic transition-colors ${
                      draft.italic
                        ? 'border-[var(--pri)] bg-[var(--pri-soft)] text-[var(--pri)]'
                        : 'border-[var(--bd)] bg-[var(--bg)]'
                    }`}
                  >
                    Miring (Italic)
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-[var(--bg)] border border-[var(--bd)]">
                  <div className="flex justify-between text-xs font-semibold text-[var(--mut)] mb-1">
                    <span>Ukuran Font Relatif</span>
                    <span className="tabular-nums">{draft.size}%</span>
                  </div>
                  <input
                    type="range"
                    min={70}
                    max={160}
                    step={5}
                    value={draft.size}
                    onChange={(e) => setDraft({ ...draft, size: Number(e.target.value) })}
                    className="w-full accent-[var(--pri)]"
                  />
                </div>
              </div>

              {/* Section 3: Voice */}
              <div className="space-y-2 pt-2 border-t border-[var(--bd)]">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--mut)]">
                  <Volume2 className="w-3.5 h-3.5" />
                  3. Intonasi Saat Dibacakan (TTS)
                </label>
                <select
                  value={draft.voice}
                  onChange={(e) =>
                    setDraft({ ...draft, voice: e.target.value as RuleVoice })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg)] border border-[var(--bd)] text-sm font-medium"
                >
                  {Object.entries(VOICE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {editorErr && (
                <p className="text-xs text-red-500 font-semibold">{editorErr}</p>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="flex-1 py-3 rounded-xl border border-[var(--bd)] text-sm font-semibold hover:bg-[var(--surface-alt)]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={saveEditor}
                  className="flex-[2] py-3 rounded-xl bg-[var(--pri)] text-white text-sm font-semibold hover:bg-[var(--pri-hover)]"
                >
                  Simpan Aturan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
