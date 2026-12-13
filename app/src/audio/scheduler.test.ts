import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VocalizePlayer } from './scheduler';
import { buildPlaybackPlan, midiToFreq } from './vocalize';

type PendingResume = { resolve: () => void; reject: (error: Error) => void };
type ParamEvent = { value: number; at: number; ramp: boolean };

// AudioContext fake mínimo e determinístico: relógio manual (currentTime),
// nós registráveis para inspecionar start/stop/disconnect.
class FakeParam {
  value = 0;
  events: ParamEvent[] = [];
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
class FakeOscillator extends FakeNode {
  type = '';
  frequency = new FakeParam();
  onended: (() => void) | null = null;
  starts: number[] = [];
  stopTimes: number[] = [];
  stops = 0;
  start(at: number) { this.starts.push(at); }
  stop(at?: number) { this.stops++; if (at !== undefined) this.stopTimes.push(at); }
}
class FakeBufferSource extends FakeNode {
  buffer: FakeAudioBuffer | null = null;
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
class FakeFilter extends FakeNode {
  type = '';
  frequency = new FakeParam();
  Q = new FakeParam();
}
class FakeConvolver extends FakeNode {
  buffer: FakeAudioBuffer | null = null;
}
class FakeAudioBuffer {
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
class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static initialState = 'running';
  static resumeResultState = 'running';
  static resumeMode: 'immediate' | 'manual' | 'never' = 'immediate';
  static resumeError: Error | null = null;
  static pendingResumes: PendingResume[] = [];
  currentTime = 0;
  state = FakeAudioContext.initialState;
  destination = new FakeNode();
  onstatechange: (() => void) | null = null;
  closed = false;
  sampleRate = 44100;
  oscillators: FakeOscillator[] = [];
  bufferSources: FakeBufferSource[] = [];
  gains: FakeGain[] = [];
  filters: FakeFilter[] = [];
  convolvers: FakeConvolver[] = [];
  allNodes: FakeNode[] = [];
  constructor() { FakeAudioContext.instances.push(this); }
  createOscillator(): FakeOscillator {
    const o = new FakeOscillator();
    this.oscillators.push(o); this.allNodes.push(o);
    return o;
  }
  createBufferSource(): FakeBufferSource {
    const s = new FakeBufferSource();
    this.bufferSources.push(s); this.allNodes.push(s);
    return s;
  }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): FakeAudioBuffer {
    return new FakeAudioBuffer(numberOfChannels, length, sampleRate);
  }
  createConvolver(): FakeConvolver {
    const c = new FakeConvolver();
    this.convolvers.push(c); this.allNodes.push(c);
    return c;
  }
  async decodeAudioData(_data: ArrayBuffer): Promise<FakeAudioBuffer> {
    return new FakeAudioBuffer(2, 128, this.sampleRate);
  }
  createGain(): FakeGain {
    const g = new FakeGain();
    this.gains.push(g); this.allNodes.push(g);
    return g;
  }
  createBiquadFilter(): FakeFilter {
    const f = new FakeFilter();
    this.filters.push(f); this.allNodes.push(f);
    return f;
  }
  async resume() {
    if (FakeAudioContext.resumeError) throw FakeAudioContext.resumeError;
    if (FakeAudioContext.resumeMode === 'never') return new Promise<void>(() => undefined);
    if (FakeAudioContext.resumeMode === 'manual') {
      return new Promise<void>((resolve, reject) => {
        FakeAudioContext.pendingResumes.push({
          resolve: () => { this.state = FakeAudioContext.resumeResultState; resolve(); },
          reject,
        });
      });
    }
    this.state = FakeAudioContext.resumeResultState;
  }
  async close() { this.closed = true; this.state = 'closed'; }
}

function installFake() {
  FakeAudioContext.instances = [];
  FakeAudioContext.initialState = 'running';
  FakeAudioContext.resumeResultState = 'running';
  FakeAudioContext.resumeMode = 'immediate';
  FakeAudioContext.resumeError = null;
  FakeAudioContext.pendingResumes = [];
  (globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
}
async function flush() {
  // resume() é async e ainda passa por .then/.catch; algumas voltas de microtask.
  for (let i = 0; i < 5; i++) await Promise.resolve();
}
function ctx(): FakeAudioContext {
  return FakeAudioContext.instances[FakeAudioContext.instances.length - 1];
}
function step(seconds: number) {
  const c = ctx();
  const steps = Math.ceil(seconds / 0.025);
  for (let i = 0; i < steps; i++) {
    c.currentTime += 0.025;
    vi.advanceTimersByTime(25);
  }
}

const hasMidi = (freqs: number[], midi: number) => freqs.some((freq) => Math.abs(freq - midiToFreq(midi)) < 1e-9);

beforeEach(() => {
  vi.useFakeTimers();
  installFake();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('VocalizePlayer', () => {
  it('agenda todas as notas em ordem, cada uma com seu par de osciladores, e termina uma única vez', () => {
    const player = new VocalizePlayer();
    const seen: number[] = [];
    let ends = 0;
    player.play([60, 62, 64], 60, 1, {
      onNote: (i) => seen.push(i),
      onEnd: () => { ends++; },
    });
    step(5);
    expect(seen).toEqual([0, 1, 2]);
    expect(ends).toBe(1);
    expect(ctx().oscillators).toHaveLength(6); // fundamental + harmônico por nota
    expect(player.playing).toBe(false);
  });

  it('agenda count-in 3-2-1, entra a primeira nota no tempo seguinte e não cria 4º clique', () => {
    const player = new VocalizePlayer();
    const countSeen: number[] = [];
    const noteSeen: number[] = [];
    let ends = 0;
    player.play([60, 62], 60, 1, {
      onCountIn: (countdown) => countSeen.push(countdown),
      onNote: (i) => noteSeen.push(i),
      onEnd: () => { ends++; },
    }, 3);
    step(7);
    expect(countSeen).toEqual([3, 2, 1]);
    expect(noteSeen).toEqual([0, 1]);
    expect(ends).toBe(1);

    // Exatamente 3 cliques de ruído; o primeiro não é o último.
    const clickStarts = ctx().bufferSources.map((s) => s.starts[0]);
    expect(clickStarts).toEqual([0.06, 1.06, 2.06]);

    // Notas sintetizadas (fundamental + harmônico) entram em 3.06/4.06.
    const uniqueNoteStarts = [...new Set(ctx().oscillators
      .filter((osc) => osc.frequency.value < 1000)
      .map((osc) => osc.starts[0]))];
    expect(uniqueNoteStarts).toHaveLength(2);
    expect(uniqueNoteStarts[0]).toBeCloseTo(3.06, 10);
    expect(uniqueNoteStarts[1]).toBeCloseTo(4.06, 10);
    expect(clickStarts).not.toContain(3.06);

    // Clique distinto: ruído band-pass em ~3 kHz + seno curto, sem lowpass de nota.
    const clickFilters = ctx().filters.filter((filter) => filter.type === 'bandpass');
    expect(clickFilters).toHaveLength(3);
    expect(clickFilters[0].frequency.value).toBeCloseTo(3000, 5);
    const clickSines = ctx().oscillators.filter((osc) => osc.frequency.value >= 1000);
    expect(clickSines.map((osc) => osc.frequency.value)).toEqual([1800, 1800, 2400]);

    // Último clique tem acento de ganho em relação ao primeiro.
    const peakAt = (time: number) => Math.max(...ctx().gains.flatMap((gain) =>
      gain.gain.events
        .filter((event) => event.ramp && Math.abs(event.at - (time + 0.002)) < 1e-9)
        .map((event) => event.value),
    ));
    expect(peakAt(2.06)).toBeGreaterThan(peakAt(0.06));
  });

  it('link legado com countInBeats=4 exibe 4,3,2,1 e entra no tempo seguinte ao 1', () => {
    const player = new VocalizePlayer();
    const countSeen: number[] = [];
    const noteSeen: number[] = [];
    player.play([60, 62], 60, 1, {
      onCountIn: (countdown) => countSeen.push(countdown),
      onNote: (i) => noteSeen.push(i),
    }, 4);
    step(8);
    expect(countSeen).toEqual([4, 3, 2, 1]);
    expect(noteSeen).toEqual([0, 1]);
    expect(ctx().bufferSources.map((s) => s.starts[0])).toEqual([0.06, 1.06, 2.06, 3.06]);
    const uniqueNoteStarts = [...new Set(ctx().oscillators
      .filter((osc) => osc.frequency.value < 1000)
      .map((osc) => osc.starts[0]))];
    expect(uniqueNoteStarts).toHaveLength(2);
    expect(uniqueNoteStarts[0]).toBeCloseTo(4.06, 10);
    expect(uniqueNoteStarts[1]).toBeCloseTo(5.06, 10);
  });

  it('pré-carrega piano e usa amostras quando as raízes estão prontas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response)));
    const player = new VocalizePlayer();
    const progress: Array<{ loaded: number; total: number; status: string }> = [];
    const result = await player.preloadPiano([60, 66], (p) => progress.push(p));
    expect(result.failed).toEqual([]);
    expect(result.loaded).toEqual([59, 65]);
    expect(progress).toHaveLength(2);
    expect(progress.at(-1)).toMatchObject({ loaded: 2, total: 2, status: 'loaded' });

    player.play([60, 66], 60, 1, {});
    expect(player.lastEngine).toBe('piano');
    step(3);
    expect(ctx().oscillators).toHaveLength(0);
    expect(ctx().bufferSources).toHaveLength(2);
    expect(ctx().bufferSources.map((s) => s.starts[0])).toEqual([0.06, 1.06]);
    expect(player.playing).toBe(false);
  });

  it('falha de download/decode usa explicitamente o fallback sintetizado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as Response)));
    const player = new VocalizePlayer();
    const result = await player.preloadPiano([60]);
    expect(result.failed).toEqual([59]);
    player.play([60], 60, 1, {});
    expect(player.lastEngine).toBe('synth');
    step(2);
    expect(ctx().bufferSources).toHaveLength(0);
    expect(ctx().oscillators.length).toBeGreaterThan(0);
  });

  it('stop durante o load não inicia áudio e o cache fica pronto para o play seguinte', async () => {
    let release!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(() => pending));
    const player = new VocalizePlayer();
    const loading = player.preloadPiano([60]);
    player.stop();
    expect(player.playing).toBe(false);
    expect(ctx().bufferSources).toHaveLength(0);

    release({
      ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response);
    const result = await loading;
    await flush();
    expect(result.failed).toEqual([]);
    expect(ctx().bufferSources).toHaveLength(0);

    player.play([60], 60, 1, {});
    expect(player.lastEngine).toBe('piano');
    step(1.5);
    expect(ctx().bufferSources).toHaveLength(1);
  });

  it('dispose/troca durante o load aborta o fetch e não deixa áudio pendente', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new Error('abortado')));
      });
    }));
    const player = new VocalizePlayer();
    const loading = player.preloadPiano([60]);
    player.dispose();
    expect(signal?.aborted).toBe(true);
    const result = await loading;
    expect(result.failed).toEqual([59]);
    expect(ctx().oscillators).toHaveLength(0);
    expect(ctx().bufferSources).toHaveLength(0);
  });

  it('stop() durante o count-in impede o início das notas', () => {
    const player = new VocalizePlayer();
    const noteSeen: number[] = [];
    let ends = 0;
    player.play([60, 62], 60, 1, { onNote: (i) => noteSeen.push(i), onEnd: () => { ends++; } }, 4);
    step(1.5);
    player.stop();
    const oscAtStop = ctx().oscillators.length;
    step(6);
    expect(noteSeen).toEqual([]);
    expect(ends).toBe(0);
    expect(ctx().oscillators).toHaveLength(oscAtStop);
  });

  it('falha de resume() informa erro sem avançar count-in nem deixar player preso', async () => {
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeError = new Error('permissão de áudio negada');
    const player = new VocalizePlayer();
    const countSeen: number[] = [];
    const noteSeen: number[] = [];
    const errors: string[] = [];
    player.play([60, 62], 60, 1, {
      onCountIn: (beat) => countSeen.push(beat),
      onNote: (i) => noteSeen.push(i),
      onError: (message) => errors.push(message),
    }, 4);
    await Promise.resolve();
    await Promise.resolve();
    expect(errors).toEqual(['permissão de áudio negada']);
    expect(countSeen).toEqual([]);
    expect(noteSeen).toEqual([]);
    expect(player.playing).toBe(false);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('resume() que resolve sem chegar a running chama onError e não agenda nada', async () => {
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeResultState = 'suspended';
    const player = new VocalizePlayer();
    const countSeen: number[] = [];
    const noteSeen: number[] = [];
    const errors: string[] = [];
    player.play([60, 62], 60, 1, {
      onCountIn: (beat) => countSeen.push(beat),
      onNote: (i) => noteSeen.push(i),
      onError: (message) => errors.push(message),
    }, 4);
    await flush();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/não liberou o áudio/);
    expect(countSeen).toEqual([]);
    expect(noteSeen).toEqual([]);
    expect(player.playing).toBe(false);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('resume() pendente para sempre cai no watchdog, sem count-in/notas e sem ficar preso', () => {
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeMode = 'never';
    const player = new VocalizePlayer();
    const countSeen: number[] = [];
    const noteSeen: number[] = [];
    const errors: string[] = [];
    player.play([60, 62], 60, 1, {
      onCountIn: (beat) => countSeen.push(beat),
      onNote: (i) => noteSeen.push(i),
      onError: (message) => errors.push(message),
    }, 4);
    expect(player.playing).toBe(true);
    vi.advanceTimersByTime(3000);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/não liberou o áudio/);
    expect(countSeen).toEqual([]);
    expect(noteSeen).toEqual([]);
    expect(player.playing).toBe(false);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('stop() antes de resume() resolver impede start e não emite erro/callback', async () => {
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeMode = 'manual';
    const player = new VocalizePlayer();
    const countSeen: number[] = [];
    const noteSeen: number[] = [];
    const errors: string[] = [];
    player.play([60, 62], 60, 1, {
      onCountIn: (beat) => countSeen.push(beat),
      onNote: (i) => noteSeen.push(i),
      onError: (message) => errors.push(message),
    }, 4);
    expect(FakeAudioContext.pendingResumes).toHaveLength(1);
    player.stop();
    FakeAudioContext.pendingResumes[0].resolve();
    await flush();
    expect(errors).toEqual([]);
    expect(countSeen).toEqual([]);
    expect(noteSeen).toEqual([]);
    expect(player.playing).toBe(false);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('play() concorrente antes do resume: geração antiga não inicia nem vaza callbacks', async () => {
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeMode = 'manual';
    const player = new VocalizePlayer();
    const aSeen: number[] = [];
    const bSeen: number[] = [];
    const aErrors: string[] = [];
    const bErrors: string[] = [];
    player.play([60, 61, 62], 60, 1, { onNote: (i) => aSeen.push(i), onError: (m) => aErrors.push(m) }, 4);
    player.play([72, 74], 60, 1, { onNote: (i) => bSeen.push(i), onError: (m) => bErrors.push(m) }, 0);
    expect(FakeAudioContext.pendingResumes).toHaveLength(2);
    FakeAudioContext.pendingResumes[0].resolve();
    await flush();
    expect(aSeen).toEqual([]);
    FakeAudioContext.pendingResumes[1].resolve();
    await flush();
    step(3);
    expect(aSeen).toEqual([]);
    expect(aErrors).toEqual([]);
    expect(bSeen).toEqual([0, 1]);
    expect(bErrors).toEqual([]);
  });

  it('interrupção no meio da reprodução com resume() rejeitado encerra com onError', async () => {
    const player = new VocalizePlayer();
    const errors: string[] = [];
    player.play([60, 62, 64, 65], 60, 1, { onError: (m) => errors.push(m) });
    step(0.3);
    FakeAudioContext.resumeError = new Error('interrompido pelo sistema');
    ctx().state = 'suspended';
    ctx().onstatechange?.();
    await flush();
    expect(errors).toEqual(['interrompido pelo sistema']);
    expect(player.playing).toBe(false);
  });

  it('onstatechange no meio com resume bem-sucedido retoma e chega ao onEnd', async () => {
    const player = new VocalizePlayer();
    const noteSeen: number[] = [];
    const errors: string[] = [];
    let ends = 0;
    player.play([60, 62, 64, 65], 60, 1, {
      onNote: (i) => noteSeen.push(i),
      onEnd: () => { ends++; },
      onError: (m) => errors.push(m),
    });
    step(0.3);
    ctx().state = 'suspended';
    ctx().onstatechange?.();
    await flush();
    step(5);
    expect(errors).toEqual([]);
    expect(noteSeen).toEqual([0, 1, 2, 3]);
    expect(ends).toBe(1);
    expect(player.playing).toBe(false);
  });

  it('visibilitychange para visible com contexto suspenso retoma e chega ao onEnd', async () => {
    const listeners = new Set<() => void>();
    const fakeDocument = {
      visibilityState: 'visible',
      addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
    };
    vi.stubGlobal('document', fakeDocument);
    const player = new VocalizePlayer();
    const noteSeen: number[] = [];
    const errors: string[] = [];
    let ends = 0;
    let interrupts = 0;
    player.play([60, 62, 64, 65], 60, 1, {
      onNote: (i) => noteSeen.push(i),
      onEnd: () => { ends++; },
      onInterrupt: () => { interrupts++; },
      onError: (m) => errors.push(m),
    });
    step(0.3);
    ctx().state = 'suspended';
    for (const listener of listeners) listener();
    await flush();
    step(5);
    expect(errors).toEqual([]);
    expect(interrupts).toBe(0);
    expect(noteSeen).toEqual([0, 1, 2, 3]);
    expect(ends).toBe(1);
    expect(player.playing).toBe(false);
  });

  it('duas falhas concorrentes de resume geram um único onError', async () => {
    const player = new VocalizePlayer();
    const errors: string[] = [];
    player.play([60, 62, 64, 65], 60, 1, { onError: (m) => errors.push(m) });
    step(0.3);
    FakeAudioContext.resumeMode = 'manual';
    ctx().state = 'suspended';
    ctx().onstatechange?.();
    ctx().onstatechange?.();
    expect(FakeAudioContext.pendingResumes).toHaveLength(2);
    FakeAudioContext.pendingResumes[0].reject(new Error('falha 1'));
    FakeAudioContext.pendingResumes[1].reject(new Error('falha 2'));
    await flush();
    expect(errors).toEqual(['falha 1']);
    expect(player.playing).toBe(false);
  });

  it('erro ao criar voz no start encerra sem deixar playing=true preso', () => {
    const player = new VocalizePlayer();
    const errors: string[] = [];
    vi.spyOn(FakeAudioContext.prototype, 'createOscillator').mockImplementationOnce(() => {
      throw new Error('contexto indisponível');
    });
    player.play([60, 62], 60, 1, { onError: (m) => errors.push(m) }, 4);
    expect(errors).toEqual(['contexto indisponível']);
    expect(player.playing).toBe(false);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('stop() no meio cancela agendamento e callbacks futuros', () => {
    const player = new VocalizePlayer();
    const seen: number[] = [];
    let ends = 0;
    player.play([60, 62, 64, 65, 67, 69, 71, 72], 60, 1, {
      onNote: (i) => seen.push(i),
      onEnd: () => { ends++; },
    });
    step(0.6);
    player.stop();
    const seenAtStop = seen.length;
    const oscAtStop = ctx().oscillators.length;
    step(6);
    expect(seen).toHaveLength(seenAtStop);
    expect(ctx().oscillators).toHaveLength(oscAtStop);
    expect(ends).toBe(0);
  });

  it('play() sobre play() substitui sem vazar callbacks da reprodução anterior', () => {
    const player = new VocalizePlayer();
    const aSeen: number[] = [];
    const bSeen: number[] = [];
    let aEnds = 0; let bEnds = 0;
    player.play([60, 61, 62, 63, 64], 60, 1, { onNote: (i) => aSeen.push(i), onEnd: () => { aEnds++; } });
    step(0.5);
    player.play([72, 74], 60, 1, { onNote: (i) => bSeen.push(i), onEnd: () => { bEnds++; } });
    step(5);
    expect(bSeen).toEqual([0, 1]);
    expect(bEnds).toBe(1);
    expect(aEnds).toBe(0);
    expect(aSeen.every((i) => i < 5)).toBe(true);
  });

  it('salto de relógio (voltar de background) não agenda rajada de notas vencidas', () => {
    const player = new VocalizePlayer();
    player.play(Array.from({ length: 20 }, (_, i) => 60 + i), 120, 1, {});
    step(0.4);
    const oscBefore = ctx().oscillators.length;
    ctx().currentTime += 60; // "acordou" um minuto depois
    vi.advanceTimersByTime(25); // um único tick
    const burst = ctx().oscillators.length - oscBefore;
    expect(burst).toBeLessThanOrEqual(4); // no máximo ~2 notas no tick do salto, não dezenas
  });

  it('stop() desconecta a cadeia inteira de cada voz (fundamental, harmônico, filtro, ganhos)', () => {
    const player = new VocalizePlayer();
    player.play([60, 62, 64, 65], 120, 1, {});
    step(0.3);
    player.stop();
    // allNodes[0] é o ganho master do contexto (vive até o dispose/close);
    // todo o resto — cadeias de voz — deve estar desconectado.
    const [master, ...voiceNodes] = ctx().allNodes;
    expect(master.disconnected).toBe(false);
    expect(voiceNodes.filter((n) => !n.disconnected)).toHaveLength(0);
  });

  it('esconder a aba interrompe sem anunciar conclusão', () => {
    const listeners = new Set<() => void>();
    const fakeDocument = {
      visibilityState: 'visible',
      addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
    };
    vi.stubGlobal('document', fakeDocument);
    const player = new VocalizePlayer();
    let ends = 0;
    let interrupts = 0;
    player.play([60, 62, 64], 60, 1, { onEnd: () => { ends++; }, onInterrupt: () => { interrupts++; } }, 4);
    fakeDocument.visibilityState = 'hidden';
    for (const listener of listeners) listener();
    expect(interrupts).toBe(1);
    expect(ends).toBe(0);
    expect(player.playing).toBe(false);
  });

  it('esconder a aba durante resume pendente interrompe sem iniciar áudio', async () => {
    const listeners = new Set<() => void>();
    const fakeDocument = {
      visibilityState: 'visible',
      addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
    };
    vi.stubGlobal('document', fakeDocument);
    FakeAudioContext.initialState = 'suspended';
    FakeAudioContext.resumeMode = 'manual';
    const player = new VocalizePlayer();
    const noteSeen: number[] = [];
    const errors: string[] = [];
    let interrupts = 0;
    player.play([60, 62], 60, 1, {
      onNote: (i) => noteSeen.push(i),
      onError: (m) => errors.push(m),
      onInterrupt: () => { interrupts++; },
    }, 4);
    expect(FakeAudioContext.pendingResumes).toHaveLength(1);
    fakeDocument.visibilityState = 'hidden';
    for (const listener of listeners) listener();
    expect(interrupts).toBe(1);
    expect(player.playing).toBe(false);
    FakeAudioContext.pendingResumes[0].resolve();
    await flush();
    expect(errors).toEqual([]);
    expect(noteSeen).toEqual([]);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('não inicia áudio se a aba já está oculta no play', () => {
    const listeners = new Set<() => void>();
    const fakeDocument = {
      visibilityState: 'hidden',
      addEventListener: (_event: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_event: string, cb: () => void) => listeners.delete(cb),
    };
    vi.stubGlobal('document', fakeDocument);
    const player = new VocalizePlayer();
    const noteSeen: number[] = [];
    let interrupts = 0;
    player.play([60, 62], 60, 1, { onNote: (i) => noteSeen.push(i), onInterrupt: () => { interrupts++; } }, 4);
    expect(interrupts).toBe(1);
    expect(noteSeen).toEqual([]);
    expect(player.playing).toBe(false);
    expect(ctx().oscillators).toHaveLength(0);
  });

  it('play([]) encerra a reprodução anterior e chama onEnd uma vez', () => {
    const player = new VocalizePlayer();
    player.play([60, 62, 64], 60, 1, {});
    step(0.3);
    let ends = 0;
    player.play([], 60, 1, { onEnd: () => { ends++; } });
    expect(ends).toBe(1);
    expect(player.playing).toBe(false);
    const oscAtStop = ctx().oscillators.length;
    step(3);
    expect(ctx().oscillators.length).toBe(oscAtStop);
  });

  it('respeita duração própria, passagem com acorde e ordem dos callbacks', () => {
    const player = new VocalizePlayer();
    const order: string[] = [];
    let ends = 0;
    const plan = buildPlaybackPlan({
      notes: [60, 62, 64, 65, 67, 69],
      pattern: [0, 2, 4],
      noteBeats: [1, 1, 2],
      gapBeats: 2,
      gapChord: true,
    });
    player.playPlan(plan, 60, {
      onNote: (index) => order.push(`note:${index}`),
      onGap: (after) => order.push(`gap:${after}`),
      onEnd: () => { ends++; },
    });
    step(12);
    expect(order).toEqual(['note:0', 'note:1', 'note:2', 'gap:2', 'note:3', 'note:4', 'note:5']);
    expect(ends).toBe(1);

    const starts = [...new Set(ctx().oscillators.map((osc) => osc.starts[0]))].sort((a, b) => a - b);
    // Nota longa termina em 4,06s; o acorde da passagem entra ali e a volta
    // seguinte só começa depois dos 2 tempos de respiração.
    expect(starts).toEqual([0.06, 1.06, 2.06, 4.06, 6.06, 7.06, 8.06]);
    expect(ctx().oscillators).toHaveLength(20); // 6 notas + 4 do acorde, fundamental + harmônico
  });

  it('toca o acorde em dois ataques, com o segundo durando o dobro', () => {
    const player = new VocalizePlayer();
    let gaps = 0;
    const plan = buildPlaybackPlan({
      notes: [60, 62, 61, 63],
      pattern: [0, 2],
      noteBeats: [1, 1],
      gapBeats: 2,
      gapChord: true,
      gapChordHits: 2,
    });
    player.playPlan(plan, 60, { onGap: () => { gaps++; } });
    step(7);
    expect(gaps).toBe(1);
    expect(ctx().oscillators).toHaveLength(24); // 4 notas + 8 notas de acorde, fundamental + harmônico

    const byStart = new Map<number, number[]>();
    for (const osc of ctx().oscillators) {
      const key = Math.round(osc.starts[0] * 1000) / 1000;
      if (!byStart.has(key)) byStart.set(key, []);
      byStart.get(key)!.push(osc.frequency.value);
    }
    const chordGroups = [...byStart.entries()]
      .filter(([, freqs]) => freqs.length === 8)
      .sort(([a], [b]) => a - b);
    expect(chordGroups).toHaveLength(2);
    const [[firstStart, first], [secondStart, second]] = chordGroups;
    expect(firstStart).toBeCloseTo(2.06, 3);
    expect(secondStart - firstStart).toBeCloseTo(2 / 3, 3);
    expect(hasMidi(first, 60)).toBe(true); // base da volta anterior
    expect(hasMidi(first, 61)).toBe(false);
    expect(hasMidi(second, 61)).toBe(true); // base da próxima volta
    expect(hasMidi(second, 60)).toBe(false);

    const durationAt = (start: number) => {
      const osc = ctx().oscillators.find((item) => Math.abs(item.starts[0] - start) < 1e-3);
      if (!osc?.stopTimes.length) throw new Error('oscilador sem stop');
      return osc.stopTimes[0] - osc.starts[0] - 0.05;
    };
    expect(durationAt(secondStart) / durationAt(firstStart)).toBeCloseTo(2, 3);
  });

  it('ordena count-in, notas, passagem e fim na mesma execução', () => {
    const player = new VocalizePlayer();
    const order: string[] = [];
    const plan = buildPlaybackPlan({
      notes: [60, 62, 61, 63],
      pattern: [0, 2],
      noteBeats: [1, 1],
      gapBeats: 1,
      gapChord: true,
    });
    player.playPlan(plan, 60, {
      onCountIn: (count) => order.push(`count:${count}`),
      onNote: (index) => order.push(`note:${index}`),
      onGap: () => order.push('gap'),
      onEnd: () => order.push('end'),
    }, 2);
    step(8);
    expect(order).toEqual(['count:2', 'count:1', 'note:0', 'note:1', 'gap', 'note:2', 'note:3', 'end']);
  });

  it('passagem sem acorde é silêncio, mas mantém o tempo da próxima volta', () => {
    const player = new VocalizePlayer();
    const notes: number[] = [];
    const gaps: number[] = [];
    const plan = buildPlaybackPlan({
      notes: [60, 62, 61, 63],
      pattern: [0, 2],
      noteBeats: [1, 1],
      gapBeats: 2,
      gapChord: false,
    });
    player.playPlan(plan, 60, {
      onNote: (index) => notes.push(index),
      onGap: (after) => gaps.push(after),
    });
    step(7);
    expect(notes).toEqual([0, 1, 2, 3]);
    expect(gaps).toEqual([1]);
    const starts = [...new Set(ctx().oscillators.map((osc) => osc.starts[0]))].sort((a, b) => a - b);
    expect(starts).toEqual([0.06, 1.06, 4.06, 5.06]);
    expect(ctx().oscillators).toHaveLength(8); // só as 4 notas, sem acorde
  });

  it('pré-carrega também as notas do acorde de passagem e toca tudo no piano', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response)));
    const player = new VocalizePlayer();
    const plan = buildPlaybackPlan({
      notes: [60, 62, 64, 65],
      pattern: [0, 2, 4],
      noteBeats: [1, 1, 2],
      gapBeats: 2,
      gapChord: true,
    });
    const needed = plan.events.flatMap((event) => (event.kind === 'note' ? [event.midi] : event.chords.flat()));
    await player.preloadPiano(needed);
    player.playPlan(plan, 60, {});
    expect(player.lastEngine).toBe('piano');
    step(12);
    const starts = ctx().bufferSources.map((source) => source.starts[0]).sort((a, b) => a - b);
    expect(starts).toEqual([0.06, 1.06, 2.06, 4.06, 4.06, 4.06, 4.06, 6.06]);
    expect(ctx().oscillators).toHaveLength(0);
    expect(player.playing).toBe(false);
  });

  it('dispose() fecha o contexto e um novo play cria contexto novo', () => {
    const player = new VocalizePlayer();
    player.play([60, 62], 60, 1, {});
    step(0.3);
    player.dispose();
    expect(ctx().closed).toBe(true);
    const before = FakeAudioContext.instances.length;
    player.play([60], 60, 1, {});
    expect(FakeAudioContext.instances).toHaveLength(before + 1);
    step(2);
  });
});
