import { lsGet, lsSet } from './api';
import { ReaderUnit, RuleVoice } from '../types/novel';

export const PIPER = 'piper';
const PIPER_VOICE = 'id_ID-news_tts-medium';

const PIPER_SRC = [
  { u: 'https://esm.sh/@realtimex/piper-tts-web@1.1.1?deps=onnxruntime-web@1.22.0', fork: true },
  { u: 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm', fork: false },
  { u: 'https://esm.sh/@mintplex-labs/piper-tts-web@1.0.4', fork: false },
];
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const PW = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize';
const HF_ID =
  'https://huggingface.co/rhasspy/piper-voices/resolve/main/id/id_ID/news_tts/medium/id_ID-news_tts-medium';

export const VOICE_STYLE: Record<Exclude<RuleVoice, 'skip'>, { p: number; r: number }> = {
  narr: { p: 1, r: 1 },
  dialog: { p: 1.18, r: 1.04 },
  thought: { p: 0.82, r: 0.9 },
  radio: { p: 1.05, r: 1.12 },
  sys: { p: 0.7, r: 1 },
};

export const LAB_MAP: Record<string, string> = {
  narr: 'Narasi',
  dialog: 'Dialog',
  thought: 'Pikiran',
  radio: 'Telepati',
  sys: 'Sistem',
  break: 'Jeda adegan',
};

let piperReady = false;
let piperFailed = lsGet('nv_pbad') === '1';
let piperErr = 'gagal pada percobaan sebelumnya';
let piperPredict: ((t: string) => Promise<Blob>) | null = null;
let hfPatched = false;
const pcache: Record<number, Promise<Blob>> = {};
const audioEl = typeof Audio !== 'undefined' ? new Audio() : null;

export function isPiperFailed() {
  return piperFailed;
}

export function getPiperError() {
  return piperErr;
}

export function clearPiperCache() {
  Object.keys(pcache).forEach((k) => delete pcache[Number(k)]);
}

export function resetPiperFlag() {
  lsSet('nv_pbad', '0');
  piperFailed = false;
  piperErr = '';
  piperReady = false;
}

function patchHF() {
  if (hfPatched) return;
  hfPatched = true;
  const fix = (u: string) =>
    String(u).replace(
      'huggingface.co/diffusionstudio/piper-voices/resolve/main/id/',
      'huggingface.co/rhasspy/piper-voices/resolve/main/id/'
    );
  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) =>
    origFetch(typeof input === 'string' || input instanceof URL ? fix(String(input)) : input, init);
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    method: string,
    url: string | URL,
    ...rest: unknown[]
  ) {
    return origOpen.apply(this, [method, fix(String(url)), ...rest] as Parameters<
      typeof origOpen
    >);
  };
}

function piperFail(e: unknown): false {
  lsSet('nv_pbad', '1');
  piperFailed = true;
  piperErr = String(e instanceof Error ? e.message : e);
  console.error('Piper gagal:', e);
  return false;
}

export async function ensurePiper(onStatus: (msg: string) => void): Promise<boolean> {
  if (piperReady) return true;
  let err: unknown = null;
  try {
    onStatus('Memeriksa model Piper…');
    const r = await fetch(HF_ID + '.onnx.json');
    if (!r.ok) throw new Error('Model suara Indonesia tidak ditemukan (HTTP ' + r.status + ')');
    await r.json();
    patchHF();
  } catch (e) {
    return piperFail(e);
  }

  for (const s of PIPER_SRC) {
    try {
      onStatus('Memuat Piper…');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const m: any = await import(/* @vite-ignore */ s.u);
      if (m.PATH_MAP) {
        const ex = String(Object.values(m.PATH_MAP)[0] || '');
        const b = 'id/id_ID/news_tts/medium/id_ID-news_tts-medium';
        m.PATH_MAP[PIPER_VOICE] = ex.endsWith('.onnx') ? b + '.onnx' : b;
      }
      const prog = (p: { total?: number; loaded?: number }) =>
        onStatus(
          'Mengunduh model suara… ' +
            (p && p.total && p.loaded ? Math.round((p.loaded * 100) / p.total) + '%' : '')
        );
      let fn: (t: string) => Promise<Blob>;
      if (s.fork && m.TtsSession) {
        const ses = new m.TtsSession({
          voiceId: PIPER_VOICE,
          progress: prog,
          wasmPaths: { onnxWasm: ORT, piperData: PW + '.data', piperWasm: PW + '.wasm' },
        });
        fn = (t: string) => ses.predict(t);
      } else {
        const st = await m.stored();
        if (!st.includes(PIPER_VOICE)) await m.download(PIPER_VOICE, prog);
        fn = (t: string) => m.predict({ text: t, voiceId: PIPER_VOICE });
      }
      onStatus('Menguji Piper…');
      await fn('Halo.');
      piperPredict = fn;
      piperReady = true;
      return true;
    } catch (e) {
      err = e;
      console.error('Piper (' + s.u + ')', e);
    }
  }
  return piperFail(err);
}

