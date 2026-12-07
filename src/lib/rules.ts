import { CardStyle, RuleVoice, StyleRule, ThemeMode } from '../types/novel';

export const RX_BRK = /^[\*\s·•~✦\-–—_=]{3,}$/;

export const PAIRS: [string, string, string][] = [
  ['“ ”', '“', '”'],
  ['" "', '"', '"'],
  ['‘ ’', '‘', '’'],
  ["' '", "'", "'"],
  ['( )', '(', ')'],
  ['[ ]', '[', ']'],
  ['『 』', '『', '』'],
  ['「 」', '「', '」'],
  ['《 》', '《', '》'],
  ['< >', '<', '>'],
  ['* *', '*', '*'],
  ['~ ~', '~', '~'],
  ['« »', '«', '»'],
];

export const DEF_RULES: Partial<StyleRule>[] = [
  { id: 'd1', name: 'Dialog “ ”', kind: 'wrap', open: '“', close: '”', color: '#b45309', voice: 'dialog' },
  { id: 'd2', name: 'Dialog " "', kind: 'wrap', open: '"', close: '"', color: '#b45309', voice: 'dialog' },
  { id: 'd3', name: 'Pikiran ‘ ’', kind: 'wrap', open: '‘', close: '’', color: '#7c3aed', italic: true, voice: 'thought' },
  { id: 'd4', name: "Pikiran ' '", kind: 'wrap', open: "'", close: "'", color: '#7c3aed', italic: true, voice: 'thought' },
  {
    id: 'd5',
    name: 'Pesan sistem [ ]',
    kind: 'wrap',
    open: '[',
    close: ']',
    color: '#0e7490',
    card: true,
    cardStyle: 'system',
    label: 'SISTEM',
    voice: 'sys',
  },
  { id: 'd6', name: 'Skill < >', kind: 'wrap', open: '<', close: '>', color: '#be185d', bold: true },
  {
    id: 'd7',
    name: 'Bingkai 『 』',
    kind: 'wrap',
    open: '『',
    close: '』',
    color: '#0f766e',
    bold: true,
    card: true,
    cardStyle: 'box',
    label: 'PESAN',
  },
  {
    id: 'd8',
    name: 'Telepati - —',
    kind: 'prefix',
    words: ['-', '–', '—'],
    color: '#64748b',
    card: true,
    cardStyle: 'whisper',
    label: 'TELEPATI',
    voice: 'radio',
  },
  {
    id: 'd9',
    name: 'Balasan ㄴ',
    kind: 'prefix',
    words: ['ㄴ'],
    color: '#64748b',
    card: true,
    cardStyle: 'box',
  },
  { id: 'd10', name: 'Efek suara * *', kind: 'wrap', open: '*', close: '*', color: '#6b7280', italic: true },
];

export const normR = (r: Partial<StyleRule>): StyleRule => {
  const hasCard = !!r.card || (r.cardStyle !== undefined && r.cardStyle !== 'none');
  const cardStyle: CardStyle =
    r.cardStyle && r.cardStyle !== 'none'
      ? r.cardStyle
      : r.card
      ? 'box'
      : 'none';
  return {
    id: r.id || uid(),
    name: r.name || 'Aturan',
    kind: r.kind || 'wrap',
    on: r.on !== undefined ? r.on : true,
    scope: r.scope || 'match',
    size: typeof r.size === 'number' ? r.size : 100,
    color: r.color || '',
    bg: r.bg || '',
    card: hasCard,
    cardStyle,
    label: r.label || '',
    emoji: r.emoji || '',
    bold: !!r.bold,
    italic: !!r.italic,
    voice: r.voice || 'narr',
    exact: !!r.exact,
    open: r.open || '',
    close: r.close || '',
    words: Array.isArray(r.words) ? r.words : [],
  };
};

export function uid(): string {
  return 'r' + Math.random().toString(36).slice(2, 7);
}

