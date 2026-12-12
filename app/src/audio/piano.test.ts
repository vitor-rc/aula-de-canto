import { describe, expect, it, vi } from 'vitest';
import {
  PIANO_ATTACK_S,
  PIANO_ACCENT_GAIN,
  PIANO_RELEASE_S,
  PIANO_REVERB_MIX,
  PIANO_ROOT_MIDIS,
  PIANO_VELOCITY,
  PianoSampler,
  nearestRoot,
  pianoSampleUrl,
  playbackRateFor,
  type PianoLoadProgress,
} from './piano';

class FakeParam {
  value = 0;
  events: Array<{ value: number; at: number; ramp: boolean }> = [];
  setValueAtTime(value: number, at: number) {
    this.value = value;
    this.events.push({ value, at, ramp: false });
  }
  linearRampToValueAtTime(value: number, at: number) {
    this.value = value;
    this.events.push({ value, at, ramp: true });
  }
}
class FakeNode {
  disconnected = false;
  connect<T>(dest: T): T { return dest; }
  disconnect() { this.disconnected = true; }
}
class FakeBuffer {
  readonly numberOfChannels: number;
  readonly length: number;
  readonly sampleRate: number;
  readonly channels: Float32Array[];
  constructor(numberOfChannels: number, length: number, sampleRate: number) {
    this.numberOfChannels = numberOfChannels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  getChannelData(channel: number) { return this.channels[channel]; }
}
class FakeBufferSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  playbackRate = new FakeParam();
  onended: (() => void) | null = null;
  starts: number[] = [];
  stops = 0;
  start(at: number) { this.starts.push(at); }
  stop() { this.stops++; }
}
class FakeGain extends FakeNode {
  gain = new FakeParam();
}
class FakeConvolver extends FakeNode {
  buffer: FakeBuffer | null = null;
}
class FakeAudioContext {
  sampleRate = 44100;
  destination = new FakeNode();
  bufferSources: FakeBufferSource[] = [];
  gains: FakeGain[] = [];
  convolvers: FakeConvolver[] = [];
  decodeError: Error | null = null;

  createGain(): FakeGain {
    const gain = new FakeGain();
    this.gains.push(gain);
    return gain;
  }
  createBufferSource(): FakeBufferSource {
    const source = new FakeBufferSource();
    this.bufferSources.push(source);
    return source;
  }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): FakeBuffer {
    return new FakeBuffer(numberOfChannels, length, sampleRate);
  }
  createConvolver(): FakeConvolver {
    const convolver = new FakeConvolver();
    this.convolvers.push(convolver);
    return convolver;
  }
  async decodeAudioData(_data: ArrayBuffer): Promise<FakeBuffer> {
    if (this.decodeError) throw this.decodeError;
    return new FakeBuffer(2, 128, this.sampleRate);
  }
}

function makeSampler(fetchImpl = vi.fn(async () => ({
  ok: true,
  status: 200,
  arrayBuffer: async () => new ArrayBuffer(8),
} as unknown as Response))) {
  const ctx = new FakeAudioContext();
  const sampler = new PianoSampler(
    ctx as unknown as AudioContext,
    ctx.destination as unknown as AudioNode,
    fetchImpl,
  );
  return { ctx, sampler, fetchImpl };
}

describe('nearestRoot / playbackRate', () => {
  it('cobre todos os MIDI de 23 a 101 e mantém distância máxima de 3 semitons', () => {
    for (let midi = 23; midi <= 101; midi++) {
      const root = nearestRoot(midi);
      expect(PIANO_ROOT_MIDIS).toContain(root);
      expect(Math.abs(root - midi)).toBeLessThanOrEqual(3);
      expect(playbackRateFor(midi, root)).toBeCloseTo(Math.pow(2, (midi - root) / 12), 12);
    }
  });

  it('cobre o schema 24–96 e usa a raiz mais próxima, com empate para a mais grave', () => {
    for (let midi = 24; midi <= 96; midi++) {
      const root = nearestRoot(midi);
      expect(root).toBeGreaterThanOrEqual(23);
      expect(root).toBeLessThanOrEqual(101);
      expect(Math.abs(root - midi)).toBeLessThanOrEqual(3);
    }
    expect(nearestRoot(26)).toBe(23); // empate 23/29
    expect(nearestRoot(62)).toBe(59); // empate 59/65
    expect(nearestRoot(24)).toBe(23);
    expect(nearestRoot(96)).toBe(95);
    expect(playbackRateFor(60, 59)).toBeCloseTo(Math.pow(2, 1 / 12), 12);
    expect(playbackRateFor(71, 71)).toBe(1);
    expect(playbackRateFor(23, 23)).toBe(1);
    expect(playbackRateFor(101, 101)).toBe(1);
  });

  it('gera URL local estável para cada raiz', () => {
    expect(pianoSampleUrl(59)).toMatch(/audio\/piano\/piano-59\.m4a$/);
    expect(pianoSampleUrl(101)).toMatch(/audio\/piano\/piano-101\.m4a$/);
  });
});