export function unlockAudio(voice: string, dvoice: string) {
  if ((voice === PIPER || dvoice === PIPER) && audioEl) {
    audioEl.src =
      'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';
    audioEl.play().catch(() => {});
  }
}

export function stopAudio() {
  if (typeof speechSynthesis !== 'undefined') {
    speechSynthesis.cancel();
  }
  if (audioEl) {
    audioEl.onended = null;
    audioEl.onerror = null;
    audioEl.pause();
  }
}

export function gapBase(units: ReaderUnit[], i: number): number {
  const a = units[i];
  const b = units[i + 1];
  if (!b) return 0;
  if (a.type === 'break') return 900;
  if (b.type === 'break') return 700;
  if (a.p !== b.p) return /[?!]$/.test(a.say) ? 520 : 430;
  if (a.segId !== b.segId) return 200;
  return /…$/.test(a.say) ? 320 : 90;
}

export function gapAfter(units: ReaderUnit[], i: number, rate: number): number {
  return Math.round(gapBase(units, i) / Math.min(2, Math.max(1, rate)));
}

export function pickVoiceName(
  unit: ReaderUnit,
  narrationVoice: string,
  dialogVoice: string,
  browserVoices: SpeechSynthesisVoice[]
): string {
  const n =
    unit.type === 'dialog' || unit.type === 'thought' || unit.type === 'radio'
      ? dialogVoice || narrationVoice
      : narrationVoice;
  if (n === PIPER && piperFailed) {
    const v =
      browserVoices.find((x) => /natural|google/i.test(x.name)) || browserVoices[0];
    return v ? v.name : '__none';
  }
  return n;
}

export function synthPiperUnit(units: ReaderUnit[], i: number): Promise<Blob> | null {
  const u = units[i];
  if (!u || !u.say || !piperPredict) return null;
  if (!pcache[i]) pcache[i] = piperPredict(u.say);
  return pcache[i];
}

export async function playPiperUnit(
  units: ReaderUnit[],
  i: number,
  rate: number,
  st: { p: number; r: number },
  narrationVoice: string,
  dialogVoice: string,
  browserVoices: SpeechSynthesisVoice[],
  isStillValid: () => boolean,
  onStatus: (msg: string) => void,
  onFallback: () => void,
  onDone: () => void
) {
  if (!piperReady) {
    const ok = await ensurePiper(onStatus);
    if (!isStillValid()) return;
    if (!ok) {
      onFallback();
      return;
    }
  }
  if (!audioEl) {
    onDone();
    return;
  }
  try {
    const blob = await synthPiperUnit(units, i);
    if (!isStillValid() || !blob) return;
    const nx = units[i + 1];
    if (nx && nx.say && pickVoiceName(nx, narrationVoice, dialogVoice, browserVoices) === PIPER) {
      synthPiperUnit(units, i + 1);
    }
    if (audioEl.src.startsWith('blob:')) URL.revokeObjectURL(audioEl.src);
    audioEl.src = URL.createObjectURL(blob);
    audioEl.preservesPitch = true;
    audioEl.playbackRate = Math.min(2.5, rate * st.r);
    const finish = () => {
      if (!isStillValid()) return;
      audioEl.onended = null;
      audioEl.onerror = null;
      delete pcache[i];
      onDone();
    };
    audioEl.onended = finish;
    audioEl.onerror = finish;
    await audioEl.play().catch(finish);
  } catch (e) {
    piperFail(e);
    if (isStillValid()) onFallback();
  }
}