const escRx = (s: string) => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');

function wordRx(w: string, exact: boolean): string | null {
  const trimmed = String(w).trim();
  if (!trimmed) return null;
  if (!/[\p{L}\p{N}]/u.test(trimmed)) return '(?:' + escRx(trimmed) + ')+';
  const parts = trimmed.split(/\s+/).map((x) => {
    if (exact) return escRx(x);
    let o = '';
    let pv = '';
    for (const c of x) {
      const l = c.toLowerCase();
      if (l === pv) continue;
      pv = l;
      o += escRx(c) + '+';
    }
    return o;
  });
  return '(?<![\\p{L}\\p{N}])' + parts.join('\\s+') + '(?![\\p{L}\\p{N}])';
}

export interface CompiledRules {
  prefix: { r: StyleRule; rx: RegExp }[];
  wrap: { r: StyleRule; rx: RegExp }[];
  late: { r: StyleRule; rx?: RegExp; italic?: boolean }[];
}

export function compileRules(rules: StyleRule[]): CompiledRules {
  const C: CompiledRules = { prefix: [], wrap: [], late: [] };
  rules.forEach((r) => {
    if (!r.on) return;
    if (r.kind === 'prefix') {
      const w = (r.words || []).filter(Boolean);
      if (w.length) {
        C.prefix.push({
          r,
          rx: new RegExp('^\\s*(?:' + w.map(escRx).join('|') + ')\\s*', 'u'),
        });
      }
    } else if (r.kind === 'wrap' && r.open) {
      const g = /^['‘]$/.test(r.open);
      const o = escRx(r.open);
      const c = escRx(r.close || r.open);
      C.wrap.push({
        r,
        rx: new RegExp(
          (g ? '(?<![\\p{L}\\p{N}])' : '') +
            o +
            '[\\s\\S]+?(?:' +
            c +
            (g ? '(?![\\p{L}\\p{N}])' : '') +
            '|$)',
          'gu'
        ),
      });
    } else if (r.kind === 'contains') {
      const a = (r.words || []).map((w) => wordRx(w, r.exact)).filter(Boolean) as string[];
      if (a.length) {
        C.late.push({ r, rx: new RegExp('(?:' + a.join('|') + ')', 'giu') });
      }
    } else if (r.kind === 'italic') {
      C.late.push({ r, italic: true });
    }
  });
  return C;
}

function mergeRanges(rg: [number, number][]): [number, number][] {
  rg.sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  rg.forEach((r) => {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) {
      last[1] = Math.max(last[1], r[1]);
    } else {
      out.push([r[0], r[1]]);
    }
  });
  return out;
}