describe('PianoSampler load/fallback', () => {
  it('carrega raízes necessárias, reporta progresso e cacheia', async () => {
    const { ctx, sampler, fetchImpl } = makeSampler();
    const progress: PianoLoadProgress[] = [];
    const result = await sampler.load([60, 66], (item) => progress.push(item));

    expect(result).toEqual({ loaded: [59, 65], failed: [] });
    expect(progress).toHaveLength(2);
    expect(progress.at(-1)).toMatchObject({ loaded: 2, total: 2, status: 'loaded' });
    expect(sampler.isReadyFor([60, 66])).toBe(true);
    expect(sampler.hasRoot(59)).toBe(true);
    expect(sampler.hasRoot(65)).toBe(true);
    expect(ctx.convolvers).toHaveLength(1);
    expect(ctx.convolvers[0].buffer?.numberOfChannels).toBe(2);
    expect(ctx.convolvers[0].buffer?.length).toBe(44100);
    expect(ctx.gains.some((gain) => gain.gain.value === PIANO_REVERB_MIX)).toBe(true);

    await sampler.load([59]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('inicia AudioBufferSource com playbackRate, ataque/release e acento', async () => {
    const { ctx, sampler } = makeSampler();
    await sampler.load([60]);
    const ok = sampler.start(60, 1, 0.5, PIANO_ACCENT_GAIN);
    expect(ok).toBe(true);
    const source = ctx.bufferSources[0];
    expect(source.buffer).not.toBeNull();
    expect(source.playbackRate.value).toBeCloseTo(Math.pow(2, 1 / 12), 12);
    expect(source.starts).toEqual([1]);
    expect(source.stops).toBe(1);

    const noteGain = ctx.gains.at(-1)!;
    expect(noteGain.gain.events[0]).toMatchObject({ value: 0, at: 1 });
    expect(noteGain.gain.events[1]?.value).toBeCloseTo((PIANO_VELOCITY / 127) * PIANO_ACCENT_GAIN, 12);
    expect(noteGain.gain.events[1]?.at).toBeCloseTo(1 + PIANO_ATTACK_S, 12);
    const release = noteGain.gain.events.at(-1)!;
    expect(release.value).toBe(0);
    expect(release.at).toBeCloseTo(1.5, 12);
    expect(noteGain.gain.events.some((event) => event.at === 1.5 - PIANO_RELEASE_S)).toBe(true);
  });

  it('retorna false sem buffer/para raiz ausente e stopAll silencia as vozes', async () => {
    const { ctx, sampler } = makeSampler();
    expect(sampler.start(60, 0, 0.5)).toBe(false);
    await sampler.load([60]);
    expect(sampler.start(60, 0, 0.5)).toBe(true);
    const source = ctx.bufferSources[0];
    sampler.stopAll();
    expect(source.stops).toBeGreaterThanOrEqual(1);
    expect(source.disconnected).toBe(true);
  });

  it('falha HTTP vira fallback explícito (isReadyFor=false, start=false)', async () => {
    const { sampler } = makeSampler(vi.fn(async () => ({
      ok: false,
      status: 404,
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as Response)));
    const result = await sampler.load([60]);
    expect(result.failed).toEqual([59]);
    expect(sampler.isReadyFor([60])).toBe(false);
    expect(sampler.start(60, 0, 0.5)).toBe(false);
  });

  it('falha de decode vira fallback explícito', async () => {
    const { ctx, sampler } = makeSampler();
    ctx.decodeError = new Error('decode falhou');
    const result = await sampler.load([60]);
    expect(result.failed).toEqual([59]);
    expect(sampler.isReadyFor([60])).toBe(false);
    expect(sampler.start(60, 0, 0.5)).toBe(false);
  });
});
