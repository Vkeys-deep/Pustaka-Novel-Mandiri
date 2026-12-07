export type AmbientPreset = 'off' | 'rain' | 'night' | 'fireplace';

export const AMBIENT_LABELS: Record<AmbientPreset, string> = {
  off: 'Hening',
  rain: 'Hujan Ringan',
  night: 'Angin Malam',
  fireplace: 'Perapian Hangat',
};

class AmbientEngine {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private currentPreset: AmbientPreset = 'off';

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public stop() {
    this.currentPreset = 'off';
    try {
      this.source?.stop();
      this.source?.disconnect();
    } catch {
      // ignore
    }
    this.source = null;
  }

  public setVolume(vol: number) {
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(Math.max(0, Math.min(0.4, vol * 0.35)), this.ctx.currentTime, 0.08);
    }
  }

  public play(preset: AmbientPreset, volume = 0.45) {
    if (preset === 'off') {
      this.stop();
      return;
    }
    if (this.currentPreset === preset && this.source) {
      this.setVolume(volume);
      return;
    }

    this.stop();
    this.ensureContext();
    if (!this.ctx) return;

    this.currentPreset = preset;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Generate smooth colored noise tailored to preset
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (preset === 'rain') {
        lastOut = (lastOut + 0.06 * white) / 1.06;
        data[i] = lastOut * 2.4 + white * 0.08;
      } else if (preset === 'fireplace') {
        lastOut = (lastOut + 0.025 * white) / 1.025;
        const crackle = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.45 : 0;
        data[i] = lastOut * 3.1 + crackle;
      } else {
        // night wind
        const mod = 0.65 + 0.35 * Math.sin((i / length) * Math.PI * 2);
        lastOut = (lastOut + 0.03 * white) / 1.03;
        data[i] = lastOut * 2.6 * mod;
      }
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    if (preset === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 0.5;
    } else if (preset === 'fireplace') {
      filter.type = 'lowpass';
      filter.frequency.value = 580;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
    }

    const gain = this.ctx.createGain();
    gain.gain.value = 0.001;
    gain.gain.setTargetAtTime(Math.max(0.01, Math.min(0.4, volume * 0.35)), this.ctx.currentTime, 0.35);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();

    this.source = src;
    this.filter = filter;
    this.gain = gain;
  }
}

export const ambientEngine = new AmbientEngine();