function sentSpan(x: string, rg: [number, number][]): [number, number][] {
  const sp: [number, number][] = [];
  const re = /[^.!?…]+(?:[.!?…]+["”’')\]]*)?\s*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(x))) {
    sp.push([m.index, m.index + m[0].length]);
    if (!m[0].length) re.lastIndex++;
  }
  const out: [number, number][] = [];
  rg.forEach(([a, b]) =>
    sp.forEach(([s, e]) => {
      if (s < b && e > a) out.push([s, e]);
    })
  );
  return out.length ? out : rg;
}

export interface TokenSegment {
  x: string;
  r: StyleRule | null;
  pre?: RegExp;
  o: number;
}

export interface SegmentedParagraph {
  brk?: boolean;
  toks: TokenSegment[];
  para: StyleRule | null;
}

export function segmentParagraph(raw: string, C: CompiledRules): SegmentedParagraph {
  let txt = raw;
  const itR: [number, number][] = [];
  if (/[\uE000\uE001]/.test(raw)) {
    txt = '';
    let s = -1;
    for (const ch of raw) {
      if (ch === '\uE000') s = txt.length;
      else if (ch === '\uE001') {
        if (s >= 0) itR.push([s, txt.length]);
        s = -1;
      } else {
        txt += ch;
      }
    }
  }
  if (RX_BRK.test(txt)) return { brk: true, toks: [], para: null };

  for (const pe of C.prefix) {
    const m = txt.match(pe.rx);
    if (m && txt.length > m[0].length) {
      return { toks: [{ x: txt, r: pe.r, pre: pe.rx, o: 0 }], para: pe.r };
    }
  }

  let toks: TokenSegment[] = [];
  let pos = 0;
  while (pos < txt.length) {
    let best: { m: RegExpExecArray; w: { r: StyleRule; rx: RegExp } } | null = null;
    C.wrap.forEach((w) => {
      w.rx.lastIndex = pos;
      const m = w.rx.exec(txt);
      if (m && (!best || m.index < best.m.index)) best = { m, w };
    });
    if (!best) {
      toks.push({ x: txt.slice(pos), r: null, o: pos });
      break;
    }
    const b = best as { m: RegExpExecArray; w: { r: StyleRule; rx: RegExp } };
    if (b.m.index > pos) toks.push({ x: txt.slice(pos, b.m.index), r: null, o: pos });
    toks.push({ x: b.m[0], r: b.w.r, o: b.m.index });
    pos = b.m.index + b.m[0].length;
  }

  let para: StyleRule | null = null;
  C.late.forEach((e) => {
    const r = e.r;
    const out: TokenSegment[] = [];
    toks.forEach((t) => {
      if (t.r) {
        out.push(t);
        return;
      }
      let rg: [number, number][] = [];
      if (e.italic) {
        itR.forEach(([a, b]) => {
          const A = Math.max(a, t.o) - t.o;
          const B = Math.min(b, t.o + t.x.length) - t.o;
          if (B > A) rg.push([A, B]);
        });
      } else if (e.rx) {
        e.rx.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = e.rx.exec(t.x))) {
          rg.push([m.index, m.index + m[0].length]);
          if (!m[0].length) e.rx.lastIndex++;
        }
      }
      if (!rg.length) {
        out.push(t);
        return;
      }
      if (r.scope === 'para') {
        para = para || r;
        rg = [[0, t.x.length]];
      } else if (r.scope === 'sentence') {
        rg = sentSpan(t.x, rg);
      }
      rg = mergeRanges(rg);
      let p0 = 0;
      rg.forEach(([a, b]) => {
        if (a > p0) out.push({ x: t.x.slice(p0, a), r: null, o: t.o + p0 });
        out.push({ x: t.x.slice(a, b), r, o: t.o + a });
        p0 = b;
      });
      if (p0 < t.x.length) out.push({ x: t.x.slice(p0), r: null, o: t.o + p0 });
    });
    toks = out;
  });

  return { toks: toks.filter((t) => t.x !== ''), para };
}

