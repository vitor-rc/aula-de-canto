// Piano amostrado (Splendid Grand Piano, camada MP, domínio público).
// Uma única camada de velocity; notas intermediárias usam playbackRate.
// Sem sustain/pedal: ataque curto, release curto e reverb sintético sutil.

// Raízes da camada MP: "Mp C3" = MIDI 60 (convenção do smplr, não oitava
// científica). 23=B-1, 29=F0, 35=B0, 41=F1, 47=B1, 53=F2, 59=B2, 65=F3,
// 71=B3, 77=F4, 83=B4, 89=F5, 95=B5, 101=F6.
export const PIANO_ROOT_MIDIS = [23, 29, 35, 41, 47, 53, 59, 65, 71, 77, 83, 89, 95, 101] as const;

export const PIANO_SAMPLE_FILES: Record<number, string> = Object.fromEntries(
  PIANO_ROOT_MIDIS.map((root) => [root, `piano-${root}.m4a`]),
);

export const PIANO_VELOCITY = 82; // velocity fixa da camada MP
export const PIANO_ACCENT_GAIN = 1.12; // pequeno acento na primeira nota
export const PIANO_ATTACK_S = 0.004;
export const PIANO_RELEASE_S = 0.12;
export const PIANO_REVERB_MIX = 0.1;

export function nearestRoot(midi: number): number {
  let best: number = PIANO_ROOT_MIDIS[0];
  for (const root of PIANO_ROOT_MIDIS) {
    const distance = Math.abs(root - midi);
    const bestDistance = Math.abs(best - midi);
    if (distance < bestDistance || (distance === bestDistance && root < best)) best = root;
  }
  return best;
}

export function playbackRateFor(midi: number, root = nearestRoot(midi)): number {
  return Math.pow(2, (midi - root) / 12);
}

/** URL relativa ao base do app (funciona em dev, preview e subpasta estática). */
export function pianoSampleUrl(root: number): string {
  const base = import.meta.env.BASE_URL ?? './';
  return `${base}audio/piano/${PIANO_SAMPLE_FILES[root] ?? `piano-${root}.m4a`}`;
}

export interface PianoLoadProgress {
  loaded: number;
  total: number;
  root: number;
  status: 'loaded' | 'failed';
}

export interface PianoLoadResult {
  loaded: number[];
  failed: number[];
}

type PianoFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

interface PianoVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class PianoSampler {
  private readonly buffers = new Map<number, AudioBuffer>();
  private readonly loading = new Map<number, Promise<void>>();
  private readonly failures = new Map<number, string>();
  private readonly active = new Set<PianoVoice>();
  private readonly aborter = new AbortController();
  private readonly ctx: AudioContext;
  private readonly fetchImpl: PianoFetch;

  private readonly master: GainNode;
  private readonly bus: GainNode;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private readonly convolver: ConvolverNode;

  private disposed = false;

  constructor(
    ctx: AudioContext,
    destination: AudioNode,
    fetchImpl: PianoFetch = (input, init) => globalThis.fetch(input, init),
  ) {
    this.ctx = ctx;
    this.fetchImpl = fetchImpl;
    this.master = ctx.createGain();
    this.master.gain.value = 1;
    this.master.connect(destination);

    this.bus = ctx.createGain();
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.dry.gain.value = 1 - PIANO_REVERB_MIX;
    this.wet.gain.value = PIANO_REVERB_MIX;
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = this.createImpulseResponse(1.0);

    this.bus.connect(this.dry);
    this.bus.connect(this.convolver);
    this.convolver.connect(this.wet);
    this.dry.connect(this.master);
    this.wet.connect(this.master);
  }

  /** Carrega só as raízes necessárias, com cache e progresso por raiz. */
  async load(midis: number[], onProgress?: (progress: PianoLoadProgress) => void): Promise<PianoLoadResult> {
    const roots = [...new Set(midis.map(nearestRoot))].sort((a, b) => a - b);
    const loaded: number[] = [];
    const failed: number[] = [];
    let done = 0;

    await Promise.all(roots.map(async (root) => {
      let status: PianoLoadProgress['status'] = 'loaded';
      try {
        await this.loadRoot(root);
        loaded.push(root);
      } catch {
        status = 'failed';
        failed.push(root);
      } finally {
        done++;
        onProgress?.({ loaded: done, total: roots.length, root, status });
      }
    }));

    loaded.sort((a, b) => a - b);
    failed.sort((a, b) => a - b);
    return { loaded, failed };
  }

  isReadyFor(midis: number[]): boolean {
    return midis.length > 0 && midis.every((midi) => this.buffers.has(nearestRoot(midi)));
  }

  hasRoot(root: number): boolean {
    return this.buffers.has(root);
  }

  /** Inicia uma nota; false significa que o fallback sintetizado deve assumir. */
  start(midi: number, at: number, duration: number, gainScale = 1): boolean {
    const root = nearestRoot(midi);
    const buffer = this.buffers.get(root);
    if (!buffer || this.disposed) return false;

    try {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = playbackRateFor(midi, root);

      const gain = this.ctx.createGain();
      const end = at + Math.max(duration, PIANO_ATTACK_S + 0.01);
      const releaseAt = Math.max(at + PIANO_ATTACK_S, end - PIANO_RELEASE_S);
      const peak = (PIANO_VELOCITY / 127) * gainScale;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(peak, at + PIANO_ATTACK_S);
      gain.gain.setValueAtTime(peak, releaseAt);
      gain.gain.linearRampToValueAtTime(0, end);

      source.connect(gain);
      gain.connect(this.bus);
      const voice: PianoVoice = { source, gain };
      this.active.add(voice);
      source.onended = () => this.destroyVoice(voice);
      source.start(at);
      source.stop(end + 0.02);
      return true;
    } catch {
      return false;
    }
  }

  stopAll() {
    for (const voice of [...this.active]) this.destroyVoice(voice);
  }

  dispose() {
    this.disposed = true;
    this.aborter.abort();
    this.stopAll();
    for (const node of [this.bus, this.dry, this.wet, this.convolver, this.master]) {
      try { node.disconnect(); } catch { /* já desconectado */ }
    }
  }

  private async loadRoot(root: number) {
    if (this.buffers.has(root)) return;
    const failed = this.failures.get(root);
    if (failed) throw new Error(failed);
    const pending = this.loading.get(root);
    if (pending) return pending;

    const promise = (async () => {
      if (this.disposed) throw new Error('Piano descartado.');
      const response = await this.fetchImpl(pianoSampleUrl(root), { signal: this.aborter.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.arrayBuffer();
      if (this.disposed) throw new Error('Piano descartado.');
      const buffer = await this.ctx.decodeAudioData(data);
      if (this.disposed) throw new Error('Piano descartado.');
      this.buffers.set(root, buffer);
    })();

    this.loading.set(root, promise);
    try {
      await promise;
    } catch (e) {
      this.failures.set(root, e instanceof Error ? e.message : 'Falha ao carregar piano.');
      throw e;
    } finally {
      this.loading.delete(root);
    }
  }

  private destroyVoice(voice: PianoVoice) {
    if (!this.active.delete(voice)) return;
    try { voice.source.stop(); } catch { /* já terminou */ }
    try { voice.source.disconnect(); } catch { /* já desconectado */ }
    try { voice.gain.disconnect(); } catch { /* já desconectado */ }
  }

  private createImpulseResponse(seconds: number): AudioBuffer {
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const envelope = Math.pow(1 - i / length, 2.5);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
    }
    return buffer;
  }
}