export function sayOf(t: TokenSegment, c: string, ci: number, cn: number): string {
  const r = t.r;
  if (r && r.voice === 'skip') return '';
  let s = c;
  if (r) {
    if (r.kind === 'wrap') {
      if (ci === 0 && s.startsWith(r.open)) s = s.slice(r.open.length);
      const cl = r.close || r.open;
      if (ci === cn - 1 && s.endsWith(cl)) s = s.slice(0, -cl.length);
    } else if (r.kind === 'prefix' && ci === 0 && t.pre) {
      s = s.replace(t.pre, '');
    }
  }
  return s
    .replace(/[♡♥❤♪♫~*_#<>「」『』《》\[\]“”"«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function chunkText(x: string): string[] {
  const sents = x.match(/[^.!?…]+(?:[.!?…]+["”’'»)]*|$)\s*/g) || [x];
  const out: string[] = [];
  let b = '';
  sents.forEach((s) => {
    if ((b + s).length > 220 && b) {
      out.push(b);
      b = '';
    }
    if (s.length > 220) {
      s.split(/(?<=[,;:])\s+/).forEach((z) => {
        if ((b + z).length > 220 && b) {
          out.push(b);
          b = '';
        }
        b += z + ' ';
      });
    } else {
      b += s;
    }
  });
  if (b.trim()) out.push(b);
  return out;
}

export function hex2hsl(hex: string): [number, number, number] {
  let h = (hex || '#888888').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  let s = 0;
  let hh = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    hh =
      mx === r
        ? (g - b) / d + (g < b ? 6 : 0)
        : mx === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
    hh *= 60;
  }
  return [Math.round(hh), Math.round(s * 100), l];
}

export function adaptColor(hex: string, theme: ThemeMode): string {
  const [h, s, l] = hex2hsl(hex);
  const L = theme === 'dark' ? Math.max(l, 0.68) : Math.min(l, 0.42);
  return `hsl(${h} ${s}% ${Math.round(L * 100)}%)`;
}

export function buildRuleVarsStyle(rules: StyleRule[], theme: ThemeMode): Record<string, string> {
  const vars: Record<string, string> = {};
  rules.forEach((r) => {
    if (r.color) vars['--c_' + r.id] = adaptColor(r.color, theme);
    if (r.bg) vars['--b_' + r.id] = `color-mix(in srgb, ${adaptColor(r.bg, theme)} 24%, transparent)`;
  });
  return vars;
}

export const needFormatting = (rules: StyleRule[]) =>
  rules.some((r) => r.on && r.kind === 'italic');

export const SCOPE_LABELS: Record<StyleRule['scope'], string> = {
  match: 'Hanya yang cocok',
  sentence: 'Seluruh kalimat',
  para: 'Seluruh paragraf',
};

export const VOICE_LABELS: Record<RuleVoice, string> = {
  narr: 'Narasi',
  dialog: 'Dialog',
  thought: 'Pikiran (pelan)',
  radio: 'Telepati',
  sys: 'Sistem',
  skip: 'Lewati (tidak dibaca)',
};

export const CARD_STYLE_LABELS: Record<CardStyle, string> = {
  none: 'Tanpa kartu',
  box: 'Kotak rapi',
  dialog: 'Gelembung Dialog',
  system: 'Jendela Sistem (RPG)',
  letter: 'Surat / Catatan',
  whisper: 'Telepati / Bisikan',
};

export function summarizeRule(r: StyleRule): string {
  const t =
    r.kind === 'wrap'
      ? `Diapit ${r.open} … ${r.close || r.open}`
      : r.kind === 'prefix'
      ? `Awalan ${(r.words || []).join(' ')}`
      : r.kind === 'contains'
      ? `Mengandung ${(r.words || []).join(', ')} · ${SCOPE_LABELS[r.scope]}`
      : `Huruf miring (Docs) · ${SCOPE_LABELS[r.scope]}`;
  return r.cardStyle !== 'none'
    ? `${t} · ${CARD_STYLE_LABELS[r.cardStyle]}`
    : t;
}

export function sampleForRule(r: StyleRule): string {
  if (r.kind === 'wrap') {
    if (r.cardStyle !== 'none') {
      return `${r.open}Status diperbarui: Kemampuan unik telah bangkit!${r.close || r.open}`;
    }
    return `Kalimat biasa ${r.open}Contoh teks bertanda${r.close || r.open} lalu lanjut.`;
  }
  if (r.kind === 'prefix') {
    return `${r.words[0] || '-'} Contoh baris berawalan tanda khusus.`;
  }
  if (r.kind === 'contains') {
    if (r.scope === 'para') {
      return `Kalimat ini mengandung pemicu ${r.words[0] || 'ahh'} di seluruh paragraf.`;
    }
    return `Contoh ${r.words[0] || 'ahh'} di tengah kalimat. Kalimat kedua tanpa pemicu.`;
  }
  return 'Ada \uE000kata miring\uE001 di tengah kalimat. Kalimat kedua.';
}
